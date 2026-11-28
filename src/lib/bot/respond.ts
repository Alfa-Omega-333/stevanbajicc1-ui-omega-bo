import {
  convertToModelMessages,
  createUIMessageStream,
  hasToolCall,
  isStepCount,
  streamText,
  toUIMessageStream,
  type InferUITools,
  type LanguageModel,
  type TextStreamPart,
  type ToolSet,
  type UIMessage,
  type UIMessageChunk,
} from 'ai';
import type { Db } from '@/lib/db/client';
import * as repo from '@/lib/db/repo';
import { createSentenceGate } from '@/lib/guard/gate';
import { classifyInput, type InputFlag } from '@/lib/guard/input';
import { checkOutput, type GuardContext } from '@/lib/guard/output';
import { mergeIncoming } from './incoming';
import { buildSystemPrompt, buildTurnContext, type TurnSource } from './prompt';
import { createTools, findSources, type Notifier, type OmegaTools } from './tools';

export type { NotifyEvent, Notifier } from './tools';

/** Stored on a visitor message: what was found for it, so later turns replay identically. */
export type ContextData = { sources: TurnSource[]; flags: InputFlag[]; date: string };
/** Sent with an answer: the sources its [id] markers may point to. */
export type SourcesData = { items: { id: number; title: string; url: string | null }[] };

export type OmegaUIMessage = UIMessage<
  never,
  { context: ContextData; sources: SourcesData },
  InferUITools<OmegaTools>
>;

export type ChatDeps = {
  db: Db;
  model: LanguageModel;
  notify?: Notifier;
  now?: () => Date;
};

export type ChatTurn = {
  bot: repo.Bot;
  conversation: repo.Conversation;
  incoming: UIMessage;
};

const TEXTS = {
  sr: {
    fallback: 'Za ovo je najbolje da vas povežem sa našim timom, da dobijete tačan odgovor.',
    limit: 'Trenutno ne mogu da odgovorim na nove poruke. Molimo vas da nas kontaktirate direktno.',
    error: 'Došlo je do greške. Pokušajte ponovo za koji trenutak.',
    contact: 'Kontakt',
  },
  en: {
    fallback: 'For this it is best that I connect you with our team, so you get an exact answer.',
    limit: 'I cannot answer new messages right now. Please contact us directly.',
    error: 'Something went wrong. Please try again in a moment.',
    contact: 'Contact',
  },
} as const;

const FALLBACKS: Record<string, string[]> = {
  'anthropic/claude-opus-5.5': ['anthropic/claude-sonnet-5.5'],
  'anthropic/claude-sonnet-5.5': ['anthropic/claude-opus-5.5'],
  'anthropic/claude-haiku-5.5': ['anthropic/claude-sonnet-5.5'],
};

export function fallbackModels(model: string): string[] {
  return FALLBACKS[model] ?? [];
}

function textOf(message: UIMessage): string {
  return message.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('\n');
}

function contextsOf(messages: OmegaUIMessage[]): ContextData[] {
  return messages.flatMap((m) =>
    m.parts.flatMap((p) => (p.type === 'data-context' ? [p.data as ContextData] : [])),
  );
}

/** A reply that never touches the model, e.g. when the monthly allowance is used up. */
function fixedReply(text: string, originalMessages: OmegaUIMessage[], onEnd: (messages: OmegaUIMessage[]) => Promise<void>) {
  return createUIMessageStream<OmegaUIMessage>({
    originalMessages,
    execute: ({ writer }) => {
      writer.write({ type: 'start' });
      writer.write({ type: 'text-start', id: 'fixed' });
      writer.write({ type: 'text-delta', id: 'fixed', delta: text });
      writer.write({ type: 'text-end', id: 'fixed' });
      writer.write({ type: 'finish' });
    },
    onEnd: ({ messages }) => onEnd(messages),
  });
}

/**
 * Runs one turn of a conversation: finds sources, asks the model, checks every
 * sentence before it is shown, and stores the result.
 */
