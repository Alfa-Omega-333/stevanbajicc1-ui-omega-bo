// Test utilities only: a scripted stand-in for the language model and a stream reader.
import { simulateReadableStream, type UIMessageChunk } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';

const usage = {
  inputTokens: { total: 100, noCache: 100, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
};

type ScriptedText = { text: string | string[] };
type ScriptedToolCall = { toolName: string; input: Record<string, unknown>; toolCallId?: string };
/** One model step: text, a tool call, or text followed by a tool call. */
export type ScriptedStep = ScriptedText | ScriptedToolCall | (ScriptedText & ScriptedToolCall);

/** A model that replies with the given steps, one per call, in order. */
export function scriptedModel(steps: ScriptedStep[]): MockLanguageModelV4 {
  let callCounter = 0;
  return new MockLanguageModelV4({
    doStream: steps.map((step) => {
      const chunks: unknown[] = [];
      if ('text' in step) {
        const pieces = Array.isArray(step.text) ? step.text : [step.text];
        chunks.push({ type: 'text-start', id: 't1' });
        for (const delta of pieces) chunks.push({ type: 'text-delta', id: 't1', delta });
        chunks.push({ type: 'text-end', id: 't1' });
      }
      if ('toolName' in step) {
        chunks.push({
          type: 'tool-call',
          toolCallId: step.toolCallId ?? `call-${++callCounter}`,
          toolName: step.toolName,
          input: JSON.stringify(step.input),
        });
      }
      const finishReason = 'toolName' in step ? 'tool-calls' : 'stop';
      chunks.push({ type: 'finish', finishReason: { unified: finishReason, raw: undefined }, logprobs: undefined, usage });
      return { stream: simulateReadableStream({ chunks: chunks as never[] }) };
    }),
  });
}

/** Reads a UI message stream to the end and returns what a visitor would see. */
export async function readChat(stream: ReadableStream<UIMessageChunk>) {
  const chunks: UIMessageChunk[] = [];
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const text = chunks
    .filter((c): c is Extract<UIMessageChunk, { type: 'text-delta' }> => c.type === 'text-delta')
    .map((c) => c.delta)
    .join('');
  return { chunks, text };
}

/** All the text the model was given in one call, flattened for assertions. */
export function promptText(model: MockLanguageModelV4, call: number): string {
  return JSON.stringify(model.doStreamCalls[call].prompt);
}
