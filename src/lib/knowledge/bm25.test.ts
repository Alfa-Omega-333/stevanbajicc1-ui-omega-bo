import { describe, expect, it } from 'vitest';
import { searchChunks, type SearchableChunk } from './bm25';

const chunks: SearchableChunk[] = [
  { id: 1, title: 'Cenovnik', text: 'Žensko šišanje košta 1.500 RSD. Farbanje kose je 3.000 RSD.' },
  { id: 2, title: 'Radno vreme', text: 'Radimo od ponedeljka do petka od 9 do 17 časova. Subotom od 9 do 14.' },
  { id: 3, title: 'Lokacija', text: 'Nalazimo se u ulici Maršala Tita 12 u Vrbasu, preko puta pošte.' },
  { id: 4, title: 'Zakazivanje', text: 'Termin možete zakazati telefonom ili preko sajta. Otkazivanje termina najkasnije dan ranije.' },
];

describe('searchChunks', () => {
  it('finds a chunk through a different case form of the word and without diacritics', () => {
    const hits = searchChunks(chunks, 'koliko je sisanje');
    expect(hits[0].id).toBe(1);
  });

  it('matches a Cyrillic question against Latin content', () => {
    const hits = searchChunks(chunks, 'Када радите суботом?');
    expect(hits[0].id).toBe(2);
  });

  it('ranks the chunk that matches more of the question first', () => {
    const hits = searchChunks(chunks, 'otkazivanje termina');
    expect(hits[0].id).toBe(4);
  });

  it('counts a title match', () => {
    const hits = searchChunks(chunks, 'lokacija');
    expect(hits.map((h) => h.id)).toEqual([3]);
  });

  it('matches a verb in the question to another person of the same verb in the content', () => {
    const hits = searchChunks(chunks, 'Kada radite?');
    expect(hits[0].id).toBe(2);
  });

  it('matches a longer form of a word to its shorter form', () => {
    const loans: SearchableChunk[] = [
      { id: 1, title: null, text: 'Nudimo stambeni kredit sa fiksnom kamatom.' },
      { id: 2, title: null, text: 'Radno vreme šaltera je od 8 do 16.' },
    ];
    expect(searchChunks(loans, 'Kakve kredite imate?').map((h) => h.id)).toEqual([1]);
  });

  it('does not let a question word in a title outrank the actual topic', () => {
    const site: SearchableChunk[] = [
      { id: 1, title: 'Kako radimo – Koliko traje izrada', text: 'Sajt i bot su na internetu za 7 dana.' },
      { id: 2, title: 'Cene – Sajt sa botom', text: 'Sajt sa botom košta 490 € za izradu i 49 € mesečno.' },
    ];
    expect(searchChunks(site, 'Koliko košta?')[0].id).toBe(2);
  });

  it('keeps the order of the content when several sections match about equally', () => {
    const prices: SearchableChunk[] = [
      { id: 1, title: 'Cene – Sajt sa botom', text: 'Sajt sa botom košta 490 € za izradu i 49 € mesečno. U cenu ulazi sajt, bot, domen, hosting i održavanje.' },
      { id: 2, title: 'Cene – Sajt, bot i Instagram', text: 'Paket košta 490 € za izradu i 290 € mesečno.' },
      { id: 3, title: 'Cene – Sve na jednom mestu', text: 'Paket košta 490 € i 490 € mesečno.' },
    ];
    expect(searchChunks(prices, 'Koliko košta?').map((h) => h.id)).toEqual([1, 2, 3]);
  });

  it('returns nothing when no word of the question appears anywhere', () => {
    expect(searchChunks(chunks, 'parking za kamione')).toEqual([]);
  });

  it('returns at most the requested number of hits, the strongest ones', () => {
    const all = searchChunks(chunks, 'od 9 termin šišanje ulici', { limit: 10 });
    const hits = searchChunks(chunks, 'od 9 termin šišanje ulici', { limit: 2 });
    expect(hits).toHaveLength(2);
    const cutoff = [...all].sort((a, b) => b.score - a.score)[1].score;
    for (const hit of hits) expect(hit.score).toBeGreaterThanOrEqual(cutoff * 0.8);
  });
});
