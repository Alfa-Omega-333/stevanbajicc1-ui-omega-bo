# Alfa & Omega · Bot za sajt

Bot koji se na bilo koji sajt ubacuje jednom linijom koda. Odgovara kupcima iz sadržaja firme, uz odgovor navodi izvor, prima upite kroz formu i šalje ih vlasniku, a kad ne zna odgovor prosleđuje razgovor čoveku. Uz njega ide panel u kom se prave i vode botovi za klijente.

Izgled je preuzet sa sajta agencije: crni lak, bordo, zlato, Playfair Display i Manrope.

## Pokretanje na računaru

Potreban je Node.js 22 ili noviji.

```bash
npm install
```

```bash
npm run dev
```

Zatim otvorite:

- `http://localhost:3000` – početna strana sa živim botom agencije
- `http://localhost:3000/primer` – izmišljeni salon, da se vidi bot na sajtu klijenta
- `http://localhost:3000/admin` – panel (na računaru je lozinka `omega-dev`)

Bez AI ključa radi **demo režim**: zamenski model koji odgovara po ključnim rečima. Služi da se sve isproba; to nije AI i ne koristi se kada postoji pravi model.

## Podešavanja

| Promenljiva | Čemu služi |
| --- | --- |
| `ANTHROPIC_API_KEY` | Sopstveni Anthropic ključ. Kad postoji, bot odgovara direktno preko Anthropic API-ja. |
| `AI_GATEWAY_API_KEY` | Ključ za Vercel AI Gateway. Na Vercelu nije potreban, prijava ide automatski. |
| `DATABASE_URL` | Postgres baza (Supabase). Bez nje se na računaru koristi lokalna baza u `~/.omega-bot`. |
| `OMEGA_SECRET` | Nasumičan niz od najmanje 24 znaka. Obavezan u produkciji. |
| `ADMIN_PASSWORD` | Lozinka za panel. Obavezna u produkciji. |
| `RESEND_API_KEY` | Slanje mejla vlasniku kada stigne kontakt. Nije obavezno. |
| `NOTIFY_FROM` | Adresa pošiljaoca, na primer `Alfa & Omega <bot@vas-domen.rs>`. |
| `APP_URL` | Javna adresa aplikacije, koristi se u linkovima u mejlu. |
| `OMEGA_DEMO` | `1` uključuje demo režim i kada ključ postoji. |

Primer je u `.env.example`.

## Objavljivanje

1. Napravite Postgres bazu na Supabase i kopirajte adresu za povezivanje (transaction pooler).
2. Na Vercelu napravite projekat iz ovog foldera i upišite `DATABASE_URL`, `OMEGA_SECRET` i `ADMIN_PASSWORD`.
3. Objavite. Aplikacija pri prvom pokretanju sama napravi tabele; bazu koja je već podešena ne dira.
4. U panelu napravite bota, dodajte sadržaj i kopirajte liniju sa kartice Ugradnja na sajt.

## Provere

```bash
npm test
```

Testovi: pretraga sadržaja, zaštita odgovora, tok razgovora, forme, panel i baza. Isti testovi rade i nad pravim Postgresom:

```bash
TEST_DATABASE_URL=postgres://korisnik:lozinka@host:5432/baza npm test
```

Deset provera nad pravim AI modelom (troše malo novca, pa se puštaju samo na zahtev):

```bash
AI_GATEWAY_API_KEY=... npm run eval
```

Brzina jednog odgovora bez pravog modela i mreže (lokalna baza sa kašnjenjem od 15 ms po upitu umesto Supabase-a, demo model umesto AI-ja): koliko server radi pre nego što pita model, kada prva reč napusti server i koliko upita ka bazi ide u jednom odgovoru.

```bash
npm run bench
```

U folderu `e2e` su dva prolaza kroz pregledač (widget i panel). Traže paket `playwright` i pokrenutu aplikaciju.

## Pre objave na produkciju (obavezno)

Lokalni testovi rade nad pglite-om, a `npm run bench` nad lažnom bazom: nijedan ne vidi Supabase pooler (Supavisor)
ni Vercel. Zato 2. 12. 2026 sve provere jesu prošle, a produkcija posle #7 nije radila: istovremeni upiti
(`Promise.all`) su kroz pooler visili do granice od 60 s. Od tada važi:

1. Svaka izmena ide prvo na Vercel preview (grana), koji radi nad istom bazom i istim pooler-om.
2. Na preview-u test opterećenja: `node e2e/opterecenje.mjs <preview?_vercel_share=…> 25 20`. Prolazi kad su sve
   sesije i sva pitanja 200 i nijedan zahtev nije blizu 60 s. Probne razgovore posle obrisati (uputstvo u fajlu).
   Obavezno kad izmena dira bazu: istovremeni upiti, transakcije, opcije konekcije, nove tabele.
