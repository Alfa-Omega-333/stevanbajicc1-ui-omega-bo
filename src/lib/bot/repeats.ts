import { SENTENCE_END } from '@/lib/guard/gate';
import { foldText } from '@/lib/text/normalize';

export type RepeatFilter = {
  /** Feed streamed text in; get back the finished sentences that are not repeats. */
  push(delta: string): string;
  /** Call at the end of a text part; returns the unfinished rest unless it is a repeat. */
  flush(): string;
  /** Call when the model starts a new step (after a tool result). */
  nextStep(): void;
  /** Call when the current step's text was not shown, so a later step may say it after all. */
  discardStep(): void;
};

/** What two sentences have in common when only citations, case, punctuation or spacing differ. */
function sentenceKey(sentence: string): string {
  return foldText(sentence)
    .replace(/\[\s*\d+(?:\s*,\s*\d+)*\s*\]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Drops sentences that the model already wrote in an earlier step of the same answer.
 * Some models write the answer, call a tool (search, log a question) and then write the
 * same answer again after the result; the visitor has already seen the first copy, so the
 * second one is left out. Repeats inside one step are kept, since that is the model's own
 * choice, not an artefact of the tool call.
 */
export function createRepeatFilter(): RepeatFilter {
  let buffer = '';
  const earlier = new Set<string>();
  let current: string[] = [];

  const keep = (text: string): string => {
    let out = '';
    let start = 0;
    const ends = [...text.matchAll(SENTENCE_END)].map((m) => m.index + m[0].length);
    if (ends.at(-1) !== text.length) ends.push(text.length);
    for (const end of ends) {
      const sentence = text.slice(start, end);
      start = end;
      const key = sentenceKey(sentence);
      if (key && earlier.has(key)) continue;
      if (key) current.push(key);
      out += sentence;
    }
    return out;
  };

  return {
    push(delta) {
      buffer += delta;
      let end = -1;
      for (const match of buffer.matchAll(SENTENCE_END)) end = match.index + match[0].length;
      if (end === -1) return '';
      const done = buffer.slice(0, end);
      buffer = buffer.slice(end);
      return keep(done);
    },
    flush() {
      const rest = buffer;
      buffer = '';
      return rest ? keep(rest) : '';
    },
    nextStep() {
      for (const key of current) earlier.add(key);
      current = [];
    },
    discardStep() {
      current = [];
    },
  };
}
