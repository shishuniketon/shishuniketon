// Throwaway end-to-end check of auth + RLS. Creates and removes its own users.
import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = () => createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const pw = "Smoke-Test-" + Date.now();
const made = [];
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };

async function mk(role, tag) {
  const email = `smoke-${tag}-${Date.now()}@example.invalid`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (error) throw error;
  made.push(data.user.id);
  const { error: pe } = await admin.from("profiles").insert({ id: data.user.id, role, full_name: `Smoke ${tag}`, email, must_change_password: false });
  if (pe) throw pe;
  const c = anon();
  const { error: se } = await c.auth.signInWithPassword({ email, password: pw });
  if (se) throw se;
  return c;
}

try {
  const sa = await mk("super_admin", "sa");
  const t = await mk("teacher", "t");

  const own = await t.from("profiles").select("id, role");
  ok(own.data?.length === 1 && own.data[0].role === "teacher", "teacher sees only own profile");

  const all = await sa.from("profiles").select("id");
  ok((all.data?.length ?? 0) >= 2, "super admin sees all profiles");

  const cls = await t.from("classes").select("id");
  ok((cls.data?.length ?? 0) === 12, "signed-in staff can read classes");

  const w = await t.from("classes").insert({ name: "Hack" }).select();
  ok(!!w.error || (w.data?.length ?? 0) === 0, "teacher cannot create a class");

  const esc = await t.from("profiles").update({ role: "super_admin" }).eq("role", "teacher").select();
  ok((esc.data?.length ?? 0) === 0, "teacher cannot promote themselves");

  const mkCls = await sa.from("classes").insert({ name: "Smoke Class", display_order: 999 }).select();
  ok(mkCls.data?.length === 1, "super admin can create a class");
  if (mkCls.data?.[0]) await admin.from("classes").delete().eq("id", mkCls.data[0].id);

  const aud = await sa.from("audit_logs").select("id").limit(1);
  ok(!aud.error, "super admin can read audit logs");
  const audT = await t.from("audit_logs").select("id").limit(1);
  ok((audT.data?.length ?? 0) === 0, "teacher cannot read audit logs");

  const anonRead = await anon().from("profiles").select("id");
  ok((anonRead.data?.length ?? 0) === 0, "anonymous cannot read profiles");
} finally {
  for (const id of made) {
    await admin.from("profiles").delete().eq("id", id);
    await admin.auth.admin.deleteUser(id);
  }
  console.log("cleaned up", made.length, "test users");
}
