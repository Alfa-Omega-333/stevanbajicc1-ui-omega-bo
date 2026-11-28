import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';

const cors = { 'Access-Control-Allow-Origin': '*' };

/** What the launcher button needs before the chat itself is loaded. Safe to show to anyone. */
export async function GET(_request: Request, context: { params: Promise<{ botId: string }> }) {
  const { botId } = await context.params;
  const bot = /^bot_[A-Za-z0-9]{6,32}$/.test(botId) ? await repo.getBot(await database(), botId) : null;
  if (!bot || !bot.active) return Response.json({ error: 'bot_not_found' }, { status: 404, headers: cors });
  return Response.json(
    {
      id: bot.id,
      name: bot.name,
      language: bot.language,
      greeting: bot.greeting,
      accentColor: bot.accentColor,
      position: bot.position,
      theme: bot.theme,
    },
    { headers: { ...cors, 'Cache-Control': 'public, max-age=60, stale-while-revalidate=600' } },
  );
}
