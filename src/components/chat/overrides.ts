import type { UiLanguage } from './strings';

/** What the page that hosts the widget may set for its own visitors: display text only, never rules or answers. */
export type HostOverrides = { language?: UiLanguage; greeting?: string; suggestions?: string[] };

type Query = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);
const clean = (value: string, max: number): string => value.replace(/\s+/g, ' ').trim().slice(0, max);

/** Reads the host page's language, greeting and suggested questions from the embed address. */
export function readOverrides(query: Query): HostOverrides {
  const out: HostOverrides = {};
  const lang = (first(query.lang) ?? '').toLowerCase();
  if (lang.startsWith('en')) out.language = 'en';
  else if (lang.startsWith('sr-cyrl')) out.language = 'sr-Cyrl';
  else if (lang.startsWith('sr')) out.language = 'sr';

  const greeting = clean(first(query.greeting) ?? '', 300);
  if (greeting) out.greeting = greeting;

  const raw = query.s === undefined ? [] : Array.isArray(query.s) ? query.s : [query.s];
  const suggestions = [...new Set(raw.map((s) => clean(s, 60)).filter(Boolean))].slice(0, 4);
  if (suggestions.length) out.suggestions = suggestions;
  return out;
}
