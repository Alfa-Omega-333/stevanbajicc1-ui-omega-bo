import {
  convertToModelMessages,
  createUIMessageStream,
  hasToolCall,
  isStepCount,
  streamText,
  toUIMessageStream,
  type InferUITools,
  type LanguageModel,
  type StopCondition,
  type TextStreamPart,
  type ToolSet,
  type UIMessage,
  type UIMessageChunk,
} from 'ai';
import type { Db } from '@/lib/db/client';
import * as repo from '@/lib/db/repo';
import { createSentenceGate } from '@/lib/guard/gate';
import { classifyInput, type InputFlag } from '@/lib/guard/input';
import { dropInternalNotes } from '@/lib/guard/notes';
import { checkOutput, type GuardContext } from '@/lib/guard/output';
import { detectLanguage } from '@/lib/text/language';
import { mergeIncoming } from './incoming';
import { createRepeatFilter } from './repeats';
import { buildSystemPrompt, buildTurnContext, formsReachTeam, teamAlertable, type TurnSource } from './prompt';
import { createTools, findSourcesForTurn, TOOL_NAMES, type Notifier, type OmegaTools } from './tools';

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
    fallbackTeam: 'Za ovo je najbolje da vas povežem sa našim timom, da dobijete tačan odgovor.',
    fallbackForm: 'Za tačan odgovor na ovo najbolje je da ostavite kontakt kroz formu.',
    fallbackDirect: (phone: string | null, email: string | null) =>
      `Za tačan odgovor na ovo ${[phone && `pozovite nas na ${phone}`, email && `pišite nam na ${email}`].filter(Boolean).join(' ili ')}.`,
    fallbackNone: 'Na ovo ne mogu pouzdano da odgovorim. Za tačan odgovor obratite nam se direktno.',
    limit: 'Trenutno ne mogu da odgovorim na nove poruke. Molimo vas da nas kontaktirate direktno.',
    error: 'Došlo je do greške. Pokušajte ponovo za koji trenutak.',
    contact: 'Kontakt',
  },
  en: {
    fallbackTeam: 'For this it is best that I connect you with our team, so you get an exact answer.',
    fallbackForm: 'For an exact answer to this, please leave your contact through the form.',
    fallbackDirect: (phone: string | null, email: string | null) =>
      `For an exact answer to this, please ${[phone && `call us at ${phone}`, email && `write to us at ${email}`].filter(Boolean).join(' or ')}.`,
    fallbackNone: 'I cannot answer this reliably. Please contact us directly for an exact answer.',
    limit: 'I cannot answer new messages right now. Please contact us directly.',
    error: 'Something went wrong. Please try again in a moment.',
    contact: 'Contact',
  },
} as const;

/**
 * The sentence shown in place of one the guard stopped. It never promises a person the bot
 * cannot reach: without a notification address it gives the direct contact instead.
 */
export function guardFallback(bot: repo.Bot, texts: (typeof TEXTS)['sr' | 'en']): string {
  if (teamAlertable(bot)) return texts.fallbackTeam;
  if (formsReachTeam(bot)) return texts.fallbackForm;
  if (bot.handoffPhone || bot.handoffEmail) return texts.fallbackDirect(bot.handoffPhone, bot.handoffEmail);
  return texts.fallbackNone;
}

/** Fixed texts in the language of the visitor's question when it is clear, else in the bot's. */
function textsFor(bot: repo.Bot, question: string | null) {
  return TEXTS[(question && detectLanguage(question)) || bot.language];
}

/** The tools the model is offered: a form or a handoff that would reach nobody is left out. */
export function activeToolNames(bot: repo.Bot): (keyof OmegaTools)[] | undefined {
  const off = new Set<keyof OmegaTools>();
  if (!formsReachTeam(bot)) off.add('open_form');
  if (!teamAlertable(bot)) off.add('handoff_to_human');
  return off.size ? TOOL_NAMES.filter((name) => !off.has(name)) : undefined;
}

const FALLBACKS: Record<string, string[]> = {
  'anthropic/claude-opus-5.5': ['anthropic/claude-sonnet-5.5'],
  'anthropic/claude-sonnet-5.5': ['anthropic/claude-opus-5.5'],
  'anthropic/claude-haiku-5.5': ['anthropic/claude-sonnet-5.5'],
};

export function fallbackModels(model: string): string[] {
  return FALLBACKS[model] ?? [];
}

/**
 * log_unanswered only records the question; its result tells the model nothing new. When the
 * model already wrote its answer in the same step, a further step would only say it again in
 * other words, which the visitor would then see twice.
 */
