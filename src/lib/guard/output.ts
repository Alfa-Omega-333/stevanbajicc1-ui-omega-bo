import { foldText } from '@/lib/text/normalize';

export type Violation = {
  kind: 'leak' | 'commitment' | 'ungrounded_amount';
  detail: string;
};

export type GuardContext = {
  /** Exact strings that must never reach a visitor, e.g. the hidden marker in the instructions. */
  secrets: string[];
  /** The operator's private behaviour rules; long verbatim pieces of it count as a leak. */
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

const WINDOW = 40;
const STEP = 8;
const collapse = (s: string) => foldText(s).replace(/\s+/g, ' ').trim();

function sharesLongPiece(answer: string, protectedText: string): string | null {
  const haystack = collapse(answer);
  const needle = collapse(protectedText);
  for (let i = 0; i + WINDOW <= needle.length; i += STEP) {
    const piece = needle.slice(i, i + WINDOW);
    if (haystack.includes(piece)) return piece;
  }
  return null;
}

export function checkOutput(text: string, ctx: GuardContext): Violation | null {
  for (const secret of ctx.secrets) {
    if (secret && text.includes(secret)) return { kind: 'leak', detail: 'marker' };
  }
  if (ctx.protectedText) {
    const piece = sharesLongPiece(text, ctx.protectedText);
    if (piece) return { kind: 'leak', detail: piece };
  }

  const folded = foldText(text);
  const foldedGrounding = foldText(ctx.grounding);
  for (const pattern of COMMITMENT_PATTERNS) {
    const match = pattern.exec(folded);
    if (match && !foldedGrounding.includes(match[0])) {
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
