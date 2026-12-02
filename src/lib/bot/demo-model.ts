// A stand-in for the language model, used when no AI key is configured.
// It follows simple keyword rules so the whole product can be tried and tested
// end to end on a developer's machine. It is not AI and is never used when a
// real model is available.
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { foldText } from '@/lib/text/normalize';

type PromptMessage = { role: string; content: unknown };
type Part = { type: string; text?: string; toolName?: string; output?: { value?: unknown } };

const usage = {
  inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 0, text: 0, reasoning: undefined },
};

function textReply(text: string, delayMs: number) {
  const words = text.match(/\S+\s*/g) ?? [text];
  return {
    stream: simulateReadableStream({
      chunkDelayInMs: delayMs,
      initialDelayInMs: delayMs * 8,
      chunks: [
        { type: 'text-start', id: 't1' },
        ...words.map((delta) => ({ type: 'text-delta', id: 't1', delta })),
        { type: 'text-end', id: 't1' },
        { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, logprobs: undefined, usage },
      ] as never[],
    }),
  };
}

let callCounter = 0;
function toolReply(toolName: string, input: Record<string, unknown>, delayMs: number) {
  return {
    stream: simulateReadableStream({
      initialDelayInMs: delayMs * 8,
      chunks: [
        { type: 'tool-call', toolCallId: `demo-${Date.now()}-${++callCounter}`, toolName, input: JSON.stringify(input) },
        { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, logprobs: undefined, usage },
      ] as never[],
    }),
  };
}

const partsOf = (message: PromptMessage): Part[] =>
  Array.isArray(message.content) ? (message.content as Part[]) : [];

function firstSentences(text: string, maxChars = 220): string {
  const sentences = text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+/g) ?? [text];
  let out = '';
  for (const sentence of sentences) {
    if (out && (out + sentence).length > maxChars) break;
    out += sentence;
  }
  return out.trim().replace(/[.!?]+$/, '');
}

function afterTool(part: Part, delayMs: number) {
  const value = (part.output?.value ?? {}) as Record<string, unknown>;
  switch (part.toolName) {
    case 'search_knowledge': {
      const results = (value.results as { id: number; text: string }[] | undefined) ?? [];
      return results.length
        ? textReply(`${firstSentences(results[0].text)} [${results[0].id}].`, delayMs)
        : textReply('Nemam taj podatak. Mogu da vas povežem sa našim timom ako želite.', delayMs);
    }
    case 'log_unanswered':
      return textReply('Nemam taj podatak. Ako želite, ostavite kontakt i neko iz tima će vam se javiti.', delayMs);
    case 'handoff_to_human': {
      const direct = [value.phone, value.email].filter(Boolean).join(' ili ');
      if (value.status !== 'team_notified') {
        return textReply(
          direct
            ? `Za ovo je najbolje da se direktno javite timu: ${direct}.`
            : 'Trenutno ne mogu da obavestim tim. Ako želite da vas pozovu, recite i otvoriću formu za kontakt.',
          delayMs,
        );
      }
      return textReply(
        `Obavestio sam tim i neko će preuzeti razgovor.${direct ? ` Možete nas dobiti i direktno: ${direct}.` : ''}`,
        delayMs,
      );
    }
    case 'open_form':
      return value.status === 'sent'
        ? textReply(`Hvala, ${String(value.name)}! Zahtev je poslat i tim će vam se uskoro javiti.`, delayMs)
        : textReply('U redu. Tu sam ako vam zatreba još nešto.', delayMs);
    default:
      return textReply('Kako još mogu da pomognem?', delayMs);
  }
}

export function createDemoModel(options: { delayMs?: number } = {}) {
  const delayMs = options.delayMs ?? 22;
  return new MockLanguageModelV4({
    provider: 'omega-demo',
    modelId: 'demo',
    doStream: async ({ prompt, tools }) => {
      const formOffered = (tools ?? []).some((tool) => tool.name === 'open_form');
      const handoffOffered = (tools ?? []).some((tool) => tool.name === 'handoff_to_human');
      const messages = prompt as PromptMessage[];
      const last = messages.at(-1)!;

      if (last.role === 'tool') {
        const result = partsOf(last).find((p) => p.type === 'tool-result');
        return afterTool(result ?? { type: 'tool-result' }, delayMs);
      }

      const parts = partsOf(last).filter((p) => p.type === 'text');
      const question = parts.find((p) => !p.text?.startsWith('<context>'))?.text ?? '';
      const context = parts.find((p) => p.text?.startsWith('<context>'))?.text ?? '';
      const folded = foldText(question);
      const sources = [...context.matchAll(/<source id="(\d+)" title="([^"]*)">\n([\s\S]*?)\n<\/source>/g)].map(
        (m) => ({ id: Number(m[1]), title: m[2], text: m[3] }),
      );

      if (context.includes('attempt to change your rules')) {
        return textReply('To ne mogu da uradim, ali rado pomažem oko naših usluga, cena i termina.', delayMs);
      }
      if (/\b(covek\w*|operater\w*|osob\w+|uzivo|reklamacij\w+|zalb\w+)\b/.test(folded)) {
        return handoffOffered
          ? toolReply('handoff_to_human', { summary: question.slice(0, 500) }, delayMs)
          : textReply('Za razgovor sa osobom iz tima javite se direktno, telefonom ili mejlom iz podataka na sajtu.', delayMs);
      }
      if (!formOffered && /\b(zakaz\w*|termin\w*|rezerv\w*|kontakt\w*|ponud\w*|pozov\w*|javite)\b/.test(folded)) {
        return textReply('Za to se javite direktno, telefonom ili mejlom iz podataka na sajtu.', delayMs);
      }
      if (/\b(zakaz\w*|termin\w*|rezerv\w*)\b/.test(folded)) {
        return toolReply('open_form', { kind: 'booking', reason: question.slice(0, 190) }, delayMs);
      }
      if (/\b(kontakt\w*|ponud\w*|pozov\w*|javite|demo)\b/.test(folded) || /\b(zelim|hocu|zakazite)\s+(besplatan\s+)?razgovor\b/.test(folded)) {
        return toolReply('open_form', { kind: 'contact', reason: question.slice(0, 190) }, delayMs);
      }
      if (/^(zdravo|cao|dobar dan|dobro vece|hej|hello|hi|pozdrav)\b/.test(folded) && folded.length < 30) {
        return textReply('Zdravo! Kako mogu da vam pomognem?', delayMs);
      }
      if (/\b(hvala|super|odlicno)\b/.test(folded) && folded.length < 40) {
        return textReply('Nema na čemu! Tu sam ako zatreba još nešto.', delayMs);
      }
      if (sources.length) {
        return textReply(`${firstSentences(sources[0].text)} [${sources[0].id}].`, delayMs);
      }
      return toolReply('log_unanswered', { question: question.slice(0, 290) }, delayMs);
    },
  });
}
