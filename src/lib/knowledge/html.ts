import { parse, type HTMLElement, type Node, NodeType } from 'node-html-parser';

const SKIP = new Set([
  'script', 'style', 'noscript', 'nav', 'footer', 'header', 'aside', 'form',
  'svg', 'iframe', 'template', 'button', 'select',
]);
const BLOCK = new Set([
  'p', 'div', 'section', 'article', 'main', 'ul', 'ol', 'table', 'blockquote',
  'br', 'hr', 'dl', 'dt', 'dd', 'figure', 'figcaption', 'address', 'pre',
]);

function inline(node: Node): string {
  if (node.nodeType === NodeType.TEXT_NODE) return node.text;
  if (node.nodeType !== NodeType.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  const tag = el.rawTagName?.toLowerCase() ?? '';
  if (SKIP.has(tag)) return '';
  if (tag === 'br') return '\n';
  return el.childNodes.map(inline).join('');
}

const tidy = (s: string) => s.replace(/[ \t ]+/g, ' ').trim();

function walk(node: Node, out: string[]): void {
  if (node.nodeType === NodeType.TEXT_NODE) {
    out.push(node.text);
    return;
  }
  if (node.nodeType !== NodeType.ELEMENT_NODE) return;
  const el = node as HTMLElement;
  const tag = el.rawTagName?.toLowerCase() ?? '';
  if (SKIP.has(tag) || tag === 'title' || tag === 'head') return;

  const heading = /^h([1-6])$/.exec(tag);
  if (heading) {
    const text = tidy(inline(el));
    if (text) out.push(`\n\n${'#'.repeat(Number(heading[1]))} ${text}\n\n`);
    return;
  }
  if (tag === 'li') {
    const text = tidy(inline(el));
    if (text) out.push(`\n- ${text}`);
    return;
  }
  if (tag === 'tr') {
    const cells = el.childNodes
      .filter((c) => c.nodeType === NodeType.ELEMENT_NODE)
      .map((c) => tidy(inline(c)))
      .filter(Boolean);
    if (cells.length) out.push(`\n${cells.join(' | ')}`);
    return;
  }

  const isBlock = BLOCK.has(tag);
  if (isBlock) out.push('\n\n');
  for (const child of el.childNodes) walk(child, out);
  if (isBlock) out.push('\n\n');
}

export function htmlToText(html: string): { title: string | null; text: string } {
  const root = parse(html, { blockTextElements: { script: false, style: false, noscript: false } });
  const title = tidy(root.querySelector('title')?.text ?? '') || null;
  const out: string[] = [];
  walk(root, out);
  const text = out
    .join('')
    .split('\n')
    .map(tidy)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, text };
}
