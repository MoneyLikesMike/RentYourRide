import type { ReactNode } from 'react';
import {
  parseArticleBlocks,
  parseInlineParts,
  type InlinePart,
} from './articleMarkdown';

type Props = {
  body: string;
};

function renderInline(text: string): ReactNode[] {
  return parseInlineParts(text).map((part: InlinePart, key) => {
    if (part.type === 'bold') return <strong key={key}>{part.text}</strong>;
    if (part.type === 'italic') return <em key={key}>{part.text}</em>;
    if (part.type === 'link') {
      const external = /^https?:\/\//i.test(part.href);
      return (
        <a
          key={key}
          href={part.href}
          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          {part.text}
        </a>
      );
    }
    return <span key={key}>{part.text}</span>;
  });
}

/**
 * Markdown-lite: lists may start without a blank line, `##` headings, GFM tables,
 * **bold**, *italic*, and [links](url).
 */
export default function ArticleBody({ body }: Props) {
  const blocks = parseArticleBlocks(body ?? '');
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
