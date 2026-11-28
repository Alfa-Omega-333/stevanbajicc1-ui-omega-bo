import { z } from 'zod';
import type { BotPatch } from '@/lib/db/repo';

/** The models an operator can pick for a bot, from most capable to cheapest. */
export const MODEL_CHOICES = [
  { id: 'anthropic/claude-haiku-5.5', label: 'Claude Haiku 5.5', note: 'najbrži i najjeftiniji, za brzi čet' },
  { id: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5', note: 'pametniji, za složenija pitanja' },
  { id: 'anthropic/claude-opus-5.5', label: 'Claude Opus 5.5', note: 'najbolji kvalitet, najskuplji' },
] as const;

export const TONE_CHOICES = [
  { id: 'friendly', label: 'Srdačan (vi)' },
  { id: 'formal', label: 'Zvaničan (Vi)' },
  { id: 'casual', label: 'Opušten (ti)' },
] as const;

const lines = (max: number, maxLength: number) =>
  z.string().transform((value) =>
    value
      .split('\n')
      .map((line) => line.trim().slice(0, maxLength))
      .filter(Boolean)
      .slice(0, max),
  );

const optional = <T extends z.ZodType<unknown, string>>(schema: T) =>
  z
    .string()
    .trim()
    .transform((value) => (value === '' ? null : value))
    .pipe(z.union([z.null(), schema]));

const schema = z.object({
  name: z.string().trim().min(1).max(40),
  businessName: z.string().trim().min(1).max(80),
  language: z.enum(['sr', 'en']),
  tone: z.enum(['friendly', 'formal', 'casual']),
  greeting: z.string().trim().max(300),
  suggestions: lines(6, 60),
  facts: z.string().trim().max(4000),
  rules: z.string().trim().max(4000),
  model: z.enum(MODEL_CHOICES.map((m) => m.id) as [string, ...string[]]),
  accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/),
  position: z.enum(['left', 'right']),
  theme: z.enum(['light', 'dark']),
  allowedOrigins: lines(20, 200),
  notifyEmail: optional(z.email().max(200)),
  handoffPhone: optional(z.string().max(40)),
  handoffEmail: optional(z.email().max(200)),
  privacyUrl: optional(z.url({ protocol: /^https?$/ }).max(400)),
  monthlyMessageLimit: z.coerce.number().int().min(0).max(1_000_000),
  strictAmounts: z.boolean(),
  active: z.boolean(),
});

export type SettingsResult = { ok: true; patch: BotPatch } | { ok: false; fields: string[] };

/** Reads the settings form. Text fields left out of the form count as empty. */
export function parseBotSettings(data: FormData): SettingsResult {
  const text = (key: string) => String(data.get(key) ?? '');
  const parsed = schema.safeParse({
    name: text('name'),
    businessName: text('businessName'),
    language: text('language'),
    tone: text('tone'),
    greeting: text('greeting'),
    suggestions: text('suggestions'),
    facts: text('facts'),
    rules: text('rules'),
    model: text('model'),
    accentColor: text('accentColor'),
    position: text('position'),
    theme: text('theme'),
    allowedOrigins: text('allowedOrigins'),
    notifyEmail: text('notifyEmail'),
    handoffPhone: text('handoffPhone'),
    handoffEmail: text('handoffEmail'),
    privacyUrl: text('privacyUrl'),
    monthlyMessageLimit: text('monthlyMessageLimit'),
    strictAmounts: data.get('strictAmounts') === 'on',
    active: data.get('active') === 'on',
  });
  if (!parsed.success) {
    return { ok: false, fields: [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))] };
  }
  return { ok: true, patch: parsed.data as BotPatch };
}
