import { describe, expect, it } from 'vitest';
import { assertPublicUrl } from './ssrf';

describe('assertPublicUrl', () => {
  it('accepts ordinary web addresses', () => {
    expect(assertPublicUrl('https://salon.rs/cenovnik').hostname).toBe('salon.rs');
    expect(assertPublicUrl('http://www.primer.com').protocol).toBe('http:');
  });

  it('refuses anything that is not http or https', () => {
    expect(() => assertPublicUrl('file:///etc/passwd')).toThrow();
    expect(() => assertPublicUrl('ftp://salon.rs')).toThrow();
    expect(() => assertPublicUrl('nije adresa')).toThrow();
  });

  it('refuses addresses that point inside a private network', () => {
    for (const url of [
      'http://localhost:3000', 'http://127.0.0.1', 'http://10.0.0.5', 'http://192.168.1.1',
      'http://172.16.0.1', 'http://169.254.169.254/latest/meta-data', 'http://[::1]', 'http://0.0.0.0',
      'http://server.internal', 'http://printer.local',
    ]) {
      expect(() => assertPublicUrl(url), url).toThrow();
    }
  });

  it('refuses addresses with a username or password in them', () => {
    expect(() => assertPublicUrl('https://user:pass@salon.rs')).toThrow();
  });
});
