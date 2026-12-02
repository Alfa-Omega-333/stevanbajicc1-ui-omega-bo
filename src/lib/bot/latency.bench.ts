// How long the server makes a visitor wait before the model is asked, and until the first word
// of the answer leaves the server. No real model and no real network: a local database with a
// fixed delay per query stands in for Supabase, and the demo model (22 ms per word, 176 ms
// before the first) stands in for the AI. Run: npm run bench
import { appendFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import type { LanguageModel, UIMessage } from 'ai';
import { createPgliteDb, type Db } from '@/lib/db/client';
import * as repo from '@/lib/db/repo';
import { createDemoModel } from './demo-model';
import { handleChat, type HandlerDeps } from './handler';

/** One round trip from a Vercel function to the Supabase pooler in the same region is about this long. */
const QUERY_MS = Number(process.env.BENCH_QUERY_MS ?? 15);
const RUNS = Number(process.env.BENCH_RUNS ?? 5);

let raw: Db;
let queries = 0;
let modelAskedAt = 0;
const slow: Db = {
  async query(sql, params) {
    queries++;
    await new Promise((resolve) => setTimeout(resolve, QUERY_MS));
    return raw.query(sql, params);
  },
  close: () => raw.close(),
};

const SECRET = 'bench-secret-with-enough-length-1234567890';
const VISITOR = 'visitor_benchbenchbenchbench';

beforeAll(async () => {
  raw = await createPgliteDb();
});
afterAll(async () => {
  await raw.close();
});

function timedModel(): LanguageModel {
  const demo = createDemoModel();
  const doStream = demo.doStream.bind(demo);
  demo.doStream = async (options) => {
    if (!modelAskedAt) modelAskedAt = performance.now();
    return doStream(options);
  };
  return demo;
}

async function setUp(previousTurns: number) {
  const bot = await repo.createBot(raw, {
    name: 'Mila',
    businessName: 'Salon Lepota',
    facts: 'Adresa: Maršala Tita 12, Vrbas. Telefon: 021 555 333.',
    notifyEmail: 'tim@salon.rs',
    handoffPhone: '021 555 333',
    monthlyMessageLimit: 100000,
  });
  await repo.addSource(raw, bot.id, {
    kind: 'text',
    title: 'Radno vreme',
    content: 'Radimo od ponedeljka do petka od 9 do 17 časova, a subotom od 9 do 13. Nedeljom ne radimo.',
  });
  await repo.addSource(raw, bot.id, {
    kind: 'text',
    title: 'Cenovnik',
    content: 'Žensko šišanje košta 1.500 RSD. Farbanje kose je 3.000 RSD. Feniranje je 800 RSD.',
  });
  const visitorHash = (await import('@/lib/auth/session')).hashVisitor(VISITOR, SECRET);
  const conversation = await repo.startConversation(raw, { botId: bot.id, visitorHash });
  const history: UIMessage[] = [];
  for (let i = 0; i < previousTurns; i++) {
    history.push(
      {
        id: `q${i}`,
        role: 'user',
        parts: [
          { type: 'text', text: `Pitanje broj ${i} o cenama i terminima?` },
          {
            type: 'data-context',
            data: {
              sources: [{ id: 1, title: 'Cenovnik', text: 'Žensko šišanje košta 1.500 RSD. Farbanje kose je 3.000 RSD.' }],
              flags: [],
              date: new Date().toISOString(),
            },
          } as never,
        ],
      },
      { id: `a${i}`, role: 'assistant', parts: [{ type: 'text', text: 'Žensko šišanje košta 1.500 RSD [1]. ' }] },
    );
  }
  if (history.length) await repo.saveMessages(raw, conversation.id, history);
  return { bot, conversation };
}

async function oneTurn(previousTurns: number) {
  const { bot, conversation } = await setUp(previousTurns);
  const deps: HandlerDeps = {
    db: slow,
    secret: SECRET,
    selfOrigin: 'https://omega.example',
    demo: true,
    resolveModel: timedModel,
    notify: async () => false,
  };
  const request = new Request('https://omega.example/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${Math.floor(Math.random() * 250)}` },
    body: JSON.stringify({
      botId: bot.id,
      visitorId: VISITOR,
      conversationId: conversation.id,
      message: { id: `u${Date.now()}`, role: 'user', parts: [{ type: 'text', text: 'Kada radite subotom?' }] },
    }),
  });

  queries = 0;
  modelAskedAt = 0;
  const start = performance.now();
  const response = await handleChat(deps, request);
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let firstWord = 0;
  let buffered = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffered += value;
    if (!firstWord && /"type":"text-delta"/.test(buffered)) firstWord = performance.now();
  }
  const end = performance.now();
  const queriesBeforeModel = queries;
  return {
    beforeModel: modelAskedAt - start,
    firstWord: firstWord - start,
    whole: end - start,
    queries: queriesBeforeModel,
  };
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

describe('latency of one chat turn', () => {
  for (const previousTurns of [0, 10]) {
    it(`with ${previousTurns} earlier questions in the conversation`, async () => {
      const runs = [];
      for (let i = 0; i < RUNS; i++) runs.push(await oneTurn(previousTurns));
      const row = {
        previousTurns,
        queryMs: QUERY_MS,
        beforeModelMs: Math.round(median(runs.map((r) => r.beforeModel))),
        firstWordMs: Math.round(median(runs.map((r) => r.firstWord))),
        wholeAnswerMs: Math.round(median(runs.map((r) => r.whole))),
        dbQueriesInTurn: median(runs.map((r) => r.queries)),
      };
      console.log('BENCH', JSON.stringify(row));
      if (process.env.BENCH_OUT) appendFileSync(process.env.BENCH_OUT, JSON.stringify(row) + '\n');
    });
  }
});

