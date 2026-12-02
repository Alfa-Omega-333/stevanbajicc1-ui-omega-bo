// Tells Serbian from English in short chat messages, so a page written in Cyrillic shows a
// Serbian answer in Cyrillic and leaves an English answer as it is. Names of dishes and
// products travel between the two languages, so single words decide nothing; the small words
// every sentence needs (je, da, se / the, is, you) and letters one language never uses do.

import { isMostlyCyrillic } from './cyrillic';

export type Language = 'sr' | 'en';

const SERBIAN = new Set(
  (
    'je se da na za od sa su ne li sam smo ste si će ćemo ćete ili ali već još samo kako koliko šta sta gde gdje kada kad ' +
    'koji koja koje kog kojeg čega mogu može možete moze mozete imamo imate ima nema nemam nemamo radimo radi rade ' +
    'cena cene cenu košta kosta koštaju dinara din danas sutra juče dostava dostavu dostavom porudžbina porudžbinu ' +
    'poručiti poručite rezervacija rezervaciju rezervišete pozovite nas vas vam nam nama vama molim hvala dobar dobro ' +
    'dan jelo jela jelu uvek svaki svakog svakim subotom nedeljom radnim danom ponedeljka petka časova sati sata ' +
    'treba bi bilo bio bila biti jeste nije nisu nismo jer kao ovo ova ovaj taj ta tu tamo kod pre posle oko ' +
    'meniju jelovnik jelovniku stalnom ponuda ponudi ponude broj broju telefon telefonu pišite javite možemo ' +
    'zdravo pozdrav izvinite naravno žao nažalost takođe tačno odmah uskoro vreme vremena radno'
  ).split(/\s+/),
);

const ENGLISH = new Set(
  (
    'the and is are was were you your yours we our ours they their it its this that these those what which who whom ' +
    'when where why how can could would should will shall have has had do does did not for with from at by of in ' +
    'about there here please thank thanks hello hi yes also only every each any some much many more most costs cost ' +
    'price prices open opens closed close until today tomorrow yesterday order orders delivery deliver call us my ' +
    'menu dish dishes always day days week weekend monday tuesday wednesday thursday friday saturday sunday hours ' +
    'available sorry unfortunately just like get book booking table reservation phone number than then if or but'
  ).split(/\s+/),
);

/** Parts that say nothing about the language of the sentence around them. */
const NEUTRAL = [
  /https?:\/\/\S+/gi,
  /www\.\S+/gi,
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  /(?<![\w.])@[\w.]+/g,
  // A dish named in the other language: "Bean soup (Pasulj)", "pasulj (bean soup)", "„Gozba“".
  /\([^()]*\)/g,
  /[„“”"«»][^„“”"«»]*[“”"«»]/g,
  /\[[^\]]*\]/g,
];

/**
 * 'sr' or 'en' for a chat message, or null when the text gives no sign either way
 * (a number, a name, one word). Cyrillic text is Serbian.
 */
export function detectLanguage(text: string): Language | null {
  if (!text.trim()) return null;
  if (isMostlyCyrillic(text)) return 'sr';

  let plain = text;
  for (const pattern of NEUTRAL) plain = plain.replace(pattern, ' ');

  let sr = 0;
  let en = 0;
  // The small words alone: an English sentence that lists Serbian dishes has none of Serbian's.
  let serbianWords = 0;
  let englishWords = 0;
  for (const raw of plain.match(/\p{L}+(?:'\p{L}+)?/gu) ?? []) {
    const word = raw.toLowerCase();
    if (SERBIAN.has(word)) {
      sr += 1;
      serbianWords += 1;
    } else if (/[čćšžđ]/.test(word)) {
      // A word with Serbian letters is most often the name of a dish or a place ("ćevapi",
      // "Ćevapčići"), which an English answer uses too; a capitalised one even more so.
      sr += raw[0] === raw[0].toLowerCase() ? 1 : 0.5;
    }
    if (ENGLISH.has(word)) {
      en += 1;
      englishWords += 1;
    } else if (/'(?:s|t|re|ll|ve|m|d)$/.test(word)) {
      en += 2;
      englishWords += 1;
    } else if (/[qwxy]|th/.test(word) && !SERBIAN.has(word)) en += 0.5;
  }
  // Cyrillic letters in a mostly Latin text are Serbian words too.
  const cyrillicWords = (plain.match(/[Ѐ-ӿ]+/g) ?? []).length;
  sr += cyrillicWords;

  // "We have ćevapi, pljeskavica, šopska salata and gibanica.": English glue, Serbian names only.
  if (englishWords >= 2 && serbianWords === 0 && cyrillicWords === 0) return 'en';
  if (sr === en) return null;
  return sr > en ? 'sr' : 'en';
}

/**
 * Whether an answer is shown in Cyrillic: only a Serbian answer, and only on a Cyrillic page or
 * after a question written in Cyrillic. An English answer stays as the model wrote it; turned
 * into Cyrillic letters it cannot be read ("chat" -> "цхат").
 */
export function showInCyrillic(input: { pageCyrillic: boolean; question: string; answer: string }): boolean {
  const askedInCyrillic = isMostlyCyrillic(input.question);
  if (!input.pageCyrillic && !askedInCyrillic) return false;
  // While the first words of an answer stream in, they may not tell; the question does.
  const language = detectLanguage(input.answer) ?? detectLanguage(input.question);
  return language !== 'en';
}
