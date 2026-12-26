import type { Cost, Result } from '../report.ts';
import { buildIn, costOfCandidate, namesIn } from './result.ts';

/**
 * More than two copies of one build ever differed on GitHub's Linux machines: up to 1.3% over all
 * requests, and up to 7.5% on one of them, in 14 runs.
 */
const OVERALL_LIMIT = 0.03;
const REQUEST_LIMIT = 0.1;
/** A slowdown is over at half the limits, so that a cost close to them doesn't come and go. */
const REPAIRED = 0.5;

export const LIMITS = `more than ${100 * OVERALL_LIMIT}% over all ten requests, or more than ${100 * REQUEST_LIMIT}% on one of them`;

export interface Version {
  readonly version: string;
  readonly commit: string;
}

/** What the nights hand on to each other. */
export interface State {
  /**
   * What each `dev` is compared with. It changes only to a build that is faster, or to one whose
   * cost somebody accepted. So neither a slow drift nor a new release hides a slowdown.
   */
  readonly reference: Version & { readonly since: string };
  /** The last version that was not slower. */
  readonly fine: Version;
  /** The slowdown that is being reported: the last version that had it, and where it began. */
  readonly slowdown?: Version & {
    readonly since: string;
    readonly first: Version;
    readonly before: Version;
    readonly issue?: number;
  };
}

export type Verdict = 'same' | 'slower' | 'faster' | 'repaired' | 'accepted' | 'unsure';

const dayOf = ({ date }: Result) => date.slice(0, 10);

export function firstState(result: Result): State {
  const reference = buildIn(result, namesIn(result).reference);
  return { reference: { ...reference, since: dayOf(result) }, fine: reference };
}

const slowerOverall = ({ overall }: Cost, part = 1) => overall > 1 + part * OVERALL_LIMIT;
const slowerRequests = ({ requests }: Cost, part = 1) =>
  Object.keys(requests).filter((name) => (requests[name] ?? 0) > 1 + part * REQUEST_LIMIT);
const isSlower = (cost: Cost, part = 1) =>
  slowerOverall(cost, part) || slowerRequests(cost, part).length > 0;
/** Not when one request may have become slower, or that could grow with each new reference. */
const isFaster = (cost: Cost) =>
  cost.overall < 1 - OVERALL_LIMIT && slowerRequests(cost, REPAIRED).length === 0;

export function needsSecondRun(result: Result): boolean {
  const cost = costOfCandidate(result);
  return isSlower(cost) || isFaster(cost);
}

function requireSameVersions(first: Result, second: Result): void {
  const versions = (result: Result) => {
    const { reference, candidate } = namesIn(result);
    return `${buildIn(result, reference).version} and ${buildIn(result, candidate).version}`;
  };
  if (versions(first) !== versions(second)) {
    throw new Error(
      `The second run measured other versions: ${versions(second)}, not ${versions(first)}`,
    );
  }
}

/** Judges tonight's `dev`. `accepted` says that somebody accepted the slowdown in `state`. */
export function judge(
  state: State,
  first: Result,
  second: Result | undefined,
  accepted: boolean,
): { readonly verdict: Verdict; readonly state: State } {
  if (second) requireSameVersions(first, second);
  const { slowdown, ...rest } = state;
  const today = dayOf(first);
  const tonight = buildIn(first, namesIn(first).candidate);
  if (slowdown && accepted) {
    const { version, commit } = slowdown;
    const reference = { version, commit, since: today };
    return { verdict: 'accepted', state: { reference, fine: { version, commit } } };
  }

  const costs = [first, ...(second ? [second] : [])].map(costOfCandidate);
  const [one, two] = costs;
  if (one && two) {
    const inBoth = slowerRequests(one).filter((name) => slowerRequests(two).includes(name));
    if ((slowerOverall(one) && slowerOverall(two)) || inBoth.length > 0) {
      const began = slowdown ?? { since: today, first: tonight, before: state.fine };
      return { verdict: 'slower', state: { ...rest, slowdown: { ...began, ...tonight } } };
    }
    if (isFaster(one) && isFaster(two)) {
      return {
        verdict: 'faster',
        state: { reference: { ...tonight, since: today }, fine: tonight },
      };
    }
  }
  if (costs.some((cost) => isSlower(cost, slowdown ? REPAIRED : 1))) {
    return { verdict: 'unsure', state };
  }
  return { verdict: slowdown ? 'repaired' : 'same', state: { ...rest, fine: tonight } };
}
