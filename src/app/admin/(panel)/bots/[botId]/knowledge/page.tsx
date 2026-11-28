import { addTextSource, deleteSource, importPage } from '@/app/admin/actions';
import { formatDateTime } from '@/lib/admin/format';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';
import styles from '../../../../admin.module.css';

const URL_ERRORS: Record<string, string> = {
  invalid_url: 'Adresa nije ispravna. Počnite sa https://',
  unsupported_protocol: 'Adresa mora da počinje sa http:// ili https://',
  private_address: 'Ta adresa nije javna stranica.',
  credentials_in_url: 'Adresa ne sme da sadrži korisničko ime i lozinku.',
  not_a_page: 'Na toj adresi nije obična stranica (možda je PDF ili slika).',
  empty_page: 'Na stranici nema teksta koji može da se pročita. Ako se sadržaj učitava naknadno, prekopirajte ga ručno.',
  page_too_large: 'Stranica je prevelika. Prekopirajte potreban deo ručno.',
  too_many_redirects: 'Adresa preusmerava previše puta.',
};

export default async function KnowledgePage(props: {
  params: Promise<{ botId: string }>;
  searchParams: Promise<{ added?: string; created?: string; error?: string; code?: string }>;
}) {
  const { botId } = await props.params;
  const query = await props.searchParams;
  const sources = await repo.listSources(await database(), botId);

  return (
    <>
      {query.created && <p className={styles.notice}>Asistent je napravljen. Dodajte sadržaj iz kog će odgovarati.</p>}
      {query.added && <p className={styles.notice}>Sadržaj je dodat.</p>}
      {query.error === 'text' && <p className={styles.problem}>Upišite naslov i bar jednu rečenicu teksta.</p>}
      {query.error === 'url' && (
        <p className={styles.problem}>
          Uvoz nije uspeo. {URL_ERRORS[query.code ?? ''] ?? 'Stranica nije dostupna. Proverite adresu ili prekopirajte tekst ručno.'}
        </p>
      )}

      <div className={styles.columns}>
        <section>
          <h2 className={styles.h2}>Šta asistent zna</h2>
          {sources.length === 0 ? (
            <p className={styles.empty}>Još nema sadržaja. Dodajte cenovnik, radno vreme i opis usluga.</p>
          ) : (
            <ul className={styles.rows}>
              {sources.map((source) => (
                <li key={source.id}>
                  <div>
                    <strong>{source.title}</strong>
                    <div className={`${styles.muted} ${styles.small}`}>
                      {source.kind === 'url' ? source.url : 'Ukucan tekst'}, {source.chars.toLocaleString('sr-Latn-RS')} znakova, dodato{' '}
                      {formatDateTime(source.createdAt)}
                    </div>
                  </div>
                  <form action={deleteSource.bind(null, botId, source.id)}>
                    <button type="submit" className={styles.linkButton}>
                      Obriši
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.form}>
          <form action={importPage.bind(null, botId)} className={styles.group}>
            <h2 className={styles.h2}>Uvezi stranicu sa sajta</h2>
            <div className={styles.field}>
              <label htmlFor="url">Adresa stranice</label>
              <input id="url" name="url" type="url" required placeholder="https://vas-sajt.rs/cenovnik" />
              <span className={styles.help}>Čita se tekst te jedne stranice, bez menija i podnožja.</span>
            </div>
            <div className={styles.actions}>
              <button type="submit" className={styles.button}>
                Uvezi stranicu
              </button>
            </div>
          </form>

          <form action={addTextSource.bind(null, botId)} className={styles.group}>
            <h2 className={styles.h2}>Ukucaj ili nalepi tekst</h2>
            <div className={styles.field}>
              <label htmlFor="title">Naslov</label>
              <input id="title" name="title" maxLength={120} required placeholder="npr. Cenovnik" />
            </div>
            <div className={styles.field}>
              <label htmlFor="content">Tekst</label>
              <textarea id="content" name="content" rows={9} required />
              <span className={styles.help}>
                Red koji počinje znakom # je podnaslov. Asistent uz odgovor navodi naslov i podnaslov kao izvor.
              </span>
            </div>
            <div className={styles.actions}>
              <button type="submit" className={styles.button}>
                Dodaj tekst
              </button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
