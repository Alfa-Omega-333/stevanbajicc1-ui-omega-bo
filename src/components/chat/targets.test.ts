import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.join(import.meta.dirname, 'chat.module.css'), 'utf8');

/** The width and height set in the first rule whose selector list names this class. */
function size(className: string): { width: number; height: number } {
  const rule = new RegExp(`(?:^|\\n|,)\\s*\\.${className}\\s*(?:,[^{]*)?\\{([^}]*)\\}`).exec(css);
  if (!rule) throw new Error(`No rule for .${className}`);
  const px = (property: string) => Number(new RegExp(`(?:^|[;\\s])${property}:\\s*(\\d+)px`).exec(rule[1])?.[1] ?? NaN);
  return { width: px('width'), height: px('height') };
}

describe('touch targets in the chat window', () => {
  it.each(['close', 'send', 'iconButton'])('.%s is at least 44 by 44 px', (className) => {
    const { width, height } = size(className);
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
  });
});
