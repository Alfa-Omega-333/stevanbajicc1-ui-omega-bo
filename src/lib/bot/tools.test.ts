import { describe, expect, it } from 'vitest';
import type { Db } from '@/lib/db/client';
import type * as repo from '@/lib/db/repo';
import { createTools, findSourcesForTurn, TOOL_NAMES } from './tools';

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

describe('TOOL_NAMES', () => {
  it('lists every tool the model can be given', () => {
    const tools = createTools({
      db: {} as Db,
      bot: {} as repo.Bot,
      conversation: {} as repo.Conversation,
      chunks: [],
      onSources: () => {},
      notify: async () => false,
    });
    expect([...TOOL_NAMES].sort()).toEqual(Object.keys(tools).sort());
  });
});