export async function createChatStream(
  deps: ChatDeps,
  turn: ChatTurn,
): Promise<ReadableStream<UIMessageChunk>> {
  const { db } = deps;
  const { bot, conversation } = turn;
  const now = deps.now ?? (() => new Date());
  const notify: Notifier = deps.notify ?? (async () => {});
  const texts = TEXTS[bot.language];

  const history = (await repo.loadMessages(db, conversation.id)) as OmegaUIMessage[];
  const messages = mergeIncoming(history, turn.incoming) as OmegaUIMessage[];
  const chunks = await repo.listChunks(db, bot.id);
  const isNewQuestion = turn.incoming.role === 'user';

  if (isNewQuestion) {
    const question = messages.at(-1)!;
    const previousQuestion = [...history].reverse().find((m) => m.role === 'user');
    const { flags } = classifyInput(textOf(question));
    // Follow-ups such as "and on Saturday?" only make sense together with the question before.
    const query = [textOf(question), previousQuestion ? textOf(previousQuestion) : ''].join(' ');
    question.parts.push({
      type: 'data-context',
      data: { sources: findSources(chunks, query), flags, date: now().toISOString() },
    });
    if (flags.length) {
      await repo.logEvent(db, { botId: bot.id, conversationId: conversation.id, kind: 'input_flag', detail: { flags } });
      await repo.markConversation(db, conversation.id, { flagged: true });
    }
  }
  // Stored before the model is asked, so the question is kept even if the answer fails.
  await repo.saveMessages(db, conversation.id, messages);

  if (isNewQuestion) {
    const used = await repo.getUsage(db, bot.id, now());
    if (used.messages >= bot.monthlyMessageLimit) {
      await repo.logEvent(db, { botId: bot.id, conversationId: conversation.id, kind: 'limit_reached' });
      const direct = [bot.handoffPhone, bot.handoffEmail].filter(Boolean).join(' · ');
      return fixedReply(
        direct ? `${texts.limit} ${texts.contact}: ${direct}` : texts.limit,
        messages,
        (all) => repo.saveMessages(db, conversation.id, all),
      );
    }
  }

  // Every source shown in this conversation, by id.
  const known = new Map<number, TurnSource>();
  for (const context of contextsOf(messages)) for (const s of context.sources) known.set(s.id, s);
  const visitorWords = messages.filter((m) => m.role === 'user').map(textOf).join('\n');
  const guardContext = (): GuardContext => ({
    secrets: [bot.canary],
    protectedText: bot.rules,
    grounding: [bot.facts, visitorWords, ...[...known.values()].map((s) => `${s.title}\n${s.text}`)].join('\n'),
    strictAmounts: bot.strictAmounts,
  });

  const violations: Promise<void>[] = [];
  const gate = createSentenceGate({
    fallback: texts.fallback,
    check: (_candidate, full) => checkOutput(full, guardContext()),
    onViolation: (violation) => {
      violations.push(
        (async () => {
          await repo.logEvent(db, {
            botId: bot.id,
            conversationId: conversation.id,
            kind: 'guard_violation',
            detail: { ...violation },
          });
          await repo.markConversation(db, conversation.id, { flagged: true });
        })(),
      );
    },
  });

  const guard = <TOOLS extends ToolSet>() =>
    new TransformStream<TextStreamPart<TOOLS>, TextStreamPart<TOOLS>>({
      transform(chunk, controller) {
        if (chunk.type === 'text-delta') {
          const safe = gate.push(chunk.text);
          if (safe) controller.enqueue({ ...chunk, text: safe });
          return;
        }
        if (chunk.type === 'text-end') {
          const rest = gate.flush();
          if (rest) controller.enqueue({ type: 'text-delta', id: chunk.id, text: rest });
        }
        controller.enqueue(chunk);
      },
    });

  let usage = { inputTokens: 0, outputTokens: 0 };

  return createUIMessageStream<OmegaUIMessage>({
    originalMessages: messages,
    onError: () => texts.error,
    execute: async ({ writer }) => {
      const writeSources = () =>
        writer.write({
          type: 'data-sources',
          id: 'sources',
          data: { items: [...known.values()].map(({ id, title, url }) => ({ id, title, url: url ?? null })) },
        });

      const tools = createTools({
        db,
        bot,
        conversation,
        chunks,
        notify,
        onSources: (sources) => {
          for (const s of sources) known.set(s.id, s);
          writeSources();
        },
      });

      writer.write({ type: 'start' });
      writeSources();

      const result = streamText({
        model: deps.model,
        instructions: {
          role: 'system',
          content: buildSystemPrompt(bot),
          providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } },
        },
        messages: await convertToModelMessages<OmegaUIMessage>(messages, {
          tools,
          ignoreIncompleteToolCalls: true,
          convertDataPart: (part) =>
            part.type === 'data-context'
              ? { type: 'text', text: buildTurnContext({ ...part.data, today: new Date(part.data.date) }) }
              : undefined,
        }),
        tools,
        stopWhen: [isStepCount(5), hasToolCall('show_options')],
        experimental_transform: guard,
        providerOptions: {
          // Low effort keeps the first words fast; a support answer rarely needs deep reasoning.
          anthropic: { effort: 'low' },
          // If the chosen model is unavailable, the gateway tries the next one instead of failing.
          gateway: { models: fallbackModels(bot.model) },
        },
        onEnd: ({ totalUsage }) => {
          usage = {
            inputTokens: totalUsage.inputTokens ?? 0,
            outputTokens: totalUsage.outputTokens ?? 0,
          };
        },
      });

      writer.merge(
        toUIMessageStream({
          stream: result.stream,
          sendStart: false,
          sendReasoning: false,
          onEnd: ({ outcome }) => writer.setOutcome(outcome),
        }),
      );
    },
    onEnd: async ({ messages: all }) => {
      await Promise.all(violations);
      await repo.saveMessages(db, conversation.id, all);
      if (isNewQuestion) await repo.addUsage(db, bot.id, { messages: 1, ...usage }, now());
    },
  });
}
