'use server';

import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { parseBotSettings } from '@/lib/admin/settings';
import { adminPassword, requireAdmin } from '@/lib/auth/admin';
import { ADMIN_COOKIE, appSecret, hashIp, isPasswordCorrect, signAdminSession } from '@/lib/auth/session';
import * as repo from '@/lib/db/repo';
import { fetchPageText } from '@/lib/knowledge/fetch-page';
import { database } from '@/lib/runtime';

const text = (data: FormData, key: string) => String(data.get(key) ?? '').trim();

export async function login(data: FormData): Promise<void> {
  const db = await database();
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const attempt = await repo.hitRateLimit(db, `login:${hashIp(ip, appSecret())}`, { limit: 10, windowSeconds: 600 });
  if (!attempt.allowed) redirect('/admin/login?error=wait');
  if (!isPasswordCorrect(text(data, 'password'), adminPassword())) redirect('/admin/login?error=password');

  (await cookies()).set(ADMIN_COOKIE, signAdminSession(appSecret()), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 24 * 3600,
  });
  redirect('/admin');
}

export async function logout(): Promise<void> {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect('/admin/login');
}

export async function createBot(data: FormData): Promise<void> {
  await requireAdmin();
  const name = text(data, 'name').slice(0, 40);
  const businessName = text(data, 'businessName').slice(0, 80);
  if (!name || !businessName) redirect('/admin/bots/new?error=1');
  const bot = await repo.createBot(await database(), {
    name,
    businessName,
    greeting: `Zdravo! Ja sam ${name}. Kako mogu da pomognem?`,
  });
  redirect(`/admin/bots/${bot.id}/knowledge?created=1`);
}

export async function saveSettings(botId: string, data: FormData): Promise<void> {
  await requireAdmin();
  const result = parseBotSettings(data);
  if (!result.ok) redirect(`/admin/bots/${botId}/settings?error=${encodeURIComponent(result.fields.join(','))}`);
  await repo.updateBot(await database(), botId, result.patch);
  revalidatePath(`/admin/bots/${botId}`, 'layout');
  redirect(`/admin/bots/${botId}/settings?saved=1`);
}

export async function deleteBot(botId: string, data: FormData): Promise<void> {
  await requireAdmin();
  const db = await database();
  const bot = await repo.getBot(db, botId);
  // Typing the name guards against deleting the wrong assistant.
  if (!bot || text(data, 'confirm') !== bot.name) redirect(`/admin/bots/${botId}/settings?error=confirm`);
  await repo.deleteBot(db, botId);
  redirect('/admin');
}

export async function addTextSource(botId: string, data: FormData): Promise<void> {
  await requireAdmin();
  const title = text(data, 'title').slice(0, 120);
  const content = text(data, 'content').slice(0, 200_000);
  if (!title || content.length < 10) redirect(`/admin/bots/${botId}/knowledge?error=text`);
  await repo.addSource(await database(), botId, { kind: 'text', title, content });
  redirect(`/admin/bots/${botId}/knowledge?added=1`);
}

export async function importPage(botId: string, data: FormData): Promise<void> {
  await requireAdmin();
  let page: Awaited<ReturnType<typeof fetchPageText>>;
  try {
    page = await fetchPageText(text(data, 'url'));
  } catch (error) {
    const code = error instanceof Error ? error.message : 'failed';
    redirect(`/admin/bots/${botId}/knowledge?error=url&code=${encodeURIComponent(code.slice(0, 40))}`);
  }
  await repo.addSource(await database(), botId, {
    kind: 'url',
    title: (page.title ?? new URL(page.url).hostname).slice(0, 120),
    url: page.url,
    content: page.text.slice(0, 200_000),
  });
  redirect(`/admin/bots/${botId}/knowledge?added=1`);
}

export async function deleteSource(botId: string, sourceId: number): Promise<void> {
  await requireAdmin();
  await repo.deleteSource(await database(), botId, sourceId);
  redirect(`/admin/bots/${botId}/knowledge`);
}

export async function setLeadStatus(botId: string, leadId: number, status: 'new' | 'done'): Promise<void> {
  await requireAdmin();
  await repo.setLeadStatus(await database(), botId, leadId, status);
  revalidatePath(`/admin/bots/${botId}/leads`);
}
