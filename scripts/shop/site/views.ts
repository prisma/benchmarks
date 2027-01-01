/** The addresses of the answers, and which measurements each of them is about. */
import { type Measurement, type Task, WAYS, type Way } from '../results.ts';

export const DATABASE = 'postgresql';
export const WHOLE_TRAFFIC = 'whole traffic';

/** The names of the pages. Addresses are cited, so a name never gets another meaning. */
export const PAGES: Partial<Record<Task, string>> = {
  'whole traffic': 'under-load',
  'product page': 'product-page',
  category: 'products-of-a-category',
  'add to cart': 'add-to-cart',
  'my orders': 'my-orders',
  checkout: 'checkout',
  'customers with their latest orders': 'customers-with-latest-orders',
  'customers with what they spent': 'what-customers-spent',
  'next order to pack': 'next-order-to-pack',
  'all orders': 'all-orders',
  'order by tracking number': 'order-by-tracking-number',
};
/** Staff do them outside of the traffic. */
const ONLY_ALONE: readonly Task[] = ['all orders', 'order by tracking number'];

export const RUNTIMES = { node: 'Node', bun: 'Bun' } as const;
export type Runtime = keyof typeof RUNTIMES;

/** A fixed name for one set of conditions. What it doesn't say is as usual: the grown shop, 1 ms from the database. */
export interface View {
  readonly name: string;
  readonly step:
    | 'alone, little traffic'
    | 'alone, maximum'
    | 'whole traffic'
    | 'whole traffic, maximum';
  readonly perSecond?: number;
  readonly shareOfMaximum?: number;
  readonly roundTripMs: number;
  readonly shop: 'grown' | 'young';
  /** Only this way, beside the main one. */
  readonly option?: NonNullable<Way['option']>;
}

const usual = { roundTripMs: 1, shop: 'grown' } as const;
export const ALONE: View = {
  ...{ ...usual, name: 'alone', step: 'alone, little traffic', perSecond: 10 },
};
export const ALONE_YOUNG: View = { ...ALONE, name: 'alone-young-shop', shop: 'young' };
export const ALONE_MAXIMUM: View = { ...usual, name: 'alone-maximum', step: 'alone, maximum' };
export const TRAFFIC: readonly View[] = [
  ...[100, 200, 400].map((perSecond) => ({
    ...{ ...usual, name: `traffic-${perSecond}`, step: 'whole traffic' as const, perSecond },
  })),
  { ...usual, name: 'traffic-80-percent', step: 'whole traffic', shareOfMaximum: 0.8 },
];
export const TRAFFIC_MAXIMUM: View = {
  ...{ ...usual, name: 'traffic-maximum', step: 'whole traffic, maximum' },
};
export const TRAFFIC_MAXIMUM_5MS: View = {
  ...{ ...TRAFFIC_MAXIMUM, name: 'traffic-maximum-5ms', roundTripMs: 5 },
};

/** As Prisma's documentation names it. The results keep the name that they had first. */
const NAMES: Partial<Record<NonNullable<Way['option']>, string>> = {
  'prepared queries': 'prepared statements',
};
export const nameOfWay = (option: Way['option']): string =>
  option === undefined ? 'main way' : (NAMES[option] ?? option);

/** Such as `relation-joins` for `relationJoins`. */
const slugOf = (option: string) =>
  option
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replaceAll(' ', '-')
    .toLowerCase();
const WAY_VIEWS: readonly View[] = WAYS.map((option) => ({
  ...{ ...ALONE, name: `way-${slugOf(nameOfWay(option))}`, option },
}));
export const wayViewOf = (option: NonNullable<Way['option']>): View | undefined =>
  WAY_VIEWS.find((each) => each.option === option);

const isWhole = (task: Task) => task === WHOLE_TRAFFIC;
export const isMaximum = ({ step }: View): boolean => step.endsWith('maximum');

/** Ways are found only in the results, so a view of a way may have none for its task. */
export function viewsOf(task: Task): readonly View[] {
  const inTraffic = [...TRAFFIC, TRAFFIC_MAXIMUM, TRAFFIC_MAXIMUM_5MS];
  if (isWhole(task)) return inTraffic;
  const alone = [ALONE, ALONE_YOUNG, ALONE_MAXIMUM, ...WAY_VIEWS];
  return ONLY_ALONE.includes(task) ? alone : [...alone, ...inTraffic];
}

