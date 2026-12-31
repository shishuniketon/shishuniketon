import { describe, expect, it } from "vitest";
import { normalizeBdPhone, renderTemplate, whatsappLink } from "./whatsapp";

describe("normalizeBdPhone", () => {
  it.each([
    ["01925491403", "8801925491403"],
    ["+880 1925-491403", "8801925491403"],
    ["8801925491403", "8801925491403"],
    ["০১৯২৫৪৯১৪০৩", "8801925491403"],
    ["01309131028", "8801309131028"],
  ])("%s", (i, o) => expect(normalizeBdPhone(i)).toBe(o));

  it.each(["", "12345", "02925491403", null, undefined])("rejects %s", (i) =>
    expect(normalizeBdPhone(i as string)).toBeNull(),
  );
});

describe("renderTemplate", () => {
  it("fills known variables and keeps unknown ones", () => {
    expect(renderTemplate("{student_name} Roll {roll} {x}", { student_name: "রাফি", roll: 5 })).toBe("রাফি Roll 5 {x}");
  });
});

describe("whatsappLink", () => {
  it("encodes Bangla as UTF-8", () => {
    const l = whatsappLink("01925491403", "ফলাফল প্রকাশিত")!;
    expect(l.startsWith("https://wa.me/8801925491403?text=")).toBe(true);
    expect(decodeURIComponent(l.split("text=")[1])).toBe("ফলাফল প্রকাশিত");
  });
  it("returns null for an invalid number", () => expect(whatsappLink("abc", "hi")).toBeNull());
});
