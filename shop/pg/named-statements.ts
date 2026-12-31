import type { Calls } from '../server.ts';
import { callsOf, poolOf } from './calls.ts';

const names = new Map<string, string>();

function nameOf(statement: string): string {
  const name = names.get(statement) ?? `shop-${names.size + 1}`;
  names.set(statement, name);
  return name;
}

/**
 * The same calls, but each statement has a name. So each connection sends its text only once, and PostgreSQL
 * parses it once, and may also keep its plan.
 */
export function namedCallsOf(databaseUrl: string): Calls {
  const pool = poolOf(databaseUrl);
  return callsOf({
    query: (text, values) =>
      pool.query({ name: nameOf(text), text, ...(values !== undefined && { values }) }),
  });
}
