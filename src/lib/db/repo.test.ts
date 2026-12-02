import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { UIMessage } from 'ai';
import type { Db } from './client';
import { createTestDb } from './test-db';
import * as repo from './repo';

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

const newBot = () => repo.createBot(db, { name: 'Mila', businessName: 'Salon Lepota' });

describe('bots', () => {
  it('creates a bot with a public id, a hidden marker and sensible defaults', async () => {
    const bot = await newBot();
    expect(bot.id).toMatch(/^bot_[A-Za-z0-9]{16}$/);
    expect(bot.canary).toMatch(/^OMG-[0-9a-f]{8}$/);
    expect(bot.language).toBe('sr');
    expect(bot.theme).toBe('light');
    expect(bot.strictAmounts).toBe(true);
    expect(bot.allowedOrigins).toEqual([]);
    expect(await repo.getBot(db, bot.id)).toEqual(bot);
  });

  it('returns null for an unknown bot', async () => {
    expect(await repo.getBot(db, 'bot_missing')).toBeNull();
  });

  it('updates only the given fields', async () => {
    const bot = await newBot();
    const updated = await repo.updateBot(db, bot.id, {
      greeting: 'Zdravo!',
      allowedOrigins: ['https://salon.rs'],
      suggestions: ['Cenovnik', 'Radno vreme'],
      theme: 'dark',
    });
    expect(updated?.theme).toBe('dark');
    expect(updated?.greeting).toBe('Zdravo!');
    expect(updated?.allowedOrigins).toEqual(['https://salon.rs']);
    expect(updated?.suggestions).toEqual(['Cenovnik', 'Radno vreme']);
    expect(updated?.name).toBe('Mila');
  });
});

describe('knowledge', () => {
  it('splits a source into chunks that carry the source title', async () => {
    const bot = await newBot();
    await repo.addSource(db, bot.id, {
      kind: 'text',
      title: 'O salonu',
      content: '# Cenovnik\nŠišanje 1.500 RSD\n\n# Radno vreme\nPon-pet 9-17',
    });
    const chunks = await repo.listChunks(db, bot.id);
    expect(chunks.map((c) => [c.title, c.text])).toEqual([
      ['O salonu – Cenovnik', 'Šišanje 1.500 RSD'],
      ['O salonu – Radno vreme', 'Pon-pet 9-17'],
    ]);
  });

  it('removes the chunks together with their source', async () => {
    const bot = await newBot();
    const source = await repo.addSource(db, bot.id, { kind: 'text', title: 'A', content: 'Tekst.' });
    await repo.deleteSource(db, bot.id, source.id);
    expect(await repo.listChunks(db, bot.id)).toEqual([]);
    expect(await repo.listSources(db, bot.id)).toEqual([]);
  });

  it('does not delete a source through another bot', async () => {
    const owner = await newBot();
    const other = await newBot();
    const source = await repo.addSource(db, owner.id, { kind: 'text', title: 'A', content: 'Tekst.' });
    await repo.deleteSource(db, other.id, source.id);
    expect(await repo.listSources(db, owner.id)).toHaveLength(1);
  });
});

