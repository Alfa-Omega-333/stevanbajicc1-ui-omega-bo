import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { earlySessionScript, VISITOR_ID } from './early-session';

type Message = { source: unknown; origin: string; data: unknown };

/** Runs the inline script in a bare page with only what a browser frame would give it. */
function runScript(script: string, page: { stored?: string | null; search?: string; framed?: boolean; referrer?: string }) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const storage = new Map<string, string>();
  if (page.stored) storage.set('omega:visitor', page.stored);
  const toParent: { message: unknown; origin: string }[] = [];
  const listeners: ((event: Message) => void)[] = [];
  const window: Record<string, unknown> = {
    addEventListener: (name: string, listener: (event: Message) => void) => {
      if (name === 'message') listeners.push(listener);
    },
  };
  const parent = page.framed ? { postMessage: (message: unknown, origin: string) => toParent.push({ message, origin }) } : window;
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
  const receive = (event: Message) => listeners.forEach((listener) => listener(event));
  return { calls, storage, window, parent, toParent, receive };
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

  it('loads a frame opened ahead of time without a session, and asks for it when the widget says so', async () => {
    const { calls, window, parent, toParent, receive } = runScript(earlySessionScript('bot_71sbnl0ezolxw45k'), {
      stored: 'v_abcdefghijklmnopqrstuvwx',
      search: '?host=https%3A%2F%2Fgozba-vrbas.pages.dev&warm=1',
      framed: true,
    });
    expect(calls).toEqual([]);
    expect(toParent).toEqual([{ message: { source: 'omega', type: 'warm' }, origin: 'https://gozba-vrbas.pages.dev' }]);

    // Only the widget on the page the frame was made for can start it.
    const start = { source: 'omega-host', type: 'start' };
    receive({ source: parent, origin: 'https://evil.example', data: start });
    receive({ source: {}, origin: 'https://gozba-vrbas.pages.dev', data: start });
    receive({ source: parent, origin: 'https://gozba-vrbas.pages.dev', data: { source: 'omega-host', type: 'open' } });
    expect(calls).toEqual([]);

    receive({ source: parent, origin: 'https://gozba-vrbas.pages.dev', data: start });
    receive({ source: parent, origin: 'https://gozba-vrbas.pages.dev', data: start });
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ visitorId: 'v_abcdefghijklmnopqrstuvwx', parentOrigin: 'https://gozba-vrbas.pages.dev' });
    const early = window.__omegaEarlySession as { result: Promise<unknown> };
    expect(await early.result).toEqual({ ok: true, body: { conversationId: 'c_123' } });
  });

  it('asks at once when a frame marked warm has no widget to wait for', () => {
    expect(runScript(earlySessionScript('bot_71sbnl0ezolxw45k'), { search: '?warm=1', framed: true }).calls).toHaveLength(1);
    expect(runScript(earlySessionScript('bot_71sbnl0ezolxw45k'), { search: '?host=x&warm=1', framed: true }).calls).toHaveLength(1);
  });

  it('writes nothing for an id that is not a bot id', () => {
    expect(earlySessionScript('bot_x</script><script>alert(1)')).toBe('');
    expect(earlySessionScript('nope')).toBe('');
  });
});
