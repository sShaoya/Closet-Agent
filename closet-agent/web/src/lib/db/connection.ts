// Opening the database. Postgres everywhere:
// - cloud (CLOSET_CLOUD=1): Supabase at DATABASE_URL (through its transaction pooler, so no prepared statements)
// - local dev, tests, e2e, verify: PGlite (Postgres in WebAssembly) in DATA_DIR/pglite, schema from pipeline/schema.sql
// Nothing outside lib/db/ runs SQL.
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import { isCloud } from "@/lib/cloudConfig";
import { PGLITE_DIR } from "@/lib/paths";

export type Queryable = { query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> };
type Driver = Queryable & {
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
};

const SCHEMA_FILE = path.join(process.cwd(), "..", "pipeline", "schema.sql");

function postgresDriver(url: string): Driver {
  const sql = postgres(url, { prepare: false });
  const wrap = (s: postgres.Sql | postgres.TransactionSql): Queryable => ({
    query: async <T>(text: string, params: unknown[] = []) =>
      (await s.unsafe(text, params as postgres.ParameterOrJSON<never>[])) as unknown as T[],
  });
  return {
    ...wrap(sql),
    transaction: async <T>(fn: (tx: Queryable) => Promise<T>) => (await sql.begin((tx) => fn(wrap(tx)))) as T,
    close: () => sql.end(),
  };
}

function pgliteDriver(dir: string): Driver {
  const db = new PGlite(dir);
  const ready = db.waitReady.then(() => db.exec(fs.readFileSync(SCHEMA_FILE, "utf8")));
  const wrap = (q: Pick<PGlite, "query">): Queryable => ({
    query: async <T>(text: string, params: unknown[] = []) => (await q.query<T>(text, params)).rows,
  });
  return {
    query: async (text, params) => (await ready, wrap(db).query(text, params)),
    transaction: async (fn) => (await ready, db.transaction((tx) => fn(wrap(tx)))),
    close: async () => {
      await ready.catch(() => {});
      await db.close();
    },
  };
}

// One driver per database, kept on globalThis: a second PGlite on the same folder would corrupt it, and Next's dev
// server and vi.resetModules() load this module more than once.
const drivers: Map<string, Driver> = ((globalThis as { closetDrivers?: Map<string, Driver> }).closetDrivers ??= new Map());

function driver(): Driver {
  const url = isCloud() ? process.env.DATABASE_URL : undefined; // local runs never reach the cloud database
  const key = url ?? PGLITE_DIR;
  let d = drivers.get(key);
  if (!d) {
    d = url ? postgresDriver(url) : pgliteDriver(PGLITE_DIR);
    drivers.set(key, d);
  }
  return d;
}

/** Run one parameterized statement ($1, $2, …); returns its rows. */
export function query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
  return driver().query<T>(sql, params);
}

/** Run `fn` in a transaction: committed if it resolves, rolled back if it throws. */
export function transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
  return driver().transaction(fn);
}

/** Close every open database (tests, scripts). */
export async function closeDb(): Promise<void> {
  const all = [...drivers.values()];
  drivers.clear();
  await Promise.all(all.map((d) => d.close()));
}
