import Link from 'next/link';
import { notFound } from 'next/navigation';
import { estimateCostUsd, formatDateTime } from '@/lib/admin/format';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';
import styles from '../../../admin.module.css';

const GUARD_LABEL: Record<string, string> = {
  ungrounded_amount: 'Cena ili procenat kojih nema u sadržaju',
  commitment: 'Obećanje u ime firme',
  leak: 'Pokušaj otkrivanja internih pravila',
  internal_note: 'Beleška modela za sebe (izostavljena)',
};

export default async function OverviewPage(props: { params: Promise<{ botId: string }> }) {
  const { botId } = await props.params;
  const db = await database();
  const bot = await repo.getBot(db, botId);
  if (!bot) notFound();

  const [usage, conversations, leads, unanswered, guarded, sources] = await Promise.all([
    repo.getUsage(db, bot.id),
    repo.listConversations(db, bot.id, 500),
    repo.listLeads(db, bot.id),
    repo.listEvents(db, bot.id, { kind: 'unanswered', limit: 30 }),
    repo.listEvents(db, bot.id, { kind: 'guard_violation', limit: 15 }),
    repo.listSources(db, bot.id),
  ]);
  const share = bot.monthlyMessageLimit ? Math.min(100, (usage.messages / bot.monthlyMessageLimit) * 100) : 100;
  const cost = estimateCostUsd(bot.model, usage.inputTokens, usage.outputTokens);
  const newLeads = leads.filter((lead) => lead.status === 'new').length;

  return (
    <>
      {sources.length === 0 && (
        <p className={styles.problem}>
          Asistent još nema sadržaj, pa ne može da odgovara. <Link href={`/admin/bots/${bot.id}/knowledge`}>Dodajte sadržaj</Link>
        </p>
      )}

      <div className={styles.figures}>
        <div>
          <strong>
            {usage.messages} / {bot.monthlyMessageLimit}
          </strong>
          <span>poruka ovog meseca</span>
          <div className={styles.meter}>
            <i style={{ width: `${share}%` }} data-high={share >= 90} />
          </div>
        </div>
        <div>
          <strong>{conversations.length}</strong>
          <span>razgovora ukupno</span>
        </div>
        <div>
          <strong>{newLeads}</strong>
          <span>novih kontakata</span>
        </div>
        <div>
          <strong>{cost === null ? '–' : `$${cost.toFixed(2)}`}</strong>
          <span>procena troška modela ovog meseca</span>
        </div>
      </div>

      <div className={styles.columns}>
        <section>
          <h2 className={styles.h2}>Pitanja bez odgovora</h2>
          <p className={`${styles.muted} ${styles.small}`}>
            Posetioci su ovo pitali, a u sadržaju nema odgovora. Dopunite sadržaj i asistent će sledeći put znati.
          </p>
          {unanswered.length === 0 ? (
            <p className={styles.empty}>Nema zabeleženih pitanja.</p>
          ) : (
            <ul className={styles.rows}>
              {unanswered.map((event) => (
                <li key={event.id}>
                  {event.conversationId ? (
                    <Link href={`/admin/bots/${bot.id}/conversations/${event.conversationId}`}>
                      {String(event.detail.question ?? '')}
                    </Link>
                  ) : (
                    <span>{String(event.detail.question ?? '')}</span>
                  )}
                  <span className={styles.when}>{formatDateTime(event.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className={styles.h2}>Zaustavljeni odgovori</h2>
          <p className={`${styles.muted} ${styles.small}`}>
            Rečenice koje je provera zamenila pre nego što ih je posetilac video.
          </p>
          {guarded.length === 0 ? (
            <p className={styles.empty}>Provera nije zaustavila nijedan odgovor.</p>
          ) : (
            <ul className={styles.rows}>
              {guarded.map((event) => (
                <li key={event.id}>
                  {event.conversationId ? (
                    <Link href={`/admin/bots/${bot.id}/conversations/${event.conversationId}`}>
                      {GUARD_LABEL[String(event.detail.kind)] ?? 'Zaustavljen odgovor'}
                    </Link>
                  ) : (
                    <span>{GUARD_LABEL[String(event.detail.kind)] ?? 'Zaustavljen odgovor'}</span>
                  )}
                  <span className={styles.when}>{formatDateTime(event.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
