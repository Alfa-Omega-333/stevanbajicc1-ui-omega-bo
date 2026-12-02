import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { earlySessionScript, VISITOR_ID } from './early-session';

/** Runs the inline script in a bare page with only what a browser frame would give it. */
function runScript(script: string, page: { stored?: string | null; search?: string; framed?: boolean; referrer?: string }) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const storage = new Map<string, string>();
  if (page.stored) storage.set('omega:visitor', page.stored);
  const window: Record<string, unknown> = {};
  const parent = page.framed ? {} : window;
  window.parent = parent;
  const sandbox = {
    window,
    location: { search: page.search ?? '', origin: 'https://alfa-omega-bot.vercel.app' },
    document: { referrer: page.referrer ?? '' },
    localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) },
    crypto: globalThis.crypto,
    URL,
    URLSearchParams,
    JSON,
    fetch: (url: string, init: { body: string }) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ conversationId: 'c_123' }) });
    },
  };
  runInNewContext(script, sandbox);
  return { calls, storage, window };
}

describe('earlySessionScript', () => {
  it('asks for the session of a returning visitor with the host from the widget', async () => {
    const { calls, window } = runScript(earlySessionScript('bot_71sbnl0ezolxw45k'), {
      stored: 'v_abcdefghijklmnopqrstuvwx',
      search: '?host=https%3A%2F%2Fgozba-vrbas.pages.dev&lang=sr-Cyrl',
      framed: true,
      referrer: 'https://gozba-vrbas.pages.dev/meni/',
    });
    expect(calls).toEqual([
      {
        url: '/api/session',
        body: {
          botId: 'bot_71sbnl0ezolxw45k',
          visitorId: 'v_abcdefghijklmnopqrstuvwx',
          parentOrigin: 'https://gozba-vrbas.pages.dev',
          pageUrl: 'https://gozba-vrbas.pages.dev/meni/',
          fresh: false,
        },
      },
    ]);
    const early = window.__omegaEarlySession as { botId: string; visitor: string; result: Promise<unknown> };
    expect(early.botId).toBe('bot_71sbnl0ezolxw45k');
    expect(await early.result).toEqual({ ok: true, body: { conversationId: 'c_123' } });
  });

  it('gives a first-time visitor an id and remembers it, as the chat itself would', () => {
    const { calls, storage, window } = runScript(earlySessionScript('bot_71sbnl0ezolxw45k'), {});
    const id = storage.get('omega:visitor')!;
    expect(id).toMatch(VISITOR_ID);
    expect(calls[0].body).toMatchObject({ visitorId: id, parentOrigin: 'https://alfa-omega-bot.vercel.app' });
    expect((window.__omegaEarlySession as { visitor: string }).visitor).toBe(id);
  });

  it('writes nothing for an id that is not a bot id', () => {
    expect(earlySessionScript('bot_x</script><script>alert(1)')).toBe('');
    expect(earlySessionScript('nope')).toBe('');
  });
});
