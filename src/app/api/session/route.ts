import { handleSession } from '@/lib/bot/handler';
import { handlerDeps, ModelNotConfiguredError } from '@/lib/runtime';

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    return await handleSession(await handlerDeps(request), request);
  } catch (error) {
    if (error instanceof ModelNotConfiguredError) {
      return Response.json({ error: 'model_not_configured' }, { status: 503 });
    }
    console.error('[api/session]', error);
    return Response.json({ error: 'server_error' }, { status: 500 });
  }
}
