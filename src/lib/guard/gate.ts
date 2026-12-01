import type { Violation } from './output';

export type SentenceGate = {
  /** Feed streamed text in; get back the part that is safe to show now. */
  push(delta: string): string;
  /** Call at the end of the text; returns what is still held back. */
  flush(): string;
  readonly blocked: boolean;
};

type Options = {
  /** `candidate` is the text about to be released, `full` is everything including it. */
  check: (candidate: string, full: string) => Violation | null;
  fallback: string;
  onViolation?: (violation: Violation, full: string) => void;
};

// A dot inside "1.500" is followed by a digit, so it never matches.
export const SENTENCE_END = /[.!?…]+["')\]»]*\s+|\n+/g;

/**
 * Streams text one finished sentence at a time, so a sentence that breaks a
 * rule is replaced before the visitor ever sees it.
 */
export function createSentenceGate(options: Options): SentenceGate {
  let buffer = '';
  let released = '';
  let blocked = false;

  const release = (candidate: string): string => {
    if (!candidate) return '';
    const full = released + candidate;
    const violation = options.check(candidate, full);
    if (violation) {
      blocked = true;
      buffer = '';
      options.onViolation?.(violation, full);
      return options.fallback;
    }
    released = full;
    return candidate;
  };

  return {
    push(delta) {
      if (blocked) return '';
      buffer += delta;
      let end = -1;
      for (const match of buffer.matchAll(SENTENCE_END)) end = match.index + match[0].length;
      if (end === -1) return '';
      const candidate = buffer.slice(0, end);
      buffer = buffer.slice(end);
      return release(candidate);
    },
    flush() {
      if (blocked) return '';
      const candidate = buffer;
      buffer = '';
      return release(candidate);
    },
    get blocked() {
      return blocked;
    },
  };
}
