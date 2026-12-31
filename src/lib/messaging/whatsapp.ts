/** Normalise a Bangladesh mobile number to international form without "+": 8801XXXXXXXXX. */
export function normalizeBdPhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const digits = input
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))
    .replace(/[^\d]/g, "");
  let n = digits;
  if (n.startsWith("00880")) n = n.slice(2);
  if (n.startsWith("880")) n = n.slice(3);
  if (n.startsWith("0")) n = n.slice(1);
  return /^1[3-9]\d{8}$/.test(n) ? `880${n}` : null;
}

/** Replace {variable} placeholders. Unknown variables are left visible so mistakes are noticed. */
export function renderTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

export const MAX_WA_TEXT = 1500;

export function whatsappLink(phone: string | null | undefined, message: string): string | null {
  const p = normalizeBdPhone(phone);
  if (!p) return null;
  return `https://wa.me/${p}?text=${encodeURIComponent(message.slice(0, MAX_WA_TEXT))}`;
}
