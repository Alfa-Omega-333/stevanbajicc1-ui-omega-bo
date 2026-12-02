import type { Metadata } from 'next';
import { ChatApp } from '@/components/chat/ChatApp';
import { earlySessionScript } from '@/components/chat/early-session';
import { readOverrides } from '@/components/chat/overrides';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';

export const metadata: Metadata = { title: 'Omega', robots: { index: false } };

export default async function EmbedPage(props: {
  params: Promise<{ botId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { botId } = await props.params;
  const query = await props.searchParams;
  const overrides = readOverrides(query);

  // The greeting is known before the visitor's session is, so it can be on screen at once.
  const bot = /^bot_[A-Za-z0-9]{6,32}$/.test(botId) ? await repo.getBot(await database(), botId).catch(() => null) : null;
  const preview = bot?.active
    ? { theme: bot.theme, language: overrides.language ?? bot.language, greeting: overrides.greeting ?? bot.greeting }
    : null;

  const early = earlySessionScript(botId);
  return (
    <>
      {/* Asks for the session while the chat's JavaScript is still loading. */}
      {early && <script dangerouslySetInnerHTML={{ __html: early }} />}
      <ChatApp botId={botId} mode={query.mode === 'inline' ? 'inline' : 'panel'} overrides={overrides} preview={preview} />
    </>
  );
}
