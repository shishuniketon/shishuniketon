import { cache } from "react";
import { supabasePublic } from "@/lib/supabase/public";
import type { HomeSettings } from "./home";

/** Site-wide settings (logo, hero text). Read once per request. Falls back to {} if unavailable. */
export const getSiteSettings = cache(async (): Promise<HomeSettings & { logo?: string }> => {
  try {
    const { data, error } = await supabasePublic().from("site_settings").select("value").eq("key", "home").maybeSingle();
    return error || !data ? {} : (data.value as HomeSettings & { logo?: string });
  } catch {
    return {};
  }
});
