// Sentences a model writes for itself, not for the visitor: "Visitor wrote in Cyrillic; answer in
// Latin.", "LANGUAGE FIRST.", or a mention of a tool or a block of its instructions such as
// todays_board. They carry nothing the visitor can use and show how the bot is built, so they are
// left out of the answer. The patterns are narrow on purpose: an assistant that sells chatbots
// explains in ordinary answers how a visitor asks and the bot answers, what the rules of a house
// or a law say, and in which languages answers come; those sentences must stay. A note is told
// apart by what it is about (the language or script of the reply, the instructions, the tools),
// never by a visitor or a rule merely being mentioned.

import { detectLanguage } from '@/lib/text/language';
import { foldText } from '@/lib/text/normalize';
import { SENTENCE_END } from './gate';

/** Names that exist only inside the instructions and the tools; no answer needs them. */
const INTERNAL_NAMES =
  /(?<![\p{L}\p{N}])(?:search_knowledge|log_unanswered|handoff_to_human|show_options|open_form|business_facts|todays_board|team_notified|no_channel)(?![\p{L}\p{N}])/iu;

/** The tags that wrap the instructions and the sources. */
const INTERNAL_TAGS = /<\/?(?:context|sources?|business_facts|todays_board|system|instructions?)\b[^>]*>/i;

/**
 * Headings that only a note to self has, in capitals: "LANGUAGE FIRST", "REPLY: Serbian",
 * "RULES: no guessing". Case-sensitive, so "Language:" in an answer is left alone.
 */
const NOTE_HEADING =
  /(?<![\p{L}\p{N}])(?:LANGUAGE|SCRIPT|REPLY|RULES?|CONTEXT|SOURCES?|TOOLS?|DRAFT)(?:\s+[A-Z]{2,})*\s*:|(?<![\p{L}\p{N}])(?:LANGUAGE|SCRIPT|REPLY|RULES?|CONTEXT|TOOLS?)\s+[A-Z]{3,}(?![\p{L}\p{N}])/u;

/**
 * Headings an answer may use as well ("NOTE: prices are in euros", "PLAN: Start costs 490 €"). They
 * mark a note only when what follows is about the reply itself (see ABOUT_THE_REPLY).
 */
