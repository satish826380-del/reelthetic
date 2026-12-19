/**
 * The app's database: Postgres on Supabase, schema `reelthetic`. Connects with DATABASE_URL (the
 * project's transaction pooler). The tables are created in Supabase by the `reelthetic_init` migration;
 * the old SQLite migrations in ./migrations are kept only as history.
 *
 * Queries keep SQLite-style `?` placeholders; they become $1, $2… here. Inside `tx`, the helpers use
 * the transaction's connection automatically.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { join } from 'node:path';
import postgres from 'postgres';

/** Local scratch space (temporary files while preparing media). Nothing lasting is kept here. */
export const DATA_DIR = process.env.DATA_DIR || join(process.cwd(), '.data');

type Sql = postgres.Sql;
type Param = string | number | bigint | boolean | null | Uint8Array;

const g = globalThis as unknown as { __reelSql?: Sql };
const inTx = new AsyncLocalStorage<postgres.TransactionSql>();

export function sql(): Sql {
  if (g.__reelSql) return g.__reelSql;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set: add the Supabase transaction pooler connection string to .env.local.');
  // The transaction pooler can't keep prepared statements between requests.
  g.__reelSql = postgres(url, {
    prepare: false,
    max: Number(process.env.DATABASE_POOL || 5),
    idle_timeout: 20,
    connection: { search_path: 'reelthetic' },
    onnotice: () => {},
  });
  return g.__reelSql;
}

function run(text: string, params: Param[]) {
  let n = 0;
  const q = text.replace(/\?/g, () => `$${++n}`);
  const conn = inTx.getStore() ?? sql();
  return conn.unsafe(q, params.map((p) => (typeof p === 'bigint' ? Number(p) : p)) as never[]);
}

export const one = async <T>(text: string, ...params: Param[]) => (await run(text, params))[0] as T | undefined;
export const all = async <T>(text: string, ...params: Param[]) => [...(await run(text, params))] as T[];
/** Runs a statement; `changes` is how many rows it touched. */
export const exec = async (text: string, ...params: Param[]) => ({ changes: (await run(text, params)).count });

/** Runs `fn` in one transaction. Read rows you then change with `FOR UPDATE`. */
export async function tx<T>(fn: () => Promise<T>): Promise<T> {
  if (inTx.getStore()) return fn();
  return (await sql().begin((t) => inTx.run(t, fn))) as T;
}

export const now = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();
export const json = <T>(text: string | null | undefined, fallback: T): T => {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
};
