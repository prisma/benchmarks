import type { Cost, Result } from '../report.ts';
import { buildIn, costOfCandidate, namesIn } from './result.ts';

/** The most by which two copies of one build differed in our reference runs. A test works it out. */
export const NOISE = { overall: '1.4%', request: '8.8%' };

/**
 * More than the noise. No two of the reference runs, nor of the runs with planted slowdowns, would
 * have raised a false alarm, as `scripts/trials/planted-slowdowns.ts` shows.
 */
const OVERALL_LIMIT = 0.03;
const REQUEST_LIMIT = 0.1;
/** Below half the limits a build is clearly not slower, so a cost near them doesn't come and go. */
const CLEARLY = 0.5;

const percent = (share: number) => `${100 * share}%`;
export const LIMITS = `more than ${percent(OVERALL_LIMIT)} over all ten requests, or more than ${percent(REQUEST_LIMIT)} on one of them`;
export const HALF_LIMITS = `${percent(CLEARLY * OVERALL_LIMIT)} over all ten requests, and ${percent(CLEARLY * REQUEST_LIMIT)} on each`;

export interface Version {
  readonly version: string;
  readonly commit: string;
}

/** A slowdown that is being reported. */
export interface Slowdown {
  readonly since: string;
  /** The last version that was measured with it, whose cost the label accepts. */
  readonly now: Version;
  /** The first version that had it, and the last one before that was clearly not slower. */
  readonly first: Version;
  readonly before: Version;
  /** What people were last told of: a further slowdown is held against this. */
  readonly told: Version & { readonly cost: Cost };
  readonly issue?: number;
}

/** What the nights hand on to each other. */
export interface State {
  /**
   * What each `dev` is compared with. It changes only to a build that is faster, or to one whose
   * cost somebody accepted. So neither a slow drift nor a new release hides a slowdown.
   */
  readonly reference: Version & { readonly since: string };
  /** The last version that was clearly not slower. */
  readonly fine: Version;
  readonly slowdown?: Slowdown;
}

export type Verdict =
  | 'same'
  /** Over a limit in both runs. */
  | 'slower'
  /** A reported slowdown is not over a limit in two runs tonight, and not clearly gone. */
  | 'unconfirmed'
  | 'repaired'
  | 'accepted'
  | 'faster'
  /** Faster, but not everywhere. */
  | 'mixed'
  /** The second run didn't find what the first one did, or there was none. */
  | 'unsure';

export interface Judgement {
  readonly verdict: Verdict;
  readonly state: State;
  /** What both runs found slower: requests, or all ten together. */
  readonly slower: Slower;
  /** The slowdown grew by another limit since people were last told. */
  readonly grew: boolean;
}

export interface Slower {
  readonly overall: boolean;
  readonly requests: readonly string[];
}

const dayOf = ({ date }: Result) => date.slice(0, 10);
export const candidateOf = (result: Result): Version => buildIn(result, namesIn(result).candidate);
export const referenceOf = (result: Result): Version => buildIn(result, namesIn(result).reference);

export function firstState(result: Result): State {
  const reference = referenceOf(result);
  return { reference: { ...reference, since: dayOf(result) }, fine: reference };
}

const NOTHING: Slower = { overall: false, requests: [] };
const some = ({ overall, requests }: Slower) => overall || requests.length > 0;

/** What costs more than `base` by more than a part of the limits. */
function slowerThan(cost: Cost, base?: Cost, part = 1): Slower {
  const requests = Object.keys(cost.requests).filter(
    (name) => (cost.requests[name] ?? 0) > (base?.requests[name] ?? 1) + part * REQUEST_LIMIT,
  );
  return { overall: cost.overall > (base?.overall ?? 1) + part * OVERALL_LIMIT, requests };
}

function inBoth(one: Slower, two: Slower): Slower {
  return {
    overall: one.overall && two.overall,
    requests: one.requests.filter((name) => two.requests.includes(name)),
  };
}

/** What costs less than `base` by more than the limits. */
function lowerThan(cost: Cost, base?: Cost): Slower {
  const requests = Object.keys(cost.requests).filter(
    (name) => (cost.requests[name] ?? 1) < (base?.requests[name] ?? 1) - REQUEST_LIMIT,
  );
  return { overall: cost.overall < (base?.overall ?? 1) - OVERALL_LIMIT, requests };
}
/** What a build gained that would be lost unseen if it didn't become the reference. */
const gainsOf = (cost: Cost) => lowerThan(cost);
/** Not with a cost elsewhere, or that could grow unseen with each new reference. */
const costsNothing = (cost: Cost) =>
  cost.overall <= 1 && slowerThan(cost, undefined, CLEARLY).requests.length === 0;

