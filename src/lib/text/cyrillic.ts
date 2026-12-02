// Serbian Latin to Cyrillic, for pages written in Cyrillic. Names of products and
// companies, web and e-mail addresses and anything that is not a Serbian word stay as they are.

const DIGRAPHS: [string, string][] = [
  ['Lj', 'Љ'], ['LJ', 'Љ'], ['lj', 'љ'],
  ['Nj', 'Њ'], ['NJ', 'Њ'], ['nj', 'њ'],
  ['Dž', 'Џ'], ['DŽ', 'Џ'], ['dž', 'џ'],
];

const LETTERS: Record<string, string> = {
  a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', đ: 'ђ', e: 'е', ž: 'ж', z: 'з', i: 'и', j: 'ј', k: 'к', l: 'л', m: 'м',
  n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', ć: 'ћ', u: 'у', f: 'ф', h: 'х', c: 'ц', č: 'ч', š: 'ш',
  A: 'А', B: 'Б', V: 'В', G: 'Г', D: 'Д', Đ: 'Ђ', E: 'Е', Ž: 'Ж', Z: 'З', I: 'И', J: 'Ј', K: 'К', L: 'Л', M: 'М',
  N: 'Н', O: 'О', P: 'П', R: 'Р', S: 'С', T: 'Т', Ć: 'Ћ', U: 'У', F: 'Ф', H: 'Х', C: 'Ц', Č: 'Ч', Š: 'Ш',
};

const NAMES = [
  'ChatGPT', 'Viber', 'Instagram', 'Google', 'Web3Forms', 'Vercel', 'Supabase', 'Anthropic', 'Claude', 'TikTok',
  'Facebook', 'WhatsApp', 'YouTube', 'Gmail', 'Buffer', 'Cloudflare', 'QR', 'AI', 'SEO', 'URL', 'PDF', 'SMS',
];

// Kept as written: addresses, the names above, an hour mark after a number, and words with letters Serbian does not use.
const KEEP = new RegExp(
  [
    'https?:\\/\\/\\S+',
    'www\\.\\S+',
    '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+',
    // An account name such as @gozba.vrbas.
    '(?<![\\w.])@[\\w.]*\\w',
    '\\b[\\w-]+(?:\\.[\\w-]+)*\\.(?:rs|com|dev|app|net|org|io|ai|eu|me|info|shop|online|site|store)\\b(?:\\/\\S*)?',
    `(?<![\\p{L}\\p{N}])(?:${NAMES.join('|')})(?![\\p{L}\\p{N}])`,
    '(?<=\\d\\s?)h(?![\\p{L}\\p{N}])',
    // Serbian Latin has no q, w, x or y, and never writes "ch" (č is one letter): "chat", "sandwich".
    '[\\p{L}\\p{N}]*(?:[qwxy]|ch)[\\p{L}\\p{N}]*',
  ].join('|'),
  'giu',
);

function convert(text: string): string {
  let out = text;
  for (const [latin, cyrillic] of DIGRAPHS) out = out.split(latin).join(cyrillic);
  return out.replace(/[A-Za-zđĐžŽćĆčČšŠ]/g, (letter) => LETTERS[letter] ?? letter);
}

export function toCyrillic(text: string): string {
  let out = '';
  let last = 0;
  for (const match of text.matchAll(KEEP)) {
    out += convert(text.slice(last, match.index)) + match[0];
    last = match.index + match[0].length;
  }
  return out + convert(text.slice(last));
}

/** True when a text is written mostly in Cyrillic letters, e.g. a visitor's question. */
export function isMostlyCyrillic(text: string): boolean {
  const cyrillic = text.match(/[\u0400-\u04FF]/g)?.length ?? 0;
  const latin = text.match(/[A-Za-zČĆŠŽĐčćšžđ]/g)?.length ?? 0;
  return cyrillic > latin;
}
