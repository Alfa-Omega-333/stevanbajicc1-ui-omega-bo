import { createHmac, timingSafeEqual } from 'node:crypto';

const SESSION_DAYS = 7;
export const ADMIN_COOKIE = 'omega_admin';

const sign = (value: string, secret: string) =>
  createHmac('sha256', secret).update(value).digest('base64url');

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** The admin cookie: an expiry time and a signature that only this server can produce. */
export function signAdminSession(secret: string, now: Date = new Date()): string {
  const expires = String(now.getTime() + SESSION_DAYS * 24 * 3600 * 1000);
  return `${expires}.${sign(`admin:${expires}`, secret)}`;
}

export function verifyAdminSession(token: string | undefined, secret: string, now: Date = new Date()): boolean {
  if (!token) return false;
  const [expires, signature] = token.split('.');
  if (!expires || !signature || !/^\d+$/.test(expires)) return false;
  if (Number(expires) < now.getTime()) return false;
  return safeEqual(signature, sign(`admin:${expires}`, secret));
}

export function isPasswordCorrect(given: string, configured: string | undefined): boolean {
  if (!configured || !given) return false;
  // Compare digests so the comparison takes the same time whatever the lengths are.
  return safeEqual(sign(given, 'password-check'), sign(configured, 'password-check'));
}

/** Visitors are stored only as a keyed hash, never as the id their browser holds. */
export function hashVisitor(visitorId: string, secret: string): string {
  return sign(`visitor:${visitorId}`, secret);
}

export function hashIp(ip: string, secret: string): string {
  return sign(`ip:${ip}`, secret).slice(0, 24);
}

/** The server secret. A fixed value is used only on a developer's own machine. */
export function appSecret(): string {
  const secret = process.env.OMEGA_SECRET;
  if (secret && secret.length >= 24) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('OMEGA_SECRET must be set to a random string of at least 24 characters.');
  }
  return 'development-only-secret-not-for-production';
}
