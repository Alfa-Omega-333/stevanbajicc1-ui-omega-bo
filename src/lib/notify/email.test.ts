import { describe, expect, it } from 'vitest';
import type { Bot, Conversation, Lead } from '@/lib/db/repo';
import { renderNotification } from './email';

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
