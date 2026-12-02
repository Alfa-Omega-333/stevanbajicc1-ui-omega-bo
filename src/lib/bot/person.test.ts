import { describe, expect, it } from 'vitest';
import { asksForPerson } from './person';

describe('asksForPerson', () => {
  it('recognises a visitor who asks for a person or complains, in Serbian and English', () => {
    for (const text of [
      'Mogu li da razgovaram sa nekim iz salona?',
      'Hoću da pričam sa čovekom',
      'Хоћу да причам са човеком',
      'Mogu li da pricam sa zivom osobom?',
      'Povežite me sa vlasnikom.',
      'Dajte mi čoveka, molim vas',
      'Imam reklamaciju na porudžbinu.',
      'Can I talk to a real person?',
      'Please connect me with someone from the restaurant.',
      'I want to speak to the manager.',
      'I have a complaint about my order.',
    ]) {
      expect(asksForPerson(text), text).toBe(true);
    }
  });

  it('leaves ordinary questions alone, also those about people and staff', () => {
    for (const text of [
      'Imate li sto za 6 osoba u subotu?',
      'Rezervacija za četiri osobe, molim.',
      'Hoću da razgovaram o rezervaciji za 5 osoba.',
      'Koliko košta pljeskavica?',
      'Are you a human?',
      'Do your staff speak English?',
      'Table for four people tonight?',
      'Kako radi vaš bot?',
    ]) {
      expect(asksForPerson(text), text).toBe(false);
    }
  });
});
