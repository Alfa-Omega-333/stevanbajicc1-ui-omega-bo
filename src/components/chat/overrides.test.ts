import { describe, expect, it } from 'vitest';
import { readOverrides } from './overrides';

describe('readOverrides', () => {
  it('takes the page language from its lang tag', () => {
    expect(readOverrides({ lang: 'en-US' }).language).toBe('en');
    expect(readOverrides({ lang: 'sr-Latn' }).language).toBe('sr');
    expect(readOverrides({ lang: 'sr-Cyrl' }).language).toBe('sr-Cyrl');
  });

  it('leaves the bot language alone for a language it has no texts for', () => {
    expect(readOverrides({ lang: 'de' }).language).toBeUndefined();
    expect(readOverrides({}).language).toBeUndefined();
  });

  it('keeps a greeting short and on one line', () => {
    const greeting = readOverrides({ greeting: '  Hello\n there  ' + 'x'.repeat(400) }).greeting!;
    expect(greeting.startsWith('Hello there')).toBe(true);
    expect(greeting.length).toBe(300);
  });

  it('accepts at most four distinct suggested questions', () => {
    expect(readOverrides({ s: ['A', 'B', 'A', ' ', 'C', 'D', 'E'] }).suggestions).toEqual(['A', 'B', 'C', 'D']);
    expect(readOverrides({ s: 'Only one' }).suggestions).toEqual(['Only one']);
  });

  it('returns nothing when the host sets nothing', () => {
    expect(readOverrides({})).toEqual({});
  });
});
