// Whether a visitor asks for a person or complains. A bot that can alert the team hands such a
// conversation over with its handoff tool; a bot that cannot has no such tool, so the server
// marks the conversation itself, and the team still finds it in the panel ("Traži osobu").
// The patterns want a person as the one to talk to ("sa nekim", "to someone"), so a table for
// six people or a question about the staff is not taken for it.

import { foldText } from '@/lib/text/normalize';

const SR_PERSON = String.raw`(?:sa|s)\s+(?:[a-z]+\s+)?(?:covek\w*|osob\w*|nekim|nekom|operater\w*|agent\w*|zaposlen\w*|vlasnik\w*|menadzer\w*|sef\w*|timom)\b`;
const EN_PERSON = String.raw`(?:a\s+|an\s+|the\s+|your\s+|some\s+)?(?:real\s+|live\s+|actual\s+)?(?:human|person|someone|somebody|agent|operator|representative|manager|owner|staff|employee|team)\b`;

/** On folded text: lower case, Latin script, no diacritics. */
const PATTERNS = [
  // "Hoću da pričam sa čovekom", "Mogu li da razgovaram sa nekim iz tima?", "Povežite me sa osobom"
  new RegExp(String.raw`\b(?:pricam|pricati|popricam|razgovaram|razgovarati|porazgovaram|porazgovarati|cujem se|cuti se)\s+${SR_PERSON}`),
  new RegExp(String.raw`\b(?:povezite|spojite|povezes|spojis|povezati|spojiti) me\s+${SR_PERSON}`),
  /\b(?:ziv\w*|prav\w*|stvarn\w*) (?:covek\w*|osob\w*|operater\w*)\b/,
  /\b(?:dajte|treba) mi (?:covek\w*|osob\w*|nekog|operater\w*)\b/,
  // "I want to talk to a person", "Can you connect me with someone?", "a real human"
  new RegExp(String.raw`\b(?:talk|speak|chat)\s+(?:to|with)\s+${EN_PERSON}`),
  new RegExp(String.raw`\b(?:connect|transfer|put)\s+me\s+(?:through\s+)?(?:to|with)\s+${EN_PERSON}`),
  /\b(?:real|live|actual) (?:person|human|agent|operator)\b/,
  // A complaint is for a person too.
  /\b(?:reklamacij\w*|zalb\w*|nezadovolj\w*|povracaj novca|complaint|complain\w*|refund\w*|unhappy|dissatisfied)\b/,
];

export function asksForPerson(text: string): boolean {
  const folded = foldText(text).replace(/\s+/g, ' ');
  return PATTERNS.some((pattern) => pattern.test(folded));
}
