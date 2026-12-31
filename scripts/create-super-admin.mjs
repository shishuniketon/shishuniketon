// Usage: node --env-file=.env.local scripts/create-super-admin.mjs <email> "<Full Name>"
// The temporary password is generated and printed once. The user must change it at first login.
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [email, fullName] = process.argv.slice(2);
if (!email || !fullName) {
  console.error('Usage: node --env-file=.env.local scripts/create-super-admin.mjs <email> "<Full Name>"');
  process.exit(1);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const password = randomBytes(9).toString("base64url");
const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (error) throw error;

const { error: pe } = await db.from("profiles").insert({
  id: data.user.id,
  role: "super_admin",
  full_name: fullName,
  email,
  must_change_password: true,
});
if (pe) {
  await db.auth.admin.deleteUser(data.user.id); // do not leave an auth user without a profile
  throw pe;
}
console.log(`Created super admin ${email}\nTemporary password (shown once): ${password}`);
