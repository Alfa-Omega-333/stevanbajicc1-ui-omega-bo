import { createUIMessageStreamResponse, type LanguageModel, type UIMessage } from 'ai';
import { z } from 'zod';
import { hashIp, hashVisitor } from '@/lib/auth/session';
import type { Db } from '@/lib/db/client';
import * as repo from '@/lib/db/repo';
import { isOriginAllowed } from '@/lib/net/origin';
import { ChatInputError } from './incoming';
import { teamAlertable } from './prompt';
import { createChatStream, type Notifier } from './respond';

export type HandlerDeps = {
  db: Db;
  secret: string;
  /** The address of this app; its own pages may always show any bot (admin preview, demo page). */
  selfOrigin: string;
  /** True when the stand-in model is answering instead of a real one. */
  demo: boolean;
  resolveModel: (bot: repo.Bot) => LanguageModel;
  notify: Notifier;
  now?: () => Date;
};

/** What the browser is allowed to know about a bot. */
export type PublicBot = {
  id: string;
  name: string;
  businessName: string;
  language: 'sr' | 'en';
  greeting: string;
  suggestions: string[];
  accentColor: string;
  position: 'left' | 'right';
  theme: 'light' | 'dark';
  privacyUrl: string | null;
  /**
   * How the visitor reaches a person: whether the bot can alert the team (never the address it
   * alerts), and the phone and e-mail the bot gives out to visitors anyway.
   */
  contact: { team: boolean; phone: string | null; email: string | null };
  demo: boolean;
};

const json = (status: number, body: unknown) => Response.json(body, { status });
const fail = (status: number, error: string) => json(status, { error });

const visitorId = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);
const botId = z.string().regex(/^bot_[A-Za-z0-9]{6,32}$/);
const conversationId = z.string().regex(/^c_[A-Za-z0-9]{10,40}$/);

