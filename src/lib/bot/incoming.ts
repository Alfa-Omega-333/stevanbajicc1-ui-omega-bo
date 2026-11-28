import type { UIMessage } from 'ai';
import { z } from 'zod';

export class ChatInputError extends Error {}

export const MAX_MESSAGE_CHARS = 2000;

/** What the browser may report back after showing a form. */
export const formOutputSchema = z.union([
  z.strictObject({ status: z.literal('sent'), name: z.string().min(1).max(120) }),
  z.strictObject({ status: z.literal('cancelled') }),
]);
export type FormOutput = z.infer<typeof formOutputSchema>;

/** Tools that wait for the visitor in the browser, with the shape of their answer. */
const CLIENT_TOOL_OUTPUTS: Record<string, z.ZodType> = {
  'tool-open_form': formOutputSchema,
};

type ToolPart = { type: string; toolCallId: string; state: string; input?: unknown; output?: unknown };
const isToolPart = (part: { type: string }): part is ToolPart => part.type.startsWith('tool-');

function userMessage(incoming: UIMessage): UIMessage {
  const text = incoming.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text' && typeof (p as { text?: unknown }).text === 'string')
    .map((p) => p.text)
    .join('\n')
    .trim();
  if (!text) throw new ChatInputError('empty_message');
  if (text.length > MAX_MESSAGE_CHARS) throw new ChatInputError('message_too_long');
  if (typeof incoming.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(incoming.id)) {
    throw new ChatInputError('bad_message_id');
  }
  return { id: incoming.id, role: 'user', parts: [{ type: 'text', text }] };
}

/** A visitor who types instead of filling in a form has, in effect, closed it. */
function cancelWaitingForms(history: UIMessage[]): UIMessage[] {
  const last = history.at(-1);
  if (!last || last.role !== 'assistant') return history;
  const parts = last.parts.map((part) =>
    isToolPart(part) && part.state === 'input-available' && CLIENT_TOOL_OUTPUTS[part.type]
      ? ({ ...part, state: 'output-available', output: { status: 'cancelled' } } as UIMessage['parts'][number])
      : part,
  );
  return [...history.slice(0, -1), { ...last, parts }];
}

/**
 * Combines what is stored with what the browser just sent. The browser is not
 * trusted: it can add one visitor message, or answer a form the assistant is
 * waiting on. It can never change what the assistant already said.
 */
export function mergeIncoming(history: UIMessage[], incoming: UIMessage): UIMessage[] {
  if (incoming.role === 'user') {
    const message = userMessage(incoming);
    if (history.some((m) => m.id === message.id)) throw new ChatInputError('duplicate_message');
    return [...cancelWaitingForms(history), message];
  }

  const last = history.at(-1);
  if (incoming.role !== 'assistant' || !last || last.role !== 'assistant' || last.id !== incoming.id) {
    throw new ChatInputError('unexpected_role');
  }

  let applied = 0;
  const parts = last.parts.map((part) => {
    if (!isToolPart(part) || part.state !== 'input-available') return part;
    const schema = CLIENT_TOOL_OUTPUTS[part.type];
    if (!schema) return part;
    const answer = incoming.parts.find(
      (p): p is ToolPart & UIMessage['parts'][number] =>
        isToolPart(p) && p.toolCallId === part.toolCallId && p.state === 'output-available',
    );
    if (!answer) return part;
    const parsed = schema.safeParse(answer.output);
    if (!parsed.success) throw new ChatInputError('bad_tool_output');
    applied++;
    return { ...part, state: 'output-available', output: parsed.data } as UIMessage['parts'][number];
  });

  if (applied === 0) throw new ChatInputError('nothing_to_answer');
  return [...history.slice(0, -1), { ...last, parts }];
}