3. Pre spajanja na `main` zapisati ID trenutnog produkcionog deployment-a (za vraćanje).
4. Posle objave: runtime greške na Vercelu (prvih 5 minuta) i nekoliko pravih pitanja kroz sajt klijenta. Na prvi
   znak greške vratiti prethodni deployment (Instant Rollback), pa tek onda tražiti uzrok.
5. Ono što recenzija ili izveštaj navede kao „nije provereno“ blokira objavu dok se ne proveri.

`postgres.js` iza Supavisor-a mora da ima `max_pipeline: 1` (vidi `POSTGRES_OPTIONS` u `src/lib/db/client.ts`)
dok Supabase ne pređe na Supavisor 2.10 ili noviji.

## Kako radi

- **Sadržaj** se deli na odeljke. Na svako pitanje traže se odeljci koji mu odgovaraju; pretraga razume latinicu, ćirilicu, kucanje bez kvačica i padeže.
- **Model** dobija osnovne podatke o firmi, interna pravila i nađene odeljke, i odgovara samo iz toga. Uz svako pitanje dobija i datum, dan i sat po vremenu firme (Europe/Belgrade), ne po UTC-u. Uputstvo i razgovor idu sa oznakom za keš (Anthropic prompt caching), a dug razgovor modelu ide samo od skorijih pitanja.
- **Brzina**: server čita bazu u jednom krugu, pitanje upisuje dok model već piše, a odgovor kreće ka posetiocu rečenicu po rečenicu čim je jasno da je to odgovor, a ne uvod u pretragu (uvod koji najavljuje pretragu, „Da proverim…“, „Let me check…“, čeka kraj koraka i odbacuje se ako pretraga usledi). Prozor traži sesiju dok mu se JavaScript još učitava. Widget počinje da učitava prozor već kad pokazivač stane na dugme (`AlfaOmega.prepare()` za sajtove koji otvaraju razgovor svojim dugmetom), ali takav prozor traži sesiju tek kad se razgovor otvara (pritisak na dugme je dovoljan), pa prelazak mišem ne pravi razgovor u bazi i ne troši limit sesija.
- **Događaji za stranu**: `alfaomega:open` i `alfaomega:close` stižu samo kad se razgovor stvarno otvori i zatvori. Strana koja otvori i zatvori razgovor dok je widget sakriven (`display: none`) ne dobija ih; za učitavanje unapred je ionako `AlfaOmega.prepare()`.
- **Zaštita** proverava svaku rečenicu pre nego što je kupac vidi. Cena ili procenat kojih nema u sadržaju, obećanje u ime firme i ispisivanje internih pravila zamenjuju se ponudom za razgovor sa timom (bez imejla za obaveštenja: direktnim kontaktom, a kod bota sa formom i ponudom da se forma otvori). Beleške koje model piše sebi izostavljaju se: jezik ili pismo odgovora („Visitor wrote in Cyrillic“, „Odgovor na srpskom;“), pozivanje na uputstva i nazivi alata, tagova i blokova. Obične rečenice o posetiocima, pravilima i jezicima („Posetilac pita, a bot odgovara…“, „Po pravilima kuće…“) ostaju. Ako bi filter izbacio ceo odgovor, posetilac ga ipak dobija (kroz istu zaštitu); samo rečenica koja je sigurno beleška (naziv alata ili bloka, „LANGUAGE FIRST“) se tada zamenjuje rečenicom zaštite.
- **Predaja čoveku** postoji samo kad bot ima imejl za obaveštenja i servis može da šalje imejl (`RESEND_API_KEY`); inače bot daje telefon ili imejl i ne obećava da će se neko javiti, a zaglavlje prozora kaže isto. Razgovor u kom posetilac traži osobu ili se žali i tada dobija oznaku „Traži osobu“ u panelu (prepoznaje ga server), uz napomenu da niko nije obavešten.
- **Forme** otvara bot, a popunjava i šalje kupac, uz saglasnost. Bot ne može sam da upiše kontakt.
- **Limiti**: broj poruka po posetiocu u minutu i mesečni limit po botu, da trošak ne može da iznenadi.

## Šta nije urađeno

- Odgovori pravog AI modela nisu testirani; za to treba ključ, a provere su spremne (`npm run eval`).
- Bot radi samo na sajtu. Viber, WhatsApp i Instagram nisu urađeni.
- Zahtev za termin je zahtev: stiže vlasniku, ne upisuje se u kalendar.
- Glasom se može postaviti pitanje (u pregledačima koji to podržavaju), ali bot ne odgovara glasom.
- Panel ima jednu lozinku za agenciju. Klijenti nemaju svoje naloge.
- Lista dozvoljenih sajtova sprečava da se bot prikaže na tuđem sajtu u običnom pregledaču; nije zamena za prijavu.

## Folderi

- `src/lib` – pretraga, zaštita, tok razgovora, baza
- `src/components/chat` – prozor razgovora
- `src/app` – strane, panel i API
- `public/widget.js` – skripta koja se ubacuje na sajt klijenta
- `materijali` – prezentacija, istraživanje, izgled bota, flajer i objava (PDF), sa izvornim HTML fajlovima u `materijali/src`
