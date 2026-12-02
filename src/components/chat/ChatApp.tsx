'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { type CSSProperties, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { PublicBot } from '@/lib/bot/handler';
import type { OmegaUIMessage } from '@/lib/bot/respond';
import { readableOn, safeColor } from './color';
import { LeadForm, type LeadFormInput } from './LeadForm';
import { BrandMark } from './BrandMark';
import { citedIds, RichText, type SourceItem } from './rich-text';
import type { HostOverrides } from './overrides';
import { toCyrillic } from '@/lib/text/cyrillic';
import { showInCyrillic } from '@/lib/text/language';
import { STRINGS, type Strings, type UiLanguage } from './strings';
import { useSpeechInput } from './useSpeechInput';
import { newVisitorId, takeEarlySession, VISITOR_ID, VISITOR_KEY, type SessionResult } from './early-session';
import styles from './chat.module.css';

type Mode = 'panel' | 'inline';
type Session = { bot: PublicBot; conversationId: string; messages: OmegaUIMessage[] };
type LoadedSession = Session & { visitorId: string };
type LoadState = { status: 'loading' } | { status: 'error'; code: string } | { status: 'ready'; session: LoadedSession };

/** The id that lets a returning visitor see their earlier conversation. */
function visitorId(): string {
  try {
    const stored = localStorage.getItem(VISITOR_KEY);
    if (stored && VISITOR_ID.test(stored)) return stored;
    const fresh = newVisitorId();
    localStorage.setItem(VISITOR_KEY, fresh);
    return fresh;
  } catch {
    // Storage can be blocked; the chat still works, it just will not be remembered.
    return newVisitorId();
  }
}

function hostOrigin(): string | null {
  const fromQuery = new URLSearchParams(location.search).get('host');
  if (fromQuery) return fromQuery;
  if (window.parent === window) return location.origin;
  try {
    return document.referrer ? new URL(document.referrer).origin : null;
  } catch {
    return null;
  }
}

/**
 * Messages for the widget on the host page. They go only to the page the widget said it runs on
 * (?host=, set by widget.js), so answers are not handed to a page that merely frames the chat.
 */
