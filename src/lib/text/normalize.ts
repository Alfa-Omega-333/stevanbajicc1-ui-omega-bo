// Text folding for search: Serbian is written in two scripts and visitors
// often type without diacritics, so everything is reduced to one plain form.

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'dj', е: 'e', ж: 'z', з: 'z',
  и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', ћ: 'c', у: 'u', ф: 'f', х: 'h', ц: 'c',
  ч: 'c', џ: 'dz', ш: 's',
};

// Words that carry no topic: glue words and the words questions are built from.
const STOP_WORDS = new Set([
  'je', 'su', 'li', 'da', 'i', 'u', 'na', 'za', 'se', 'od', 'do', 'sa', 'ili',
  'koja', 'koji', 'koje', 'sta', 'sto', 'koliko', 'kako', 'kada', 'kad', 'gde', 'zasto', 'ko',
  'the', 'an', 'is', 'of', 'to', 'and', 'or', 'it', 'do', 'does',
  'what', 'how', 'when', 'where', 'why', 'which', 'who',
]);

// Longest first, so "terminima" loses "ima" rather than just "a".
const SUFFIXES = [
  'ovima', 'evima', 'ima', 'ama', 'ovi', 'evi', 'ova', 'eva',
  // verb persons: radimo, radite, gledamo, gledate
  'imo', 'ite', 'emo', 'ete', 'amo', 'ate',
  'om', 'em', 'og', 'eg', 'ih', 'im', 'am', 'oj', 'a', 'e', 'i', 'o', 'u',
];

export function foldText(input: string): string {
  let out = '';
  for (const ch of input.toLowerCase()) {
    out += CYRILLIC[ch] ?? ch;
  }
  return out
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function tokenize(input: string): string[] {
  return foldText(input)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0)
    .filter((t) => /\d/.test(t) || t.length > 1)
    .filter((t) => !STOP_WORDS.has(t));
}

export function stem(token: string): string {
  if (token.length < 4 || /\d/.test(token)) return token;
  for (const suffix of SUFFIXES) {
    if (token.endsWith(suffix) && token.length - suffix.length >= 3) {
      return token.slice(0, -suffix.length);
    }
  }
  return token;
}

export function searchTerms(input: string): string[] {
  return tokenize(input).map(stem);
}
