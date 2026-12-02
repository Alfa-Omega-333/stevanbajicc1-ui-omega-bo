import { describe, expect, it } from 'vitest';
import { dropInternalNotes, isInternalNote } from './notes';

describe('isInternalNote', () => {
  it('catches the notes to self seen in live answers', () => {
    expect(isInternalNote('Visitor wrote in Cyrillic, so the reply goes in Latin script.')).toBe(true);
    expect(isInternalNote('English reply; no guessing on ingredients.')).toBe(true);
    expect(isInternalNote('LANGUAGE FIRST.')).toBe(true);
    expect(isInternalNote('Odgovor na srpskom; bez nagađanja. ')).toBe(true);
    expect(isInternalNote('Nema bloka todays_board sa današnjim datumom.')).toBe(true);
    expect(isInternalNote('Pozivam handoff_to_human.')).toBe(true);
    expect(isInternalNote('NOTE: the deadline is in the facts.')).toBe(true);
    expect(isInternalNote('(The guest asks in English.)')).toBe(true);
    expect(isInternalNote('Gost pita na engleskom.')).toBe(true);
    expect(isInternalNote('Prema <context> danas je sreda.')).toBe(true);
  });

  it('keeps ordinary answers, also when they talk about visitors, rules and sources', () => {
    expect(isInternalNote('Pasulj košta 500 dinara [3].')).toBe(false);
    expect(isInternalNote('Bot odgovara samo iz izvora koje firma objavi, po pravilima koja vi postavite.')).toBe(false);
    expect(isInternalNote('When a visitor asks a question, the bot answers from your own content.')).toBe(false);
    expect(isInternalNote('It can reply in English or Serbian, whichever the visitor writes in.')).toBe(false);
    expect(isInternalNote('Za alergene je najbolje da nas pozovete na 064 147 96 67.')).toBe(false);
    expect(isInternalNote('Naš AI asistent radi i noću, a SMS i Viber nisu u paketu.')).toBe(false);
    expect(isInternalNote('Let me know if you need anything else.')).toBe(false);
    expect(isInternalNote('Pogledajte Ponudu dana na vrhu sajta.')).toBe(false);
  });
});

describe('dropInternalNotes', () => {
  it('leaves the answer and removes only the note', () => {
    const { kept, dropped } = dropInternalNotes('LANGUAGE FIRST. Bean soup (Pasulj) costs RSD 500 [3]. ');
    expect(kept).toBe('Bean soup (Pasulj) costs RSD 500 [3]. ');
    expect(dropped).toEqual(['LANGUAGE FIRST.']);
  });

  it('keeps an unfinished rest that is not a note', () => {
    expect(dropInternalNotes('Radimo od 11 do 19').kept).toBe('Radimo od 11 do 19');
  });
});