function postToHost(message: Record<string, unknown>) {
  if (window.parent === window) return;
  const host = new URLSearchParams(location.search).get('host');
  const target = host && /^https?:\/\/[^/?#\s]+$/.test(host) ? host : '*';
  window.parent.postMessage({ source: 'omega', ...message }, target);
}

function errorCode(error: Error | undefined): string | null {
  if (!error) return null;
  try {
    return (JSON.parse(error.message) as { error?: string }).error ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

const sameText = (text: string) => text;

type Preview = { theme: string; language: UiLanguage; greeting: string } | null;

export function ChatApp({
  botId,
  mode,
  overrides = {},
  preview = null,
}: {
  botId: string;
  mode: Mode;
  overrides?: HostOverrides;
  preview?: Preview;
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  // Bumped when the visitor asks for a new conversation.
  const [round, setRound] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // The embed page asked for the session while this code was still loading (early-session.ts).
    const early = round === 0 ? takeEarlySession(botId) : null;
    const visitor = early?.visitor ?? visitorId();
    const result: Promise<SessionResult> =
      early?.result ??
      fetch('/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          botId,
          visitorId: visitor,
          parentOrigin: hostOrigin(),
          pageUrl: document.referrer || null,
          fresh: round > 0,
        }),
      })
        .then(async (response) => ({ ok: response.ok, body: await response.json() }))
        .catch(() => ({ ok: false, body: { error: 'network' } }));
    void result.then(({ ok, body }) => {
      if (cancelled) return;
      if (!ok) setState({ status: 'error', code: typeof body.error === 'string' ? body.error : 'unknown' });
      else setState({ status: 'ready', session: { ...(body as Session), visitorId: visitor } });
    });
    return () => {
      cancelled = true;
    };
  }, [botId, round]);

  // Escape closes the window. Keys typed inside the frame never reach the host page, so the
  // frame asks the widget to close itself; the widget then returns focus to where it was.
  useEffect(() => {
    if (mode !== 'panel') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      postToHost({ type: 'close' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode]);

  if (state.status === 'loading') {
    const t = STRINGS[preview?.language ?? overrides.language ?? 'sr'];
    return (
      <div className={styles.shell} data-mode={mode} data-theme={preview?.theme}>
        {preview?.greeting ? (
          <div className={styles.log} aria-busy="true">
            <div className={styles.answer}>
              <p>{preview.greeting}</p>
            </div>
          </div>
        ) : (
          <p className={styles.notice}>{t.loading}</p>
        )}
      </div>
    );
  }
  if (state.status === 'error') {
    const t = STRINGS[overrides.language ?? 'sr'];
    const text =
      state.code === 'origin_not_allowed' ? t.errorOrigin : state.code === 'bot_not_found' ? t.errorNotFound : t.errorUnavailable;
    return (
      <div className={styles.shell} data-mode={mode}>
        <p className={styles.notice} role="alert">
          {text}
        </p>
      </div>
    );
  }
  return (
    <Chat
      key={state.session.conversationId}
      session={state.session}
      overrides={overrides}
      mode={mode}
      onNewConversation={() => setRound((n) => n + 1)}
    />
  );
}

/** After the visitor answers a form, the conversation continues on its own. */
function formJustAnswered({ messages }: { messages: OmegaUIMessage[] }): boolean {
  const last = messages.at(-1);
  if (!last || last.role !== 'assistant') return false;
  const stepStart = last.parts.map((p) => p.type).lastIndexOf('step-start');
  return last.parts
    .slice(stepStart + 1)
    .some((p) => p.type === 'tool-open_form' && p.state === 'output-available');
}

function Chat({
  session,
  overrides,
  mode,
  onNewConversation,
}: {
  session: LoadedSession;
  overrides: HostOverrides;
  mode: Mode;
  onNewConversation: () => void;
}) {
  const { conversationId, visitorId } = session;
  // The host page may show its own greeting and questions in its own language; everything else is the bot's.
  const bot = useMemo(
    () => ({
      ...session.bot,
      language: overrides.language ?? session.bot.language,
      greeting: overrides.greeting ?? session.bot.greeting,
      suggestions: overrides.suggestions ?? session.bot.suggestions,
    }),
    [session.bot, overrides],
  );
  const t = STRINGS[bot.language];
  // On a Cyrillic page the bot's own name is shown in Cyrillic; answers decide for themselves (see answerWriter).
  const pageCyrillic = bot.language === 'sr-Cyrl';
  const write = pageCyrillic ? toCyrillic : sameText;
  const accent = safeColor(bot.accentColor);
  const [input, setInput] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pendingAsk = useRef<string | null>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<OmegaUIMessage>({
        api: '/api/chat',
        prepareSendMessagesRequest: ({ messages }) => ({
          body: { botId: bot.id, visitorId, conversationId, page: overrides.language, message: messages[messages.length - 1] },
        }),
      }),
    [bot.id, visitorId, conversationId, overrides.language],
  );

  const { messages, sendMessage, status, error, addToolOutput, clearError, stop } = useChat<OmegaUIMessage>({
    id: conversationId,
    messages: session.messages,
    transport,
    sendAutomaticallyWhen: formJustAnswered,
  });

  const busy = status === 'submitted' || status === 'streaming';
  const last = messages.at(-1);
  const waitingForFirstWord =
    status === 'submitted' ||
    (status === 'streaming' && !last?.parts.some((p) => p.type === 'text' && p.text.length > 0) && last?.role === 'assistant');

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    clearError();
    void sendMessage({ text: trimmed.slice(0, 2000) });
    setInput('');
  };
  // The listener for the host page is attached once; it always calls the newest send.
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  });

  const speech = useSpeechInput(bot.language === 'en' ? 'en-US' : 'sr-RS', setInput);

  // When the visitor sends a message, bring it to the top of the view and leave
  // it there: the answer is read from its first line, not chased to its last.
  const lastQuestionId = [...messages].reverse().find((m) => m.role === 'user')?.id;
  useEffect(() => {
    const log = logRef.current;
    if (!log || !lastQuestionId) return;
    const target = log.querySelector<HTMLElement>(`[data-message="${lastQuestionId}"]`);
    if (target) log.scrollTop = target.offsetTop - log.offsetTop - 12;
  }, [lastQuestionId]);

  // A form that appears is shown from its top, not its last field.
  const hasOpenForm = last?.role === 'assistant' && last.parts.some((p) => p.type === 'tool-open_form' && p.state === 'input-available');
  useEffect(() => {
    const log = logRef.current;
    const form = hasOpenForm ? log?.querySelector('form') : null;
    if (log && form) log.scrollTop = form.offsetTop - log.offsetTop - 12;
  }, [hasOpenForm]);

  // Grow the input with its text, up to a few lines.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [input]);

  // Messages from the page that hosts the widget.
  useEffect(() => {
    postToHost({ type: 'ready' });
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || event.data?.source !== 'omega-host') return;
      if (event.data.type === 'open') inputRef.current?.focus();
      if (event.data.type === 'ask' && typeof event.data.text === 'string') {
        pendingAsk.current = typeof event.data.requestId === 'string' ? event.data.requestId : '';
        sendRef.current(event.data.text);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Tell the host page when an answer has arrived (for the unread dot and for page tools).
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy && last?.role === 'assistant') {
      const text = last.parts.flatMap((p) => (p.type === 'text' ? [p.text] : [])).join('\n');
      postToHost({ type: 'answer', text, requestId: pendingAsk.current });
      pendingAsk.current = null;
    }
    wasBusy.current = busy;
  }, [busy, last]);

  const submitLead = async (toolCallId: string, lead: LeadFormInput): Promise<boolean> => {
    const response = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ botId: bot.id, visitorId, conversationId, ...lead, consent: true }),
    }).catch(() => null);
    if (!response?.ok) return false;
    void addToolOutput({ tool: 'open_form', toolCallId, output: { status: 'sent', name: lead.name } });
    return true;
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    send(input);
  };

  const code = errorCode(error);
  const errorText = code === 'too_many_requests' ? t.errorRate : code === 'model_not_configured' ? t.errorUnavailable : t.errorGeneric;
  const onAccent = readableOn(accent);
  const accentIsDark = onAccent === '#ffffff';
  const style = {
    '--accent': accent,
    '--on-accent': onAccent,
    // The accent as a text colour: it must stand out against the panel behind it.
    '--accent-ink': bot.theme === 'dark' ? (accentIsDark ? '#efe6d2' : accent) : accentIsDark ? accent : '#14171a',
  } as CSSProperties;

  // Questions the visitor has not asked yet, offered again after each answer.
  const asked = new Set(messages.filter((m) => m.role === 'user').flatMap((m) => m.parts.flatMap((p) => (p.type === 'text' ? [p.text] : []))));
  const lastIsPlainAnswer =
    last?.role === 'assistant' && !last.parts.some((p) => p.type === 'tool-open_form' || p.type === 'tool-show_options');
  const followUps = !busy && !error && lastIsPlainAnswer ? bot.suggestions.filter((s) => !asked.has(s)).slice(0, 3) : [];

  return (
    <div className={styles.shell} data-mode={mode} data-theme={bot.theme} style={style}>
      <header className={styles.header}>
        <span className={styles.mark}>
          <BrandMark size={26} metal={bot.theme === 'dark'} />
        </span>
        <div className={styles.identity}>
          <strong>{write(bot.name)}</strong>
          <span>{write(bot.businessName)}</span>
        </div>
        {messages.length > 0 && (
          <button type="button" className={styles.close} aria-label={t.newConversation} title={t.newConversation} onClick={onNewConversation}>
            <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
              <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        )}
        {mode === 'panel' && (
          <button type="button" className={styles.close} aria-label={t.close} onClick={() => postToHost({ type: 'close' })}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </header>

      <div className={styles.log} ref={logRef} role="log" aria-live="polite" aria-relevant="additions" aria-busy={busy}>
        <p className={styles.disclosure}>{(bot.demo ? t.disclosureDemo : t.disclosure)(bot.businessName, bot.contact)}</p>

        {bot.greeting && (
          <div className={styles.answer}>
            <p>{bot.greeting}</p>
          </div>
        )}

        {messages.length === 0 && bot.suggestions.length > 0 && (
          <div className={styles.options}>
            {bot.suggestions.map((suggestion) => (
              <button key={suggestion} type="button" onClick={() => send(suggestion)} disabled={busy}>
                {suggestion}
              </button>
            ))}
          </div>
        )}

        {messages.map((message, index) => (
          <Message
            key={message.id}
            message={message}
            isLast={index === messages.length - 1}
            busy={busy}
            t={t}
            write={message.role === 'assistant' ? answerWriter(messages, index, pageCyrillic) : write}
            privacyUrl={bot.privacyUrl}
            onPick={send}
            onLead={submitLead}
            onCancelForm={(toolCallId) =>
              void addToolOutput({ tool: 'open_form', toolCallId, output: { status: 'cancelled' } })
            }
          />
        ))}

        {waitingForFirstWord && (
          <div className={styles.typing} aria-label={t.thinking}>
            <span />
            <span />
            <span />
          </div>
        )}

        {error && (
          <div className={styles.error} role="alert">
            <p>{errorText}</p>
          </div>
        )}

        {followUps.length > 0 && (
          <div className={styles.options} data-kind="follow-up">
            {followUps.map((suggestion) => (
              <button key={suggestion} type="button" onClick={() => send(suggestion)}>
                {suggestion}
              </button>
            ))}
          </div>
        )}
      </div>

      <form className={styles.composer} onSubmit={onSubmit}>
        <label className={styles.srOnly} htmlFor="omega-input">
          {t.placeholder}
        </label>
        <textarea
          id="omega-input"
          ref={inputRef}
          rows={1}
          maxLength={2000}
          value={input}
          placeholder={speech.listening ? t.listening : t.placeholder}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send(input);
            }
          }}
        />
        {speech.supported && (
          <button
            type="button"
            className={styles.iconButton}
            data-active={speech.listening}
            aria-label={speech.listening ? t.stopSpeaking : t.speak}
            aria-pressed={speech.listening}
            onClick={speech.toggle}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
              <path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
            </svg>
          </button>
        )}
        {busy ? (
          <button type="button" className={styles.send} aria-label={t.stop} onClick={() => void stop()}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />
            </svg>
          </button>
        ) : (
          <button type="submit" className={styles.send} aria-label={t.send} disabled={!input.trim()}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M5 12h13M12.5 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          </button>
        )}
      </form>

      <p className={styles.footer}>{bot.demo ? t.cautionDemo : t.caution}</p>
    </div>
  );
}

