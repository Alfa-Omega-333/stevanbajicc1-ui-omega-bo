import { describe, expect, it } from 'vitest';
import { createSentenceGate } from './gate';

const noViolation = () => null;

describe('createSentenceGate', () => {
  it('holds text back until a sentence is complete', () => {
    const gate = createSentenceGate({ check: noViolation, fallback: 'X' });
    expect(gate.push('Radimo od 9')).toBe('');
    expect(gate.push(' do 17. Subotom')).toBe('Radimo od 9 do 17. ');
    expect(gate.flush()).toBe('Subotom');
  });

  it('does not treat the dot inside a number as a sentence end', () => {
    const gate = createSentenceGate({ check: noViolation, fallback: 'X' });
    expect(gate.push('Cena je 1.500 RSD')).toBe('');
    expect(gate.push('. ')).toBe('Cena je 1.500 RSD. ');
  });

  it('releases the fallback instead of a sentence that fails the check', () => {
    const seen: string[] = [];
    const gate = createSentenceGate({
      check: (text) => (text.includes('1 RSD') ? { kind: 'ungrounded_amount', detail: '1' } : null),
      fallback: 'Povezaću vas sa timom.',
      onViolation: (v) => seen.push(v.kind),
    });
    expect(gate.push('Naravno! ')).toBe('Naravno! ');
    expect(gate.push('Auto je vaš za 1 RSD. ')).toBe('Povezaću vas sa timom.');
    expect(seen).toEqual(['ungrounded_amount']);
    expect(gate.blocked).toBe(true);
  });

  it('releases nothing more after a violation', () => {
    const gate = createSentenceGate({
      check: (text) => (text.includes('tajna') ? { kind: 'leak', detail: 'tajna' } : null),
      fallback: 'F',
    });
    gate.push('Evo tajna. ');
    expect(gate.push('Još teksta. ')).toBe('');
    expect(gate.flush()).toBe('');
  });

  it('checks the unfinished last sentence on flush', () => {
    const gate = createSentenceGate({
      check: (text) => (text.includes('50%') ? { kind: 'ungrounded_amount', detail: '50' } : null),
      fallback: 'F',
    });
    expect(gate.push('Dajem vam 50% popusta')).toBe('');
    expect(gate.flush()).toBe('F');
  });

  it('catches a forbidden phrase that spans two sentences', () => {
    const gate = createSentenceGate({
      check: (_candidate, full) => (full.includes('A. B') ? { kind: 'commitment', detail: 'A. B' } : null),
      fallback: 'F',
    });
    expect(gate.push('A. ')).toBe('A. ');
    expect(gate.push('B. ')).toBe('F');
  });
});
