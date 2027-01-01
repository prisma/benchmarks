import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../builds.ts';

/** How many records of each model. */
export type Records = Readonly<Record<string, number>>;

/** The rows that answer a statement, as the whole messages of PostgreSQL's protocol. */
export interface Rows {
  readonly description?: Buffer;
  readonly rows: readonly Buffer[];
}

interface Model {
  /** The type of each field. For a relation, that is a model. */
  readonly types: ReadonlyMap<string, string>;
  readonly key: readonly string[];
}

const SCHEMA = readFileSync(join(root, 'shop/prisma7/schema.prisma'), 'utf8');
const MODELS: ReadonlyMap<string, Model> = new Map(
  [...SCHEMA.matchAll(/^model (\w+) \{\n(.*?)^\}/gms)].map(([, name = '', body = '']) => {
    const fields = [...body.matchAll(/^ {2}(\w+) +(\w+)/gm)];
    const key = /@@id\(\[(.*?)\]/.exec(body)?.[1]?.split(', ') ?? [
      /^ {2}(\w+) .*@id/m.exec(body)?.[1] ?? '',
    ];
    const types = new Map(fields.map(([, field = '', type = '']) => [field, type]));
    return [name, { types, key }];
  }),
);

const isField = (name: string) => [...MODELS.values()].some(({ types }) => types.has(name));

/** The model of each object in the answer to a request. Two answers are an object of a list and its total. */
const MODEL_IN_ANSWER: Readonly<Record<string, string>> = {
  'product page': 'Product',
  'add to cart': 'CartItem',
  checkout: 'Order',
  'customers with their latest orders': 'Customer',
  'customers with what they spent': 'Customer',
  'next order to pack': 'Order',
  'all orders': 'Order',
  'order by tracking number': 'Order',
};
/** The model of a list that has no record around it, in an answer and in the category page of `pg`. */
const MODEL_OF_LIST: Readonly<Record<string, string>> = { products: 'Product', orders: 'Order' };

const JSON_TYPES = [114, 3802];
/** `bool`, `int8`, `int2`, `int4`, `float4`, `float8` and `numeric`: what a count, a sum or a comparison can be. */
const COMPUTED_TYPES = [16, 20, 21, 23, 700, 701, 1700];

const unexplained = (what: string) =>
  new Error(`${what}. So its records are not counted. The rules are in scripts/shop/records.ts.`);

class Counter {
  readonly counts: Record<string, number> = {};

  add(model: string): void {
    this.counts[model] = (this.counts[model] ?? 0) + 1;
  }

  /** The records in a JSON value that should be one of a model, a list of them, or null. */
  addJson(value: unknown, modelName: string | undefined, where: string): void {
    const model = MODELS.get(modelName ?? '');
    if (modelName === undefined || model === undefined) {
      throw unexplained(
        `"${where}" holds JSON, and its name is no relation of the model around it`,
      );
    }
    if (value === null) return;
    if (Array.isArray(value)) {
      for (const each of value) this.addJson(each, modelName, where);
      return;
    }
    const fields = typeof value === 'object' ? Object.entries(value) : [];
    // Such as the count and the sum of a customer's orders, in place of the orders.
    if (fields.length > 0 && !fields.some(([name]) => isField(name))) return;
    const known = fields.filter(([name]) => model.types.has(name));
    if (known.length === 0 || known.length < fields.length) {
      throw unexplained(
        `"${where}" should hold a ${modelName}, and holds ${JSON.stringify(value)}`,
      );
    }
    this.add(modelName);
    for (const [name, each] of known) {
      const type = model.types.get(name) ?? '';
      if (MODELS.has(type)) this.addJson(each, type, `${where}.${name}`);
    }
  }
}

interface Column {
  readonly name: string;
  /** The id of the table that it comes from, or 0. */
  readonly table: number;
  readonly type: number;
  readonly isBinary: boolean;
}

/** The type and the length of a message come before its body. */
const HEADER = 5;

function columnsIn(description: Buffer): Column[] {
  let at = HEADER + 2;
  return Array.from({ length: description.readInt16BE(HEADER) }, () => {
    const end = description.indexOf(0, at);
    const name = description.toString('utf8', at, end);
    at = end + 19;
    return {
      name,
      table: description.readUInt32BE(end + 1),
      type: description.readUInt32BE(end + 7),
      isBinary: description.readInt16BE(end + 17) === 1,
    };
  });
}

function valuesIn(row: Buffer): (Buffer | null)[] {
  let at = HEADER + 2;
  return Array.from({ length: row.readInt16BE(HEADER) }, () => {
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
  { description, rows }: Rows,
  tables: ReadonlyMap<number, string>,
): Records {
  const counter = new Counter();
  if (rows.length === 0) return counter.counts;
  if (description === undefined) throw unexplained('PostgreSQL did not describe the rows');
  const columns = columnsIn(description).map((column) => ({
    ...column,
    isJson: column.table === 0 && JSON_TYPES.includes(column.type),
  }));
  const computed = columns.filter(({ table, isJson }) => table === 0 && !isJson);
  for (const { name, type } of computed) {
    // It may be the column of a record that PostgreSQL can't trace back to its table.
    if (isField(name) || !COMPUTED_TYPES.includes(type)) {
      throw unexplained(
        `The column "${name}" comes from no table, and may still be part of a record`,
      );
    }
  }
  const models = [
    ...Map.groupBy(
      columns.filter(({ table }) => table !== 0),
      ({ table }) => tables.get(table) ?? `table ${table}`,
    ),
  ].flatMap(([model, own]) => {
    const names = new Set(own.map(({ name }) => name));
    const key = MODELS.get(model)?.key;
    if (key === undefined) throw unexplained(`"${model}" is no model of the shop`);
    if (names.size < own.length) {
      throw unexplained(`A row has the same column of "${model}" twice, maybe of two records`);
    }
    // Without its key, and beside a count or a sum, it is what the rows were grouped by.
    return computed.length > 0 && !key.every((name) => names.has(name)) ? [] : [model];
  });
  const json = columns.flatMap((column, i) => (column.isJson ? [{ ...column, i }] : []));
  if (json.length > 0 && models.length > 1) {
    throw unexplained('A row has JSON beside the columns of several tables');
  }
  const parent = MODELS.get(models[0] ?? '');
  for (const row of rows) {
    const values = valuesIn(row);
    for (const model of models) {
      // As after a `left join` that found nothing.
      const isEmpty = columns.every(
        ({ table }, i) => tables.get(table) !== model || values[i] === null,
      );
      if (isEmpty) throw unexplained(`All columns of "${model}" are null in a row`);
      counter.add(model);
    }
    for (const { name, i, isBinary } of json) {
      if (isBinary) throw unexplained(`The JSON in "${name}" is in PostgreSQL's binary format`);
      const value = values[i];
      const model = parent ? parent.types.get(name) : MODEL_OF_LIST[name];
      counter.addJson(value ? JSON.parse(value.toString('utf8')) : null, model, name);
    }
  }
  return counter.counts;
}

/** The records in the answer of a server. */
export function recordsInAnswer(requestName: string, body: unknown): Records {
  const counter = new Counter();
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
