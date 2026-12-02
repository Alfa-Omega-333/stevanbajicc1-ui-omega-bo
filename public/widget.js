/*! Alfa & Omega bot loader. Usage:
 *  <script src="https://YOUR-APP/widget.js" data-bot="bot_xxx" async></script>
 */
(function () {
  'use strict';
  if (window.AlfaOmega) return;

  var script = document.currentScript;
  if (!script || !script.src) return;
  var botId = script.getAttribute('data-bot');
  if (!botId) {
    console.warn('[Alfa & Omega] The script tag needs a data-bot attribute.');
    return;
  }
  var base = new URL(script.src).origin;
  var TEASER_KEY = 'omega:teaser:' + botId;

  // The page can speak its own language to its visitors: data-lang (or the page's lang tag),
  // data-greeting and data-suggestions="First question|Second question".
  var pageLang = (script.getAttribute('data-lang') || document.documentElement.lang || '').toLowerCase();
  var lang = pageLang.indexOf('en') === 0 ? 'en' : pageLang.indexOf('sr-cyrl') === 0 ? 'sr-Cyrl' : pageLang.indexOf('sr') === 0 ? 'sr' : '';
  var hostGreeting = (script.getAttribute('data-greeting') || '').trim();
  var hostSuggestions = (script.getAttribute('data-suggestions') || '').split('|')
    .map(function (text) { return text.trim(); })
    .filter(Boolean)
    .slice(0, 4);

  // warm: the frame was loaded ahead of time and waits for "start" before it asks for a session.
  // wanted: the visitor is opening the chat, so a warm frame may start as soon as it can.
  // announced: the page was told the chat opened, so it is told when it closes.
  var state = {
    open: false, ready: false, queue: [], iframe: null, opener: null,
    warm: false, started: false, wanted: false, announced: false
  };
  var asks = {};
  var askCounter = 0;

  function readableOn(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return '#ffffff';
    var v = parseInt(m[1], 16);
    function ch(shift) {
      var c = ((v >> shift) & 255) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    var l = 0.2126 * ch(16) + 0.7152 * ch(8) + 0.0722 * ch(0);
    return 1.05 / (l + 0.05) >= 4.5 ? '#ffffff' : '#050505';
  }

  var CSS =
    ':host{all:initial}' +
    '*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '.launcher{position:fixed;bottom:20px;width:60px;height:60px;border:0;border-radius:20px;cursor:pointer;' +
    'background:var(--accent);color:var(--on-accent);display:grid;place-items:center;' +
    'box-shadow:0 10px 28px rgba(5,5,5,.3),0 2px 6px rgba(5,5,5,.2);transition:transform .16s ease}' +
    '.launcher:hover{transform:translateY(-2px)}' +
    '.launcher:focus-visible{outline:3px solid var(--on-accent);outline-offset:-6px}' +
    // the house style: black lacquer, a gold line, square corners
    '.dark .launcher{background:radial-gradient(120% 120% at 100% 0%,rgba(143,29,48,.55),transparent 60%),#050505;' +
    'color:var(--accent);border:1px solid var(--accent);border-radius:2px;' +
    'box-shadow:0 12px 34px rgba(0,0,0,.55),0 0 0 4px rgba(201,167,94,.08)}' +
    '.dark .launcher:focus-visible{outline-color:var(--accent);outline-offset:3px}' +
    '.dark .panel{border-radius:2px;background:#0b0b0c;border:1px solid rgba(201,167,94,.3);' +
    'box-shadow:0 26px 70px rgba(0,0,0,.62),0 2px 10px rgba(0,0,0,.4)}' +
    '.dark .teaser{background:#141416;color:#efe6d2;border:1px solid rgba(201,167,94,.3);border-radius:2px;' +
    'box-shadow:0 12px 34px rgba(0,0,0,.5)}' +
    '.dark .teaser-close{color:#b9b09c}' +
    '.dark .lamp{background:#c42a40;border-color:#050505;color:#fff;border-radius:2px}' +
    '.launcher svg{grid-area:1/1;transition:opacity .14s ease,transform .14s ease}' +
    '.launcher .x{opacity:0;transform:rotate(-45deg)}' +
    '.launcher[aria-expanded="true"] .x{opacity:1;transform:none}' +
    '.launcher[aria-expanded="true"] .mark{opacity:0;transform:rotate(45deg)}' +
    '.lamp{position:absolute;top:-4px;right:-4px;min-width:16px;height:16px;padding:0 4px;border-radius:8px;' +
    'background:#ffc53d;border:2.5px solid #fff;color:#0f1f19;font-size:10px;font-weight:700;line-height:11px;text-align:center}' +
    '.lamp:empty{display:none}' +
    '.panel{position:fixed;bottom:92px;width:min(392px,calc(100vw - 24px));height:min(640px,calc(100dvh - 112px));' +
    'border-radius:20px;overflow:hidden;background:#fff;' +
    'box-shadow:0 22px 60px rgba(15,31,25,.26),0 3px 10px rgba(15,31,25,.14);' +
    'opacity:0;transform:translateY(10px) scale(.98);pointer-events:none;visibility:hidden;' +
    'transition:opacity .18s ease,transform .18s ease,visibility 0s linear .18s}' +
    '.panel.open{opacity:1;transform:none;pointer-events:auto;visibility:visible;transition:opacity .18s ease,transform .18s ease}' +
    '.panel iframe{width:100%;height:100%;border:0;display:block}' +
    '.teaser{position:fixed;bottom:30px;max-width:min(270px,calc(100vw - 110px));padding:11px 34px 11px 14px;' +
    'border-radius:16px;background:#fff;color:#0f1f19;font-size:14px;line-height:1.35;cursor:pointer;' +
    'box-shadow:0 10px 30px rgba(15,31,25,.2),0 1px 4px rgba(15,31,25,.12);border:0;text-align:left}' +
    '.teaser-close{position:fixed;width:24px;height:24px;border:0;border-radius:50%;background:transparent;' +
    'color:#4a5a53;font-size:16px;line-height:1;cursor:pointer}' +
    '.right .launcher{right:20px}.right .panel{right:20px;transform-origin:bottom right}' +
    '.right .teaser{right:92px}.right .teaser-close{right:96px;bottom:calc(30px + var(--teaser-h,44px) - 28px)}' +
    '.left .launcher{left:20px}.left .panel{left:20px;transform-origin:bottom left}' +
    '.left .teaser{left:92px}.left .teaser-close{left:calc(92px + var(--teaser-w,200px) - 28px);bottom:calc(30px + var(--teaser-h,44px) - 28px)}' +
    '[hidden]{display:none!important}' +
    '@media (max-width:520px){.panel{inset:0;width:100vw;height:100dvh;border-radius:0}' +
    '.wrap.is-open .launcher{display:none}}' +
    '@media (prefers-reduced-motion:reduce){.launcher,.panel,.launcher svg{transition:none}}';

  var host = document.createElement('div');
  host.id = 'omega-widget';
  host.style.cssText = 'position:fixed;z-index:2147483000;bottom:0;right:0;width:0;height:0;';
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML =
    '<style>' + CSS + '</style>' +
    '<div class="wrap right" hidden>' +
    '<div class="panel" role="dialog" aria-label="Chat"></div>' +
    '<button class="teaser" type="button" hidden></button>' +
    '<button class="teaser-close" type="button" aria-label="Zatvori" hidden>&times;</button>' +
    '<button class="launcher" type="button" aria-expanded="false" aria-label="Chat">' +
    '<svg class="mark" viewBox="6 38 188 152" width="32" height="26" aria-hidden="true"><polygon points="20,84 60,52 80,84" fill="currentColor"/><g fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round"><polygon points="60,52 140,52 180,84 100,176 20,84" stroke-width="10"/><line x1="20" y1="84" x2="180" y2="84" stroke-width="6"/><polyline points="60,52 80,84 100,52 120,84 140,52" stroke-width="6"/><line x1="80" y1="84" x2="100" y2="176" stroke-width="6"/><line x1="120" y1="84" x2="100" y2="176" stroke-width="6"/></g></svg>' +
    '<svg class="x" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' +
    '<span class="lamp"></span>' +
    '</button>' +
    '</div>';

  var wrap = root.querySelector('.wrap');
  var panel = root.querySelector('.panel');
  var launcher = root.querySelector('.launcher');
  var lamp = root.querySelector('.lamp');
  var teaser = root.querySelector('.teaser');
  var teaserClose = root.querySelector('.teaser-close');

  function post(message) {
    if (!state.iframe) return;
    if (!state.ready) {
      state.queue.push(message);
      return;
    }
    message.source = 'omega-host';
    state.iframe.contentWindow.postMessage(message, base);
  }

  // ahead: the frame is loaded before the visitor opens the chat (see prepare), so it waits for
  // "start" before it asks for a session; a session starts a conversation for a new visitor.
  function ensureIframe(ahead) {
    if (state.iframe) return;
    var iframe = document.createElement('iframe');
    iframe.title = launcher.getAttribute('aria-label') || 'Chat';
    iframe.allow = 'microphone';
    var query = '?host=' + encodeURIComponent(location.origin);
    if (ahead) query += '&warm=1';
    if (lang) query += '&lang=' + lang;
    if (hostGreeting) query += '&greeting=' + encodeURIComponent(hostGreeting);
    hostSuggestions.forEach(function (text) { query += '&s=' + encodeURIComponent(text); });
    iframe.src = base + '/embed/' + encodeURIComponent(botId) + query;
    panel.appendChild(iframe);
    state.iframe = iframe;
  }

  function hideTeaser(remember) {
    teaser.hidden = true;
    teaserClose.hidden = true;
    if (remember) {
      try { sessionStorage.setItem(TEASER_KEY, '1'); } catch { /* storage blocked */ }
    }
  }

  // Tells the host page, which may hide the launcher and open the chat from its own buttons.
  function announce(name) {
    try { window.dispatchEvent(new CustomEvent('alfaomega:' + name)); } catch { /* very old browser */ }
  }

  function visible(element) {
    return !!element && element.isConnected && element.getClientRects().length > 0;
  }

  // A page that hides this element while it opens and closes the chat to load it ahead of time
  // (display: none) has not opened anything for the visitor, and is not told that it did.
  function shown() {
    return !host.isConnected || host.getClientRects().length > 0;
  }

  // Lets a frame loaded ahead of time ask for its session: once it is waiting, and once the
  // visitor is opening the chat.
  function wake() {
    state.wanted = true;
    if (!state.warm || state.started || !state.iframe) return;
    state.started = true;
    state.iframe.contentWindow.postMessage({ source: 'omega-host', type: 'start' }, base);
  }

  function open() {
    if (state.open) return;
    // Focus goes back here on close when the launcher is hidden (a page that opens the chat from its own button).
    var active = document.activeElement;
    state.opener = active && active !== host && active !== document.body ? active : null;
    ensureIframe(false);
    state.open = true;
    panel.classList.add('open');
    wrap.classList.add('is-open');
    launcher.setAttribute('aria-expanded', 'true');
    lamp.textContent = '';
    hideTeaser(true);
    wake();
    post({ type: 'open' });
    if (shown()) {
      state.announced = true;
      announce('open');
    }
  }

  function close() {
    if (!state.open) return;
    state.open = false;
    var opener = state.opener;
    state.opener = null;
    // Focus inside the chat (the frame sits in this element's shadow root) would be lost once it hides.
    var focusInChat = document.activeElement === host || !document.activeElement || document.activeElement === document.body;
    panel.classList.remove('open');
    wrap.classList.remove('is-open');
    launcher.setAttribute('aria-expanded', 'false');
    // An "open" still waiting for the frame would move the focus into a closed chat.
    state.queue = state.queue.filter(function (message) { return message.type !== 'open'; });
    if (focusInChat) {
      if (visible(launcher)) launcher.focus();
      else if (visible(opener) && typeof opener.focus === 'function') opener.focus();
    }
    if (state.announced) {
      state.announced = false;
      announce('close');
    }
  }

  function ask(text) {
    return new Promise(function (resolve, reject) {
      var question = String(text || '').trim();
      if (!question) return reject(new Error('Empty question'));
      var requestId = 'ask' + ++askCounter;
      var timer = setTimeout(function () {
        delete asks[requestId];
        reject(new Error('The assistant did not answer in time'));
      }, 60000);
      asks[requestId] = function (answer) {
        clearTimeout(timer);
        resolve(answer || 'The assistant opened a form for the visitor to fill in.');
      };
      open();
      post({ type: 'ask', text: question, requestId: requestId });
    });
  }

  function toggle() {
    if (state.open) close();
    else open();
  }

  // The chat loads in a frame the first time it is needed. A pointer resting on the button, a
  // finger touching it or the keyboard reaching it starts that a moment before the click, so the
  // window is ready sooner. Pages that open the chat from their own buttons can call prepare().
  // Such a frame asks for its session only when the chat is opened (a press on the button is
  // enough), so a pointer that only passes over the button starts no conversation.
  function prepare() {
    ensureIframe(true);
  }
  ['pointerenter', 'touchstart', 'focus'].forEach(function (name) {
    launcher.addEventListener(name, prepare, { passive: true });
    teaser.addEventListener(name, prepare, { passive: true });
  });
  launcher.addEventListener('pointerdown', function () { if (!state.open) wake(); }, { passive: true });

  launcher.addEventListener('click', toggle);
  teaser.addEventListener('click', open);
  teaserClose.addEventListener('click', function () { hideTeaser(true); });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && state.open) close();
  });

  window.addEventListener('message', function (event) {
    if (!state.iframe || event.origin !== base || event.source !== state.iframe.contentWindow) return;
    var data = event.data;
    if (!data || data.source !== 'omega') return;
    if (data.type === 'warm') {
      state.warm = true;
      if (state.wanted || state.open) wake();
    } else if (data.type === 'ready') {
      state.ready = true;
      var queued = state.queue;
      state.queue = [];
      queued.forEach(post);
    } else if (data.type === 'close') {
      close();
    } else if (data.type === 'answer') {
      if (!state.open) lamp.textContent = '1';
      if (data.requestId && asks[data.requestId]) {
        asks[data.requestId](data.text);
        delete asks[data.requestId];
      }
    }
  });

  // Browsers that support WebMCP let the visitor's own AI agent use the
  // assistant as a tool instead of guessing its way through the page.
  function registerPageTool(name) {
    var context = null;
    if (document.modelContext && document.modelContext.registerTool) context = document.modelContext;
    else if (navigator.modelContext && navigator.modelContext.registerTool) context = navigator.modelContext;
    if (!context) return;
    try {
      var registration = context.registerTool({
        name: 'ask_site_assistant',
        description:
          'Ask the AI assistant of this website (' + name + ') a question about the business: prices, opening hours, ' +
          'services, location, booking. The answer comes only from content the business has published. ' +
          'Opens the chat window so the user sees the question and the answer.',
        inputSchema: {
          type: 'object',
          properties: { question: { type: 'string', description: "The question, in the user's language." } },
          required: ['question'],
        },
        execute: function (input) { return ask(input && input.question); },
      });
      if (registration && registration.catch) registration.catch(function () {});
    } catch { /* the API is experimental; never break the page over it */ }
  }

  function start(config) {
    var accent = /^#[0-9a-f]{6}$/i.test(config.accentColor || '') ? config.accentColor : '#C9A75E';
    wrap.style.setProperty('--accent', accent);
    wrap.style.setProperty('--on-accent', readableOn(accent));
    // The page may have opened the chat before this answer came (a slow network): keep it open.
    wrap.className = 'wrap ' + (config.position === 'left' ? 'left' : 'right') + (config.theme === 'dark' ? ' dark' : '') +
      (state.open ? ' is-open' : '');
    if (lang) config.language = lang;
    if (hostGreeting) config.greeting = hostGreeting;
    var label = config.language === 'en' ? 'Chat with ' + config.name
      : config.language === 'sr-Cyrl' ? 'Разговор са асистентом ' + config.name
      : 'Razgovor sa asistentom ' + config.name;
    launcher.setAttribute('aria-label', label);
    panel.setAttribute('aria-label', label);
    wrap.hidden = false;
    registerPageTool(config.name);

    var seen = false;
    try { seen = sessionStorage.getItem(TEASER_KEY) === '1'; } catch { /* storage blocked */ }
    if (config.greeting && !seen) {
      setTimeout(function () {
        if (state.open) return;
        teaser.textContent = config.greeting.length > 110 ? config.greeting.slice(0, 107) + '…' : config.greeting;
        teaser.hidden = false;
        teaserClose.hidden = false;
        var box = teaser.getBoundingClientRect();
        wrap.style.setProperty('--teaser-h', box.height + 'px');
        wrap.style.setProperty('--teaser-w', box.width + 'px');
      }, 2500);
    }
  }

  window.AlfaOmega = { open: open, close: close, toggle: toggle, ask: ask, prepare: prepare };

  function mount() {
    document.body.appendChild(host);
    // The frame and its requests go to the app; a warm connection saves a handshake when it opens.
    try {
      var hint = document.createElement('link');
      hint.rel = 'preconnect';
      hint.href = base;
      document.head.appendChild(hint);
    } catch { /* no head: nothing to gain */ }
    fetch(base + '/api/bots/' + encodeURIComponent(botId) + '/public')
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (config) {
        if (config) start(config);
        else console.warn('[Alfa & Omega] Bot ' + botId + ' is not available.');
      })
      .catch(function () {});
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
})();
