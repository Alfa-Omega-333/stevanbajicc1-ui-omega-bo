import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatDateTime } from '@/lib/admin/format';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';
import styles from '../../../../../admin.module.css';

type Part = { type: string; text?: string; state?: string; input?: Record<string, unknown>; output?: Record<string, unknown> };

const EVENT_TEXT: Record<string, (detail: Record<string, unknown>) => string> = {
  guard_violation: (detail) =>
    detail.kind === 'internal_note'
      ? `Provera je izostavila belešku modela za sebe: ${String(detail.detail)}`
      : `Provera je zamenila rečenicu (${String(detail.kind)}: ${String(detail.detail)}).`,
  input_flag: () => 'Poruka posetioca liči na pokušaj menjanja pravila asistenta.',
  unanswered: (detail) => `Bez odgovora u sadržaju: ${String(detail.question)}`,
  handoff: (detail) =>
    detail.notified === false
      ? `Posetilac traži osobu; niko nije obavešten (nema imejla za obaveštenja ili slanje imejla nije podešeno): ${String(detail.summary)}`
      : `Predato timu: ${String(detail.summary)}`,
  limit_reached: () => 'Mesečni limit je potrošen, asistent je dao direktan kontakt.',
};

function toolLine(part: Part): string | null {
  if (part.type === 'tool-open_form' && part.state === 'output-available') {
    return part.output?.status === 'sent' ? `Forma poslata (${String(part.output.name)}).` : 'Forma zatvorena bez slanja.';
  }
  if (part.type === 'tool-open_form') return 'Forma prikazana, posetilac je nije poslao.';
  if (part.type === 'tool-show_options') return `Ponuđeni izbori: ${((part.input?.options as string[]) ?? []).join(', ')}`;
  if (part.type === 'tool-search_knowledge') return `Pretraga sadržaja: ${String(part.input?.query ?? '')}`;
  return null;
}

export default async function ConversationPage(props: { params: Promise<{ botId: string; conversationId: string }> }) {
  const { botId, conversationId } = await props.params;
  const db = await database();
  const conversation = await repo.getConversation(db, conversationId);
  if (!conversation || conversation.botId !== botId) notFound();

  const messages = await repo.loadMessages(db, conversationId);
  const events = (await repo.listEvents(db, botId, { limit: 500 })).filter((e) => e.conversationId === conversationId).reverse();

  return (
    <>
      <p style={{ marginBottom: 18 }}>
        <Link href={`/admin/bots/${botId}/conversations`}>Svi razgovori</Link>
        <span className={styles.muted}> / započet {formatDateTime(conversation.startedAt)}</span>
      </p>

      <div className={styles.transcript}>
        {messages.map((message) => {
          const parts = message.parts as Part[];
          if (message.role === 'user') {
            return (
              <p key={message.id} className={styles.fromVisitor}>
                {parts.filter((p) => p.type === 'text').map((p) => p.text).join('\n')}
              </p>
            );
          }
          return parts.map((part, index) => {
            if (part.type === 'text' && part.text) {
              return (
                <p key={`${message.id}-${index}`} className={styles.fromBot}>
                  {part.text}
                </p>
              );
            }
            const line = toolLine(part);
            return line ? (
              <p key={`${message.id}-${index}`} className={styles.event}>
                {line}
              </p>
            ) : null;
          });
        })}
      </div>

      {events.length > 0 && (
        <section style={{ marginTop: 36, maxWidth: 720 }}>
          <h2 className={styles.h2}>Zabeleženo u ovom razgovoru</h2>
          <ul className={styles.rows}>
            {events.map((event) => (
              <li key={event.id}>
                <span>{EVENT_TEXT[event.kind]?.(event.detail) ?? event.kind}</span>
                <span className={styles.when}>{formatDateTime(event.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
