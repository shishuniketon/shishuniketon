import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";

/** Anonymous client for the public site. Row-level security limits it to published content. */
export function supabasePublic() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface PublicNotice {
  id: string;
  title: string;
  body: string;
  category: string;
  is_ticker: boolean;
  file_path: string | null;
  published_at: string | null;
}

export interface PublicEvent {
  id: string;
  title: string;
  description: string | null;
  starts_on: string;
  ends_on: string | null;
}

/** Returns [] when the table does not exist yet or the request fails, so the public site never breaks. */
export async function publishedNotices(limit = 50): Promise<PublicNotice[]> {
  try {
    const { data, error } = await supabasePublic()
      .from("notices")
      .select("id, title, body, category, is_ticker, file_path, published_at")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(limit);
    return error ? [] : ((data ?? []) as PublicNotice[]);
  } catch {
    return [];
  }
}

/** Upcoming or recent published events. Never throws when events table is missing. */
export async function publishedEvents(limit = 12): Promise<PublicEvent[]> {
  await connection();
  try {
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabasePublic()
      .from("events")
      .select("id, title, description, starts_on, ends_on")
      .eq("status", "published")
      .gte("starts_on", today)
      .order("starts_on")
      .limit(limit);
    return error ? [] : ((data ?? []) as PublicEvent[]);
  } catch {
    return [];
  }
}
