import { isIP } from 'node:net';

function isPrivateIPv4(host: string): boolean {
  const [a, b] = host.split('.').map(Number);
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

/**
 * Checks an address typed into the admin panel before the server fetches it,
 * so the import feature cannot be pointed at the server's own network.
 */
export function assertPublicUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error('invalid_url');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('unsupported_protocol');
  if (url.username || url.password) throw new Error('credentials_in_url');

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const version = isIP(host);
  if (version === 4 && isPrivateIPv4(host)) throw new Error('private_address');
  if (version === 6) throw new Error('private_address');
  if (
    host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
    host.endsWith('.internal') || !host.includes('.')
  ) {
    throw new Error('private_address');
  }
  return url;
}
