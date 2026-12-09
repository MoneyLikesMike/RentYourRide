import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import {
  parseArticleBlocks,
  parseInlineParts,
  type InlinePart,
} from '@ryr/article-markdown';
import { colors } from '../constants/brand';

function renderInline(text: string): ReactNode[] {
  return parseInlineParts(text).map((part: InlinePart, key) => {
    if (part.type === 'bold') {
      return (
        <Box component="strong" key={key} fontWeight={800}>
          {part.text}
        </Box>
      );
    }
    if (part.type === 'italic') {
      return (
        <Box component="em" key={key} fontStyle="italic">
          {part.text}
        </Box>
      );
    }
    if (part.type === 'link') {
      return (
        <Box
          component="a"
          key={key}
          href={part.href}
          target="_blank"
          rel="noopener noreferrer"
          sx={{ color: colors.teal, fontWeight: 700 }}
        >
          {part.text}
        </Box>
      );
    }
    return <span key={key}>{part.text}</span>;
  });
}

/** Same markdown-lite as the website help articles. */
export default function MarkdownPreview({ body }: { body: string }) {
  const blocks = parseArticleBlocks(body ?? '');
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
        if (block.kind === 'table') {
          return (
            <Box key={index} component="table" sx={{ width: '100%', mb: 1.25, borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {block.headers.map((header) => (
                    <Typography component="th" key={header} fontWeight={800} align="left" sx={{ pr: 1 }}>
                      {renderInline(header)}
                    </Typography>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <Typography component="td" key={ci} fontWeight={600} sx={{ pr: 1 }}>
                        {renderInline(cell)}
                      </Typography>
                    ))}
                  </tr>
                ))}
              </tbody>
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
