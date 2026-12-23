export type ShortLink = { origin: string; slug: string };

// A short link is an exact URL on a configured origin. Reject aliases with
// credentials, query strings, dot segments and extra path components, even if
// a URL parser would silently normalize them. Never fetch the visitor route.
export function shortLink(address: string | null, configured: string): ShortLink | null {
  if (!address || !configured || !address.startsWith(configured + "/")) return null;
  const slug = address.slice(configured.length + 1);
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(slug)) return null;
  try {
    const url = new URL(configured);
    if (url.origin !== configured || (url.protocol !== "https:" &&
        !(url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))) return null;
    return { origin: configured, slug };
  } catch {
    return null;
  }
}

export function manageURL({ origin, slug }: ShortLink, lang: string, mode?: string) {
  const query = new URLSearchParams({ q: slug, edit: slug, lang });
  if (mode && ["dark", "light", "system"].includes(mode)) query.set("theme", mode);
  return origin + "/?" + query;
}
