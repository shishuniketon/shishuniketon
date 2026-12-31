import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const MIGRATIONS = path.resolve(__dirname, "../../supabase/migrations");

/** An in-process Postgres with a stub of Supabase's auth schema and every migration applied. */
export async function bootDb() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
    create role authenticated nologin; create role anon nologin;
    grant usage on schema public, auth to authenticated, anon;`);
  for (const f of fs.readdirSync(MIGRATIONS).filter((x) => x.endsWith(".sql")).sort()) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), "utf8"));
  }
  await db.exec(`grant select, insert, update, delete on all tables in schema public to authenticated;
    grant select on all tables in schema public to anon;
    grant execute on all functions in schema public to authenticated, anon;
    grant select on auth.users to authenticated;`);
  return db;
}

export type TestDb = Awaited<ReturnType<typeof bootDb>>;

/** Runs a query as a signed-in user (RLS applies), or as anon when userId is null. */
export async function as<T = Record<string, unknown>>(db: TestDb, userId: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`set role ${userId ? "authenticated" : "anon"}; select set_config('request.jwt.claim.sub', '${userId ?? ""}', false);`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
