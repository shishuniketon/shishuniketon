import { Reveal } from "@/components/motion";
import type { Dict } from "@/lib/i18n";
import type { HomeData } from "@/lib/site/home";

type Item = HomeData["gallery"][number];

function Photo({ item, className }: { item: Item; className: string }) {
  const caption = item.caption || item.album;
  return (
    <figure className={`group ${className}`}>
      <div className="h-[calc(100%-1.75rem)] min-h-32 overflow-hidden rounded-lg bg-line">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.file_path} alt={caption ?? ""} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
      </div>
      <figcaption className="h-7 truncate pt-1.5 text-sm text-muted">{caption}</figcaption>
    </figure>
  );
}

/**
 * Bento layout: two large photographs on the left, up to four compact ones on the right.
 * Renders nothing until there is at least one published photo, so no empty box is ever shown.
 */
export function CampusGallery({ items, dict }: { items: Item[]; dict: Dict }) {
  if (items.length === 0) return null;
  const featured = items.slice(0, 2);
  const rest = items.slice(2, 6);
  return (
    <section className="mx-auto max-w-7xl px-4 py-16">
      <h2 className="text-3xl font-bold">{dict.campusGallery}</h2>
      <Reveal className="mt-6">
        <div className={`grid gap-4 ${rest.length > 0 ? "lg:grid-cols-[1.25fr_1fr]" : ""}`}>
          <div className={`grid gap-4 ${featured.length > 1 ? "sm:grid-cols-2" : ""}`}>
            {featured.map((p) => (
              <Photo key={p.id} item={p} className="h-72 sm:h-96" />
            ))}
          </div>
          {rest.length > 0 && (
            <div className="grid grid-cols-2 gap-4">
              {rest.map((p) => (
                <Photo key={p.id} item={p} className="h-40 sm:h-[11.25rem]" />
              ))}
            </div>
          )}
        </div>
      </Reveal>
    </section>
  );
}