export const answeredAndLogged: StopCondition<OmegaTools> = ({ steps }) => {
  const last = steps.at(-1);
  return (
    !!last &&
    last.text.trim().length > 0 &&
    last.toolCalls.length > 0 &&
    last.toolCalls.every((call) => call.toolName === 'log_unanswered')
  );
};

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
  const notify: Notifier = deps.notify ?? (async () => false);

  const history = (await repo.loadMessages(db, conversation.id)) as OmegaUIMessage[];
  const messages = mergeIncoming(history, turn.incoming) as OmegaUIMessage[];
  const lastQuestion = [...messages].reverse().find((m) => m.role === 'user');
  const texts = textsFor(bot, lastQuestion ? textOf(lastQuestion) : null);
  const chunks = await repo.listChunks(db, bot.id);
  const isNewQuestion = turn.incoming.role === 'user';

  if (isNewQuestion) {
    const question = messages.at(-1)!;
    const previousQuestion = [...history].reverse().find((m) => m.role === 'user');
    const { flags } = classifyInput(textOf(question));
    // Follow-ups such as "and on Saturday?" only make sense together with the question before.
    const sources = findSourcesForTurn(chunks, textOf(question), previousQuestion ? textOf(previousQuestion) : null);
    question.parts.push({
      type: 'data-context',
      data: { sources, flags, date: now().toISOString() },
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
    fallback: guardFallback(bot, texts),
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

  // Text the model repeats after a tool call is dropped before the check, so it is neither
  // shown twice nor counted twice.
  const repeats = createRepeatFilter();

  // A note the model writes to itself ("Visitor wrote in Cyrillic", "LANGUAGE FIRST", a block
  // or tool name) is left out wherever it appears, and recorded for the panel.
  const withoutNotes = (text: string): string => {
    if (!text) return text;
    const { kept, dropped } = dropInternalNotes(text);
    if (dropped.length) {
      violations.push(
        repo.logEvent(db, {
          botId: bot.id,
          conversationId: conversation.id,
          kind: 'guard_violation',
          detail: { kind: 'internal_note', detail: dropped.join(' … ') },
        }),
      );
    }
    return kept;
  };

  const guard = <TOOLS extends ToolSet>() => {
    // A text part is opened only once it has something to show. A step whose text was all
    // dropped then leaves no empty part behind, which the model API would refuse next turn.
    const unopened = new Map<string, TextStreamPart<TOOLS>>();
    // The text of a step waits here until the step ends. A step that ends in a search holds only
    // a partial answer or a note to itself ("English reply; no guessing"), and the answer comes
    // after the result. Its text is then dropped; the model does not see it either, so it writes
    // the whole answer again and nothing is lost.
    let held: TextStreamPart<TOOLS>[] = [];
    const release = (controller: TransformStreamDefaultController<TextStreamPart<TOOLS>>) => {
      for (const part of held) controller.enqueue(part);
      held = [];
    };
    return new TransformStream<TextStreamPart<TOOLS>, TextStreamPart<TOOLS>>({
      transform(chunk, controller) {
        const show = (id: string, text: string, from?: TextStreamPart<TOOLS> & { type: 'text-delta' }) => {
          if (!text) return;
          const start = unopened.get(id);
          if (start) {
            held.push(start);
            unopened.delete(id);
          }
          held.push(from ? { ...from, text } : { type: 'text-delta', id, text });
        };
        switch (chunk.type) {
          case 'start-step':
            repeats.nextStep();
            break;
          case 'text-start':
            unopened.set(chunk.id, chunk);
            return;
          case 'text-delta': {
            const fresh = withoutNotes(repeats.push(chunk.text));
            if (fresh) show(chunk.id, gate.push(fresh), chunk);
            return;
          }
          case 'text-end': {
            const rest = withoutNotes(repeats.flush());
            show(chunk.id, (rest ? gate.push(rest) : '') + gate.flush());
            if (!unopened.delete(chunk.id)) held.push(chunk);
            return;
          }
          case 'tool-input-start':
          case 'tool-call':
            // Once the guard has replaced a sentence, its notice must stay: nothing follows it.
            if (chunk.toolName === 'search_knowledge' && !gate.blocked) {
              held = [];
              repeats.discardStep();
            } else {
              release(controller);
            }
            break;
          case 'finish-step':
            release(controller);
            break;
        }
        controller.enqueue(chunk);
      },
      flush(controller) {
        release(controller);
      },
    });
  };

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
        // A form or a handoff that reaches nobody is not offered at all (see activeToolNames).
        activeTools: activeToolNames(bot),
        stopWhen: [isStepCount(5), hasToolCall('show_options'), answeredAndLogged],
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
