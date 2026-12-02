import { toCyrillic } from '@/lib/text/cyrillic';

export type Language = 'sr' | 'en';
/** The language of the chat window; a Cyrillic page gets the Serbian texts in Cyrillic. */
export type UiLanguage = Language | 'sr-Cyrl';

/** How a visitor reaches a person (PublicBot.contact). */
export type Contact = { team: boolean; phone: string | null; email: string | null };

/**
 * The second sentence of the notice above the conversation. "Just ask for a person" only when the
 * bot can alert the team; otherwise the direct contact, or nothing, so it promises no one. The
 * contact may be missing (a session from an older version of the app, during a deploy or a
 * rollback); the notice then names no one rather than breaking the window.
 */
const srPerson = (contact?: Contact | null) =>
  contact?.team
    ? ' Za osobu iz tima samo recite.'
    : contact?.phone
      ? ` Za sve ostalo pozovite ${contact.phone}.`
      : contact?.email
        ? ` Za sve ostalo pišite na ${contact.email}.`
        : '';
const enPerson = (contact?: Contact | null) =>
  contact?.team
    ? ' Just ask if you want a person.'
    : contact?.phone
      ? ` For anything else, call ${contact.phone}.`
      : contact?.email
        ? ` For anything else, write to ${contact.email}.`
        : '';

const sr = {
  disclosure: (business: string, contact?: Contact | null) => `Razgovarate sa AI asistentom firme ${business}.${srPerson(contact)}`,
  disclosureDemo: (business: string, contact?: Contact | null) =>
    `Razgovarate sa automatskim asistentom firme ${business}.${srPerson(contact)}`,
  placeholder: 'Napišite pitanje',
  send: 'Pošalji',
  close: 'Zatvori razgovor',
  newConversation: 'Novi razgovor',
  stop: 'Prekini odgovor',
  speak: 'Izgovorite pitanje',
  stopSpeaking: 'Zaustavi snimanje',
  listening: 'Slušam…',
  thinking: 'Asistent piše',
  searching: 'Tražim u sadržaju…',
  sources: 'Izvor',
  teamNotified: 'Tim je obavešten',
  formContact: 'Ostavite kontakt',
  formBooking: 'Zahtev za termin',
  name: 'Ime i prezime',
  phone: 'Telefon',
  email: 'E-mail',
  service: 'Usluga',
  preferredTime: 'Kada vam odgovara',
  note: 'Napomena',
  optional: 'nije obavezno',
  consent: 'Saglasan/na sam da me tim kontaktira povodom ovog upita.',
  privacy: 'Politika privatnosti',
  submitContact: 'Pošalji kontakt',
  submitBooking: 'Pošalji zahtev',
  cancel: 'Odustani',
  sending: 'Šaljem…',
  formSent: (name: string) => `Poslato. Hvala, ${name}.`,
  formClosed: 'Forma je zatvorena.',
  needContact: 'Upišite telefon ili e-mail.',
  needName: 'Upišite ime.',
  needConsent: 'Potrebna je saglasnost.',
  formFailed: 'Slanje nije uspelo. Proverite podatke i pokušajte ponovo.',
  errorGeneric: 'Odgovor nije stigao. Pošaljite poruku ponovo.',
  errorRate: 'Previše poruka za kratko vreme. Sačekajte minut pa nastavite.',
  errorUnavailable: 'Asistent trenutno nije dostupan.',
  errorOrigin: 'Ovaj asistent nije odobren za ovaj sajt.',
  errorNotFound: 'Asistent nije pronađen.',
  retry: 'Pokušaj ponovo',
  loading: 'Učitavam…',
  cautionDemo: 'Asistent može da pogreši. Za važne odluke pitajte tim.',
  caution: 'AI asistent može da pogreši. Za važne odluke pitajte tim.',
};

const en: typeof sr = {
  disclosure: (business, contact) => `You are talking to the AI assistant of ${business}.${enPerson(contact)}`,
  disclosureDemo: (business, contact) => `You are talking to the automated assistant of ${business}.${enPerson(contact)}`,
  placeholder: 'Type your question',
  send: 'Send',
  close: 'Close chat',
  newConversation: 'New conversation',
  stop: 'Stop the answer',
  speak: 'Speak your question',
  stopSpeaking: 'Stop recording',
  listening: 'Listening…',
  thinking: 'The assistant is typing',
  searching: 'Searching the content…',
  sources: 'Source',
  teamNotified: 'The team has been notified',
  formContact: 'Leave your contact',
  formBooking: 'Appointment request',
  name: 'Full name',
  phone: 'Phone',
  email: 'E-mail',
  service: 'Service',
  preferredTime: 'When suits you',
  note: 'Note',
  optional: 'optional',
  consent: 'I agree to be contacted by the team about this enquiry.',
  privacy: 'Privacy policy',
  submitContact: 'Send contact',
  submitBooking: 'Send request',
  cancel: 'Cancel',
  sending: 'Sending…',
  formSent: (name) => `Sent. Thank you, ${name}.`,
  formClosed: 'The form was closed.',
  needContact: 'Enter a phone number or an e-mail address.',
  needName: 'Enter your name.',
  needConsent: 'Your consent is needed.',
  formFailed: 'Sending failed. Check the details and try again.',
  errorGeneric: 'The answer did not arrive. Send your message again.',
  errorRate: 'Too many messages in a short time. Wait a minute, then continue.',
  errorUnavailable: 'The assistant is not available right now.',
  errorOrigin: 'This assistant is not approved for this website.',
  errorNotFound: 'Assistant not found.',
  retry: 'Try again',
  loading: 'Loading…',
  cautionDemo: 'The assistant can be wrong. For important decisions, ask the team.',
  caution: 'The AI assistant can be wrong. For important decisions, ask the team.',
};

export type Strings = typeof sr;
const cyrillic = Object.fromEntries(
  Object.entries(sr).map(([key, value]) => [
    key,
    typeof value === 'function'
      ? (...args: unknown[]) => toCyrillic((value as (...a: unknown[]) => string)(...args))
      : toCyrillic(value),
  ]),
) as Strings;

export const STRINGS: Record<UiLanguage, Strings> = { sr, en, 'sr-Cyrl': cyrillic };
