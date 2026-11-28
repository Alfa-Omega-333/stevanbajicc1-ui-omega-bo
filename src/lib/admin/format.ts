const dateTime = new Intl.DateTimeFormat('sr-Latn-RS', {
  day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  timeZone: 'Europe/Belgrade',
});

export const formatDateTime = (date: Date) => dateTime.format(date);

/** A rough cost of the month's tokens at list prices (USD per million tokens). */
const PRICES: Record<string, { input: number; output: number }> = {
  'anthropic/claude-opus-5.5': { input: 4, output: 20 },
  'anthropic/claude-sonnet-5.5': { input: 2, output: 10 },
  'anthropic/claude-haiku-5.5': { input: 0.1, output: 0.5 },
};

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const price = PRICES[model];
  if (!price) return null;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
