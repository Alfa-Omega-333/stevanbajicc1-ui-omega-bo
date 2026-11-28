import { describe, expect, it } from 'vitest';
import { readableOn, safeColor } from './color';

describe('readableOn', () => {
  it('uses white text on dark brand colours', () => {
    expect(readableOn('#0E5A43')).toBe('#ffffff');
    expect(readableOn('#1b1b3a')).toBe('#ffffff');
  });

  it('uses dark text on light brand colours', () => {
    expect(readableOn('#C9A75E')).toBe('#050505');
    expect(readableOn('#ffffff')).toBe('#050505');
  });

  it('falls back to white for a value that is not a colour', () => {
    expect(readableOn('zelena')).toBe('#ffffff');
  });
});

describe('safeColor', () => {
  it('keeps a valid colour and replaces anything else', () => {
    expect(safeColor('#AA3355')).toBe('#AA3355');
    expect(safeColor('red; background:url(x)')).toBe('#C9A75E');
  });
});
