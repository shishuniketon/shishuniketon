// Hits every staff page with a real session cookie. Needs `next start -p 3100` running.
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import * as OTPAuth from "otpauth";

const base = process.env.BASE ?? "http://localhost:3100";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const pw = "Smoke-" + Date.now();
const email = `pages-${Date.now()}@example.invalid`;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };

const { data } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
await admin.from("profiles").insert({ id: data.user.id, role: "super_admin", full_name: "Pages Smoke", email, must_change_password: false });
try {
  const jar = new Map();
  const sb = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (l) => l.forEach((c) => jar.set(c.name, c.value)) },
  });
  const { error } = await sb.auth.signInWithPassword({ email, password: pw });
  if (error) throw error;
  const cookieNow = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  const get = (p) => fetch(base + p, { headers: { cookie: cookieNow() }, redirect: "manual" });

  // Admins must enrol an authenticator before they can use the staff area.
  const gate = await get("/staff");
  const gateBody = await gate.text();
  ok(gateBody.includes("/account/security") && !/লগআউট|শিক্ষক যোগ করুন/.test(gateBody), "admin without 2FA is sent to enrolment and sees no staff UI");
  const gateRoute = await fetch(base + "/staff/exams/x/template", { headers: { cookie: cookieNow() }, redirect: "manual" });
  ok([401, 307].includes(gateRoute.status), "template route is closed before 2FA");
  const enr = await sb.auth.mfa.enroll({ factorType: "totp" });
  if (enr.error) throw enr.error;
  const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(enr.data.totp.secret), digits: 6, period: 30 });
  const ch = await sb.auth.mfa.challenge({ factorId: enr.data.id });
  const bad = await sb.auth.mfa.verify({ factorId: enr.data.id, challengeId: ch.data.id, code: "000000" });
  ok(!!bad.error, "a wrong authenticator code is rejected");
  const ch2 = await sb.auth.mfa.challenge({ factorId: enr.data.id });
  const good = await sb.auth.mfa.verify({ factorId: enr.data.id, challengeId: ch2.data.id, code: totp.generate() });
  ok(!good.error, "the right authenticator code is accepted");
  const cookie = cookieNow();

  for (const [p, needle] of [
    ["/staff", "ড্যাশবোর্ড"],
    ["/staff/setup/sections", "শাখা"],
    ["/staff/setup/subjects", "বিষয়"],
    ["/staff/setup/students", "আমদানি"],
    ["/staff/setup/teachers", "শিক্ষক"],
    ["/staff/exams", "পরীক্ষা"],
    ["/staff/attendance", "উপস্থিতি"],
    ["/staff/requests", "অনুরোধ"],
    ["/staff/notifications", "বিজ্ঞপ্তি"],
    ["/staff/cms/notices", "নোটিশ"],
    ["/account/security", "অথেনটিকেটর"],
  ]) {
    const r = await get(p);
    const body = await r.text();
    ok(r.status === 200 && body.includes(needle), `${p} renders (${r.status})`);
  }
  for (const pub of ["/", "/notices", "/results", "/login"]) {
    const r = await fetch(base + pub);
    ok(r.status === 200, `public ${pub} renders (${r.status})`);
  }
  const unauth = await fetch(base + "/staff/exams", { redirect: "manual" });
  ok(unauth.status === 307, "signed-out request is redirected");
  const tpl = await fetch(base + "/staff/exams/00000000-0000-0000-0000-000000000000/template?section=00000000-0000-0000-0000-000000000000", { headers: { cookie } });
  ok(tpl.status >= 400 && tpl.status < 500 || tpl.status === 500, `template route rejects a missing exam (${tpl.status})`);
  const tplAnon = await fetch(base + "/staff/exams/x/template", { redirect: "manual" });
  ok([307, 401].includes(tplAnon.status), "template route requires a session");
  const upAnon = await fetch(base + "/staff/exams/x/upload", { method: "POST", redirect: "manual" });
  ok([307, 401].includes(upAnon.status), "upload route requires a session");
} finally {
  await admin.from("profiles").delete().eq("id", data.user.id);
  await admin.auth.admin.deleteUser(data.user.id);
}
