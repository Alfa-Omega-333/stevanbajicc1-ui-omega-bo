// Sentences a model writes for itself, not for the visitor: "Visitor wrote in Cyrillic; answer in
// Latin.", "LANGUAGE FIRST.", or a mention of a tool or a block of its instructions such as
// todays_board. They carry nothing the visitor can use and show how the bot is built, so they are
// left out of the answer. The patterns are narrow on purpose: an assistant that sells chatbots
// talks about visitors, rules and sources in ordinary answers, and those must stay.

import { foldText } from '@/lib/text/normalize';
import { SENTENCE_END } from './gate';

/** Names that exist only inside the instructions and the tools; no answer needs them. */
const INTERNAL_NAMES =
  /(?<![\p{L}\p{N}])(?:search_knowledge|log_unanswered|handoff_to_human|show_options|open_form|business_facts|todays_board|team_notified|no_channel)(?![\p{L}\p{N}])/iu;

/** The tags that wrap the instructions and the sources. */
const INTERNAL_TAGS = /<\/?(?:context|sources?|business_facts|todays_board|system|instructions?)\b[^>]*>/i;

/** Headings of a note to self, in capitals: "LANGUAGE FIRST", "NOTE:", "REPLY: Serbian". */
const NOTE_HEADING =
  /(?<![\p{L}\p{N}])(?:LANGUAGE|SCRIPT|REPLY|ANSWER|RULES?|NOTE|CONTEXT|SOURCES?|TOOLS?|PLAN|DRAFT)(?:\s+[A-Z]{2,})*\s*:|(?<![\p{L}\p{N}])(?:LANGUAGE|SCRIPT|REPLY|RULES?|CONTEXT|TOOLS?)\s+[A-Z]{3,}(?![\p{L}\p{N}])/u;

/** How a note to self begins, on folded text (lower case, no diacritics). */
const NOTE_START = [
  /^(?:the\s+)?(?:visitor|guest|user)\s+(?:wrote|writes|is writing|asked|asks|is asking|wants|used|uses|switched|speaks)\b/,
  /^(?:english|serbian|latin|cyrillic)(?:\s+(?:script|language))?\s+(?:reply|answer|response)\b/,
  /^(?:reply|answer|respond|write)\s+in\s+(?:english|serbian|latin|cyrillic)\b/,
  /^(?:no guessing|per the rules|according to (?:the |my )?(?:rules|instructions|system prompt)|based on the (?:sources|context))\b/,
  /^(?:let me|i'll|i will|i should|i need to|i must)\s+(?:search|check the|look (?:it )?up|consult|use the)\b/,
  /^odgovor(?:iti|icu)?\s+(?:je\s+)?(?:na|u)\s+(?:srpskom|engleskom|cirilici|latinici)\b/,
  /^(?:gost|posetilac)\s+(?:je\s+)?(?:pisao|pisala|pise|pita|napisao|napisala|koristi|trazi)\b/,
  /^(?:bez nagadjanja|po pravilima|prema pravilima|pravilo kaze)\b/,
  /^(?:pretrazicu|potrazicu|proveri(?:cu|m) u (?:sadrzaju|izvorima))\b/,
];

/** True for a sentence that is meant for the model itself, never for the visitor. */
export function isInternalNote(sentence: string): boolean {
  if (INTERNAL_NAMES.test(sentence) || INTERNAL_TAGS.test(sentence) || NOTE_HEADING.test(sentence)) return true;
  const start = foldText(sentence).replace(/^[\s\-–—•*("'„“[]+/, '');
  return NOTE_START.some((pattern) => pattern.test(start));
}

/**
 * Takes finished sentences (or the unfinished rest of a text) and returns them without the
 * notes to self, plus the notes that were left out.
 */
export function dropInternalNotes(text: string): { kept: string; dropped: string[] } {
  let kept = '';
  const dropped: string[] = [];
  let start = 0;
  const ends = [...text.matchAll(SENTENCE_END)].map((m) => m.index + m[0].length);
  if (ends.at(-1) !== text.length) ends.push(text.length);
  for (const end of ends) {
    const sentence = text.slice(start, end);
    start = end;
    if (sentence.trim() && isInternalNote(sentence)) dropped.push(sentence.trim());
    else kept += sentence;
  }
  return { kept, dropped };
}
