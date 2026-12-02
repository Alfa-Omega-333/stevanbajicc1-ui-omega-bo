// The chat window needs a session (bot settings, conversation id, earlier messages) before it
// can show anything useful. The frame used to ask for it only after all of its JavaScript had
// arrived and started; a small inline script now asks for it while that JavaScript is still on
// its way, and the chat picks up the answer (see takeEarlySession).
//
// A frame the widget loads ahead of time (?warm=1: the pointer rests on the button, or the page
// called AlfaOmega.prepare()) loads its JavaScript but asks for no session yet. A session starts a
// conversation for a new visitor, and most pointers that pass over a button never click it. Such a
// frame tells the widget it is waiting ("warm"), and asks for the session once the widget says
// the chat is being opened ("start").

export const VISITOR_KEY = 'omega:visitor';
export const VISITOR_ID = /^[A-Za-z0-9_-]{16,64}$/;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const BOT_ID = /^bot_[A-Za-z0-9]{6,32}$/;
/** An origin as widget.js passes it in ?host=: scheme and host, nothing else. */
const HOST_ORIGIN = /^https?:\/\/[^/?#\s]+$/;

export type SessionResult = { ok: boolean; body: Record<string, unknown> };
type Early = { botId: string; visitor: string; result: Promise<SessionResult> };

declare global {
  interface Window {
    __omegaEarlySession?: Early;
  }
}

/** A new random visitor id, the same way in the inline script and in the app. */
export function newVisitorId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return 'v_' + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/**
 * The inline script for the embed page. Plain ES5 without imports: it runs while the page is
 * still being read. It mirrors visitorId() and hostOrigin() in ChatApp.
 */
export function earlySessionScript(botId: string): string {
  if (!BOT_ID.test(botId)) return '';
  return `(function(){try{
var botId=${JSON.stringify(botId)},key=${JSON.stringify(VISITOR_KEY)},re=${VISITOR_ID.toString()},a=${JSON.stringify(ALPHABET)},v=null;
try{v=localStorage.getItem(key)}catch(e){}
if(!v||!re.test(v)){var b=crypto.getRandomValues(new Uint8Array(24));v='v_';for(var i=0;i<b.length;i++)v+=a.charAt(b[i]%a.length);try{localStorage.setItem(key,v)}catch(e){}}
var q=new URLSearchParams(location.search),host=q.get('host'),framed=window.parent!==window,widget=q.get('host');
if(!host){if(!framed)host=location.origin;else{try{host=document.referrer?new URL(document.referrer).origin:null}catch(e){host=null}}}
var go,asked=false;
var result=new Promise(function(resolve){go=function(){if(asked)return;asked=true;
resolve(fetch('/api/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({botId:botId,visitorId:v,parentOrigin:host,pageUrl:document.referrer||null,fresh:false})})
.then(function(r){return r.json().then(function(body){return{ok:r.ok,body:body}})})
.catch(function(){return{ok:false,body:{error:'network'}}}))}});
if(q.get('warm')==='1'&&framed&&widget&&${HOST_ORIGIN.toString()}.test(widget)){
window.addEventListener('message',function(e){var d=e.data;if(e.source===window.parent&&e.origin===widget&&d&&d.source==='omega-host'&&d.type==='start')go()});
window.parent.postMessage({source:'omega',type:'warm'},widget);
}else go();
window.__omegaEarlySession={botId:botId,visitor:v,result:result};
}catch(e){}})();`;
}

/** The session the inline script already asked for, if it was for this bot. */
export function takeEarlySession(botId: string): Early | null {
  if (typeof window === 'undefined') return null;
  const early = window.__omegaEarlySession;
  return early && early.botId === botId ? early : null;
}
