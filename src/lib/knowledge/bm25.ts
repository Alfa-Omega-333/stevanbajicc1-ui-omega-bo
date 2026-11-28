import { searchTerms } from '@/lib/text/normalize';

export type SearchableChunk = { id: number; title: string | null; text: string };
export type SearchHit = { id: number; score: number };

const K1 = 1.4;
const B = 0.75;
// A word in the section title says more about the section than a word in its body.
const TITLE_WEIGHT = 3;
const NEAR_TIE = 0.8;

/**
 * Stemming is rough, so "kredite" becomes "kred" while "kredit" stays whole.
 * Treating one stem as matching another that begins with it closes that gap.
 */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4) return false;
  return a.startsWith(b) || b.startsWith(a);
}

export function searchChunks(
  chunks: SearchableChunk[],
  query: string,
  options: { limit?: number } = {},
): SearchHit[] {
  const limit = options.limit ?? 5;
  const queryTerms = [...new Set(searchTerms(query))];
  if (queryTerms.length === 0 || chunks.length === 0) return [];

  const docs = chunks.map((chunk) => {
    const counts = new Map<string, number>();
    let length = 0;
    const add = (terms: string[], weight: number) => {
      for (const term of terms) {
        counts.set(term, (counts.get(term) ?? 0) + weight);
        length += weight;
      }
    };
    add(searchTerms(chunk.text), 1);
    if (chunk.title) add(searchTerms(chunk.title), TITLE_WEIGHT);
    return { id: chunk.id, counts, length };
  });

  const averageLength = docs.reduce((sum, d) => sum + d.length, 0) / docs.length || 1;
  const frequencyIn = (doc: (typeof docs)[number], term: string) => {
    let tf = 0;
    for (const [word, count] of doc.counts) if (sameWord(term, word)) tf += count;
    return tf;
  };
  const documentFrequency = new Map<string, number>();
  for (const term of queryTerms) {
    documentFrequency.set(term, docs.filter((d) => frequencyIn(d, term) > 0).length);
  }

  const hits: SearchHit[] = [];
  for (const doc of docs) {
    let score = 0;
    for (const term of queryTerms) {
      const tf = frequencyIn(doc, term);
      if (!tf) continue;
      const df = documentFrequency.get(term) ?? 0;
      const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
      score += (idf * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * doc.length) / averageLength));
    }
    if (score > 0) hits.push({ id: doc.id, score });
  }

  hits.sort((a, b) => b.score - a.score || a.id - b.id);
  // Sections that match about as well as the best one are close calls; among
  // those, the one the author wrote first is usually the main one.
  const best = hits[0]?.score ?? 0;
  const close = hits.filter((h) => h.score >= best * NEAR_TIE).sort((a, b) => a.id - b.id);
  return [...close, ...hits.slice(close.length)].slice(0, limit);
}
