import { connection } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabasePublic, type PublicNotice } from "@/lib/supabase/public";

export interface HomeSettings {
  logo?: string;
  facebook?: string;
  instagram?: string;
  youtube?: string;
  mapEmbed?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImage?: string;
  welcome?: string;
  headName?: string;
  headTitle?: string;
  headMessage?: string;
  headPhoto?: string;
  statStudents?: string;
  statFaculty?: string;
  statPass?: string;
  showStats?: boolean;
  showFaculty?: boolean;
  showGallery?: boolean;
  showEvents?: boolean;
}

export interface HomeData {
  settings: HomeSettings;
  notices: PublicNotice[];
  events: { id: string; title: string; description: string | null; starts_on: string }[];
  gallery: { id: string; caption: string | null; album: string | null; file_path: string }[];
  faculty: { id: string; name: string; designation: string | null; qualification: string | null; photo: string | null }[];
  admission: { name: string; closes_on: string; fee: number } | null;
  stats: { students: number; teachers: number; classes: number; passRate: number | null; passRateLabel: string | null };
}

/** Runs a query and returns the fallback on any failure, so one missing table never takes the home page down. */
async function safe<T>(run: () => PromiseLike<{ data: unknown; error: unknown }>, fallback: T): Promise<T> {
  try {
    const r = await run();
    return r.error || r.data == null ? fallback : (r.data as T);
  } catch {
    return fallback;
  }
}

export async function getHomeData(): Promise<HomeData> {
  await connection(); // depends on the current date and live counts, so render per request
  const pub = supabasePublic();
  const admin = supabaseAdmin();
  const today = new Date().toISOString().slice(0, 10);

  const [settingRow, notices, events, gallery, teachers, admission, students, classes, latest] = await Promise.all([
    safe(() => pub.from("site_settings").select("value").eq("key", "home").maybeSingle(), null as { value: HomeSettings } | null),
    safe(() => pub.from("notices").select("id, title, body, category, is_ticker, file_path, published_at").eq("status", "published").order("published_at", { ascending: false }).limit(6), [] as PublicNotice[]),
    safe(() => pub.from("events").select("id, title, description, starts_on").eq("status", "published").gte("starts_on", today).order("starts_on").limit(4), [] as HomeData["events"]),
    safe(() => pub.from("gallery_items").select("id, caption, album, file_path").eq("status", "published").order("position").limit(8), [] as HomeData["gallery"]),
    safe(
      () => admin.from("teachers").select("id, designation, qualification, profiles ( full_name, photo_path )").eq("is_active", true).limit(24),
      [] as { id: string; designation: string | null; qualification: string | null; profiles: { full_name: string; photo_path: string | null } }[],
    ),
    safe(() => pub.from("admission_cycles").select("name, closes_on, fee").eq("is_active", true).lte("opens_on", today).gte("closes_on", today).order("closes_on").limit(1), [] as { name: string; closes_on: string; fee: number }[]),
    admin.from("students").select("id", { count: "exact", head: true }).eq("is_active", true),
    admin.from("classes").select("id", { count: "exact", head: true }).eq("is_active", true),
    safe(() => admin.from("exams").select("id, name, name_bn").eq("status", "published").order("updated_at", { ascending: false }).limit(1), [] as { id: string; name: string; name_bn: string | null }[]),
  ]);

  let passRate: number | null = null;
  let passRateLabel: string | null = null;
  if (latest[0]) {
    const base = () => admin.from("results").select("id", { count: "exact", head: true }).eq("exam_id", latest[0].id).eq("is_published", true);
    const [all, pass] = await Promise.all([base().in("status", ["pass", "fail"]), base().eq("status", "pass")]);
    if ((all.count ?? 0) > 0) {
      passRate = Math.round(((pass.count ?? 0) / (all.count ?? 1)) * 1000) / 10;
      passRateLabel = latest[0].name_bn || latest[0].name;
    }
  }

  return {
    settings: settingRow?.value ?? {},
    notices,
    events,
    gallery,
    faculty: teachers.map((t) => ({
      id: t.id,
      name: t.profiles?.full_name ?? "",
      designation: t.designation,
      qualification: t.qualification,
      photo: t.profiles?.photo_path ?? null,
    })).filter((t) => t.name),
    admission: admission[0] ?? null,
    stats: { students: students.count ?? 0, teachers: teachers.length, classes: classes.count ?? 0, passRate, passRateLabel },
  };
}