type MessageProps = {
  message: OmegaUIMessage;
  isLast: boolean;
  busy: boolean;
  t: Strings;
  write: (text: string) => string;
  privacyUrl: string | null;
  onPick: (text: string) => void;
  onLead: (toolCallId: string, lead: LeadFormInput) => Promise<boolean>;
  onCancelForm: (toolCallId: string) => void;
};

const textOf = (message: OmegaUIMessage) => message.parts.flatMap((p) => (p.type === 'text' ? [p.text] : [])).join('\n');

/**
 * How an answer is written on screen. A Serbian answer is shown in Cyrillic on a Cyrillic page
 * or after a question written in Cyrillic, whichever script the model used, so the visitor
 * gets the script they read. An English answer is left as it is: in Cyrillic letters it cannot
 * be read. The answer itself decides; while its first words say nothing, the question does.
 */
function answerWriter(messages: OmegaUIMessage[], index: number, pageCyrillic: boolean): (text: string) => string {
  let question = '';
  for (let i = index - 1; i >= 0; i--) {
    if (messages[i].role === 'user') {
      question = textOf(messages[i]);
      break;
    }
  }
  return showInCyrillic({ pageCyrillic, question, answer: textOf(messages[index]) }) ? toCyrillic : sameText;
}

function Message({ message, isLast, busy, t, write, privacyUrl, onPick, onLead, onCancelForm }: MessageProps) {
  if (message.role === 'user') {
    const text = message.parts.flatMap((p) => (p.type === 'text' ? [p.text] : [])).join('\n');
    return (
      <p className={styles.question} data-message={message.id}>
        {text}
      </p>
    );
  }

  const sources: SourceItem[] = message.parts.flatMap((p) => (p.type === 'data-sources' ? p.data.items : []));
  const allText = message.parts.flatMap((p) => (p.type === 'text' ? [p.text] : [])).join('\n');
  const order = citedIds(allText, sources);

  return (
    <div className={styles.answer}>
      {message.parts.map((part, index) => {
        switch (part.type) {
          case 'text':
            return part.text ? <RichText key={index} text={write(part.text)} order={order} /> : null;

          case 'tool-search_knowledge':
            return part.state === 'input-available' || part.state === 'input-streaming' ? (
              <p key={index} className={styles.status}>
                {t.searching}
              </p>
            ) : null;

          case 'tool-show_options':
            if (!part.input?.options) return null;
            return (
              <div key={index} className={styles.options}>
                {part.input.options.map((option) =>
                  option ? (
                    <button key={option} type="button" disabled={!isLast || busy} onClick={() => onPick(option)}>
                      {write(option)}
                    </button>
                  ) : null,
                )}
              </div>
            );

          case 'tool-open_form': {
            if (part.state === 'output-available') {
              return (
                <p key={index} className={styles.status}>
                  {part.output.status === 'sent' ? t.formSent(part.output.name) : t.formClosed}
                </p>
              );
            }
            if (part.state !== 'input-available') return null;
            if (!isLast) {
              return (
                <p key={index} className={styles.status}>
                  {t.formClosed}
                </p>
              );
            }
            return (
              <LeadForm
                key={index}
                kind={part.input.kind}
                reason={part.input.reason}
                service={part.input.service}
                t={t}
                privacyUrl={privacyUrl}
                onSubmit={(lead) => onLead(part.toolCallId, lead)}
                onCancel={() => onCancelForm(part.toolCallId)}
              />
            );
          }

          case 'tool-handoff_to_human':
            // Only when someone was actually alerted; otherwise the answer gives the direct contact.
            return part.state === 'output-available' && part.output.status === 'team_notified' ? (
              <p key={index} className={styles.status} data-kind="handoff">
                {t.teamNotified}
              </p>
            ) : null;

          default:
            return null;
        }
      })}

      {order.length > 0 && (
        <ol className={styles.sources} aria-label={t.sources}>
          {order.map((id, position) => {
            const source = sources.find((s) => s.id === id)!;
            return (
              <li key={id}>
                <span>{position + 1}</span>
                {source.url ? (
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {write(source.title)}
                  </a>
                ) : (
                  write(source.title)
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
