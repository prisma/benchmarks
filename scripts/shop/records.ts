import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../builds.ts';

/** How many records of each model. */
export type RecordCounts = Readonly<Record<string, number>>;

/** A statement with the rows that answer it, as the whole messages of PostgreSQL's protocol. */
export interface AnsweredStatement {
  readonly sql: string;
  readonly rowDescription?: Buffer;
  readonly rowMessages: readonly Buffer[];
}

interface Model {
  /** The type of each field. For a relation, that is a model. */
  readonly fieldTypes: ReadonlyMap<string, string>;
  readonly key: readonly string[];
}

const SCHEMA = readFileSync(join(root, 'shop/prisma7/schema.prisma'), 'utf8');
const MODELS: ReadonlyMap<string, Model> = new Map(
  [...SCHEMA.matchAll(/^model (\w+) \{\n(.*?)^\}/gms)].map(([, name = '', body = '']) => {
    const fields = [...body.matchAll(/^ {2}(\w+) +(\w+)/gm)];
    const key = /@@id\(\[(.*?)\]/.exec(body)?.[1]?.split(', ') ?? [
      /^ {2}(\w+) .*@id/m.exec(body)?.[1] ?? '',
    ];
    const fieldTypes = new Map(fields.map(([, field = '', type = '']) => [field, type]));
    return [name, { fieldTypes, key }];
  }),
);

export const MODEL_NAMES: readonly string[] = [...MODELS.keys()];

const isField = (name: string) =>
  [...MODELS.values()].some(({ fieldTypes }) => fieldTypes.has(name));

/**
 * The model of the objects in each answer. The category and my orders are missing, because their answers are an
 * object with a list and a total (see `MODEL_OF_LIST`).
 */
const MODEL_IN_ANSWER: Readonly<Record<string, string>> = {
  'product page': 'Product',
  'add to cart': 'CartItem',
  checkout: 'Order',
  'customers with their latest orders': 'Customer',
  'customers with what they spent': 'Customer',
  'next order to pack': 'Order',
  'all orders': 'Order',
  'order by tracking number': 'Order',
  'check out with a payment': 'Order',
  'import a customer': 'Customer',
  'read 1 customer': 'Customer',
  'read 50 customers': 'Customer',
  'read 5,000 customers': 'Customer',
  'read 50 customers with their latest 3 orders': 'Customer',
  'add up the orders of 50 customers': 'Customer',
  'read the latest order of each of 50 customers': 'Order',
  'take the next open order': 'Order',
  'create 1 product': 'Product',
  'update 1 product': 'Product',
  'upsert 1 product': 'Product',
  'delete 1 product': 'Product',
};
/**
 * The model of a list, by its name, where no record around it tells the model: in the answers with a list and a
 * total, and in the row that `pg` loads for the category page.
 */
const MODEL_OF_LIST: Readonly<Record<string, string>> = { products: 'Product', orders: 'Order' };

/** Their answers are counts and sums. */
const WITHOUT_RECORDS: readonly string[] = [
  'add new products',
  'load a price list',
  'sales by day',
  'create 100 products',
];

const JSON_TYPES = [114, 3802];
/** `bool`, `int8`, `int2`, `int4`, `float4`, `float8` and `numeric`: what a count, a sum or a comparison can be. */
const COMPUTED_TYPES = [16, 20, 21, 23, 700, 701, 1700];

/** Whether the rows of a statement are groups. A `group by` in a subquery says nothing about them. */
function isGrouped(sql: string): boolean {
  let outer = sql;
  for (let before = ''; before !== outer; ) {
    before = outer;
    outer = outer.replace(/\([^()]*\)/g, '');
  }
  return /\bgroup\s+by\b/i.test(outer);
}

const unexplainedError = (what: string) =>
  new Error(`${what}. The rules by which records are counted are in scripts/shop/records.ts.`);

class Counter {
  readonly counts: Record<string, number> = {};

  add(model: string): void {
    this.counts[model] = (this.counts[model] ?? 0) + 1;
  }

  /**
   * Counts the records in a JSON value, also those within them. The value should be a record of the model, a list of
   * such records, or null.
   */
  addJson(value: unknown, modelName: string | undefined, where: string, isInList = false): void {
    const model = MODELS.get(modelName ?? '');
    if (modelName === undefined || model === undefined) {
      throw unexplainedError(
        `"${where}" holds JSON, and nobody knows of which model, because it is not the name of a relation`,
      );
    }
    if (value === null) return;
    if (Array.isArray(value)) {
      for (const each of value) this.addJson(each, modelName, where, true);
      return;
    }
    const fields = typeof value === 'object' ? Object.entries(value) : [];
    // Such as the count and the sum of a customer's orders, in place of the orders.
    if (!isInList && fields.length > 0 && !fields.some(([name]) => isField(name))) return;
    const known = fields.filter(([name]) => model.fieldTypes.has(name));
    if (known.length === 0 || known.length < fields.length) {
      throw unexplainedError(
        `"${where}" should hold a ${modelName}, and holds ${JSON.stringify(value).slice(0, 200)}`,
      );
    }
    this.add(modelName);
    for (const [name, each] of known) {
      const type = model.fieldTypes.get(name) ?? '';
      if (MODELS.has(type)) this.addJson(each, type, `${where}.${name}`);
    }
  }
}

interface Column {
  readonly name: string;
  /** The id of the table that it comes from, or 0. */
  readonly tableId: number;
  readonly typeId: number;
  readonly isBinary: boolean;
}

/** The type and the length of a message come before its body. */
const HEADER_BYTES = 5;

function columnsIn(description: Buffer): Column[] {
  let at = HEADER_BYTES + 2;
  return Array.from({ length: description.readInt16BE(HEADER_BYTES) }, () => {
    const end = description.indexOf(0, at);
    const name = description.toString('utf8', at, end);
    at = end + 19;
    return {
      name,
      tableId: description.readUInt32BE(end + 1),
      typeId: description.readUInt32BE(end + 7),
      isBinary: description.readInt16BE(end + 17) === 1,
    };
  });
}

function valuesIn(row: Buffer): (Buffer | null)[] {
  let at = HEADER_BYTES + 2;
  return Array.from({ length: row.readInt16BE(HEADER_BYTES) }, () => {
    const length = row.readInt32BE(at);
    const start = at + 4;
    at = start + Math.max(0, length);
    return length < 0 ? null : row.subarray(start, at);
  });
}

/**
 * The records that PostgreSQL returned, also those that it packed as JSON into the row of another one. Throws if
 * something in the rows can't be explained. `tables` has the name of each table, which is that of its model.
 *
 * PostgreSQL says of each column from which table it comes. So the columns of one table in a row are a record.
 */
export function recordsInRows(
  { sql, rowDescription, rowMessages }: AnsweredStatement,
  tables: ReadonlyMap<number, string>,
): RecordCounts {
  const counter = new Counter();
  if (rowMessages.length === 0) return counter.counts;
  if (rowDescription === undefined)
    throw unexplainedError('PostgreSQL sent rows without saying which columns they have');
  const columns = columnsIn(rowDescription).map((column) => ({
    ...column,
    isJson: column.tableId === 0 && JSON_TYPES.includes(column.typeId),
  }));
  const computed = columns.filter(({ tableId, isJson }) => tableId === 0 && !isJson);
  // Such as the sales of a day, whose name is a text.
  if (computed.length === columns.length && isGrouped(sql)) return counter.counts;
  for (const { name, typeId } of computed) {
    // It may be the column of a record that PostgreSQL can't trace back to its table.
    if (isField(name) || !COMPUTED_TYPES.includes(typeId)) {
      throw unexplainedError(
        `The column "${name}" comes from no table, and may still be part of a record`,
      );
    }
  }
  const models = [
    ...Map.groupBy(
      columns.filter(({ tableId }) => tableId !== 0),
      ({ tableId }) => tables.get(tableId) ?? `table ${tableId}`,
    ),
  ].flatMap(([model, own]) => {
    const names = new Set(own.map(({ name }) => name));
    const key = MODELS.get(model)?.key;
    if (key === undefined) throw unexplainedError(`"${model}" is no model of the shop`);
    if (names.size < own.length) {
      throw unexplainedError(`A row has the same column of "${model}" twice, maybe of two records`);
    }
    if (key.every((name) => names.has(name))) return [model];
    if (isGrouped(sql)) return [];
    if (computed.length > 0) {
      throw unexplainedError(
        `A row has columns of "${model}" without its key, and also a computed one, so it may be a record or a group`,
      );
    }
    return [model];
  });
  const json = columns.flatMap((column, i) => (column.isJson ? [{ ...column, i }] : []));
  if (json.length > 0 && models.length > 1) {
    throw unexplainedError(
      'A row has columns of several tables and also JSON, so nobody knows to which table the JSON belongs',
    );
  }
  const parent = MODELS.get(models[0] ?? '');
  for (const row of rowMessages) {
    const values = valuesIn(row);
    for (const model of models) {
      // As after a `left join` that found nothing.
      const isEmpty = columns.every(
        ({ tableId }, i) => tables.get(tableId) !== model || values[i] === null,
      );
      if (isEmpty)
        throw unexplainedError(
          `One of the rows has only nulls in the columns of "${model}", as after a left join that found nothing`,
        );
      counter.add(model);
    }
    for (const { name, i, isBinary } of json) {
      if (isBinary)
        throw unexplainedError(`The JSON in "${name}" is in PostgreSQL's binary format`);
      const value = values[i];
      const model = parent ? parent.fieldTypes.get(name) : MODEL_OF_LIST[name];
      counter.addJson(value ? JSON.parse(value.toString('utf8')) : null, model, name);
    }
  }
  return counter.counts;
}

export function recordsInAnswer(requestName: string, body: unknown): RecordCounts {
  const counter = new Counter();
  if (WITHOUT_RECORDS.includes(requestName)) return counter.counts;
  const model = MODEL_IN_ANSWER[requestName];
  if (model !== undefined) {
    counter.addJson(body, model, 'the answer');
    return counter.counts;
  }
  const { total: _, ...lists } = Object(body) as Record<string, unknown>;
  for (const [name, list] of Object.entries(lists)) {
    counter.addJson(list, MODEL_OF_LIST[name], name);
  }
  return counter.counts;
}
