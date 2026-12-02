import { randomBytes } from 'node:crypto';
import type { UIMessage } from 'ai';
import { chunkText } from '@/lib/knowledge/chunk';
import type { Db } from './client';

// ---------- ids ----------

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function randomId(prefix: string, length: number): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return prefix + out;
}

// ---------- bots ----------

export type Bot = {
  id: string;
  name: string;
  businessName: string;
  language: 'sr' | 'en';
  tone: string;
  facts: string;
  rules: string;
  greeting: string;
  suggestions: string[];
  model: string;
  accentColor: string;
  position: 'left' | 'right';
  theme: 'light' | 'dark';
  allowedOrigins: string[];
  notifyEmail: string | null;
  handoffPhone: string | null;
  handoffEmail: string | null;
  privacyUrl: string | null;
  strictAmounts: boolean;
  monthlyMessageLimit: number;
  canary: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type BotRow = {
  id: string; name: string; business_name: string; language: string; tone: string;
  facts: string; rules: string; greeting: string; suggestions: string[]; model: string;
  accent_color: string; position: string; theme: string; allowed_origins: string[];
  notify_email: string | null; handoff_phone: string | null; handoff_email: string | null;
  privacy_url: string | null; strict_amounts: boolean; monthly_message_limit: number;
  canary: string; active: boolean; created_at: Date; updated_at: Date;
};

const toBot = (r: BotRow): Bot => ({
  id: r.id,
  name: r.name,
  businessName: r.business_name,
  language: r.language === 'en' ? 'en' : 'sr',
  tone: r.tone,
  facts: r.facts,
  rules: r.rules,
  greeting: r.greeting,
  suggestions: r.suggestions,
  model: r.model,
  accentColor: r.accent_color,
  position: r.position === 'left' ? 'left' : 'right',
  theme: r.theme === 'dark' ? 'dark' : 'light',
  allowedOrigins: r.allowed_origins,
  notifyEmail: r.notify_email,
  handoffPhone: r.handoff_phone,
  handoffEmail: r.handoff_email,
  privacyUrl: r.privacy_url,
  strictAmounts: r.strict_amounts,
  monthlyMessageLimit: r.monthly_message_limit,
  canary: r.canary,
  active: r.active,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export type BotPatch = Partial<
  Omit<Bot, 'id' | 'canary' | 'createdAt' | 'updatedAt'>
>;

const BOT_COLUMNS: Record<keyof BotPatch, { column: string; json?: boolean }> = {
  name: { column: 'name' },
  businessName: { column: 'business_name' },
  language: { column: 'language' },
  tone: { column: 'tone' },
  facts: { column: 'facts' },
  rules: { column: 'rules' },
  greeting: { column: 'greeting' },
  suggestions: { column: 'suggestions', json: true },
  model: { column: 'model' },
  accentColor: { column: 'accent_color' },
  position: { column: 'position' },
  theme: { column: 'theme' },
  allowedOrigins: { column: 'allowed_origins', json: true },
  notifyEmail: { column: 'notify_email' },
  handoffPhone: { column: 'handoff_phone' },
  handoffEmail: { column: 'handoff_email' },
  privacyUrl: { column: 'privacy_url' },
  strictAmounts: { column: 'strict_amounts' },
  monthlyMessageLimit: { column: 'monthly_message_limit' },
  active: { column: 'active' },
};

export async function createBot(
  db: Db,
  input: { name: string; businessName: string } & BotPatch,
): Promise<Bot> {
  const id = randomId('bot_', 16);
  const canary = `OMG-${randomBytes(4).toString('hex')}`;
  await db.query('insert into bots (id, name, business_name, canary) values ($1, $2, $3, $4)', [
    id, input.name, input.businessName, canary,
  ]);
  const rest: BotPatch = { ...input };
  delete rest.name;
  delete rest.businessName;
  const bot = Object.keys(rest).length ? await updateBot(db, id, rest) : await getBot(db, id);
  if (!bot) throw new Error('Bot was not created');
  return bot;
}

export async function getBot(db: Db, id: string): Promise<Bot | null> {
  const rows = await db.query<BotRow>('select * from bots where id = $1', [id]);
  return rows[0] ? toBot(rows[0]) : null;
}

export async function listBots(db: Db): Promise<Bot[]> {
  const rows = await db.query<BotRow>('select * from bots order by created_at desc, id');
  return rows.map(toBot);
}

export async function updateBot(db: Db, id: string, patch: BotPatch): Promise<Bot | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const key of Object.keys(patch) as (keyof BotPatch)[]) {
    const spec = BOT_COLUMNS[key];
    if (!spec || patch[key] === undefined) continue;
    params.push(spec.json ? JSON.stringify(patch[key]) : patch[key]);
    // JSON is sent as text and turned into JSON by the database. Sent any other
    // way, one of the two engines stores it as a quoted string instead of an object.
    sets.push(`${spec.column} = $${params.length}${spec.json ? '::text::jsonb' : ''}`);
  }
  if (sets.length) {
    params.push(id);
    await db.query(`update bots set ${sets.join(', ')}, updated_at = now() where id = $${params.length}`, params);
  }
  return getBot(db, id);
}

export async function deleteBot(db: Db, id: string): Promise<void> {
  await db.query('delete from bots where id = $1', [id]);
}

// ---------- knowledge ----------

export type Source = {
  id: number; botId: string; kind: 'text' | 'url'; title: string;
  url: string | null; chars: number; createdAt: Date;
};

export type KnowledgeChunk = {
  id: number; sourceId: number; title: string; url: string | null; text: string;
};

export async function addSource(
  db: Db,
  botId: string,
  input: { kind: 'text' | 'url'; title: string; url?: string | null; content: string },
): Promise<Source> {
  const rows = await db.query<{ id: number; created_at: Date }>(
    'insert into sources (bot_id, kind, title, url, content) values ($1, $2, $3, $4, $5) returning id, created_at',
    [botId, input.kind, input.title, input.url ?? null, input.content],
  );
  const sourceId = rows[0].id;
  for (const chunk of chunkText(input.content)) {
    await db.query('insert into chunks (bot_id, source_id, heading, text) values ($1, $2, $3, $4)', [
      botId, sourceId, chunk.heading, chunk.text,
    ]);
  }
  return {
    id: sourceId, botId, kind: input.kind, title: input.title,
    url: input.url ?? null, chars: input.content.length, createdAt: rows[0].created_at,
  };
}

export async function listSources(db: Db, botId: string): Promise<Source[]> {
  const rows = await db.query<{
    id: number; bot_id: string; kind: string; title: string; url: string | null;
    chars: number; created_at: Date;
  }>(
    'select id, bot_id, kind, title, url, length(content) as chars, created_at from sources where bot_id = $1 order by id desc',
    [botId],
  );
  return rows.map((r) => ({
    id: r.id, botId: r.bot_id, kind: r.kind === 'url' ? 'url' : 'text', title: r.title,
    url: r.url, chars: r.chars, createdAt: r.created_at,
  }));
}

export async function deleteSource(db: Db, botId: string, sourceId: number): Promise<void> {
  await db.query('delete from sources where id = $1 and bot_id = $2', [sourceId, botId]);
}

export async function listChunks(db: Db, botId: string): Promise<KnowledgeChunk[]> {
  const rows = await db.query<{
    id: number; source_id: number; heading: string | null; text: string;
    source_title: string; url: string | null;
  }>(
    `select c.id, c.source_id, c.heading, c.text, s.title as source_title, s.url
       from chunks c join sources s on s.id = c.source_id
      where c.bot_id = $1 order by c.id`,
    [botId],
  );
  return rows.map((r) => ({
    id: r.id,
    sourceId: r.source_id,
    title: r.heading ? `${r.source_title} – ${r.heading}` : r.source_title,
    url: r.url,
    text: r.text,
  }));
}

// ---------- conversations ----------

export type Conversation = {
  id: string; botId: string; visitorHash: string; pageUrl: string | null;
  needsHuman: boolean; flagged: boolean; messageCount: number;
  startedAt: Date; lastMessageAt: Date;
};

type ConversationRow = {
  id: string; bot_id: string; visitor_hash: string; page_url: string | null;
  needs_human: boolean; flagged: boolean; message_count: number;
  started_at: Date; last_message_at: Date;
};

const toConversation = (r: ConversationRow): Conversation => ({
  id: r.id, botId: r.bot_id, visitorHash: r.visitor_hash, pageUrl: r.page_url,
  needsHuman: r.needs_human, flagged: r.flagged, messageCount: r.message_count,
  startedAt: r.started_at, lastMessageAt: r.last_message_at,
});

export async function startConversation(
  db: Db,
  input: { botId: string; visitorHash: string; pageUrl?: string | null },
): Promise<Conversation> {
  const id = randomId('c_', 22);
  const rows = await db.query<ConversationRow>(
    'insert into conversations (id, bot_id, visitor_hash, page_url) values ($1, $2, $3, $4) returning *',
    [id, input.botId, input.visitorHash, input.pageUrl ?? null],
  );
  return toConversation(rows[0]);
}

export async function getConversation(db: Db, id: string): Promise<Conversation | null> {
  const rows = await db.query<ConversationRow>('select * from conversations where id = $1', [id]);
  return rows[0] ? toConversation(rows[0]) : null;
}

export async function getConversationForVisitor(
  db: Db, id: string, botId: string, visitorHash: string,
): Promise<Conversation | null> {
  const rows = await db.query<ConversationRow>(
    'select * from conversations where id = $1 and bot_id = $2 and visitor_hash = $3',
    [id, botId, visitorHash],
  );
  return rows[0] ? toConversation(rows[0]) : null;
}

export async function latestConversationForVisitor(
  db: Db, botId: string, visitorHash: string, maxAgeDays = 30,
): Promise<Conversation | null> {
  const rows = await db.query<ConversationRow>(
    `select * from conversations
      where bot_id = $1 and visitor_hash = $2
        and last_message_at > now() - ($3 || ' days')::interval
      order by last_message_at desc limit 1`,
    [botId, visitorHash, String(maxAgeDays)],
  );
  return rows[0] ? toConversation(rows[0]) : null;
}

export async function listConversations(db: Db, botId: string, limit = 100): Promise<Conversation[]> {
  const rows = await db.query<ConversationRow>(
    'select * from conversations where bot_id = $1 and message_count > 0 order by last_message_at desc limit $2',
    [botId, limit],
  );
  return rows.map(toConversation);
}

export async function markConversation(
  db: Db, id: string, patch: { needsHuman?: boolean; flagged?: boolean },
): Promise<void> {
  if (patch.needsHuman !== undefined) {
    await db.query('update conversations set needs_human = $1 where id = $2', [patch.needsHuman, id]);
  }
  if (patch.flagged !== undefined) {
    await db.query('update conversations set flagged = $1 where id = $2', [patch.flagged, id]);
  }
}

/** Rows per insert statement; five parameters each stays far below the Postgres limit. */
const MESSAGE_BATCH = 200;

/**
 * Stores the whole conversation. One statement per 200 messages, not one per message: every
 * statement is a round trip to the database, and a visitor waits for this before each answer.
 */
export async function saveMessages(db: Db, conversationId: string, messages: UIMessage[]): Promise<void> {
  // One row per id; when an id comes twice, the later one wins, as it did when rows were written one by one.
  const lastIndex = new Map<string, number>();
  messages.forEach((m, position) => lastIndex.set(m.id, position));
  const rows = messages.flatMap((m, position) => (lastIndex.get(m.id) === position ? [{ m, position }] : []));

  for (let start = 0; start < rows.length; start += MESSAGE_BATCH) {
    const batch = rows.slice(start, start + MESSAGE_BATCH);
    const params: unknown[] = [conversationId];
    const values = batch.map(({ m, position }) => {
      params.push(m.id, position, m.role, JSON.stringify(m.parts));
      const n = params.length;
      return `($${n - 3}, $1, $${n - 2}::int, $${n - 1}, $${n}::text::jsonb)`;
    });
    await db.query(
      `insert into messages (id, conversation_id, position, role, parts)
       values ${values.join(', ')}
       on conflict (conversation_id, id)
       do update set position = excluded.position, role = excluded.role, parts = excluded.parts`,
      params,
    );
  }
  await db.query(
    `update conversations
        set message_count = (select count(*)::int from messages where conversation_id = $1),
            last_message_at = now()
      where id = $1`,
    [conversationId],
  );
}

export async function loadMessages(db: Db, conversationId: string): Promise<UIMessage[]> {
  const rows = await db.query<{ id: string; role: UIMessage['role']; parts: UIMessage['parts'] }>(
    'select id, role, parts from messages where conversation_id = $1 order by position',
    [conversationId],
  );
  return rows.map((r) => ({ id: r.id, role: r.role, parts: r.parts }));
}

// ---------- leads ----------

export type LeadKind = 'contact' | 'booking' | 'handoff';

export type Lead = {
  id: number; botId: string; conversationId: string | null; kind: LeadKind;
  name: string; email: string | null; phone: string | null; note: string | null;
  details: Record<string, unknown>; consent: boolean; status: string; createdAt: Date;
};

type LeadRow = {
  id: number; bot_id: string; conversation_id: string | null; kind: LeadKind; name: string;
  email: string | null; phone: string | null; note: string | null;
  details: Record<string, unknown>; consent: boolean; status: string; created_at: Date;
};

const toLead = (r: LeadRow): Lead => ({
  id: r.id, botId: r.bot_id, conversationId: r.conversation_id, kind: r.kind, name: r.name,
  email: r.email, phone: r.phone, note: r.note, details: r.details, consent: r.consent,
  status: r.status, createdAt: r.created_at,
});

export async function createLead(
  db: Db,
  input: {
    botId: string; conversationId?: string | null; kind: LeadKind; name: string;
    email?: string | null; phone?: string | null; note?: string | null;
    details?: Record<string, unknown>; consent: boolean;
  },
): Promise<Lead> {
  const rows = await db.query<LeadRow>(
    `insert into leads (bot_id, conversation_id, kind, name, email, phone, note, details, consent)
     values ($1, $2, $3, $4, $5, $6, $7, $8::text::jsonb, $9) returning *`,
    [
      input.botId, input.conversationId ?? null, input.kind, input.name, input.email ?? null,
      input.phone ?? null, input.note ?? null, JSON.stringify(input.details ?? {}), input.consent,
    ],
  );
  return toLead(rows[0]);
}

export async function listLeads(db: Db, botId: string, limit = 500): Promise<Lead[]> {
  const rows = await db.query<LeadRow>(
    'select * from leads where bot_id = $1 order by id desc limit $2',
    [botId, limit],
  );
  return rows.map(toLead);
}

export async function setLeadStatus(db: Db, botId: string, leadId: number, status: string): Promise<void> {
  await db.query('update leads set status = $1 where id = $2 and bot_id = $3', [status, leadId, botId]);
}

// ---------- events ----------

export type EventKind = 'guard_violation' | 'input_flag' | 'unanswered' | 'limit_reached' | 'handoff';

export type BotEvent = {
  id: number; botId: string; conversationId: string | null; kind: EventKind;
  detail: Record<string, unknown>; createdAt: Date;
};

export async function logEvent(
  db: Db,
  input: { botId: string; conversationId?: string | null; kind: EventKind; detail?: Record<string, unknown> },
): Promise<void> {
  await db.query(
    'insert into events (bot_id, conversation_id, kind, detail) values ($1, $2, $3, $4::text::jsonb)',
    [input.botId, input.conversationId ?? null, input.kind, JSON.stringify(input.detail ?? {})],
  );
}

export async function listEvents(
  db: Db, botId: string, options: { kind?: EventKind; limit?: number } = {},
): Promise<BotEvent[]> {
  const rows = await db.query<{
    id: number; bot_id: string; conversation_id: string | null; kind: EventKind;
    detail: Record<string, unknown>; created_at: Date;
  }>(
    `select * from events where bot_id = $1 and ($2::text is null or kind = $2)
      order by id desc limit $3`,
    [botId, options.kind ?? null, options.limit ?? 200],
  );
  return rows.map((r) => ({
    id: r.id, botId: r.bot_id, conversationId: r.conversation_id, kind: r.kind,
    detail: r.detail, createdAt: r.created_at,
  }));
}

// ---------- rate limit ----------

export async function hitRateLimit(
  db: Db,
  key: string,
  options: { limit: number; windowSeconds: number; now?: Date },
): Promise<{ allowed: boolean; count: number }> {
  const now = options.now ?? new Date();
  const windowMs = options.windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const rows = await db.query<{ count: number }>(
    `insert into rate_hits (key, window_start, count) values ($1, $2, 1)
     on conflict (key, window_start) do update set count = rate_hits.count + 1
     returning count`,
    [key, windowStart.toISOString()],
  );
  // Old windows are useless once they have passed; tidy up now and then.
  if (Math.random() < 0.02) {
    await db.query("delete from rate_hits where window_start < now() - interval '1 day'");
  }
  const count = rows[0].count;
  return { allowed: count <= options.limit, count };
}

// ---------- usage ----------

export type Usage = { messages: number; inputTokens: number; outputTokens: number };

const monthOf = (date: Date) => date.toISOString().slice(0, 7);

export async function addUsage(db: Db, botId: string, usage: Usage, at: Date = new Date()): Promise<void> {
  await db.query(
    `insert into usage_monthly (bot_id, month, messages, input_tokens, output_tokens)
     values ($1, $2, $3, $4, $5)
     on conflict (bot_id, month) do update set
       messages = usage_monthly.messages + excluded.messages,
       input_tokens = usage_monthly.input_tokens + excluded.input_tokens,
       output_tokens = usage_monthly.output_tokens + excluded.output_tokens`,
    [botId, monthOf(at), usage.messages, usage.inputTokens, usage.outputTokens],
  );
}

export async function getUsage(db: Db, botId: string, at: Date = new Date()): Promise<Usage> {
  const rows = await db.query<{ messages: number; input_tokens: string; output_tokens: string }>(
    'select messages, input_tokens::text, output_tokens::text from usage_monthly where bot_id = $1 and month = $2',
    [botId, monthOf(at)],
  );
  if (!rows[0]) return { messages: 0, inputTokens: 0, outputTokens: 0 };
  return {
    messages: rows[0].messages,
    inputTokens: Number(rows[0].input_tokens),
    outputTokens: Number(rows[0].output_tokens),
  };
}
