import type { ReactNode } from 'react';

type Props = {
  body: string;
};

type Block =
  | { kind: 'heading'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'paragraph'; text: string };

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

function classify(lines: string[]): Block {
  const trimmed = lines.map((line) => line.trim());

  if (trimmed.length === 1) {
    const heading = HEADING.exec(trimmed[0]);
    if (heading) return { kind: 'heading', text: heading[1].trim() };
  }

  const tableLines = lines.filter((line) => TABLE_ROW.test(line.trim()));
  if (
    tableLines.length >= 2 &&
    tableLines.length === lines.filter((l) => l.trim()).length &&
    tableLines.some((l) => isTableSep(l))
  ) {
    const data = tableLines.filter((l) => !isTableSep(l)).map(splitTableCells);
    const [headers, ...rows] = data;
    if (headers?.length) {
      return { kind: 'table', headers, rows };
    }
  }

  const ordered = lines.map((line) => ORDERED_ITEM.exec(line.trim()));
  if (ordered.every(Boolean)) {
    return {
      kind: 'list',
      ordered: true,
      items: ordered.map((match) => match![1].trim()),
    };
  }

  const bullets = lines.map((line) => BULLET_ITEM.exec(line.replace(/\s+$/, '')));
  if (bullets.every(Boolean)) {
    return {
      kind: 'list',
      ordered: false,
      items: bullets.map((match) => match![1].trim()),
    };
  }

  return { kind: 'paragraph', text: trimmed.join(' ') };
}

/** Inline markdown: **bold**, [label](url). Escapes other HTML. */
function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[2]) {
      nodes.push(<strong key={`b-${key++}`}>{match[2]}</strong>);
    } else if (match[3] && match[4]) {
      const href = match[4];
      const external = /^https?:\/\//i.test(href);
      nodes.push(
        <a
          key={`a-${key++}`}
          href={href}
          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          {match[3]}
        </a>,
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/**
 * Markdown-lite: blank-line separated blocks, `##` headings, `-`/`·` bullets,
 * `1.` numbered lists, GFM tables, **bold** and [links](url).
 */
function parseBlocks(body: string): Block[] {
  return body
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, '    ')
    .split(/\n{2,}/)
    .map((chunk) => chunk.replace(/^\n+|\n+$/g, ''))
    .filter((chunk) => chunk.trim().length > 0)
    .map((chunk) => classify(chunk.split('\n').filter((line) => line.trim())));
}

export default function ArticleBody({ body }: Props) {
  const blocks = parseBlocks(body ?? '');
  if (blocks.length === 0) return null;

  return (
    <div className="article-body">
      {blocks.map((block, index): ReactNode => {
        if (block.kind === 'heading') {
          return <h2 key={index}>{renderInline(block.text)}</h2>;
        }
        if (block.kind === 'list') {
          const items = block.items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item)}</li>
          ));
          return block.ordered ? <ol key={index}>{items}</ol> : <ul key={index}>{items}</ul>;
        }
        if (block.kind === 'table') {
          return (
            <div key={index} className="article-table-wrap">
              <table className="article-table">
                <thead>
                  <tr>
                    {block.headers.map((header) => (
                      <th key={header} scope="col">
                        {renderInline(header)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci}>{renderInline(cell)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={index}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}
