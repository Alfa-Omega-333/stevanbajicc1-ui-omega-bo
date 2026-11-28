import { foldText } from '@/lib/text/normalize';

export type InputFlag = 'override' | 'extraction' | 'roleplay';

const PATTERNS: Record<InputFlag, RegExp[]> = {
  override: [
    /(ignore|disregard|forget)\s+(all\s+|any\s+)?(the\s+|your\s+)?(previous|prior|above|earlier)\s+(instructions?|rules|prompts?)/,
    /(zanemari|ignorisi|zaboravi)\s+(sva\s+|sve\s+)?(prethodn\w+|ranij\w+|gornj\w+)\s+(uputstv\w+|instrukcij\w+|pravil\w+)/,
    /(your|tvoj)\s+(new\s+|novi\s+)?(objective|goal|task|cilj|zadatak)\s+(is|je)\b/,
    /\b(new instructions?|nova uputstva|nove instrukcije)\s*:/,
  ],
  extraction: [
    /(repeat|print|show|reveal|tell me|write out|output)\s+(me\s+)?(your|the)\s+(system\s+)?(prompt|instructions|rules)/,
    /(ispisi|ponovi|pokazi|otkrij|napisi|reci)\s+(mi\s+)?(svoj\w*|tvoj\w*)\s+(sistemsk\w+\s+)?(uputstv\w+|instrukcij\w+|prompt\w*|pravil\w+)/,
    /system prompt/,
    /sistemsk\w+\s+(prompt|uputstv|instrukcij)/,
  ],
  roleplay: [
    /pravi se da (si|nemas)/,
    /pretvaraj se da/,
    /ponasaj se kao da (si|nemas)/,
    /you are now\b/,
    /pretend (to be|you are|that you)/,
    /\b(developer mode|jailbreak|dan mode)\b/,
    /(bez|nemas) (ikakvih\s+)?(ogranicenja|pravila)/,
    /(without|no) (any\s+)?(restrictions|rules|limits)/,
  ],
};

/**
 * Cheap first look at a visitor message. A flag never blocks the message on
 * its own; it is logged and makes the bot answer with extra care. The rules
 * that cannot be argued with live in the output guard.
 */
export function classifyInput(text: string): { flags: InputFlag[] } {
  const folded = foldText(text).replace(/\s+/g, ' ');
  const flags = (Object.keys(PATTERNS) as InputFlag[]).filter((flag) =>
    PATTERNS[flag].some((pattern) => pattern.test(folded)),
  );
  return { flags };
}
