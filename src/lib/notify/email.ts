import type { NotifyEvent, Notifier } from '@/lib/bot/tools';

export type Mail = { subject: string; text: string };

/** Turns an event into the e-mail the business owner receives. */
export function renderNotification(event: NotifyEvent, appUrl: string): Mail {
  const base = `${appUrl.replace(/\/$/, '')}/admin/bots/${event.bot.id}`;

  if (event.type === 'lead') {
    const { lead } = event;
    const kind = lead.kind === 'booking' ? 'Zahtev za termin' : 'Novi kontakt';
    const lines = [
      `${kind} sa sajta (${event.bot.businessName})`,
      '',
      `Ime: ${lead.name}`,
      lead.phone ? `Telefon: ${lead.phone}` : null,
      lead.email ? `E-mail: ${lead.email}` : null,
      lead.details.service ? `Usluga: ${String(lead.details.service)}` : null,
      lead.details.preferredTime ? `Željeno vreme: ${String(lead.details.preferredTime)}` : null,
      lead.note ? `Napomena: ${lead.note}` : null,
      '',
      `Svi kontakti: ${base}/leads`,
    ];
    return {
      subject: `${kind}: ${lead.name} – ${event.bot.businessName}`,
      text: lines.filter((line) => line !== null).join('\n'),
    };
  }

  return {
    subject: `Posetilac traži osobu iz tima – ${event.bot.businessName}`,
    text: [
      `Asistent ${event.bot.name} je predao razgovor timu.`,
      '',
      `Sažetak: ${event.summary}`,
      '',
      `Razgovor: ${base}/conversations/${event.conversation.id}`,
    ].join('\n'),
  };
}

/**
 * Sends notifications through Resend when RESEND_API_KEY is set and the bot
 * has a notification address. A failed e-mail never breaks the conversation;
 * the contact is already stored and visible in the admin panel. Resolves false
 * whenever no e-mail went out, so the bot does not claim the team knows.
 */
export function createNotifier(env: { apiKey?: string; from?: string; appUrl: string }): Notifier {
  const notifier: Notifier = async (event) => {
    const to = event.bot.notifyEmail;
    if (!env.apiKey || !to) return false;
    const mail = renderNotification(event, env.appUrl);
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${env.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: env.from ?? 'Omega <onboarding@resend.dev>',
          to: [to],
          subject: mail.subject,
          text: mail.text,
        }),
      });
      if (!response.ok) console.error('[notify] Resend refused the e-mail:', response.status);
      return response.ok;
    } catch (error) {
      console.error('[notify] Could not send the e-mail:', error instanceof Error ? error.message : error);
      return false;
    }
  };
  // Without a key no e-mail ever goes out, so bots must not promise that the team will hear.
  notifier.canSend = Boolean(env.apiKey);
  return notifier;
}