const SHARED_HEADING = /^[\s\-–—•*("'„“[]*(?:NOTE|PLAN|ANSWER)\s*:\s*([\s\S]*)$/u;

/** What a note to self is about, on folded text: the language or script, the instructions, the sources, the tools. */
const ABOUT_THE_REPLY =
  /\b(?:english|serbian|cyrillic|latin|language|script|rules?|instructions?|system prompt|sources?|context|facts|tools?|search|guess\w*|srpsk\w*|englesk\w*|cirilic\w*|latinic\w*|jezik\w*|pism\w*|pravil\w*|uputstv\w*|izvor\w*|kontekst\w*|alat\w*|pretrag\w*|nagadj\w*)\b/;

/** The languages and scripts a note says the visitor wrote in or the reply goes in, on folded text. */
const LANGUAGE = String.raw`(?:english|serbian|latin|cyrillic)`;
const LANGUAGE_SR = String.raw`(?:(?:na|u)\s+)?(?:srpsk\w*|englesk\w*|cirilic\w*|latinic\w*)`;

/** A sentence that speaks of the bot or the assistant is about the product, not a note the model keeps. */
const ABOUT_THE_PRODUCT = /\b(?:bot\w*|chatbot\w*|cetbot\w*|asistent\w*|assistant\w*)\b/;

/** How a note to self begins, on folded text (lower case, no diacritics). */
const NOTE_START = [
  // "Visitor wrote in Cyrillic", "The guest asks in English", "User switched to Serbian"
  new RegExp(
    String.raw`^(?:the\s+)?(?:visitor|guest|user)\s+(?:wrote|writes|is writing|asked|asks|is asking|used|uses|switched|speaks|is speaking)(?:\s+(?:in|to|using))?\s+(?:the\s+)?${LANGUAGE}\b`,
  ),
  // "English reply; no guessing", "Cyrillic answer."
  new RegExp(String.raw`^${LANGUAGE}(?:\s+(?:script|language))?\s+(?:reply|answer|response)\s*(?:[;:,.!\-–—]|$)`),
  // "Reply in English."
  new RegExp(String.raw`^(?:reply|answer|respond)\s+in\s+${LANGUAGE}\b`),
  // "Per my instructions", "According to the system prompt"; not "According to the rules of the GDPR".
  /^(?:per|according to|based on)\s+(?:the\s+|my\s+)?(?:instructions|system prompt|system rules)\b/,
  /^no guessing\s*(?:[;:.!]|$)/,
  /^(?:let me|i'll|i will|i should|i need to|i must)\s+(?:search the (?:sources|content|knowledge)|check the (?:sources|content|instructions|rules)|consult the (?:sources|content|instructions|rules)|use the (?:search|tool))\b/,
  // "Odgovor na srpskom; bez nagađanja.", but not "Odgovor na srpskom i engleskom stiže odmah."
  /^odgovor(?:iti|icu|am)?\s+(?:je\s+)?(?:na|u)\s+(?:srpskom|engleskom|cirilici|latinici)(?:\s+(?:jeziku|pismu))?\s*(?:[;:,.!\-–—]|$)/,
  // "Gost pita na engleskom.", "Posetilac je pisao ćirilicom.", but not "Gost pita za sto".
  new RegExp(
    String.raw`^(?:gost|posetilac|korisnik)\s+(?:je\s+)?(?:pisao|pisala|pise|pita|pitao|pitala|napisao|napisala|koristi|presao na)\s+${LANGUAGE_SR}\b`,
  ),
  // "Po uputstvu…", "Prema sistemskim pravilima…"; not "Po pravilima kuće" or "Prema pravilima ZZPL-a".
  /^(?:po|prema)\s+(?:mojim\s+|mom\s+)?(?:uputstv\w*|instrukcij\w*|sistemsk\w+\s+(?:pravil\w*|uputstv\w*|prompt\w*)|pravilima sistema)\b/,
  /^bez nagadjanja\s*(?:[;:.!]|$)/,
  /^(?:pretrazicu|potrazicu|proveri(?:cu|m) u (?:sadrzaju|izvorima))\b/,
];

/** True for a sentence that is meant for the model itself, never for the visitor. */
export function isInternalNote(sentence: string): boolean {
  if (isCertainNote(sentence)) return true;
  const shared = SHARED_HEADING.exec(sentence);
  if (shared && ABOUT_THE_REPLY.test(foldText(shared[1]))) return true;
  const folded = foldText(sentence);
  if (ABOUT_THE_PRODUCT.test(folded)) return false;
  const start = folded.replace(/^[\s\-–—•*("'„“[]+/, '');
  return NOTE_START.some((pattern) => pattern.test(start));
}

/**
 * True for a note beyond doubt: one that shows how the bot is built (a tool, a tag or a block of
 * its instructions) or carries a heading only a note has ("LANGUAGE FIRST"). Such a sentence is
 * never shown, not even when it is all the model wrote.
 */
export function isCertainNote(sentence: string): boolean {
  return INTERNAL_NAMES.test(sentence) || INTERNAL_TAGS.test(sentence) || NOTE_HEADING.test(sentence);
}

/** An aside in round or square brackets, with the spaces before it; it may hold source marks ("[99]"). */
const ASIDE = /[ \t]*[([]((?:[^()[\]\n]|\[\d+\]){0,80})[)\]]/gu;
const SOURCE_MARK = /\[\d+\]/g;

/** The English name of a script, in Latin letters: "Cyrillic", "Latin script". */
const SCRIPT_NAME = /(?<![\p{L}\p{N}])(?:cyrillic|latin)(?![\p{L}\p{N}])/iu;

/**
 * Takes one sentence and returns it without the asides that name the script in English, plus the
 * asides that were left out, exactly as written: "Svakog dana imamo ova jela (Cyrillic list):"
 * becomes "Svakog dana imamo ova jela:". Only a Serbian sentence loses them, in either script: a
 * Serbian answer never needs the English name of a script, so such an aside is a note the model
 * kept about the reply. The model often writes Latin letters and a Cyrillic page turns them into
 * Cyrillic, so the script of the sentence decides nothing. In an English sentence an aside like
 * "(Гозба in Cyrillic)" can be the answer itself, so it stays, and so does an aside in Serbian
 * ("(ћирилица и латиница)"). detectLanguage leaves what is in brackets out of its count.
 */
export function dropScriptAsides(sentence: string): { kept: string; dropped: string[] } {
  const unchanged = { kept: sentence, dropped: [] };
  if (!SCRIPT_NAME.test(sentence) || detectLanguage(sentence) !== 'sr') return unchanged;
  const dropped: string[] = [];
  let kept = sentence.replace(ASIDE, (aside: string, inside: string) => {
    if (!SCRIPT_NAME.test(inside)) return aside;
    dropped.push(aside);
    // "(Cyrillic list [99])": the source mark belongs to the sentence and stays.
    const sources = inside.match(SOURCE_MARK);
    return sources ? ' ' + sources.join(' ') : '';
  });
  // An aside that opened the sentence leaves the space that followed it.
  if (!/^\s/.test(sentence)) kept = kept.replace(/^[ \t]+/, '');
  return { kept, dropped };
}

/**
 * Takes finished sentences (or the unfinished rest of a text) and returns them without the
 * notes to self, plus the notes that were left out, exactly as written. A sentence that is an
 * answer keeps its place but loses an aside about the script (see dropScriptAsides).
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
    if (sentence.trim() && isInternalNote(sentence)) {
      dropped.push(sentence);
      continue;
    }
    const answer = dropScriptAsides(sentence);
    kept += answer.kept;
    dropped.push(...answer.dropped);
  }
  return { kept, dropped };
}
