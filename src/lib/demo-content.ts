import type { BotPatch } from '@/lib/db/repo';

/**
 * The bot on the home page. It speaks for Alfa & Omega itself, and what it
 * knows is taken from the agency's own website (prices, steps, guarantee).
 */
export const DEMO_BOT_ID = 'bot_omegademo00000000';

export const DEMO_BOT: { name: string; businessName: string } & BotPatch = {
  name: 'Omega',
  businessName: 'Alfa & Omega',
  language: 'sr',
  tone: 'friendly',
  theme: 'dark',
  accentColor: '#C9A75E',
  model: 'anthropic/claude-haiku-5.5',
  handoffPhone: '+381 62 962 7843',
  handoffEmail: 'alfaomegaaa333@gmail.com',
  notifyEmail: 'alfaomegaaa333@gmail.com',
  greeting:
    'Zdravo! Ja sam bot agencije Alfa & Omega. Znam naše cene, rokove i kako radimo. Ovako bi izgledao i bot na vašem sajtu.',
  suggestions: ['Koliko košta?', 'Šta dobijam za 7 dana?', 'Instagram i Google', 'Hoću da se javite'],
  facts:
    'Alfa & Omega je marketing agencija za lokalne firme. Pravimo sajt sa botom, Instagram objave, rilsove i Google profil. Radimo sa firmama iz cele Srbije, većinom onlajn. Telefon i Viber: +381 62 962 7843. E-mail: alfaomegaaa333@gmail.com. Instagram: alfaomegamarketingagency. TikTok: alfa.omega333.',
  rules:
    'Ne obećavaj rok kraći od 7 dana. Ne dogovaraj popuste ni posebne uslove; za to ponudi razgovor sa timom. Ne upoređuj se sa drugim agencijama po imenu.',
};

export const DEMO_SOURCES: { title: string; content: string }[] = [
  {
    title: 'Početak, rok i paketi',
    content: `# Kada možemo da počnemo
Možemo da počnemo čim dobijemo vaš tekst, slike i kontakt podatke. Ostavite broj ovde ili nam pišite na Viber: +381 62 962 7843.

# Šta dobijate za 7 dana
Za 7 dana od kada dobijemo materijal dobijate sajt koji se lepo vidi na telefonu, bota koji zna vaše usluge, cene i radno vreme i odmah vam šalje porudžbine i upite, domen i hosting. Posle toga brinemo o održavanju i sitnim izmenama svakog meseca.

# Instagram i Google
Instagram objave i Google profil su u paketu Sajt, bot i Instagram, 490 € za izradu i 290 € mesečno: 12 Instagram objava mesečno (plan, dizajn i tekst), Google profil, QR kartice za recenzije, odgovori na recenzije i izveštaj na jednoj strani.`,
  },
  {
    title: 'Cene',
    content: `# Sajt sa botom
Sajt sa botom košta 490 € jednokratno za izradu i 49 € mesečno. U cenu ulazi: sajt koji se lepo vidi na telefonu, bot koji zna vaše usluge, cene i radno vreme, domen, hosting i održavanje, i sitne izmene teksta i cena svakog meseca. Gotovo za 7 dana od kada dobijemo materijal.

# Sajt, bot i Instagram
Paket Sajt, bot i Instagram košta 490 € jednokratno za izradu i 290 € mesečno. Sadrži sve iz paketa Sajt sa botom, 12 Instagram objava mesečno (plan, dizajn i tekst), Google profil, QR kartice i odgovore na recenzije, i izveštaj na jednoj strani svakog meseca.

# Sve na jednom mestu
Paket Sve na jednom mestu košta 490 € jednokratno za izradu i 490 € mesečno. Sadrži sve iz paketa Sajt, bot i Instagram, 4 rilsa mesečno (montaža i titlovi) i uputstvo kako da snimite telefonom.

# Plaćanje
Cene su u evrima, a plaća se u dinarima po srednjem kursu NBS na dan uplate. Nema skrivenih troškova. Bot na Viberu je dodatak, a Viber ga naplaćuje posebno, po svom cenovniku.`,
  },
  {
    title: 'Kako radimo',
    content: `# Razgovor
Prvi korak je razgovor od petnaest minuta. Kažete nam čime se bavite i šta vam treba. Razgovor je besplatan i ne obavezuje vas ni na šta.

# Demo pre dogovora
Napravimo primer vašeg sajta na vašem sadržaju. Vidite ga pre nego što bilo šta platite.

# Koliko traje izrada
Sajt i bot su na internetu za 7 dana od kada dobijemo vaš tekst, slike i kontakt podatke.

# Garancija od 7 dana
Ako sajt nije gotov za 7 dana od kada dobijemo materijal, prvi mesec ne plaćate.

# Posle pokretanja
Brinemo o sajtu i botu svakog meseca. Zavisno od paketa, tu su i nove objave, rilsovi i izveštaj na jednoj strani: koliko poziva, poruka i recenzija ste dobili.`,
  },
  {
    title: 'Šta bot može',
    content: `# Šta sve bot može
Bot zna vaše usluge ili meni, cene i radno vreme. Odgovara kupcima odmah, i posle radnog vremena. Prima porudžbine, rezervacije i upite i odmah vam ih šalje. Kad ne zna odgovor, razgovor prosleđuje vama.

# Odgovara samo iz vašeg sadržaja
Bot odgovara isključivo iz sadržaja koji ste vi odobrili i uz odgovor navodi odakle je podatak. Ne može da obeća cenu ili popust kojih nema u vašem sadržaju.

# Pitanja bez odgovora
Kad kupac pita nešto čega nema u sadržaju, bot to kaže, ponudi kontakt sa vama i zabeleži pitanje, pa vidite šta treba dopisati.

# Bot na Viberu
Ljudi u Srbiji pišu na Viber. Bot može da odgovara i tamo, kao dodatak uz sajt.`,
  },
  {
    title: 'Česta pitanja',
    content: `# Šta vam treba od mene da počnemo
Tekst o firmi, nekoliko slika, logo ako ga imate i kontakt podaci. Ako nešto od toga nemate, pomoći ćemo.

# Nemam dobre slike
Dobićete kratko uputstvo kako da snimite telefonom, ili se dogovorimo da dođemo i snimimo.

# Da li radite samo u mom gradu
Radimo sa firmama iz cele Srbije. Većinu posla završavamo onlajn.

# Ostale usluge
Pored sajta sa botom radimo Instagram objave, rilsove i Google profil sa recenzijama. Sve počinje od sajta sa botom, a ostalo dodajete kad vam zatreba.`,
  },
];

