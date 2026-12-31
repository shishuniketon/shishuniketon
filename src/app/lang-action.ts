"use server";

import { cookies } from "next/headers";

export async function setLang(form: FormData) {
  const v = form.get("lang") === "en" ? "en" : "bn";
  (await cookies()).set("lang", v, { maxAge: 60 * 60 * 24 * 365, sameSite: "lax", path: "/" });
}
