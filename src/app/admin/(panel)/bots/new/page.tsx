import Link from 'next/link';
import { createBot } from '@/app/admin/actions';
import styles from '../../../admin.module.css';

export default async function NewBotPage(props: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await props.searchParams;
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1>Novi asistent</h1>
          <p>Posle ovoga dodajete sadržaj iz kog će odgovarati.</p>
        </div>
      </div>
      {error && <p className={styles.problem}>Upišite ime asistenta i naziv firme.</p>}
      <form action={createBot} className={styles.form}>
        <div className={styles.field}>
          <label htmlFor="name">Ime asistenta</label>
          <input id="name" name="name" maxLength={40} required placeholder="npr. Mila" />
          <span className={styles.help}>Vidi se u zaglavlju razgovora.</span>
        </div>
        <div className={styles.field}>
          <label htmlFor="businessName">Naziv firme</label>
          <input id="businessName" name="businessName" maxLength={80} required placeholder="npr. Salon Lepota" />
        </div>
        <div className={styles.actions}>
          <button type="submit" className={styles.button}>
            Napravi asistenta
          </button>
          <Link href="/admin" className={styles.buttonQuiet}>
            Odustani
          </Link>
        </div>
      </form>
    </>
  );
}