const isSameBuild = (result: Result) => referenceOf(result).version === candidateOf(result).version;

/** While a slowdown is reported, everything that isn't clearly fine is measured again. */
export function needsSecondRun(result: Result, isReported: boolean): boolean {
  if (isSameBuild(result)) return false;
  const cost = costOfCandidate(result);
  return (
    some(slowerThan(cost, undefined, isReported ? CLEARLY : 1)) ||
    (some(gainsOf(cost)) && costsNothing(cost))
  );
}

function requireSameVersions(first: Result, second: Result): void {
  const [one, two] = [first, second].map(
    (result) => `${referenceOf(result).version} and ${candidateOf(result).version}`,
  );
  if (one !== two) throw new Error(`The second run measured other versions: ${two}, not ${one}`);
}

/** The mean of the runs, which is what people are told. */
export function meanCost(costs: readonly Cost[]): Cost {
  const mean = (of: (cost: Cost) => number) =>
    costs.reduce((sum, cost) => sum + of(cost), 0) / costs.length;
  const names = Object.keys(costs[0]?.requests ?? {});
  return {
    overall: mean(({ overall }) => overall),
    requests: Object.fromEntries(
      names.map((name) => [name, mean(({ requests }) => requests[name] ?? Number.NaN)]),
    ),
  };
}

/** Judges tonight's `dev`. `isAccepted` says that somebody accepted the slowdown in `state`. */
export function judge(
  state: State,
  first: Result,
  second: Result | undefined,
  isAccepted: boolean,
): Judgement {
  if (second) requireSameVersions(first, second);
  const { slowdown, ...rest } = state;
  const today = dayOf(first);
  const tonight = candidateOf(first);
  const quiet = { slower: NOTHING, grew: false };
  if (slowdown && isAccepted) {
    const { now } = slowdown;
    const accepted = { reference: { ...now, since: today }, fine: now };
    return { ...quiet, verdict: 'accepted', state: accepted };
  }

  // Whatever lies between a build and itself is noise.
  const costs = isSameBuild(first) ? [] : [first, ...(second ? [second] : [])].map(costOfCandidate);
  const [one, two] = costs;
  const told = { ...tonight, cost: meanCost(costs) };
  if (one && two) {
    const slower = inBoth(slowerThan(one), slowerThan(two));
    if (some(slower)) {
      const base = slowdown?.told.cost;
      // One build can't have got slower through a commit.
      const isOther = slowdown?.told.version !== tonight.version;
      const grew = !!base && isOther && some(inBoth(slowerThan(one, base), slowerThan(two, base)));
      const fell = !!base && some(inBoth(lowerThan(one, base), lowerThan(two, base)));
      const next: Slowdown = slowdown
        ? { ...slowdown, now: tonight, ...((grew || fell) && { told }) }
        : { since: today, now: tonight, first: tonight, before: state.fine, told };
      return { verdict: 'slower', slower, grew, state: { ...rest, slowdown: next } };
    }
    if (some(inBoth(gainsOf(one), gainsOf(two))) && costsNothing(one) && costsNothing(two)) {
      const faster = { reference: { ...tonight, since: today }, fine: tonight };
      return { ...quiet, verdict: 'faster', state: faster };
    }
  }

  const isFine = !costs.some((cost) => some(slowerThan(cost, undefined, CLEARLY)));
  if (slowdown && !isFine) {
    const next = { ...rest, slowdown: { ...slowdown, now: tonight, ...(two && { told }) } };
    return { ...quiet, verdict: 'unconfirmed', state: next };
  }
  const next = isFine ? { ...rest, fine: tonight } : state;
  if (slowdown) return { ...quiet, verdict: 'repaired', state: next };
  if (one && some(gainsOf(one)) && !costsNothing(one)) {
    return { ...quiet, verdict: 'mixed', state: next };
  }
  const isSuspect = costs.some((cost) => some(slowerThan(cost)) || some(gainsOf(cost)));
  return { ...quiet, verdict: isSuspect ? 'unsure' : 'same', state: next };
}
