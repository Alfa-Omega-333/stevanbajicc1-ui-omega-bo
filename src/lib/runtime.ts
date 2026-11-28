import { randomBytes } from 'node:crypto';
import type { LanguageModel } from 'ai';
import { appSecret } from '@/lib/auth/session';
import { createDemoModel } from '@/lib/bot/demo-model';
import type { HandlerDeps } from '@/lib/bot/handler';
import { getDb, type Db } from '@/lib/db/client';
import * as repo from '@/lib/db/repo';
import { DEMO_BOT, DEMO_BOT_ID, DEMO_SOURCES, SAMPLE_BOT, SAMPLE_BOT_ID, SAMPLE_SOURCES } from '@/lib/demo-content';
import { createNotifier } from '@/lib/notify/email';

export type ModelMode = 'gateway' | 'demo' | 'unconfigured';

/**
 * Which model answers visitors. A real model is used whenever the Vercel AI
 * Gateway is reachable (an API key locally, automatic sign-in on Vercel).
 * Without it, a developer's machine falls back to the keyword stand-in.
 */
export function modelMode(env: NodeJS.ProcessEnv = process.env): ModelMode {
  if (env.OMEGA_DEMO === '1') return 'demo';
  if (env.AI_GATEWAY_API_KEY || env.VERCEL_OIDC_TOKEN || env.VERCEL) return 'gateway';
  return env.NODE_ENV === 'production' ? 'unconfigured' : 'demo';
}

export class ModelNotConfiguredError extends Error {}

export function resolveModel(bot: repo.Bot): LanguageModel {
  const mode = modelMode();
  if (mode === 'gateway') return bot.model;
  if (mode === 'demo') return createDemoModel();
  throw new ModelNotConfiguredError('No AI Gateway credentials are configured.');
}

export function appUrl(request?: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return request ? new URL(request.url).origin : 'http://localhost:3000';
}

const seeded = globalThis as unknown as { __omegaSeed?: Promise<void> };

type Seed = { name: string; businessName: string } & repo.BotPatch;

/** Creates a built-in bot the first time the app runs; later edits in the panel are kept. */
async function ensureBot(db: Db, id: string, seed: Seed, sources: { title: string; content: string }[]) {
  if (await repo.getBot(db, id)) return;
  await db.query(
    'insert into bots (id, name, business_name, canary) values ($1, $2, $3, $4) on conflict (id) do nothing',
    [id, seed.name, seed.businessName, `OMG-${randomBytes(4).toString('hex')}`],
  );
  const settings: repo.BotPatch = { ...seed };
  delete settings.name;
  delete settings.businessName;
  await repo.updateBot(db, id, settings);
  for (const source of sources) await repo.addSource(db, id, { kind: 'text', ...source });
}

async function ensureDemoBots(db: Db): Promise<void> {
  await ensureBot(db, DEMO_BOT_ID, DEMO_BOT, DEMO_SOURCES);
  await ensureBot(db, SAMPLE_BOT_ID, SAMPLE_BOT, SAMPLE_SOURCES);
}

export async function database(): Promise<Db> {
  const db = await getDb();
  seeded.__omegaSeed ??= ensureDemoBots(db).catch((error) => {
    seeded.__omegaSeed = undefined;
    throw error;
  });
  await seeded.__omegaSeed;
  return db;
}

export async function handlerDeps(request: Request): Promise<HandlerDeps> {
  const url = appUrl(request);
  return {
    db: await database(),
    secret: appSecret(),
    selfOrigin: url,
    demo: modelMode() === 'demo',
    resolveModel,
    notify: createNotifier({ apiKey: process.env.RESEND_API_KEY, from: process.env.NOTIFY_FROM, appUrl: url }),
  };
}
