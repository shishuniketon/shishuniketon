/** Students and guardians sign in with an ID or mobile number, mapped to a synthetic email. */
export function loginEmail(identifier: string): string {
  const v = identifier.trim().toLowerCase();
  if (v.includes("@")) return v;
  const digits = v.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  return `${digits.replace(/[^a-z0-9]/g, "")}@login.school.local`;
}
