export type Chunk = { heading: string | null; text: string };

const HEADING = /^#{1,6}\s+(.*)$/;

function splitSentences(paragraph: string): string[] {
  return paragraph.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
}

function hardSplit(piece: string, maxChars: number): string[] {
  const parts: string[] = [];
  for (let i = 0; i < piece.length; i += maxChars) parts.push(piece.slice(i, i + maxChars));
  return parts;
}

// Packs the pieces of one section into chunks no longer than maxChars.
function pack(pieces: string[], maxChars: number, joiner: string): string[] {
  const out: string[] = [];
  let current = '';
  for (const piece of pieces) {
    if (piece.length > maxChars) {
      if (current) out.push(current);
      current = '';
      const smaller = joiner === '\n\n' ? pack(splitSentences(piece), maxChars, ' ') : hardSplit(piece, maxChars);
      out.push(...smaller);
      continue;
    }
    const candidate = current ? current + joiner + piece : piece;
    if (candidate.length > maxChars) {
      out.push(current);
      current = piece;
    } else {
      current = candidate;
    }
  }
  if (current) out.push(current);
  return out;
}

export function chunkText(input: string, options: { maxChars?: number } = {}): Chunk[] {
  const maxChars = options.maxChars ?? 900;
  const chunks: Chunk[] = [];
  let heading: string | null = null;
  let paragraphs: string[] = [];
  let lines: string[] = [];

  const endParagraph = () => {
    const text = lines.join('\n').trim();
    if (text) paragraphs.push(text);
    lines = [];
  };
  const endSection = () => {
    endParagraph();
    for (const text of pack(paragraphs, maxChars, '\n\n')) chunks.push({ heading, text });
    paragraphs = [];
  };

  for (const raw of input.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    const match = HEADING.exec(line.trim());
    if (match) {
      endSection();
      heading = match[1].trim();
    } else if (line.trim() === '') {
      endParagraph();
    } else {
      lines.push(line);
    }
  }
  endSection();
  return chunks;
}
