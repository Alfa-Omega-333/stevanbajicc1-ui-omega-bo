import { notFound } from 'next/navigation';
import { deleteBot, saveSettings } from '@/app/admin/actions';
import { MODEL_CHOICES, TONE_CHOICES } from '@/lib/admin/settings';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';
import styles from '../../../../admin.module.css';

const FIELD_LABELS: Record<string, string> = {
  name: 'ime asistenta', businessName: 'naziv firme', greeting: 'pozdrav', facts: 'osnovni podaci',
  rules: 'interna pravila', model: 'model', accentColor: 'boja', notifyEmail: 'adresa za obaveštenja',
  handoffEmail: 'e-mail za posetioce', handoffPhone: 'telefon za posetioce', privacyUrl: 'politika privatnosti',
  monthlyMessageLimit: 'mesečni limit', language: 'jezik', tone: 'ton', position: 'položaj', theme: 'tema',
};

export default async function SettingsPage(props: {
  params: Promise<{ botId: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { botId } = await props.params;
  const query = await props.searchParams;
  const bot = await repo.getBot(await database(), botId);
  if (!bot) notFound();

  const invalid = new Set((query.error ?? '').split(',').filter(Boolean));
  const bad = (field: string) => (invalid.has(field) ? 'true' : undefined);

  return (
    <>
      {query.saved && <p className={styles.notice}>Podešavanja su sačuvana.</p>}
      {query.error === 'confirm' && <p className={styles.problem}>Ime nije tačno upisano, asistent nije obrisan.</p>}
      {query.error && query.error !== 'confirm' && (
        <p className={styles.problem} role="alert">
          Nije sačuvano. Proverite: {[...invalid].map((field) => FIELD_LABELS[field] ?? field).join(', ')}.
        </p>
      )}

      <form action={saveSettings.bind(null, bot.id)} className={styles.form}>
        <fieldset className={styles.group}>
          <legend>Ko je asistent</legend>
          <div className={styles.pair}>
            <div className={styles.field} data-invalid={bad('name')}>
              <label htmlFor="name">Ime asistenta</label>
              <input id="name" name="name" defaultValue={bot.name} maxLength={40} required />
            </div>
            <div className={styles.field} data-invalid={bad('businessName')}>
              <label htmlFor="businessName">Naziv firme</label>
              <input id="businessName" name="businessName" defaultValue={bot.businessName} maxLength={80} required />
            </div>
          </div>
          <div className={styles.pair}>
            <div className={styles.field}>
              <label htmlFor="language">Podrazumevani jezik</label>
              <select id="language" name="language" defaultValue={bot.language}>
                <option value="sr">Srpski</option>
                <option value="en">Engleski</option>
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="tone">Ton</label>
              <select id="tone" name="tone" defaultValue={bot.tone}>
                {TONE_CHOICES.map((tone) => (
                  <option key={tone.id} value={tone.id}>
                    {tone.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className={styles.field} data-invalid={bad('greeting')}>
            <label htmlFor="greeting">Pozdrav</label>
            <textarea id="greeting" name="greeting" rows={2} maxLength={300} defaultValue={bot.greeting} />
            <span className={styles.help}>Prva poruka u razgovoru i tekst u oblačiću pored dugmeta.</span>
          </div>
          <div className={styles.field}>
            <label htmlFor="suggestions">Predložena pitanja</label>
            <textarea id="suggestions" name="suggestions" rows={4} defaultValue={bot.suggestions.join('\n')} />
            <span className={styles.help}>Jedno pitanje po redu, najviše šest. Posetilac ih bira jednim dodirom.</span>
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>Šta uvek zna i čega se drži</legend>
          <div className={styles.field} data-invalid={bad('facts')}>
            <label htmlFor="facts">Osnovni podaci o firmi</label>
            <textarea id="facts" name="facts" rows={4} maxLength={4000} defaultValue={bot.facts} />
            <span className={styles.help}>Adresa, telefon, čime se firma bavi. Asistent ovo zna u svakom odgovoru.</span>
          </div>
          <div className={styles.field} data-invalid={bad('rules')}>
            <label htmlFor="rules">Interna pravila</label>
            <textarea id="rules" name="rules" rows={4} maxLength={4000} defaultValue={bot.rules} />
            <span className={styles.help}>
              Pišite ih kao uputstva asistentu, na primer „ne pominji konkurenciju“ ili „za dostavu van grada uputi gosta da
              pozove restoran“. Posetilac ih ne vidi, a provera sprečava da budu ispisana: odgovor koji doslovno ponovi duži
              deo pravila zamenjuje se ponudom za kontakt sa timom. Rečenice koje gost treba da pročita (telefon, napomena da
              se ponuda menja) upišite u osnovne podatke iznad.
            </span>
          </div>
          <label className={styles.check}>
            <input type="checkbox" name="strictAmounts" defaultChecked={bot.strictAmounts} />
            <span>
              <strong>Stroga provera cena</strong>
              <br />
              <span className={styles.muted}>
                Odgovor u kom je cena ili procenat kojih nema u sadržaju zamenjuje se ponudom za kontakt sa timom.
              </span>
            </span>
          </label>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>Izgled na sajtu</legend>
          <div className={styles.triple}>
            <div className={styles.field} data-invalid={bad('accentColor')}>
              <label htmlFor="accentColor">Boja</label>
              <div className={styles.color}>
                <input id="accentColor" name="accentColor" type="color" defaultValue={bot.accentColor} />
                <span className={styles.help}>Boja zaglavlja, dugmeta i poruka posetioca.</span>
              </div>
            </div>
            <div className={styles.field} data-invalid={bad('theme')}>
              <label htmlFor="theme">Tema prozora</label>
              <select id="theme" name="theme" defaultValue={bot.theme}>
                <option value="light">Svetla (za svetle sajtove)</option>
                <option value="dark">Tamna (crni lak i zlatna linija)</option>
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="position">Položaj dugmeta</label>
              <select id="position" name="position" defaultValue={bot.position}>
                <option value="right">Dole desno</option>
                <option value="left">Dole levo</option>
              </select>
            </div>
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>Kontakti</legend>
          <div className={styles.field} data-invalid={bad('notifyEmail')}>
            <label htmlFor="notifyEmail">Adresa na koju stižu novi kontakti</label>
            <input id="notifyEmail" name="notifyEmail" type="email" defaultValue={bot.notifyEmail ?? ''} />
            <span className={styles.help}>
              Ovde stižu i novi kontakti i zahtevi za osobu iz tima. Ako ostane prazno, sve se vidi samo u panelu, a asistent
              posetiocu ne kaže da je tim obavešten, već mu daje telefon ili e-mail ispod.
            </span>
          </div>
          <div className={styles.pair}>
            <div className={styles.field} data-invalid={bad('handoffPhone')}>
              <label htmlFor="handoffPhone">Telefon koji asistent daje posetiocu</label>
              <input id="handoffPhone" name="handoffPhone" defaultValue={bot.handoffPhone ?? ''} maxLength={40} />
            </div>
            <div className={styles.field} data-invalid={bad('handoffEmail')}>
              <label htmlFor="handoffEmail">E-mail koji asistent daje posetiocu</label>
              <input id="handoffEmail" name="handoffEmail" type="email" defaultValue={bot.handoffEmail ?? ''} />
            </div>
          </div>
          <div className={styles.field} data-invalid={bad('privacyUrl')}>
            <label htmlFor="privacyUrl">Link ka politici privatnosti</label>
            <input id="privacyUrl" name="privacyUrl" type="url" defaultValue={bot.privacyUrl ?? ''} placeholder="https://" />
            <span className={styles.help}>Prikazuje se u formi za kontakt, pored saglasnosti.</span>
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>Model, limit i pristup</legend>
          <div className={styles.field} data-invalid={bad('model')}>
            <label htmlFor="model">AI model</label>
            <select id="model" name="model" defaultValue={bot.model}>
              {MODEL_CHOICES.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label} ({model.note})
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field} data-invalid={bad('monthlyMessageLimit')}>
            <label htmlFor="monthlyMessageLimit">Mesečni limit poruka</label>
            <input
              id="monthlyMessageLimit"
              name="monthlyMessageLimit"
              type="number"
              min={0}
              max={1000000}
              defaultValue={bot.monthlyMessageLimit}
            />
            <span className={styles.help}>
              Kad se potroši, asistent umesto odgovora daje vaš direktan kontakt. Štiti od neočekivanog troška.
            </span>
          </div>
          <div className={styles.field}>
            <label htmlFor="allowedOrigins">Sajtovi na kojima sme da radi</label>
            <textarea
              id="allowedOrigins"
              name="allowedOrigins"
              rows={3}
              defaultValue={bot.allowedOrigins.join('\n')}
              placeholder="vas-sajt.rs"
            />
            <span className={styles.help}>Jedan domen po redu. Prazno znači da radi na svakom sajtu.</span>
          </div>
          <label className={styles.check}>
            <input type="checkbox" name="active" defaultChecked={bot.active} />
            <span>
              <strong>Asistent je uključen</strong>
              <br />
              <span className={styles.muted}>Kad je isključen, dugme se ne prikazuje na sajtu.</span>
            </span>
          </label>
        </fieldset>

        <div className={styles.actions}>
          <button type="submit" className={styles.button}>
            Sačuvaj podešavanja
          </button>
        </div>
      </form>

      <form action={deleteBot.bind(null, bot.id)} className={styles.danger}>
        <h2 className={styles.h2}>Brisanje asistenta</h2>
        <p className={styles.muted}>
          Briše asistenta sa svim sadržajem, razgovorima i kontaktima. Ovo ne može da se vrati. Za potvrdu upišite ime
          asistenta: <strong>{bot.name}</strong>
        </p>
        <div className={styles.actions}>
          <div className={styles.field}>
            <label htmlFor="confirm" className={styles.small}>
              Ime asistenta
            </label>
            <input id="confirm" name="confirm" autoComplete="off" />
          </div>
          <button type="submit" className={styles.buttonDanger}>
            Obriši asistenta
          </button>
        </div>
      </form>
    </>
  );
}