describe('conversations', () => {
  const message = (id: string, role: 'user' | 'assistant', text: string): UIMessage => ({
    id,
    role,
    parts: [{ type: 'text', text }],
  });

  it('stores messages in order and reads them back unchanged', async () => {
    const bot = await newBot();
    const conversation = await repo.startConversation(db, { botId: bot.id, visitorHash: 'v1' });
    const messages = [message('m1', 'user', 'Zdravo'), message('m2', 'assistant', 'Dobar dan!')];
    await repo.saveMessages(db, conversation.id, messages);
    expect(await repo.loadMessages(db, conversation.id)).toEqual(messages);
  });

  it('updates a message that is saved again instead of duplicating it', async () => {
    const bot = await newBot();
    const conversation = await repo.startConversation(db, { botId: bot.id, visitorHash: 'v1' });
    await repo.saveMessages(db, conversation.id, [message('m1', 'user', 'A'), message('m2', 'assistant', 'B')]);
    await repo.saveMessages(db, conversation.id, [
      message('m1', 'user', 'A'),
      message('m2', 'assistant', 'B, dopunjeno'),
      message('m3', 'user', 'C'),
    ]);
    const stored = await repo.loadMessages(db, conversation.id);
    expect(stored.map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
    expect(stored[1].parts).toEqual([{ type: 'text', text: 'B, dopunjeno' }]);
    expect((await repo.getConversation(db, conversation.id))?.messageCount).toBe(3);
  });

  it('stores a long conversation in a few statements, not one per message', async () => {
    const bot = await newBot();
    const conversation = await repo.startConversation(db, { botId: bot.id, visitorHash: 'v1' });
    const messages = Array.from({ length: 450 }, (_, i) => message(`m${i}`, i % 2 ? 'assistant' : 'user', `Poruka ${i}`));
    let statements = 0;
    const counting = { ...db, query: (sql: string, params?: unknown[]) => (statements++, db.query(sql, params)) } as typeof db;
    await repo.saveMessages(counting, conversation.id, messages);
    // Three inserts of up to 200 rows, then the count.
    expect(statements).toBe(4);
    const stored = await repo.loadMessages(db, conversation.id);
    expect(stored.map((m) => m.id)).toEqual(messages.map((m) => m.id));
    expect((await repo.getConversation(db, conversation.id))?.messageCount).toBe(450);
  });

  it('keeps the later copy when the same message comes twice in one save', async () => {
    const bot = await newBot();
    const conversation = await repo.startConversation(db, { botId: bot.id, visitorHash: 'v1' });
    await repo.saveMessages(db, conversation.id, [message('m1', 'user', 'A'), message('m1', 'user', 'A2'), message('m2', 'assistant', 'B')]);
    const stored = await repo.loadMessages(db, conversation.id);
    expect(stored).toEqual([message('m1', 'user', 'A2'), message('m2', 'assistant', 'B')]);
  });

  it('gives a conversation only to the visitor who started it', async () => {
    const bot = await newBot();
    const conversation = await repo.startConversation(db, { botId: bot.id, visitorHash: 'v1' });
    expect(await repo.getConversationForVisitor(db, conversation.id, bot.id, 'v1')).not.toBeNull();
    expect(await repo.getConversationForVisitor(db, conversation.id, bot.id, 'someone-else')).toBeNull();
  });
});

describe('leads', () => {
  it('lists leads newest first', async () => {
    const bot = await newBot();
    await repo.createLead(db, { botId: bot.id, kind: 'contact', name: 'Ana', phone: '064', consent: true });
    await repo.createLead(db, { botId: bot.id, kind: 'booking', name: 'Marko', email: 'm@x.rs', consent: true });
    const leads = await repo.listLeads(db, bot.id);
    expect(leads.map((l) => l.name)).toEqual(['Marko', 'Ana']);
    expect(leads[0].kind).toBe('booking');
  });
});

describe('rate limit', () => {
  const t0 = new Date('2026-11-28T10:00:05Z');

  it('allows up to the limit inside one window and then refuses', async () => {
    const key = `k-${Math.random()}`;
    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push((await repo.hitRateLimit(db, key, { limit: 3, windowSeconds: 60, now: t0 })).allowed);
    }
    expect(results).toEqual([true, true, true, false]);
  });

  it('allows again in the next window', async () => {
    const key = `k-${Math.random()}`;
    for (let i = 0; i < 3; i++) await repo.hitRateLimit(db, key, { limit: 3, windowSeconds: 60, now: t0 });
    const later = new Date(t0.getTime() + 61_000);
    expect((await repo.hitRateLimit(db, key, { limit: 3, windowSeconds: 60, now: later })).allowed).toBe(true);
  });
});

describe('usage', () => {
  it('adds up messages and tokens per month', async () => {
    const bot = await newBot();
    const day = new Date('2026-11-28T10:00:00Z');
    await repo.addUsage(db, bot.id, { messages: 1, inputTokens: 100, outputTokens: 20 }, day);
    await repo.addUsage(db, bot.id, { messages: 1, inputTokens: 50, outputTokens: 10 }, day);
    expect(await repo.getUsage(db, bot.id, day)).toEqual({ messages: 2, inputTokens: 150, outputTokens: 30 });
    expect(await repo.getUsage(db, bot.id, new Date('2026-12-01T00:00:00Z'))).toEqual({
      messages: 0, inputTokens: 0, outputTokens: 0,
    });
  });
});

describe('events', () => {
  it('records events and lists them by kind', async () => {
    const bot = await newBot();
    await repo.logEvent(db, { botId: bot.id, kind: 'unanswered', detail: { question: 'Imate li parking?' } });
    await repo.logEvent(db, { botId: bot.id, kind: 'guard_violation', detail: { kind: 'leak' } });
    const unanswered = await repo.listEvents(db, bot.id, { kind: 'unanswered' });
    expect(unanswered).toHaveLength(1);
    expect(unanswered[0].detail).toEqual({ question: 'Imate li parking?' });
  });
});
