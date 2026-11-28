import { describe, expect, it } from 'vitest';
import { isOriginAllowed } from './origin';

describe('isOriginAllowed', () => {
  it('allows every site when the list is empty', () => {
    expect(isOriginAllowed([], 'https://bilo-koji.rs')).toBe(true);
    expect(isOriginAllowed([], null)).toBe(true);
  });

  it('allows a listed domain with or without www, on any scheme or port', () => {
    const allowed = ['salon.rs'];
    expect(isOriginAllowed(allowed, 'https://salon.rs')).toBe(true);
    expect(isOriginAllowed(allowed, 'https://www.salon.rs')).toBe(true);
    expect(isOriginAllowed(allowed, 'http://salon.rs:8080')).toBe(true);
  });

  it('accepts list entries written as full addresses', () => {
    expect(isOriginAllowed(['https://www.salon.rs/'], 'https://salon.rs')).toBe(true);
  });

  it('refuses other domains, including look-alikes', () => {
    const allowed = ['salon.rs'];
    expect(isOriginAllowed(allowed, 'https://drugi.rs')).toBe(false);
    expect(isOriginAllowed(allowed, 'https://salon.rs.napadac.com')).toBe(false);
    expect(isOriginAllowed(allowed, 'https://nijesalon.rs')).toBe(false);
  });

  it('refuses a missing or malformed origin when a list is set', () => {
    expect(isOriginAllowed(['salon.rs'], null)).toBe(false);
    expect(isOriginAllowed(['salon.rs'], 'nije-adresa')).toBe(false);
  });

  it('supports a wildcard for subdomains', () => {
    const allowed = ['*.salon.rs'];
    expect(isOriginAllowed(allowed, 'https://shop.salon.rs')).toBe(true);
    expect(isOriginAllowed(allowed, 'https://salon.rs')).toBe(true);
    expect(isOriginAllowed(allowed, 'https://shop.drugi.rs')).toBe(false);
  });

  it('always allows the app itself, for the preview in the admin panel', () => {
    expect(isOriginAllowed(['salon.rs'], 'https://omega.example', 'https://omega.example')).toBe(true);
  });
});
