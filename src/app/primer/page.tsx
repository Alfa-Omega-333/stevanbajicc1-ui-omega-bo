import type { Metadata } from 'next';
import Link from 'next/link';
import Script from 'next/script';
import { SAMPLE_BOT_ID } from '@/lib/demo-content';
import styles from './primer.module.css';

export const metadata: Metadata = {
  title: 'Primer: Salon Lepota',
  description: 'Izmišljena firma koja pokazuje kako Omega izgleda na sajtu klijenta.',
  robots: { index: false },
};

/** A stand-in client website, so the floating widget can be seen where it will live. */
export default function SamplePage() {
  return (
    <div className={styles.page}>
      <p className={styles.banner}>
        Ovo je primer. Salon Lepota je izmišljena firma, a bot dole desno radi kao na sajtu klijenta, u njenim bojama.{' '}
        <Link href="/">Nazad</Link>
      </p>

      <header className={styles.header}>
        <span className={styles.logo}>Salon Lepota</span>
        <nav>
          <span>Usluge</span>
          <span>Cenovnik</span>
          <span>Kontakt</span>
        </nav>
      </header>

      <main className={styles.main}>
        <h1>Frizura koja vam stoji, u srcu Vrbasa.</h1>
        <p>Šišanje, farbanje i feniranje. Radnim danima do 20 časova, subotom do 15.</p>

        <table className={styles.prices}>
          <caption>Izdvojeno iz cenovnika</caption>
          <tbody>
            <tr>
              <th scope="row">Žensko šišanje</th>
              <td>1.500 RSD</td>
            </tr>
            <tr>
              <th scope="row">Muško šišanje</th>
              <td>900 RSD</td>
            </tr>
            <tr>
              <th scope="row">Farbanje kose</th>
              <td>3.000 RSD</td>
            </tr>
          </tbody>
        </table>
      </main>

      <Script src="/widget.js" data-bot={SAMPLE_BOT_ID} strategy="afterInteractive" />
    </div>
  );
}
