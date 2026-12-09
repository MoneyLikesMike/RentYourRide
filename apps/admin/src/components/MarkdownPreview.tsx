import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { colors } from '../constants/brand';

type Block =
  | { kind: 'heading'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'paragraph'; text: string };

const HEADING = /^#{2,3}\s*(.+)$/;
const ORDERED_ITEM = /^\d+[.)]\s+(.+)$/;
const BULLET_ITEM = /^(?:[-*·•]|\s+o)\s+(.+)$/;

function classify(lines: string[]): Block {
  const trimmed = lines.map((line) => line.trim());

  if (trimmed.length === 1) {
    const heading = HEADING.exec(trimmed[0]!);
    if (heading) return { kind: 'heading', text: heading[1]!.trim() };
  }

  const ordered = lines.map((line) => ORDERED_ITEM.exec(line.trim()));
  if (ordered.length && ordered.every(Boolean)) {
    return {
      kind: 'list',
      ordered: true,
      items: ordered.map((match) => match![1]!.trim()),
    };
  }

  const bullets = lines.map((line) => BULLET_ITEM.exec(line.replace(/\s+$/, '')));
  if (bullets.length && bullets.every(Boolean)) {
    return {
      kind: 'list',
      ordered: false,
      items: bullets.map((match) => match![1]!.trim()),
    };
  }

  return { kind: 'paragraph', text: trimmed.join(' ') };
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[2]) {
      nodes.push(
        <Box component="strong" key={`b-${key++}`} fontWeight={800}>
          {match[2]}
        </Box>,
      );
    } else if (match[3] && match[4]) {
      nodes.push(
        <Box
          component="a"
          key={`a-${key++}`}
          href={match[4]}
          target="_blank"
          rel="noopener noreferrer"
          sx={{ color: colors.teal, fontWeight: 700 }}
        >
          {match[3]}
        </Box>,
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function parseBlocks(body: string): Block[] {
  return body
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, '    ')
    .split(/\n{2,}/)
    .map((chunk) => chunk.replace(/^\n+|\n+$/g, ''))
    .filter((chunk) => chunk.trim().length > 0)
    .map((chunk) => classify(chunk.split('\n').filter((line) => line.trim())));
}

/** Same markdown-lite as the website help articles (bold, headings, lists). */
export default function MarkdownPreview({ body }: { body: string }) {
  const blocks = parseBlocks(body ?? '');
  if (blocks.length === 0) {
    return (
      <Typography color="text.secondary" fontWeight={600}>
        Nothing to preview yet.
      </Typography>
    );
  }

  return (
    <Box sx={{ '& p': { m: 0, mb: 1.25 }, '& ul, & ol': { m: 0, pl: 2.5, mb: 1.25 } }}>
      {blocks.map((block, index) => {
        if (block.kind === 'heading') {
          return (
            <Typography key={index} variant="h6" fontWeight={800} mb={1}>
              {renderInline(block.text)}
            </Typography>
          );
        }
        if (block.kind === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <Box component={ListTag} key={index}>
              {block.items.map((item, itemIndex) => (
                <Typography component="li" key={itemIndex} fontWeight={600} mb={0.5}>
                  {renderInline(item)}
                </Typography>
              ))}
            </Box>
          );
        }
        return (
          <Typography key={index} component="p" fontWeight={600}>
            {renderInline(block.text)}
          </Typography>
        );
      })}
    </Box>
  );
}
