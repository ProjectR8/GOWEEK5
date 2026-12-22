/** An organizer's own cover always wins. Don't write a fallback URL back to Firebase. */
export function eventCover(item: { title: string; coverUrl?: string }) {
  if (item.coverUrl) return item.coverUrl;
  return /(?:^|[^а-яё])(?:каток|катке|катка|коньки|коньках|коньками|ледовый каток)(?![а-яё])/iu.test(item.title)
    ? import.meta.env.BASE_URL + 'orbit-ice.webp'
    : undefined;
}