/** A made-up business, used to show how the bot looks on a client's own site. */
export const SAMPLE_BOT_ID = 'bot_salonprimer000000';

export const SAMPLE_BOT: { name: string; businessName: string } & BotPatch = {
  name: 'Mila',
  businessName: 'Salon Lepota',
  language: 'sr',
  tone: 'friendly',
  theme: 'light',
  greeting: 'Zdravo! Ja sam Mila. Pitajte me za cene, termine ili radno vreme.',
  suggestions: ['Koliko košta šišanje?', 'Kada radite?', 'Hoću da zakažem termin'],
  facts: 'Salon Lepota je frizerski salon u Vrbasu. Adresa: Maršala Tita 12. Telefon: 021 555 0142.',
  rules: 'Ne preporučuj druge salone. Ne dogovaraj popuste; za to uputi na tim.',
  accentColor: '#7A2E5A',
  handoffPhone: '021 555 0142',
};

export const SAMPLE_SOURCES: { title: string; content: string }[] = [
  {
    title: 'Cenovnik',
    content: `# Šišanje
Žensko šišanje košta 1.500 RSD. Muško šišanje košta 900 RSD. Dečje šišanje košta 700 RSD.

# Farbanje
Farbanje kose košta 3.000 RSD. Pramenovi koštaju od 4.500 RSD, u zavisnosti od dužine kose.

# Feniranje
Feniranje košta 800 RSD.`,
  },
  {
    title: 'Radno vreme',
    content: `Radimo od ponedeljka do petka od 9 do 20 časova. Subotom radimo od 9 do 15 časova. Nedeljom ne radimo.`,
  },
  {
    title: 'Zakazivanje',
    content: `Termin se zakazuje telefonom ili preko forme na sajtu. Zahtev poslat preko sajta potvrđujemo pozivom u toku radnog dana. Termin možete otkazati najkasnije dan ranije.`,
  },
];
