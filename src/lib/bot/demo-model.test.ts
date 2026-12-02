import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { UIMessage } from 'ai';
import type { Db } from '@/lib/db/client';
import { createTestDb } from '@/lib/db/test-db';
import * as repo from '@/lib/db/repo';
import { createDemoModel } from './demo-model';
import { createChatStream } from './respond';
import { readChat } from './test-helpers';

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

let bot: repo.Bot;
let conversation: repo.Conversation;

beforeEach(async () => {
  bot = await repo.createBot(db, {
    name: 'Mila', businessName: 'Salon Lepota', handoffPhone: '021 555 333', notifyEmail: 'tim@salon.rs',
  });
  await repo.addSource(db, bot.id, {
    kind: 'text', title: 'Cenovnik',
    content: 'Žensko šišanje košta 1.500 RSD. Farbanje kose je 3.000 RSD.',
  });
  conversation = await repo.startConversation(db, { botId: bot.id, visitorHash: 'v1' });
});

const ask = async (id: string, text: string) => {
  const incoming: UIMessage = { id, role: 'user', parts: [{ type: 'text', text }] };
  const stream = await createChatStream({ db, model: createDemoModel({ delayMs: 0 }) }, { bot, conversation, incoming });
  return readChat(stream);
};

describe('demo model (stand-in used when no AI key is configured)', () => {
  it('answers from the matching source and cites it', async () => {
    const { text } = await ask('u1', 'Koliko košta šišanje?');
    expect(text).toContain('1.500 RSD');
    expect(text).toMatch(/\[\d+\]/);
  });

  it('says it does not know and records the question when nothing matches', async () => {
    const { text } = await ask('u1', 'Imate li parking?');
    expect(text.toLowerCase()).toContain('nemam');
    const events = await repo.listEvents(db, bot.id, { kind: 'unanswered' });
    expect(events.map((e) => e.detail)).toEqual([{ question: 'Imate li parking?' }]);
  });

  it('opens the booking form when the visitor wants an appointment', async () => {
    const { chunks } = await ask('u1', 'Hoću da zakažem termin');
    const call = chunks.find((c) => c.type === 'tool-input-available') as { toolName: string; input: { kind: string } };
    expect(call.toolName).toBe('open_form');
    expect(call.input.kind).toBe('booking');
  });

  it('opens the contact form when the visitor wants a talk or a demo', async () => {
    const { chunks } = await ask('u1', 'Želim razgovor');
    const call = chunks.find((c) => c.type === 'tool-input-available') as { toolName: string; input: { kind: string } };
    expect(call.toolName).toBe('open_form');
    expect(call.input.kind).toBe('contact');
  });

  it('sends the visitor to the phone instead of a form when no e-mail reaches the business', async () => {
    bot = (await repo.updateBot(db, bot.id, { notifyEmail: null }))!;
    const { text, chunks } = await ask('u1', 'Hoću da zakažem termin');
    expect(chunks.some((c) => c.type === 'tool-input-available')).toBe(false);
    expect(text).toContain('telefonom');
  });

  it('hands over to the team when the visitor asks for a person', async () => {
    const { text } = await ask('u1', 'Mogu li da razgovaram sa čovekom?');
    expect((await repo.getConversation(db, conversation.id))?.needsHuman).toBe(true);
    expect(text).toContain('021 555 333');
    // No e-mail went out in this setup, so the reply must not say the team was told.
    expect(text).not.toMatch(/obavestio/i);
  });

  it('points to the direct contact without a handoff when nobody can be alerted', async () => {
    bot = (await repo.updateBot(db, bot.id, { notifyEmail: null }))!;
    const { text, chunks } = await ask('u1', 'Mogu li da razgovaram sa čovekom?');
    expect(chunks.some((c) => c.type === 'tool-input-available')).toBe(false);
    expect(text).toContain('javite se direktno');
    // No tool hands it over, but the team still finds the conversation in its panel.
    expect((await repo.getConversation(db, conversation.id))?.needsHuman).toBe(true);
  });
});