async function readJson(request: Request): Promise<unknown> {
  try {
    const text = await request.text();
    if (text.length > 100_000) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function clientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

function toPublicBot(bot: repo.Bot, demo: boolean, canSend: boolean): PublicBot {
  return {
    id: bot.id,
    name: bot.name,
    businessName: bot.businessName,
    language: bot.language,
    greeting: bot.greeting,
    suggestions: bot.suggestions,
    accentColor: bot.accentColor,
    position: bot.position,
    theme: bot.theme,
    privacyUrl: bot.privacyUrl,
    contact: { team: teamAlertable(bot, canSend), phone: bot.handoffPhone, email: bot.handoffEmail },
    demo,
  };
}

/** The context block is for the model; the browser only needs the visible parts. */
function forBrowser(messages: UIMessage[]): UIMessage[] {
  return messages.map((m) => ({ ...m, parts: m.parts.filter((p) => p.type !== 'data-context') }));
}

async function activeBot(db: Db, id: string): Promise<repo.Bot | null> {
  const bot = await repo.getBot(db, id);
  return bot && bot.active ? bot : null;
}

// ---------- POST /api/session ----------

const sessionSchema = z.object({
  botId,
  visitorId,
  parentOrigin: z.string().max(300).nullish(),
  pageUrl: z.string().max(600).nullish(),
  /** True when the visitor pressed "new conversation". */
  fresh: z.boolean().optional(),
});

export async function handleSession(deps: HandlerDeps, request: Request): Promise<Response> {
  const parsed = sessionSchema.safeParse(await readJson(request));
  if (!parsed.success) return fail(400, 'bad_request');
  const input = parsed.data;

  const bot = await activeBot(deps.db, input.botId);
  if (!bot) return fail(404, 'bot_not_found');
  if (!isOriginAllowed(bot.allowedOrigins, input.parentOrigin ?? null, deps.selfOrigin)) {
    return fail(403, 'origin_not_allowed');
  }

  const limit = await repo.hitRateLimit(deps.db, `session:${hashIp(clientIp(request), deps.secret)}`, {
    limit: 60, windowSeconds: 60, now: deps.now?.(),
  });
  if (!limit.allowed) return fail(429, 'too_many_requests');

  const visitorHash = hashVisitor(input.visitorId, deps.secret);
  const existing = input.fresh ? null : await repo.latestConversationForVisitor(deps.db, bot.id, visitorHash);
  const conversation =
    existing ?? (await repo.startConversation(deps.db, { botId: bot.id, visitorHash, pageUrl: input.pageUrl ?? null }));

  return json(200, {
    bot: toPublicBot(bot, deps.demo, deps.notify.canSend !== false),
    conversationId: conversation.id,
    messages: forBrowser(await repo.loadMessages(deps.db, conversation.id)),
  });
}

// ---------- POST /api/chat ----------

const chatSchema = z.object({
  botId,
  visitorId,
  conversationId,
  page: z.enum(['sr', 'sr-Cyrl', 'en']).optional(),
  message: z.object({
    id: z.string().max(64),
    role: z.enum(['user', 'assistant']),
    parts: z.array(z.looseObject({ type: z.string() })).max(40),
  }),
});

export async function handleChat(deps: HandlerDeps, request: Request): Promise<Response> {
  const parsed = chatSchema.safeParse(await readJson(request));
  if (!parsed.success) return fail(400, 'bad_request');
  const input = parsed.data;

  const visitorHash = hashVisitor(input.visitorId, deps.secret);
  const now = deps.now?.();
  // One round trip instead of four: the visitor waits for these before the model is asked.
  // A request for a missing bot or conversation still counts toward the limits, which only
  // makes probing slower.
  const [bot, conversation, perVisitor, perIp] = await Promise.all([
    activeBot(deps.db, input.botId),
    repo.getConversationForVisitor(deps.db, input.conversationId, input.botId, visitorHash),
    repo.hitRateLimit(deps.db, `chat:v:${input.botId}:${visitorHash}`, { limit: 12, windowSeconds: 60, now }),
    repo.hitRateLimit(deps.db, `chat:ip:${hashIp(clientIp(request), deps.secret)}`, { limit: 40, windowSeconds: 60, now }),
  ]);
  if (!bot) return fail(404, 'bot_not_found');
  if (!conversation) return fail(404, 'conversation_not_found');
  if (!perVisitor.allowed || !perIp.allowed) return fail(429, 'too_many_requests');

  try {
    const stream = await createChatStream(
      { db: deps.db, model: deps.resolveModel(bot), notify: deps.notify, now: deps.now },
      { bot, conversation, incoming: input.message as UIMessage, page: input.page },
    );
    return createUIMessageStreamResponse({ stream });
  } catch (error) {
    if (error instanceof ChatInputError) return fail(400, error.message);
    throw error;
  }
}

// ---------- POST /api/leads ----------

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

const leadSchema = z
  .object({
    botId,
    visitorId,
    conversationId,
    kind: z.enum(['contact', 'booking']),
    name: z.string().trim().min(2).max(120),
    email: z.union([z.email().max(200), z.literal('')]).optional().transform((v) => (v ? v : undefined)),
    phone: z
      .union([z.string().trim().regex(/^[+\d][\d\s\-()/.]{5,30}$/), z.literal('')])
      .optional()
      .transform((v) => (v ? v : undefined)),
    note: optionalText(1000),
    service: optionalText(120),
    preferredTime: optionalText(120),
    consent: z.literal(true),
  })
  .refine((lead) => lead.email || lead.phone, { message: 'contact_required' });

export async function handleLead(deps: HandlerDeps, request: Request): Promise<Response> {
  const parsed = leadSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return json(400, { error: 'bad_request', fields: parsed.error.issues.map((i) => i.path.join('.') || i.message) });
  }
  const input = parsed.data;

  const bot = await activeBot(deps.db, input.botId);
  if (!bot) return fail(404, 'bot_not_found');

  const visitorHash = hashVisitor(input.visitorId, deps.secret);
  const conversation = await repo.getConversationForVisitor(deps.db, input.conversationId, bot.id, visitorHash);
  if (!conversation) return fail(404, 'conversation_not_found');

  const limit = await repo.hitRateLimit(deps.db, `lead:${bot.id}:${visitorHash}`, {
    limit: 5, windowSeconds: 600, now: deps.now?.(),
  });
  if (!limit.allowed) return fail(429, 'too_many_requests');

  const details: Record<string, unknown> = {};
  if (input.service) details.service = input.service;
  if (input.preferredTime) details.preferredTime = input.preferredTime;

  const lead = await repo.createLead(deps.db, {
    botId: bot.id,
    conversationId: conversation.id,
    kind: input.kind,
    name: input.name,
    email: input.email,
    phone: input.phone,
    note: input.note,
    details,
    consent: true,
  });
  await deps.notify({ type: 'lead', bot, lead });
  return json(200, { ok: true });
}
