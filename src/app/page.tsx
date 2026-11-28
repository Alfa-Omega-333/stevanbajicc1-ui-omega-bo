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

const PACKAGES = [
  {
    name: 'Sajt sa botom',
    monthly: 49,
    text: 'Sajt koji se lepo vidi na telefonu, bot koji zna vaše usluge, cene i radno vreme, domen, hosting, održavanje i sitne izmene svakog meseca.',
  },
  {
    name: 'Sajt, bot i Instagram',
    monthly: 290,
    text: 'Sve iz prvog paketa, 12 Instagram objava mesečno, Google profil, QR kartice, odgovori na recenzije i izveštaj na jednoj strani.',
  },
  {
    name: 'Sve na jednom mestu',
    monthly: 490,
    text: 'Sve iz drugog paketa, 4 rilsa mesečno sa montažom i titlovima i uputstvo kako da snimite telefonom.',
  },
];

const CONTACTS = [
  { label: 'Telefon i Viber', value: '+381 62 962 7843', href: 'tel:+381629627843' },
  { label: 'E-mail', value: 'alfaomegaaa333@gmail.com', href: 'mailto:alfaomegaaa333@gmail.com' },
  { label: 'Instagram', value: '@alfaomegamarketingagency', href: 'https://www.instagram.com/alfaomegamarketingagency/' },
  { label: 'TikTok', value: '@alfa.omega333', href: 'https://www.tiktok.com/@alfa.omega333' },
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
              <code>{'<script src="https://alfa-omega-bot.vercel.app/widget.js"\n        data-bot="bot_…" async></script>'}</code>
            </pre>
            <Link href="/primer" className={styles.secondary}>
              Pogledajte bota na sajtu jednog salona
            </Link>
          </figure>
        </section>

        <section className={styles.prices} aria-labelledby="cene">
          <div className={styles.pricesHead}>
            <p className={styles.eyebrow}>Cene</p>
            <h2 id="cene">
              Tri paketa. <em>Bez skrivenih troškova.</em>
            </h2>
            <p>Gotovo za 7 dana od kada dobijemo vaš materijal. Ako zakasnimo, prvi mesec ne plaćate.</p>
          </div>
          <ul>
            {PACKAGES.map((item) => (
              <li key={item.name}>
                <h3>{item.name}</h3>
                <p className={styles.price}>
                  <b>{item.monthly} €</b> mesečno
                </p>
                <p className={styles.setup}>490 € jednokratno za izradu</p>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.contact} aria-labelledby="kontakt">
          <div>
            <p className={styles.eyebrow}>Kontakt</p>
            <h2 id="kontakt">
              Javite se. <em>Prvi razgovor je besplatan.</em>
            </h2>
          </div>
          <dl>
            {CONTACTS.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>
                  <a href={item.href} rel="noopener">
                    {item.value}
                  </a>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>Alfa &amp; Omega · Marketing agencija za lokalne firme</p>
      </footer>
    </>
  );
}
