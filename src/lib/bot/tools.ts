import { tool } from 'ai';
import { z } from 'zod';
import type { Db } from '@/lib/db/client';
import * as repo from '@/lib/db/repo';
import { searchChunks } from '@/lib/knowledge/bm25';
import { formOutputSchema } from './incoming';
import { formsReachTeam, type TurnSource } from './prompt';

export type NotifyEvent =
  | { type: 'handoff'; bot: repo.Bot; conversation: repo.Conversation; summary: string }
  | { type: 'lead'; bot: repo.Bot; lead: repo.Lead };

/**
 * Resolves true only when the message reached the team (an e-mail was accepted for delivery).
 * canSend is false when no e-mail can go out at all (no RESEND_API_KEY): then no bot can alert
 * its team, whatever address it has, and none offers or promises it. Left out, it counts as true.
 */
export type Notifier = ((event: NotifyEvent) => Promise<boolean>) & { canSend?: boolean };

export type ToolContext = {
  db: Db;
  bot: repo.Bot;
  conversation: repo.Conversation;
  chunks: repo.KnowledgeChunk[];
  /** Called with every source the model is shown, so answers can be checked and cited. */
  onSources: (sources: TurnSource[]) => void;
  notify: Notifier;
};

export function findSources(chunks: repo.KnowledgeChunk[], query: string, limit = 4): TurnSource[] {
  const byId = new Map(chunks.map((c) => [c.id, c]));
  return searchChunks(chunks, query, { limit }).map((hit) => {
    const chunk = byId.get(hit.id)!;
    return { id: chunk.id, title: chunk.title, text: chunk.text, url: chunk.url };
  });
}

/**
 * Sources for a new question. What the question itself matches comes first; the
 * question before it only fills the remaining places, so a follow-up such as
 * "and on Saturday?" still finds its subject without a new topic being
 * answered from the old one.
 */
export function findSourcesForTurn(
  chunks: repo.KnowledgeChunk[],
  question: string,
  previousQuestion: string | null,
  limit = 4,
): TurnSource[] {
  const own = findSources(chunks, question, limit);
  if (!previousQuestion || own.length >= limit) return own;
  const seen = new Set(own.map((source) => source.id));
  const extra = findSources(chunks, `${question} ${previousQuestion}`, limit).filter((source) => !seen.has(source.id));
  return [...own, ...extra].slice(0, limit);
}

export function createTools(ctx: ToolContext) {
  return {
    search_knowledge: tool({
      description:
        "Search the business's published content. Returns matching passages with ids to cite. Use short keyword queries in the language of the content.",
      inputSchema: z.object({ query: z.string().min(2).max(200) }),
      execute: async ({ query }) => {
        const sources = findSources(ctx.chunks, query);
        ctx.onSources(sources);
        if (sources.length === 0) return { results: [], note: 'Nothing in the content matches these words.' };
        return { results: sources.map(({ id, title, text }) => ({ id, title, text })) };
      },
    }),

    show_options: tool({
      description:
        'Show the visitor two to five short tappable choices. Use when their next step is picking from a short list. Stop after calling it; their choice arrives as their next message.',
      inputSchema: z.object({ options: z.array(z.string().min(1).max(60)).min(2).max(5) }),
      execute: async () => ({ shown: true }),
    }),

    // No execute: the browser shows the form and reports back when the visitor sends or closes it.
    open_form: tool({
      description:
        'Show a form where the visitor leaves their name and contact details. kind "contact" for a call-back or an offer, "booking" for an appointment request. The result says whether they sent it.',
      inputSchema: z.object({
        kind: z.enum(['contact', 'booking']),
        reason: z.string().min(2).max(200).describe('What the visitor wants, in their language. Shown to the team.'),
        service: z.string().max(120).optional().describe('The service they asked about, if any.'),
      }),
      outputSchema: formOutputSchema,
    }),

    handoff_to_human: tool({
      description:
        'Pass this conversation to the team because the visitor needs a person. Returns whether the team was alerted (status "team_notified" or "no_channel") and how the visitor can reach the team directly.',
      inputSchema: z.object({ summary: z.string().min(3).max(600) }),
      execute: async ({ summary }) => {
        await repo.markConversation(ctx.db, ctx.conversation.id, { needsHuman: true });
        await repo.logEvent(ctx.db, {
          botId: ctx.bot.id,
          conversationId: ctx.conversation.id,
          kind: 'handoff',
          detail: { summary },
        });
        const reached = await ctx.notify({ type: 'handoff', bot: ctx.bot, conversation: ctx.conversation, summary });
        const direct = { phone: ctx.bot.handoffPhone, email: ctx.bot.handoffEmail };
        if (reached) return { status: 'team_notified' as const, ...direct };
        // Without a notification address (or when the e-mail fails) the conversation is only
        // marked in the panel, so the visitor must not be told that anyone knows.
        return {
          status: 'no_channel' as const,
          ...direct,
          note: `Nobody on the team was alerted. Do not say the team was notified or will get in touch. Ask the visitor to call or write directly using the phone or e-mail here; if there is neither, ${
            formsReachTeam(ctx.bot) ? 'offer the contact form' : 'say that you cannot reach the team from this chat'
          }.`,
        };
      },
    }),

    log_unanswered: tool({
      description: 'Record a question that the business content does not answer.',
      inputSchema: z.object({ question: z.string().min(2).max(300) }),
      execute: async ({ question }) => {
        await repo.logEvent(ctx.db, {
          botId: ctx.bot.id,
          conversationId: ctx.conversation.id,
          kind: 'unanswered',
          detail: { question },
        });
        return { logged: true };
      },
    }),
  };
}

export type OmegaTools = ReturnType<typeof createTools>;

/** Every tool by name, in the order createTools defines them. */
export const TOOL_NAMES = [
  'search_knowledge',
  'show_options',
  'open_form',
  'handoff_to_human',
  'log_unanswered',
] as const satisfies readonly (keyof OmegaTools)[];
