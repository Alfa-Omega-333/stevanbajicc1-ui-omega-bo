function hostOf(value: string): string | null {
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`);
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/**
 * Decides whether a website may show this bot. An empty list means "any site".
 * This keeps the bot off other people's websites in a normal browser; it is
 * not a login and does not stop someone calling the API directly, which is
 * what the rate limit and the monthly allowance are for.
 */
export function isOriginAllowed(allowed: string[], origin: string | null, selfOrigin?: string): boolean {
  if (allowed.length === 0) return true;
  if (!origin || !/^https?:\/\//i.test(origin)) return false;
  const host = hostOf(origin);
  if (!host) return false;
  if (selfOrigin && hostOf(selfOrigin) === host) return true;

  return allowed.some((entry) => {
    const trimmed = entry.trim().toLowerCase();
    if (trimmed.startsWith('*.')) {
      const base = hostOf(trimmed.slice(2));
      return base !== null && (host === base || host.endsWith(`.${base}`));
    }
    return hostOf(trimmed) === host;
  });
}