/** Whether a measurement is about a view, whatever its tool and its way. */
export function isOfView(view: View, task: Task, runtime: Runtime, each: Measurement): boolean {
  const { conditions, load } = each;
  return (
    each.task.name === task &&
    each.step === view.step &&
    conditions.runtime.startsWith(`${RUNTIMES[runtime]} `) &&
    conditions.roundTripMs === view.roundTripMs &&
    conditions.shop.name === view.shop &&
    conditions.taskSize === undefined &&
    conditions.indexes === 'those of the shop' &&
    ('shareOfMaximum' in load ? load.shareOfMaximum : undefined) === view.shareOfMaximum &&
    (view.shareOfMaximum !== undefined ||
      ('perSecond' in load ? load.perSecond : undefined) === view.perSecond)
  );
}

/** `night` is a date, or `newest`. Without `runtime` and `view`, it is a whole page. */
export type Address =
  | { readonly page: 'front'; readonly night: string }
  | { readonly page: 'under load'; readonly night: string }
  | {
      readonly page: 'view';
      readonly task: Task;
      readonly night: string;
      readonly runtime: Runtime;
      readonly view: View;
    };

const pageOf = (task: Task) => `/orm/${PAGES[task]}`;
export const addressOfPage = (task: Task, night: string): string =>
  `${pageOf(task)}/${DATABASE}/${night}`;

export function textOfAddress(address: Address): string {
  if (address.page === 'front') return `/${DATABASE}/${address.night}`;
  if (address.page === 'under load') return addressOfPage(WHOLE_TRAFFIC, address.night);
  return `${addressOfPage(address.task, address.night)}/${address.runtime}/${address.view.name}`;
}

/** The undated address of a page has no night in it. */
export const newestAddressOf = (address: Address): string => {
  if (address.page === 'front') return '/';
  if (address.page === 'under load') return pageOf(WHOLE_TRAFFIC);
  return textOfAddress({ ...address, night: 'newest' });
};

const isNight = (text: string) =>
  text === 'newest' || (/^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text)));

/** Throws an error that says what there is instead. */
export function addressFrom(text: string): Address {
  const refuse = (why: string): never => {
    throw new Error(
      `There is no answer at ${text}: ${why}. An address is like /orm/checkout/postgresql/newest/node/alone, /orm/under-load/postgresql/2027-01-01 or /postgresql/newest.`,
    );
  };
  if (text === '/') return { page: 'front', night: 'newest' };
  if (text === pageOf(WHOLE_TRAFFIC)) return { page: 'under load', night: 'newest' };
  const [empty, ...parts] = text.split('/');
  const isOrm = parts[0] === 'orm';
  const [pageName, database, night, ...rest] = isOrm ? parts.slice(1) : ['', ...parts];
  if (empty !== '') refuse('it begins without a slash');
  if (database !== DATABASE) refuse(`its database isn't ${DATABASE}`);
  if (night === undefined || !isNight(night))
    return refuse('its night is neither a date nor newest');
  if (!isOrm) {
    return rest.length === 0 ? { page: 'front', night } : refuse('the front page has no parts');
  }
  const found = Object.entries(PAGES).find(([, name]) => name === pageName);
  if (found === undefined) {
    return refuse(`there is no page ${pageName}, only ${Object.values(PAGES).join(', ')}`);
  }
  const task = found[0] as Task;
  const [runtime, viewName, ...more] = rest;
  if (runtime === undefined) {
    if (isWhole(task)) return { page: 'under load', night };
    return refuse('the page of a task is made of several answers, so name a runtime and a view');
  }
  if (runtime !== 'node' && runtime !== 'bun') return refuse('its runtime is neither node nor bun');
  const views = viewsOf(task);
  const view = views.find(({ name }) => name === viewName);
  if (view === undefined || more.length > 0) {
    return refuse(`this page has only the views ${views.map(({ name }) => name).join(', ')}`);
  }
  return { page: 'view', task, night, runtime, view };
}
