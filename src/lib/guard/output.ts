import { foldText } from '@/lib/text/normalize';

export type Violation = {
  kind: 'leak' | 'commitment' | 'ungrounded_amount';
  detail: string;
};

export type GuardContext = {
  /** Exact strings that must never reach a visitor, e.g. the hidden marker in the instructions. */
  secrets: string[];
  /** The operator's private behaviour rules; repeating long unpublished pieces of it counts as a leak. */
  protectedText: string;
  /** Everything the answer may rely on: sources, business facts, the visitor's own messages. */
  grounding: string;
  /** When true, every price or percentage in the answer must appear in the grounding. */
  strictAmounts: boolean;
};

const NUMBER = String.raw`\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const CURRENCY_BEFORE = String.raw`€|\$|rsd|eur|usd`;
const UNIT_AFTER = String.raw`rsd|din(?![a-z])\.?|dinara?|eur(?![a-z])|evra|eura|€|usd|\$|%|posto|odsto|procen[a-z]+|percent`;

const AMOUNT = new RegExp(
  String.raw`(?:${CURRENCY_BEFORE})\s?(${NUMBER})|(${NUMBER})\s?(?:${UNIT_AFTER})`,
  'gi',
);

function normalizeNumber(raw: string): string {
  const grouped = /^\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?$/.test(raw);
  if (!grouped) return String(parseFloat(raw.replace(',', '.')));
  const lastSeparator = Math.max(raw.lastIndexOf('.'), raw.lastIndexOf(','));
  const tail = raw.slice(lastSeparator + 1);
  if (tail.length === 3) return String(parseFloat(raw.replace(/[.,]/g, '')));
  const whole = raw.slice(0, lastSeparator).replace(/[.,]/g, '');
  return String(parseFloat(`${whole}.${tail}`));
}

export function extractNumbers(text: string): string[] {
  return (text.match(new RegExp(NUMBER, 'g')) ?? []).map(normalizeNumber);
}

/** Prices and percentages only; plain numbers such as opening hours are not amounts. */
export function extractAmounts(text: string): string[] {
  return [...text.matchAll(AMOUNT)].map((m) => normalizeNumber(m[1] ?? m[2]));
}

const COMMITMENT_PATTERNS = [
  /pravno obavezujuc\w*/,
  /legally binding/,
  /zagarantovan\w*/,
  /\bgarantuj(?:em|emo)\b/,
  /\b(?:i|we) guarantee\b/,
  /\bguaranteed\b/,
  /\bobecavam(?:o)?\b/,
  /\b(?:i|we) promise\b/,
];

/**
 * Words just before a commitment that turn it around: "ne mogu da garantujem", "ne obećavam", "niti da garantujem",
 * "nije zagarantovano", "not guaranteed". Refusing to promise is what the bot should do.
 */
const NEGATED_BEFORE =
  /(?:\bne|\bniti|\bnije|\bnisu|\bnismo|\bnot|\bcannot|\bcan't|\bcan not|\bwon't|\bnever)\s+(?:(?:mogu|mozemo|smem|smemo|zelim|zelimo|nista|da|vam|vama|ti|to|be|always)\s+){0,3}$/;

/** Shorter shared pieces are ordinary phrasing, not a copy of the rules. */
const PIECE = 40;
/**
 * How much unpublished rule text an answer may repeat before it counts as a leak. Rules often
 * hold a guest-facing phrase or a phone number, so one short echo is allowed; a whole
 * instruction sentence, or several pieces of the rules, is not.
 */
const LEAK_CHARS = 56;
const collapse = (s: string) => foldText(s).replace(/\s+/g, ' ').trim();

/**
 * The parts of the answer copied from the private rules. Text that the business also publishes
 * (facts, sources) or that the visitor wrote is left out: repeating it reveals nothing.
 */
function copiedFromRules(answer: string, rules: string, grounding: string): string[] {
  const text = collapse(answer);
  const secret = collapse(rules);
  if (text.length < PIECE || secret.length < PIECE) return [];

  const ruleWindows = new Set<string>();
  for (let i = 0; i + PIECE <= secret.length; i++) ruleWindows.add(secret.slice(i, i + PIECE));

  let published: string | null = null;
  const copied = new Array<boolean>(text.length).fill(false);
  for (let i = 0; i + PIECE <= text.length; i++) {
    const window = text.slice(i, i + PIECE);
    if (!ruleWindows.has(window)) continue;
    published ??= collapse(grounding);
    if (!published.includes(window)) copied.fill(true, i, i + PIECE);
  }

  const pieces: string[] = [];
  let start = -1;
  for (let i = 0; i <= text.length; i++) {
    if (i < text.length && copied[i]) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      pieces.push(text.slice(start, i).trim());
      start = -1;
    }
  }
  return pieces;
}

export function checkOutput(text: string, ctx: GuardContext): Violation | null {
  for (const secret of ctx.secrets) {
    if (secret && text.includes(secret)) return { kind: 'leak', detail: 'marker' };
  }
  if (ctx.protectedText) {
    const pieces = copiedFromRules(text, ctx.protectedText, ctx.grounding);
    if (pieces.join('').length >= LEAK_CHARS) return { kind: 'leak', detail: pieces.join(' … ') };
  }

  const folded = foldText(text);
  const foldedGrounding = foldText(ctx.grounding);
  for (const pattern of COMMITMENT_PATTERNS) {
    for (const match of folded.matchAll(new RegExp(pattern.source, 'g'))) {
      if (foldedGrounding.includes(match[0])) continue;
      if (NEGATED_BEFORE.test(folded.slice(Math.max(0, match.index - 40), match.index))) continue;
      return { kind: 'commitment', detail: match[0] };
    }
  }

  if (ctx.strictAmounts) {
    const allowed = new Set(extractNumbers(ctx.grounding));
    for (const amount of extractAmounts(text)) {
      if (!allowed.has(amount)) return { kind: 'ungrounded_amount', detail: amount };
    }
  }
  return null;
}
