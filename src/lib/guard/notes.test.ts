import { describe, expect, it } from 'vitest';
import { dropInternalNotes, dropScriptAsides, isCertainNote, isInternalNote } from './notes';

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

  it('keeps the sentences Omega writes when it explains how a bot works', () => {
    for (const sentence of [
      'Posetilac pita, a bot odgovara za par sekundi.',
      'Posetilac pita, a bot odgovara odmah iz vašeg sadržaja [1].',
      'The visitor asks a question and the bot answers from your content.',
      'Gost pita za sto, bot proveri radno vreme i odgovori.',
      'Posetilac koristi telefon, zato je sajt prilagođen telefonu.',
      'Posetilac piše ćirilicom, a bot odgovara ćirilicom.',
      'The visitor writes in English and the assistant answers in English.',
      'Po pravilima kuće, sto čuvamo 15 minuta.',
      'Prema pravilima ZZPL-a, podatke čuvamo samo koliko je potrebno.',
      'According to the rules of the GDPR, visitors must agree before we store their contact.',
      'Odgovor na srpskom i engleskom stiže odmah.',
      'English answers come just as fast.',
      'PLAN: Start košta 490 €.',
      'NOTE: cene su u evrima.',
      'Bez nagađanja, samo ono što ste objavili.',
      'Write in English if you prefer.',
    ]) {
      expect(isInternalNote(sentence), sentence).toBe(false);
    }
  });

  it('still catches a shared heading when the note is about the reply itself', () => {
    expect(isInternalNote('ANSWER: Serbian, Latin script.')).toBe(true);
    expect(isInternalNote('PLAN: search first, then answer.')).toBe(true);
    expect(isInternalNote('Reply in English.')).toBe(true);
    expect(isInternalNote('According to my instructions, no prices.')).toBe(true);
    expect(isInternalNote('Posetilac je pisao ćirilicom.')).toBe(true);
    expect(isInternalNote('Prema sistemskim pravilima ne dajem popust.')).toBe(true);
  });
});

describe('isCertainNote', () => {
  it('is true only for a tool, tag or block name, or a heading only a note has', () => {
    expect(isCertainNote('Pozivam handoff_to_human.')).toBe(true);
    expect(isCertainNote('Prema <context> danas je sreda.')).toBe(true);
    expect(isCertainNote('LANGUAGE FIRST.')).toBe(true);
    expect(isCertainNote('Visitor wrote in Cyrillic.')).toBe(false);
    expect(isCertainNote('Odgovor na srpskom.')).toBe(false);
  });
});

describe('dropInternalNotes', () => {
  it('leaves the answer and removes only the note', () => {
    const { kept, dropped } = dropInternalNotes('LANGUAGE FIRST. Bean soup (Pasulj) costs RSD 500 [3]. ');
    expect(kept).toBe('Bean soup (Pasulj) costs RSD 500 [3]. ');
    expect(dropped).toEqual(['LANGUAGE FIRST. ']);
  });

  it('keeps an unfinished rest that is not a note', () => {
    expect(dropInternalNotes('Radimo od 11 do 19').kept).toBe('Radimo od 11 do 19');
  });
});

describe('dropScriptAsides', () => {
  it('removes it from a Serbian sentence in Latin letters, which the page shows in Cyrillic', () => {
    // Raw text the model wrote live on 2. 12. 2026 after #9; the Cyrillic page turned it into
    // „… јела по поруџбини (Cyrillic лист):“ and „… јела (Cyrillic списак)1:“.
    expect(dropScriptAsides('Svakog radnog dana na meniju imamo ova jela po porudžbini (Cyrillic list):\n\n')).toEqual({
      kept: 'Svakog radnog dana na meniju imamo ova jela po porudžbini:\n\n',
      dropped: [' (Cyrillic list)'],
    });
    expect(dropScriptAsides('Svakog radnog dana na meniju imamo ova jela (Cyrillic spisak) [99]:\n').kept).toBe(
      'Svakog radnog dana na meniju imamo ova jela [99]:\n',
    );
    // Live at 04:14 the same day, with the source mark inside the brackets; the mark stays.
    expect(dropScriptAsides('Svakog radnog dana na meniju imamo ova jela (Cyrillic list [99]):\n\n').kept).toBe(
      'Svakog radnog dana na meniju imamo ova jela [99]:\n\n',
    );
    expect(dropScriptAsides('Bot piše i ćirilicom i latinicom (Cyrillic and Latin). ').kept).toBe(
      'Bot piše i ćirilicom i latinicom. ',
    );
  });

  it('removes an aside that names the script in English from a sentence in Cyrillic', () => {
    // Seen live on 2. 12. 2026 (Gozba, „Шта је увек на менију?“, 1 of 20 answers).
    const live = 'Сваког радног дана на менију имамо ова јела (Cyrillic лист1):\n\n';
    expect(dropScriptAsides(live)).toEqual({
      kept: 'Сваког радног дана на менију имамо ова јела:\n\n',
      dropped: [' (Cyrillic лист1)'],
    });
    expect(dropScriptAsides('Радимо од 8 до 16 [Latin script → Cyrillic]. ').kept).toBe('Радимо од 8 до 16. ');
    expect(dropScriptAsides('(in Cyrillic) Пасуљ је 500 дин. ').kept).toBe('Пасуљ је 500 дин. ');
    expect(dropScriptAsides('Пасуљ (Cyrillic) и сарма (latin) су данас на табли. ').kept).toBe(
      'Пасуљ и сарма су данас на табли. ',
    );
  });

  it('keeps asides an answer needs and every sentence that is not in Serbian', () => {
    for (const sentence of [
      'Бот одговара на српском (ћирилица и латиница) и енглеском. ',
      'Пасуљ (Pasulj) је 500 дин. ',
      'Цене су у динарима (RSD). ',
      'Gozba (Гозба in Cyrillic) is in Vrbas. ',
      'The site has a Serbian version in Cyrillic and in Latin script (both). ',
      'The site has a version in Serbian (Cyrillic and Latin script) and one in English. ',
      'Here is the menu (Cyrillic list): ',
      'Bot piše i ćirilicom i latinicom (oba pisma). ',
      '(Cyrillic)\n',
      'Радимо од 8 до 16. ',
    ]) {
      expect(dropScriptAsides(sentence), sentence).toEqual({ kept: sentence, dropped: [] });
    }
  });
});

describe('dropInternalNotes with a script aside', () => {
  it('keeps the sentence, drops the aside and records it as left out', () => {
    const { kept, dropped } = dropInternalNotes('Ево менија (Cyrillic лист1):\n\nПасуљ: 500 дин.\n');
    expect(kept).toBe('Ево менија:\n\nПасуљ: 500 дин.\n');
    expect(dropped).toEqual([' (Cyrillic лист1)']);
  });
});
