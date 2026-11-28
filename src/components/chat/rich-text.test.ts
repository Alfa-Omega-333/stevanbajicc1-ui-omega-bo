import { describe, expect, it } from 'vitest';
import { citedIds } from './rich-text';

const sources = [
  { id: 12, title: 'Cenovnik', url: null },
  { id: 7, title: 'Radno vreme', url: null },
];

describe('citedIds', () => {
  it('lists cited sources once each, in order of first appearance', () => {
    expect(citedIds('Radimo do 17 [7]. Šišanje je 1.500 RSD [12], a subotom isto [7].', sources)).toEqual([7, 12]);
  });

  it('ignores markers that do not point at a known source', () => {
    expect(citedIds('Tako piše [99] i [12].', sources)).toEqual([12]);
  });

  it('returns nothing for text without markers', () => {
    expect(citedIds('Dobar dan!', sources)).toEqual([]);
  });
});
