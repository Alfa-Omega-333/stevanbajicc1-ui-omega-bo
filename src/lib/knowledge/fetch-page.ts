import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { assertPublicUrl } from '@/lib/net/ssrf';
import { htmlToText } from './html';

const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 4;

async function assertPublicHost(url: URL): Promise<void> {
  if (isIP(url.hostname)) return; // already checked by assertPublicUrl
  const { address } = await lookup(url.hostname);
  // A public name must not point at a private address.
  assertPublicUrl(`http://${address.includes(':') ? `[${address}]` : address}`);
}

/** Downloads a public web page and returns its readable text. */
export async function fetchPageText(input: string): Promise<{ url: string; title: string | null; text: string }> {
  let url = assertPublicUrl(input);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(url);
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(12_000),
      headers: { 'user-agent': 'OmegaBot/1.0 (content import)', accept: 'text/html,application/xhtml+xml' },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new Error('bad_redirect');
      url = assertPublicUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok) throw new Error(`http_${response.status}`);
    const type = response.headers.get('content-type') ?? '';
    if (!type.includes('html') && !type.includes('text/plain')) throw new Error('not_a_page');
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_BYTES) throw new Error('page_too_large');
    const body = new TextDecoder('utf-8').decode(buffer);
    const page = type.includes('html') ? htmlToText(body) : { title: null, text: body.trim() };
    if (page.text.length < 20) throw new Error('empty_page');
    return { url: url.toString(), title: page.title, text: page.text };
  }
  throw new Error('too_many_redirects');
}
