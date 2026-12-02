import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const source = readFileSync(path.join(import.meta.dirname, '../../../public/widget.js'), 'utf8');
const BASE = 'https://alfa-omega-bot.vercel.app';
const PAGE = 'https://gozba-vrbas.pages.dev';

type Listener = (event: Record<string, unknown>) => void;

/** Just enough of an element for widget.js: attributes, classes, listeners, children. */
class FakeElement {
  tag: string;
  attributes = new Map<string, string>();
  classes = new Set<string>();
  listeners = new Map<string, Listener[]>();
  children: FakeElement[] = [];
  style: Record<string, unknown> = { setProperty: () => {} };
  hidden = false;
  textContent = '';
  isConnected = true;
  rendered = true;
  src = '';
  id = '';
  title = '';
  allow = '';
  rel = '';
  href = '';
  contentWindow: { postMessage: (message: unknown, origin: string) => void } | null = null;
  classList = {
    add: (name: string) => this.classes.add(name),
    remove: (name: string) => this.classes.delete(name),
    contains: (name: string) => this.classes.has(name),
  };
  constructor(tag: string) {
    this.tag = tag;
  }
  set className(value: string) {
    this.classes = new Set(value.split(/\s+/).filter(Boolean));
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  addEventListener(name: string, listener: Listener) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
  }
  fire(name: string) {
    for (const listener of this.listeners.get(name) ?? []) listener({ type: name });
  }
  appendChild(child: FakeElement) {
    this.children.push(child);
    return child;
  }
  getClientRects() {
    return this.rendered ? [{}] : [];
  }
  getBoundingClientRect() {
    return { width: 200, height: 44 };
  }
  focus() {}
}

/** Loads widget.js on a fake page and returns handles to what the tests drive and watch. */
function loadWidget(options: { config?: Promise<unknown> } = {}) {
  const elements: Record<string, FakeElement> = {};
  const windowListeners = new Map<string, Listener[]>();
  const pageEvents: string[] = [];
  const toFrame: { message: Record<string, unknown>; origin: string }[] = [];
  let host!: FakeElement;
  let iframe: FakeElement | null = null;

  const document = {
    currentScript: Object.assign(new FakeElement('script'), { src: `${BASE}/widget.js` }),
    documentElement: { lang: 'sr-Cyrl' },
    body: new FakeElement('body'),
    head: new FakeElement('head'),
    activeElement: null,
    createElement(tag: string) {
      const element = new FakeElement(tag);
      if (tag === 'div' && !host) {
        host = element;
        Object.assign(element, {
          attachShadow: () => ({
            set innerHTML(_html: string) {},
            querySelector: (selector: string) => (elements[selector] ??= new FakeElement(selector)),
          }),
        });
      }
      if (tag === 'iframe') {
        iframe = element;
        element.contentWindow = { postMessage: (message, origin) => toFrame.push({ message: message as Record<string, unknown>, origin }) };
      }
      return element;
    },
    addEventListener: () => {},
  };
  document.currentScript.setAttribute('data-bot', 'bot_71sbnl0ezolxw45k');

  const window: Record<string, unknown> = {
    addEventListener: (name: string, listener: Listener) =>
      windowListeners.set(name, [...(windowListeners.get(name) ?? []), listener]),
    dispatchEvent: (event: { type: string }) => pageEvents.push(event.type),
  };
  runInNewContext(source, {
    window,
    document,
    navigator: {},
    location: { origin: PAGE },
    URL,
    sessionStorage: { getItem: () => null, setItem: () => {} },
    CustomEvent: class {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    },
    fetch: () => (options.config ? options.config.then((config) => ({ ok: true, json: () => config })) : new Promise(() => {})),
    setTimeout: () => 0,
    clearTimeout: () => {},
    console,
  });

  const fromFrame = (data: Record<string, unknown>) => {
    for (const listener of windowListeners.get('message') ?? []) {
      listener({ origin: BASE, source: iframe?.contentWindow, data: { source: 'omega', ...data } });
    }
  };
  return {
    api: window.AlfaOmega as { open(): void; close(): void; prepare(): void },
    launcher: elements['.launcher'],
    wrap: () => elements['.wrap'],
    host: () => host,
    iframe: () => iframe,
    fromFrame,
    pageEvents,
    toFrame,
  };
}

describe('widget.js', () => {
  it('loads the frame ahead of a click without asking for a session, and starts it once the chat opens', () => {
    const widget = loadWidget();
    widget.launcher.fire('pointerenter');
    expect(widget.iframe()?.src).toContain('&warm=1');

    widget.fromFrame({ type: 'warm' });
    expect(widget.toFrame).toEqual([]);

    widget.launcher.fire('click');
    expect(widget.toFrame).toEqual([{ message: { source: 'omega-host', type: 'start' }, origin: BASE }]);
  });

  it('starts the session as soon as the button is pressed, even before the frame is ready', () => {
    const widget = loadWidget();
    widget.launcher.fire('pointerenter');
    widget.launcher.fire('pointerdown');
    expect(widget.toFrame).toEqual([]);
    widget.fromFrame({ type: 'warm' });
    expect(widget.toFrame.map((m) => m.message.type)).toEqual(['start']);
  });

  it('opens a frame that was not loaded ahead with its session at once', () => {
    const widget = loadWidget();
    widget.api.open();
    expect(widget.iframe()?.src).not.toContain('warm');
    expect(widget.pageEvents).toEqual(['alfaomega:open']);
    widget.api.close();
    expect(widget.pageEvents).toEqual(['alfaomega:open', 'alfaomega:close']);
  });

  it('tells the page nothing, and moves no focus later, when the page opens and closes a hidden chat to load it', () => {
    const widget = loadWidget();
    widget.host().rendered = false;
    widget.api.open();
    widget.api.close();
    widget.host().rendered = true;
    expect(widget.pageEvents).toEqual([]);

    // The frame becomes ready after the chat was closed again: the "open" it missed is not sent.
    widget.fromFrame({ type: 'ready' });
    expect(widget.toFrame.map((m) => m.message.type)).not.toContain('open');
  });

  it('stays open when the bot settings arrive after the page opened the chat (slow network)', async () => {
    let arrive!: (config: unknown) => void;
    const widget = loadWidget({ config: new Promise((resolve) => (arrive = resolve)) });
    widget.api.open();
    expect(widget.wrap().classList.contains('is-open')).toBe(true);
    arrive({ name: 'Gozba', accentColor: '#E9B85C', position: 'right', theme: 'dark', language: 'sr' });
    await new Promise((resolve) => setImmediate(resolve));
    expect(widget.wrap().classList.contains('dark')).toBe(true);
    expect(widget.wrap().classList.contains('is-open')).toBe(true);
    widget.api.close();
    expect(widget.wrap().classList.contains('is-open')).toBe(false);
  });

  it('prepare() loads the frame for pages that open the chat from their own buttons', () => {
    const widget = loadWidget();
    widget.api.prepare();
    expect(widget.iframe()?.src).toContain('&warm=1');
    expect(widget.pageEvents).toEqual([]);
  });
});
