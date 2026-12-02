import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bot, Conversation, Lead } from '@/lib/db/repo';
import { createNotifier, renderNotification } from './email';

const bot = { id: 'bot_1', name: 'Mila', businessName: 'Salon Lepota' } as Bot;
const lead: Lead = {
  id: 7, botId: 'bot_1', conversationId: 'c_1', kind: 'booking', name: 'Ana Anić',
  email: 'ana@primer.rs', phone: '064 123 4567', note: 'Što pre', consent: true, status: 'new',
  details: { service: 'Farbanje', preferredTime: 'subota pre podne' }, createdAt: new Date(0),
};

describe('renderNotification', () => {
  it('puts everything the team needs to call a new contact back into the e-mail', () => {
    const mail = renderNotification({ type: 'lead', bot, lead }, 'https://omega.example');
    expect(mail.subject).toContain('Salon Lepota');
    expect(mail.subject).toContain('Ana Anić');
    for (const piece of ['Ana Anić', '064 123 4567', 'ana@primer.rs', 'Farbanje', 'subota pre podne', 'Što pre']) {
      expect(mail.text).toContain(piece);
    }
    expect(mail.text).toContain('https://omega.example/admin/bots/bot_1/leads');
  });

  it('links a handoff to the conversation it came from', () => {
    const conversation = { id: 'c_42' } as Conversation;
    const mail = renderNotification(
      { type: 'handoff', bot, conversation, summary: 'Gost želi reklamaciju.' },
      'https://omega.example',
    );
    expect(mail.text).toContain('Gost želi reklamaciju.');
    expect(mail.text).toContain('https://omega.example/admin/bots/bot_1/conversations/c_42');
  });
});

describe('createNotifier', () => {
  const conversation = { id: 'c_42' } as Conversation;
  const handoff = (notifyEmail: string | null) =>
    ({ type: 'handoff', bot: { ...bot, notifyEmail }, conversation, summary: 'Gost traži osobu.' }) as const;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('says whether it can send e-mail at all', () => {
    expect(createNotifier({ apiKey: 'key', appUrl: 'https://omega.example' }).canSend).toBe(true);
    expect(createNotifier({ apiKey: undefined, appUrl: 'https://omega.example' }).canSend).toBe(false);
    expect(createNotifier({ apiKey: '', appUrl: 'https://omega.example' }).canSend).toBe(false);
  });

  it('reports that nobody was told when the bot has no notification address', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const notify = createNotifier({ apiKey: 'key', appUrl: 'https://omega.example' });
    expect(await notify(handoff(null))).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reports that nobody was told when e-mail is not set up on the server', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const notify = createNotifier({ appUrl: 'https://omega.example' });
    expect(await notify(handoff('vlasnik@primer.rs'))).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reports success only when the e-mail is accepted', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    const notify = createNotifier({ apiKey: 'key', appUrl: 'https://omega.example' });
    expect(await notify(handoff('vlasnik@primer.rs'))).toBe(true);
  });

  it('reports failure when the e-mail is refused or cannot be sent', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const notify = createNotifier({ apiKey: 'key', appUrl: 'https://omega.example' });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 422 })));
    expect(await notify(handoff('vlasnik@primer.rs'))).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    expect(await notify(handoff('vlasnik@primer.rs'))).toBe(false);
    quiet.mockRestore();
  });
});
