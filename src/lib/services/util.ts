import type { SupabaseClient } from "@supabase/supabase-js";

export type Db = SupabaseClient;

export class ServiceError extends Error {}

/** Unwraps a Supabase response or throws with the database message. */
export function must<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error) throw new ServiceError(r.error.message);
  return r.data as NonNullable<T>;
}

/** Reads every row of a query by paging past the 1000-row API default. */
export async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const rows = must(await build(from, from + size - 1)) ?? [];
    out.push(...rows);
    if (rows.length < size) return out;
  }
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
