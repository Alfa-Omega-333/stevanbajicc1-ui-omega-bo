import { describe, expect, it } from 'vitest';
import { chunkText } from './chunk';

describe('chunkText', () => {
  it('keeps a short text as one chunk', () => {
    expect(chunkText('Radimo svakog dana od 9 do 17.')).toEqual([
      { heading: null, text: 'Radimo svakog dana od 9 do 17.' },
    ]);
  });

  it('starts a new chunk at each markdown heading and remembers the heading', () => {
    const chunks = chunkText('# Cenovnik\nŠišanje 1500 RSD\n\n# Radno vreme\nPon-pet 9-17');
    expect(chunks).toEqual([
      { heading: 'Cenovnik', text: 'Šišanje 1500 RSD' },
      { heading: 'Radno vreme', text: 'Pon-pet 9-17' },
    ]);
  });

  it('splits a long section into several chunks that each stay under the limit', () => {
    const paragraph = 'Ovo je rečenica o našoj usluzi koja traje dugo. ';
    const chunks = chunkText(`# Usluge\n${paragraph.repeat(60)}`, { maxChars: 400 });
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) {
      expect(c.text.length).toBeLessThanOrEqual(400);
      expect(c.heading).toBe('Usluge');
    }
  });

  it('does not lose any sentence when splitting', () => {
    const sentences = Array.from({ length: 40 }, (_, i) => `Rečenica broj ${i}.`);
    const chunks = chunkText(sentences.join(' '), { maxChars: 120 });
    const joined = chunks.map((c) => c.text).join(' ');
    for (const s of sentences) expect(joined).toContain(s);
  });

  it('returns nothing for blank input', () => {
    expect(chunkText('  \n\n ')).toEqual([]);
  });
});
