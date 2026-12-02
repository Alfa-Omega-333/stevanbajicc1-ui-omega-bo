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
import { createSentenceGate, SENTENCE_END } from '@/lib/guard/gate';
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

/**
 * Whether the text a step has shown so far is the answer rather than a preface to a search:
 * two finished sentences, or one long one. A model about to search writes a few words at most
 * ("Let me check."); a note to itself is removed before it gets here.
 */
export function isAnswerSoFar(text: string): boolean {
  const sentences = text.match(SENTENCE_END)?.length ?? 0;
  return sentences >= 2 || (sentences >= 1 && text.trim().length >= 60);
}

/** How many of the latest questions, with their answers, the model is given. */
const MODEL_TURNS = 12;
/** The oldest questions are let go this many at a time, so the start of the prompt stays put and cached. */
const TURN_STEP = 6;

/**
 * The end of a long conversation, cut before a visitor question. A returning visitor continues the
 * same conversation for up to 30 days; resending all of it with every message makes each answer
 * slower and dearer without helping it. The full conversation is still stored and still grounds
 * the guard. The cut moves in steps rather than with every message, so the provider's cache of
 * the conversation keeps working between steps.
 */
export function recentTurns<T extends UIMessage>(messages: T[], maxTurns = MODEL_TURNS, step = TURN_STEP): T[] {
  const starts = messages.flatMap((m, i) => (m.role === 'user' ? [i] : []));
  if (starts.length <= maxTurns) return messages;
  const drop = Math.min(Math.ceil((starts.length - maxTurns) / step) * step, starts.length - 1);
  return messages.slice(starts[drop]);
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
  const notify: Notifier = deps.notify ?? (async () => false);

  const isNewQuestion = turn.incoming.role === 'user';
  // Everything the turn needs from the database, read in one round trip.
  const [stored, chunks, used] = await Promise.all([
    repo.loadMessages(db, conversation.id),
    repo.listChunks(db, bot.id),
    isNewQuestion ? repo.getUsage(db, bot.id, now()) : null,
  ]);
  const history = stored as OmegaUIMessage[];
  const messages = mergeIncoming(history, turn.incoming) as OmegaUIMessage[];
  const lastQuestion = [...messages].reverse().find((m) => m.role === 'user');
  const texts = textsFor(bot, lastQuestion ? textOf(lastQuestion) : null);

  const records: Promise<unknown>[] = [];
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
      records.push(
        repo.logEvent(db, { botId: bot.id, conversationId: conversation.id, kind: 'input_flag', detail: { flags } }),
        repo.markConversation(db, conversation.id, { flagged: true }),
      );
    }
  }
  // The question is stored as the model starts, so it is kept even if the answer fails. The
  // model does not wait for the database; the final save waits for this one, so an older copy
  // can never overwrite the finished conversation.
  records.push(repo.saveMessages(db, conversation.id, messages));
  const recorded = Promise.all(records).then(
    () => undefined,
    (error) => console.error('[chat] Could not store the question:', error instanceof Error ? error.message : error),
  );

  if (used && used.messages >= bot.monthlyMessageLimit) {
    const logged = repo.logEvent(db, { botId: bot.id, conversationId: conversation.id, kind: 'limit_reached' });
    const direct = [bot.handoffPhone, bot.handoffEmail].filter(Boolean).join(' · ');
    return fixedReply(direct ? `${texts.limit} ${texts.contact}: ${direct}` : texts.limit, messages, async (all) => {
      await Promise.all([recorded, logged]);
      await repo.saveMessages(db, conversation.id, all);
    });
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
    // The first words of a step wait here. A step that ends in a search holds only a partial
    // answer or a note to itself ("English reply; no guessing"), and the answer comes after the
    // result; such text is dropped, and since the model does not see it either, it writes the
    // whole answer again and nothing is lost. Once a step has written enough to be the answer
    // itself (see isAnswerSoFar), it streams sentence by sentence, so the visitor does not wait
    // for the last word before seeing the first.
    let held: TextStreamPart<TOOLS>[] = [];
    let stepText = '';
    let live = false;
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
          stepText += text;
          if (!live && isAnswerSoFar(stepText)) live = true;
          if (live) release(controller);
        };
        switch (chunk.type) {
          case 'start-step':
            repeats.nextStep();
            stepText = '';
            live = false;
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
            if (live) release(controller);
            return;
          }
          case 'tool-input-start':
          case 'tool-call':
            // Once the guard has replaced a sentence, its notice must stay: nothing follows it.
            // Text the visitor has already seen stays too, and the rest of its step with it.
            if (chunk.toolName === 'search_knowledge' && !gate.blocked && !live) {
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
        messages: await convertToModelMessages<OmegaUIMessage>(recentTurns(messages), {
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
          anthropic: {
            // Low effort keeps the first words fast; a support answer rarely needs deep reasoning.
            effort: 'low',
            // The system prompt carries its own cache mark. This one asks Anthropic to cache the
            // conversation as well, up to its last message: the step after a search, and the
            // visitor's next question, then read everything before it from the cache.
            cacheControl: { type: 'ephemeral' },
          },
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
      await Promise.all([...violations, recorded]);
      await Promise.all([
        repo.saveMessages(db, conversation.id, all),
        isNewQuestion ? repo.addUsage(db, bot.id, { messages: 1, ...usage }, now()) : null,
      ]);
    },
  });
}
