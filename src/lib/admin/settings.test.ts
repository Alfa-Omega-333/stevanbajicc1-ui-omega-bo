import { describe, expect, it } from 'vitest';
import { MODEL_CHOICES, parseBotSettings } from './settings';

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  const base: Record<string, string> = {
    name: 'Mila', businessName: 'Salon Lepota', language: 'sr', tone: 'friendly',
    model: MODEL_CHOICES[0].id, accentColor: '#7A2E5A', position: 'right', theme: 'light', monthlyMessageLimit: '2000',
  };
  for (const [key, value] of Object.entries({ ...base, ...fields })) data.set(key, value);
  return data;
};

describe('parseBotSettings', () => {
  it('reads a complete, valid form', () => {
    const result = parseBotSettings(form({ greeting: ' Zdravo! ', facts: 'Radimo 9-17.', strictAmounts: 'on', active: 'on' }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.patch).toMatchObject({
      name: 'Mila', businessName: 'Salon Lepota', language: 'sr', greeting: 'Zdravo!', facts: 'Radimo 9-17.',
      accentColor: '#7A2E5A', strictAmounts: true, active: true, monthlyMessageLimit: 2000,
    });
  });

  it('treats an unticked box as off', () => {
    const result = parseBotSettings(form({}));
    expect(result.ok && result.patch.strictAmounts).toBe(false);
    expect(result.ok && result.patch.active).toBe(false);
  });

  it('turns one suggestion per line into a list, dropping blanks and extras', () => {
    const result = parseBotSettings(form({ suggestions: 'Cenovnik\n\n  Radno vreme \nA\nB\nC\nD\nE' }));
    expect(result.ok && result.patch.suggestions).toEqual(['Cenovnik', 'Radno vreme', 'A', 'B', 'C', 'D']);
  });

  it('turns one allowed site per line into a list', () => {
    const result = parseBotSettings(form({ allowedOrigins: 'salon.rs\nhttps://www.shop.salon.rs/' }));
    expect(result.ok && result.patch.allowedOrigins).toEqual(['salon.rs', 'https://www.shop.salon.rs/']);
  });

  it('stores empty optional contacts as nothing', () => {
    const result = parseBotSettings(form({ notifyEmail: '', handoffPhone: ' ', privacyUrl: '' }));
    expect(result.ok && result.patch).toMatchObject({ notifyEmail: null, handoffPhone: null, privacyUrl: null });
  });

  it('refuses a missing name', () => {
    const result = parseBotSettings(form({ name: ' ' }));
    expect(result).toEqual({ ok: false, fields: ['name'] });
  });

  it('refuses a colour that is not a hex colour', () => {
    expect(parseBotSettings(form({ accentColor: 'red;background:url(x)' }))).toEqual({ ok: false, fields: ['accentColor'] });
  });

  it('reads the dark theme and refuses an unknown one', () => {
    const dark = parseBotSettings(form({ theme: 'dark' }));
    expect(dark.ok && dark.patch.theme).toBe('dark');
    expect(parseBotSettings(form({ theme: 'neon' }))).toEqual({ ok: false, fields: ['theme'] });
  });

  it('refuses a model that is not on the list', () => {
    expect(parseBotSettings(form({ model: 'someone/else' }))).toEqual({ ok: false, fields: ['model'] });
  });

  it('refuses an invalid notification address and a privacy link that is not a web address', () => {
    const result = parseBotSettings(form({ notifyEmail: 'nije-mejl', privacyUrl: 'javascript:alert(1)' }));
    expect(result).toEqual({ ok: false, fields: ['notifyEmail', 'privacyUrl'] });
  });

  it('refuses a monthly limit outside 0 to 1,000,000', () => {
    expect(parseBotSettings(form({ monthlyMessageLimit: '-5' })).ok).toBe(false);
    expect(parseBotSettings(form({ monthlyMessageLimit: 'mnogo' })).ok).toBe(false);
    expect(parseBotSettings(form({ monthlyMessageLimit: '0' })).ok).toBe(true);
  });
});
