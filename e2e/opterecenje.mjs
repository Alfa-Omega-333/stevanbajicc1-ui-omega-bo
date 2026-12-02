// Istovremeni zahtevi na zaštićen Vercel preview servisa bota: ponavlja ono što je oborilo produkciju 2. 12. 2026.
// node e2e/opterecenje.mjs <adresa preview-a sa ?_vercel_share=...> [sesija=25] [pitanja=15]
// Adresu sa _vercel_share daje Vercel (Share na deployment-u ili MCP get_access_to_vercel_url). RUN=<slovo> za nove posetioce
// u istom minutu. Probni razgovori imaju page_url https://proba-opterecenja.invalid/; posle probe ih obrisati iz baze
// (delete from conversations where page_url = 'https://proba-opterecenja.invalid/'; poruke idu kaskadno).
// Prolazi kad su sve sesije i sva pitanja 200 i nijedan zahtev nije blizu 60 s (pitanja bez ANTHROPIC_API_KEY
// na preview-u završe greškom modela u toku odgovora, ali baza je tada već prošla).
// Bot: demo salon (bot_salonprimer000000); pageUrl označava probu da se redovi posle obrišu.
const [share, nS = '25', nC = '15'] = process.argv.slice(2);
const base = new URL(share).origin;
const BOT = 'bot_salonprimer000000';
const PAGE = 'https://proba-opterecenja.invalid/';
const LIMIT = 70_000;

const r0 = await fetch(share, { redirect: 'manual' });
const cookie = (r0.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
if (!cookie) throw new Error('nema kolačića za preview: ' + r0.status);

const RUN = process.env.RUN || 'a';
const vid = (i) => ('opt' + RUN + i + 'x'.repeat(24)).slice(0, 24);
async function timed(path, body) {
  const t0 = performance.now();
  try {
    const res = await fetch(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie, origin: base },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(LIMIT),
    });
    const text = await res.text();
    return { status: res.status, ms: Math.round(performance.now() - t0), text };
  } catch (e) {
    return { status: 'ISTEKLO/' + e.name, ms: Math.round(performance.now() - t0), text: '' };
  }
}
const sazmi = (ime, rez) => {
  const ms = rez.map((r) => r.ms).sort((a, b) => a - b);
  const st = {};
  for (const r of rez) st[r.status] = (st[r.status] || 0) + 1;
  console.log(`${ime}: ${JSON.stringify(st)} | medijana ${ms[ms.length >> 1]} ms | najsporiji ${ms[ms.length - 1]} ms`);
};

const sesije = await Promise.all(
  Array.from({ length: +nS }, (_, i) => timed('/api/session', { botId: BOT, visitorId: vid(i), parentOrigin: null, pageUrl: PAGE })),
);
sazmi('sesije', sesije);
const ids = sesije.map((s) => { try { return JSON.parse(s.text).conversationId; } catch { return null; } });
const pitanja = await Promise.all(
  ids.slice(0, +nC).map((c, i) =>
    c ? timed('/api/chat', { botId: BOT, visitorId: vid(i), conversationId: c, page: 'sr',
      message: { id: 'u_' + RUN + i + 'proba', role: 'user', parts: [{ type: 'text', text: 'Koliko košta šišanje?' }] } })
      : Promise.resolve({ status: 'bez sesije', ms: 0, text: '' }),
  ),
);
sazmi('pitanja', pitanja);
const primer = pitanja.find((p) => p.status === 200);
const los = pitanja.find((p) => typeof p.status === 'number' && p.status >= 400);
if (los) console.log('primer greške:', los.status, los.text.slice(0, 200));
if (primer) console.log('primer odgovora:', primer.text.replace(/\s+/g, ' ').slice(0, 300));
