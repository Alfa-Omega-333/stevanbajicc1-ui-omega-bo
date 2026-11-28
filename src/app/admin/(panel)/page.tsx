import Link from 'next/link';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';
import styles from '../admin.module.css';

export default async function BotsPage() {
  const db = await database();
  const bots = await repo.listBots(db);
  const rows = await Promise.all(
    bots.map(async (bot) => ({
      bot,
      usage: await repo.getUsage(db, bot.id),
      newLeads: (await repo.listLeads(db, bot.id)).filter((lead) => lead.status === 'new').length,
      unanswered: (await repo.listEvents(db, bot.id, { kind: 'unanswered', limit: 500 })).length,
    })),
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Asistenti</h1>
          <p>Svaki asistent radi na jednom sajtu i odgovara iz sadržaja te firme.</p>
        </div>
        <Link href="/admin/bots/new" className={styles.button}>
          Novi asistent
        </Link>
      </div>

      <ul className={styles.botList}>
        {rows.map(({ bot, usage, newLeads, unanswered }) => (
          <li key={bot.id}>
            <span className={styles.swatch} style={{ background: bot.accentColor }} />
            <div className={styles.botName}>
              <Link href={`/admin/bots/${bot.id}`}>{bot.name}</Link>
              <span className={styles.muted}>{bot.businessName}</span>
            </div>
            <div className={styles.figure}>
              <strong>
                {usage.messages} / {bot.monthlyMessageLimit}
              </strong>
              <span>poruka ovog meseca</span>
            </div>
            <div className={styles.figure}>
              <strong>{newLeads}</strong>
              <span>novih kontakata</span>
            </div>
            <div className={styles.figure}>
              <strong>{unanswered}</strong>
              <span>pitanja bez odgovora</span>
            </div>
            {bot.active ? <span /> : <span className={styles.off}>Isključen</span>}
          </li>
        ))}
      </ul>
    </>
  );
}
