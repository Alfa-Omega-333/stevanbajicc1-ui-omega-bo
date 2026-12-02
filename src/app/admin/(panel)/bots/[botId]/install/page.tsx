import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';
import styles from '../../../../admin.module.css';

export default async function InstallPage(props: { params: Promise<{ botId: string }> }) {
  const { botId } = await props.params;
  const bot = await repo.getBot(await database(), botId);
  if (!bot) notFound();

  const requestHeaders = await headers();
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? 'localhost:3000';
  const protocol = requestHeaders.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  const origin = process.env.APP_URL?.replace(/\/$/, '') ?? `${protocol}://${host}`;
  const snippet = `<script src="${origin}/widget.js" data-bot="${bot.id}" async></script>`;

  return (
    <div className={styles.columns}>
      <section className={styles.form}>
        <div>
          <h2 className={styles.h2}>Linija za sajt</h2>
          <p className={styles.muted}>
            Nalepite je pred kraj stranice, ispred oznake &lt;/body&gt;. Na WordPress sajtu to je polje za skriptu u
            podnožju teme ili u dodatku za ubacivanje koda.
          </p>
        </div>
        <pre className={styles.code}>{snippet}</pre>
        <div>
          <h2 className={styles.h2}>Otvaranje sa vašeg dugmeta</h2>
          <p className={styles.muted}>
            Ako želite da se razgovor otvori klikom na neko vaše dugme, pozovite ovu komandu:
          </p>
        </div>
        <pre className={styles.code}>{'AlfaOmega.open()'}</pre>
        <p className={`${styles.muted} ${styles.small}`}>
          Da se razgovor otvori brže, pozovite <code>AlfaOmega.prepare()</code> kad posetilac pređe mišem preko
          dugmeta ili ga dodirne (pointerenter, touchstart); tako se prozor učita unapred, a razgovor počinje tek
          kad se otvori. Ne otvarajte i zatvarajte razgovor radi učitavanja. Pri otvaranju i zatvaranju stranica
          dobija događaje <code>alfaomega:open</code> i <code>alfaomega:close</code>.
        </p>
        <p className={`${styles.muted} ${styles.small}`}>
          {bot.allowedOrigins.length
            ? `Radi samo na: ${bot.allowedOrigins.join(', ')}.`
            : 'Trenutno radi na svakom sajtu. Dozvoljene domene upisujete u podešavanjima.'}
        </p>
      </section>

      <section>
        <h2 className={styles.h2}>Proba</h2>
        <p className={styles.muted} style={{ marginBottom: 14 }}>
          Ovo je isti asistent kakav vide posetioci. Razgovori iz probe se broje u mesečni limit.
        </p>
        <iframe className={styles.preview} src={`/embed/${bot.id}?mode=inline`} title={`Proba asistenta ${bot.name}`} allow="microphone" />
      </section>
    </div>
  );
}
