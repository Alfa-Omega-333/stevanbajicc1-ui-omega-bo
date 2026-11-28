import Link from 'next/link';
import { BrandMark } from '@/components/chat/BrandMark';
import { OpenNow } from '@/components/site/OpenNow';
import { DEMO_BOT_ID } from '@/lib/demo-content';
import styles from './page.module.css';

const ABILITIES = [
  {
    title: 'Zna vaše usluge, cene i radno vreme',
    text: 'Odgovara samo iz sadržaja koji ste vi odobrili, a uz odgovor stoji odakle je podatak.',
  },
  {
    title: 'Upit stiže pravo vama',
    text: 'Porudžbina, rezervacija ili pitanje za ponudu idu kroz kratku formu, uz saglasnost kupca. Vama stiže mejl.',
  },
  {
    title: 'Ne obećava ono što vi niste',
    text: 'Svaka rečenica se proverava pre prikaza. Cena ili popust kojih nema u vašem sadržaju ne prolaze.',
  },
  {
    title: 'Kad ne zna, prosleđuje vama',
    text: 'Kaže da nema taj podatak, ponudi vaš kontakt i zabeleži pitanje, pa vidite šta treba dopisati.',
  },
];

const STEPS = [
  { title: 'Sadržaj', text: 'Ukucamo vaš tekst ili uvezemo stranice vašeg sajta.' },
  { title: 'Izgled', text: 'Ime bota, boja vašeg brenda, pozdrav i predložena pitanja.' },
  { title: 'Jedna linija koda', text: 'Dodaje se pred kraj stranice, na svakom sajtu koji dozvoljava skriptu.' },
];

export default function HomePage() {
  return (
    <>
      <header className={styles.top}>
        <Link href="/" className={styles.brand} aria-label="Alfa & Omega">
          <BrandMark size={32} metal />
          <span>Alfa &amp; Omega</span>
        </Link>
        <nav className={styles.nav}>
          <Link href="/primer">Primer na sajtu klijenta</Link>
          <Link href="/admin">Panel</Link>
        </nav>
      </header>

      <main>
        <section className={styles.hero}>
          <div className={styles.heroText}>
            <p className={styles.eyebrow}>Bot za sajt lokalne firme</p>
            <h1>
              Kupac piše u 21:47. <em>Bot odgovara odmah.</em>
            </h1>
            <p className={styles.lead}>
              Bot zna vaše usluge, cene i radno vreme, prima porudžbine i upite i odmah vam ih šalje. Kad ne zna odgovor,
              razgovor prosleđuje vama.
            </p>
            <p className={styles.hint}>
              <BrandMark size={17} />
              Bot pored je pravi. Pitajte ga koliko košta sajt sa botom.
            </p>
          </div>

          <div className={styles.window}>
            <OpenNow className={styles.sign} />
            <div className={styles.frame}>
              <iframe
                className={styles.chat}
                src={`/embed/${DEMO_BOT_ID}?mode=inline`}
                title="Razgovor sa botom agencije Alfa & Omega"
                allow="microphone"
              />
            </div>
          </div>
        </section>

        <section className={styles.abilities} aria-labelledby="sta-radi">
          <div>
            <p className={styles.eyebrow}>Šta radi</p>
            <h2 id="sta-radi">
              Odgovara odmah. <em>I kad vi spavate.</em>
            </h2>
          </div>
          <dl>
            {ABILITIES.map((ability) => (
              <div key={ability.title}>
                <dt>{ability.title}</dt>
                <dd>{ability.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={styles.install} aria-labelledby="ugradnja">
          <div>
            <p className={styles.eyebrow}>Ugradnja</p>
            <h2 id="ugradnja">
              Tri koraka do <em>bota na sajtu.</em>
            </h2>
            <ol>
              {STEPS.map((step) => (
                <li key={step.title}>
                  <strong>{step.title}</strong>
                  <span>{step.text}</span>
                </li>
              ))}
            </ol>
          </div>
          <figure className={styles.code}>
            <figcaption>Linija koja se dodaje na sajt</figcaption>
            <pre>
              <code>{'<script src="https://vas-bot-domen/widget.js"\n        data-bot="bot_…" async></script>'}</code>
            </pre>
            <Link href="/primer" className={styles.secondary}>
              Pogledajte bota na sajtu jednog salona
            </Link>
          </figure>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>Alfa &amp; Omega · Marketing agencija za lokalne firme</p>
      </footer>
    </>
  );
}
