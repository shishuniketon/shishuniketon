/** Static institution facts from the PRD. Replace with site_settings once the CMS exists. */
export const SCHOOL = {
  name: "তারাগঞ্জ শিশু নিকেতন",
  nameEn: "Taragonj Shishu Niketon",
  eiin: "131028",
  address: "তারাগঞ্জ, রংপুর",
  phones: ["01925491403", "01309131028"],
  email: "shishuniketontaragonj@gmail.com",
};

export function siteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}
