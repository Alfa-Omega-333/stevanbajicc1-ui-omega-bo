import { describe, expect, it } from 'vitest';
import { findSourcesForTurn } from './tools';

const chunks = [
  { id: 1, sourceId: 1, title: 'Rok', url: null, text: 'Za 7 dana od materijala dobijate sajt i bota.' },
  { id: 2, sourceId: 1, title: 'Instagram i Google', url: null, text: 'Instagram objave i Google profil su u paketu od 290 € mesečno.' },
  { id: 3, sourceId: 1, title: 'Radno vreme', url: null, text: 'Radnim danima radimo od 9 do 17 h, subotom od 9 do 13 h.' },
];

describe('findSourcesForTurn', () => {
  it('answers a new topic from its own matches, not from the question before', () => {
    const sources = findSourcesForTurn(chunks, 'Instagram i Google', 'Šta dobijam za 7 dana?');
    expect(sources[0].id).toBe(2);
  });

  it('still finds the subject of a short follow-up through the question before', () => {
    const sources = findSourcesForTurn(chunks, 'A subotom?', 'Kada radite?');
    expect(sources.map((s) => s.id)).toContain(3);
  });

  it('works without an earlier question', () => {
    expect(findSourcesForTurn(chunks, 'Instagram', null)[0].id).toBe(2);
  });
});
