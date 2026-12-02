import { describe, expect, it } from 'vitest';
import { STRINGS } from './strings';

const team = { team: true, phone: '021 555 333', email: null };
const phoneOnly = { team: false, phone: '064 147 96 67', email: null };
const emailOnly = { team: false, phone: null, email: 'info@gozba.rs' };
const nobody = { team: false, phone: null, email: null };

describe('disclosure above the conversation', () => {
  it('invites the visitor to ask for a person only when the bot can alert the team', () => {
    expect(STRINGS.sr.disclosure('Salon Lepota', team)).toBe(
      'Razgovarate sa AI asistentom firme Salon Lepota. Za osobu iz tima samo recite.',
    );
    expect(STRINGS.en.disclosure('Salon Lepota', team)).toBe(
      'You are talking to the AI assistant of Salon Lepota. Just ask if you want a person.',
    );
  });

  it('gives the phone instead of promising a person when nobody can be alerted', () => {
    expect(STRINGS.sr.disclosure('Gozba Vrbas', phoneOnly)).toBe(
      'Razgovarate sa AI asistentom firme Gozba Vrbas. Za sve ostalo pozovite 064 147 96 67.',
    );
    expect(STRINGS.en.disclosure('Gozba Vrbas', phoneOnly)).toBe(
      'You are talking to the AI assistant of Gozba Vrbas. For anything else, call 064 147 96 67.',
    );
    expect(STRINGS.sr.disclosure('Gozba Vrbas', emailOnly)).toContain('Za sve ostalo pišite na info@gozba.rs.');
  });

  it('says only who the visitor is talking to when there is no contact at all', () => {
    expect(STRINGS.sr.disclosure('Gozba Vrbas', nobody)).toBe('Razgovarate sa AI asistentom firme Gozba Vrbas.');
    expect(STRINGS.sr.disclosureDemo('Gozba Vrbas', nobody)).toBe('Razgovarate sa automatskim asistentom firme Gozba Vrbas.');
  });

  it('names no one, and does not break the window, when a session from an older app has no contact', () => {
    expect(STRINGS.sr.disclosure('Gozba Vrbas', undefined)).toBe('Razgovarate sa AI asistentom firme Gozba Vrbas.');
    expect(STRINGS.en.disclosureDemo('Gozba Vrbas', null)).toBe('You are talking to the automated assistant of Gozba Vrbas.');
    expect(STRINGS['sr-Cyrl'].disclosure('Gozba Vrbas', undefined)).toBe('Разговарате са AI асистентом фирме Гозба Врбас.');
  });

  it('is written in Cyrillic on a Cyrillic page, with the phone and e-mail kept as they are', () => {
    expect(STRINGS['sr-Cyrl'].disclosure('Gozba Vrbas', phoneOnly)).toBe(
      'Разговарате са AI асистентом фирме Гозба Врбас. За све остало позовите 064 147 96 67.',
    );
    expect(STRINGS['sr-Cyrl'].disclosure('Gozba Vrbas', emailOnly)).toContain('info@gozba.rs');
    expect(STRINGS['sr-Cyrl'].formSent('Ana')).toBe('Послато. Хвала, Ана.');
  });
});
