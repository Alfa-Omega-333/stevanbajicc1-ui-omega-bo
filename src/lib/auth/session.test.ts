import { describe, expect, it } from 'vitest';
import { hashVisitor, isPasswordCorrect, signAdminSession, verifyAdminSession } from './session';

const secret = 'test-secret-with-enough-length-1234567890';

describe('admin session', () => {
  const now = new Date('2026-11-28T10:00:00Z');

  it('accepts a session it signed', () => {
    const token = signAdminSession(secret, now);
    expect(verifyAdminSession(token, secret, now)).toBe(true);
  });

  it('refuses a session signed with another secret', () => {
    const token = signAdminSession('a-different-secret-1234567890-abcdefgh', now);
    expect(verifyAdminSession(token, secret, now)).toBe(false);
  });

  it('refuses a session whose expiry was edited', () => {
    const token = signAdminSession(secret, now);
    const [expires, signature] = token.split('.');
    expect(verifyAdminSession(`${Number(expires) + 1000}.${signature}`, secret, now)).toBe(false);
  });

  it('refuses a session after it expires', () => {
    const token = signAdminSession(secret, now);
    const eightDaysLater = new Date(now.getTime() + 8 * 24 * 3600 * 1000);
    expect(verifyAdminSession(token, secret, eightDaysLater)).toBe(false);
  });

  it('refuses garbage', () => {
    expect(verifyAdminSession('', secret, now)).toBe(false);
    expect(verifyAdminSession('abc', secret, now)).toBe(false);
    expect(verifyAdminSession(undefined, secret, now)).toBe(false);
  });
});

describe('isPasswordCorrect', () => {
  it('matches only the exact password', () => {
    expect(isPasswordCorrect('tajna123', 'tajna123')).toBe(true);
    expect(isPasswordCorrect('tajna124', 'tajna123')).toBe(false);
    expect(isPasswordCorrect('', 'tajna123')).toBe(false);
  });

  it('never matches when no password is configured', () => {
    expect(isPasswordCorrect('', '')).toBe(false);
    expect(isPasswordCorrect('bilo sta', undefined)).toBe(false);
  });
});

describe('hashVisitor', () => {
  it('gives the same result for the same visitor and a different one for another', () => {
    expect(hashVisitor('visitor-a', secret)).toBe(hashVisitor('visitor-a', secret));
    expect(hashVisitor('visitor-a', secret)).not.toBe(hashVisitor('visitor-b', secret));
  });

  it('does not contain the visitor id itself', () => {
    expect(hashVisitor('visitor-a', secret)).not.toContain('visitor-a');
  });
});
