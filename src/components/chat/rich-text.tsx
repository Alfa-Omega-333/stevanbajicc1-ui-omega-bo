import type { ReactNode } from 'react';

export type SourceItem = { id: number; title: string; url: string | null };

/** The ids the answer cites, in the order they first appear. */
export function citedIds(text: string, sources: SourceItem[]): number[] {
  const known = new Set(sources.map((s) => s.id));
  const seen: number[] = [];
  for (const match of text.matchAll(/\[(\d+)\]/g)) {
    const id = Number(match[1]);
    if (known.has(id) && !seen.includes(id)) seen.push(id);
  }
  return seen;
}

function inline(text: string, order: number[], keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(/\s?\[(\d+)\]/g)) {
    nodes.push(text.slice(last, match.index));
    const position = order.indexOf(Number(match[1]));
    // A marker that points at nothing we know is dropped rather than shown as noise.
    if (position !== -1) nodes.push(<sup key={`${keyPrefix}-${i++}`}>{position + 1}</sup>);
    last = match.index + match[0].length;
  }
  nodes.push(text.slice(last));
  return nodes;
}

/** Plain text with line breaks, simple "- " lists and numbered source markers. */
export function RichText({ text, order }: { text: string; order: number[] }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flushList = () => {
    if (!list.length) return;
    const items = list;
    list = [];
    blocks.push(
      <ul key={`ul-${blocks.length}`}>
        {items.map((item, index) => (
          <li key={index}>{inline(item, order, `li-${blocks.length}-${index}`)}</li>
        ))}
      </ul>,
    );
  };

  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const bullet = /^[-•*]\s+(.*)$/.exec(line);
    if (bullet) {
      list.push(bullet[1]);
      continue;
    }
    flushList();
    if (line) blocks.push(<p key={`p-${blocks.length}`}>{inline(line, order, `p-${blocks.length}`)}</p>);
  }
  flushList();
  return <>{blocks}</>;
}
