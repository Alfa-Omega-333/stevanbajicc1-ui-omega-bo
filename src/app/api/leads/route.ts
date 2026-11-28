import { handleLead } from '@/lib/bot/handler';
import { handlerDeps, ModelNotConfiguredError } from '@/lib/runtime';

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    return await handleLead(await handlerDeps(request), request);
  } catch (error) {
    if (error instanceof ModelNotConfiguredError) {
      return Response.json({ error: 'model_not_configured' }, { status: 503 });
    }
    console.error('[api/leads]', error);
    return Response.json({ error: 'server_error' }, { status: 500 });
  }
}
