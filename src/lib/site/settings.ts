import { cacheLife } from "next/cache";
import { supabasePublic } from "@/lib/supabase/public";
import type { HomeSettings } from "./home";

export const DEFAULT_LOGO = "/logo.svg";

/** Site-wide settings (logo, hero text). Short cache so every page reuses it. Falls back to the bundled crest. */
export const getSiteSettings = async (): Promise<HomeSettings & { logo?: string }> => {
  "use cache";
  cacheLife("minutes");
  try {
    const { data, error } = await supabasePublic().from("site_settings").select("value").eq("key", "home").maybeSingle();
    if (error || !data) return { logo: DEFAULT_LOGO };
    return { logo: DEFAULT_LOGO, ...(data.value as HomeSettings & { logo?: string }) };
  } catch {
    return { logo: DEFAULT_LOGO };
  }
};
