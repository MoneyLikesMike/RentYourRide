/**
 * Markdown-lite for help/news articles (website ArticleBody + admin preview).
 * Blank line optional before lists; **bold**, *italic*, [links](url).
 */

export type ArticleBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'paragraph'; text: string };

export type InlinePart =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'link'; text: string; href: string };

const HEADING = /^#{2,3}\s*(.+)$/;
const ORDERED_ITEM = /^\d+[.)]\s+(.+)$/;
/** `-`, `*`, `·`, `•` at the start, or a whitespace-indented `o` sub-bullet. */
const BULLET_ITEM = /^(?:[-*·•]|\s+o)\s+(.+)$/;
const TABLE_ROW = /^\|(.+)\|$/;

function isTableSep(line: string): boolean {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim());
}

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

function isBulletLine(line: string): boolean {
  return BULLET_ITEM.test(line.replace(/\s+$/, ''));
}

function isOrderedLine(line: string): boolean {
  return ORDERED_ITEM.test(line.trim());
}

function isHeadingLine(line: string): boolean {
  return HEADING.test(line.trim());
}

function isTableLine(line: string): boolean {
  return TABLE_ROW.test(line.trim());
}

function bulletText(line: string): string {
  return BULLET_ITEM.exec(line.replace(/\s+$/, ''))![1]!.trim();
}

function orderedText(line: string): string {
  return ORDERED_ITEM.exec(line.trim())![1]!.trim();
}

/**
 * Walk lines top-to-bottom so a bullet list can start right after a paragraph
 * line (no blank line required).
 */
export function parseArticleBlocks(body: string): ArticleBlock[] {
  const lines = String(body ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, '    ')
    .split('\n');

  const blocks: ArticleBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i]!;
    if (!raw.trim()) {
      i += 1;
      continue;
    }

    if (isHeadingLine(raw)) {
      const text = HEADING.exec(raw.trim())![1]!.trim();
      blocks.push({ kind: 'heading', text });
      i += 1;
      continue;
    }

    if (isTableLine(raw)) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i]!.trim() && isTableLine(lines[i]!)) {
        tableLines.push(lines[i]!);
        i += 1;
      }
      if (
        tableLines.length >= 2 &&
        tableLines.some((l) => isTableSep(l))
      ) {
        const data = tableLines.filter((l) => !isTableSep(l)).map(splitTableCells);
        const [headers, ...rows] = data;
        if (headers?.length) {
          blocks.push({ kind: 'table', headers, rows });
          continue;
        }
      }
      // Fall through: treat as paragraph text if not a real table.
      blocks.push({
        kind: 'paragraph',
        text: tableLines.map((l) => l.trim()).join(' '),
      });
      continue;
    }

    if (isOrderedLine(raw)) {
      const items: string[] = [];
      while (i < lines.length && lines[i]!.trim() && isOrderedLine(lines[i]!)) {
        items.push(orderedText(lines[i]!));
        i += 1;
      }
      blocks.push({ kind: 'list', ordered: true, items });
      continue;
    }

    if (isBulletLine(raw)) {
      const items: string[] = [];
      while (i < lines.length && lines[i]!.trim() && isBulletLine(lines[i]!)) {
        items.push(bulletText(lines[i]!));
        i += 1;
      }
      blocks.push({ kind: 'list', ordered: false, items });
      continue;
    }

    // Paragraph: consecutive non-blank lines that are not list/heading/table starters.
    const para: string[] = [];
    while (i < lines.length) {
      const line = lines[i]!;
      if (!line.trim()) break;
      if (isHeadingLine(line) || isBulletLine(line) || isOrderedLine(line) || isTableLine(line)) {
        break;
      }
      para.push(line.trim());
      i += 1;
    }
    if (para.length) {
      blocks.push({ kind: 'paragraph', text: para.join(' ') });
    }
  }

  return blocks;
}

/** Inline parts: **bold**, *italic*, [label](url). */
export function parseInlineParts(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  // **bold** before *italic* so bold is not eaten as italics.
  const pattern = /(\*\*([^*]+)\*\*|\*([^*\n]+)\*|\[([^\]]+)\]\(([^)\s]+)\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > last) {
      parts.push({ type: 'text', text: text.slice(last, match.index) });
    }
    if (match[2]) {
      parts.push({ type: 'bold', text: match[2] });
    } else if (match[3]) {
      parts.push({ type: 'italic', text: match[3] });
    } else if (match[4] && match[5]) {
      parts.push({ type: 'link', text: match[4], href: match[5] });
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    parts.push({ type: 'text', text: text.slice(last) });
  }
  return parts;
}

/** Start of the body of help-after-trip-charges (see upsert-help-articles.mjs) — regression fixture. */
export const AFTER_TRIP_CHARGES_ARTICLE_BODY = `Hosts have 24 hours after a trip ends to add charges, with photos:
- **Cleaning:** $150 + $10
- **Smoking or pets:** $150 + $10
- **Fuel:** the refill cost + $10
- **Late return:** as in *Returning late*

You'll see each charge and its photos in the app. If something looks wrong, message us from Help.`;
