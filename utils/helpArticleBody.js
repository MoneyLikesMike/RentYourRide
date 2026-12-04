/** Split studio markdown-lite body into blocks for mobile article view. */

/**
 * Turn **bold** markers into { type: 'text'|'bold', text } runs; strip leftover * markers.
 */
export function parseInlineMarks(text) {
  const raw = String(text || '');
  const runs = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m;
  while ((m = re.exec(raw))) {
    if (m.index > last) {
      runs.push({ type: 'text', text: stripOrphanMarks(raw.slice(last, m.index)) });
    }
    runs.push({ type: 'bold', text: stripOrphanMarks(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < raw.length) {
    runs.push({ type: 'text', text: stripOrphanMarks(raw.slice(last)) });
  }
  return runs.filter((r) => r.text);
}

function stripOrphanMarks(s) {
  return String(s || '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '');
}

export function parseArticleBody(body) {
  const lines = String(body || '').split('\n');
  const blocks = [];
  let para = [];
  let bullets = [];

  const flushPara = () => {
    if (para.length) {
      const text = para.join(' ').trim();
      blocks.push({ type: 'p', text, runs: parseInlineMarks(text) });
      para = [];
    }
  };
  const flushBullets = () => {
    if (bullets.length) {
      blocks.push({
        type: 'bullets',
        items: bullets.map((item) => ({
          text: item,
          runs: parseInlineMarks(item),
        })),
      });
      bullets = [];
    }
  };

  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      flushPara();
      flushBullets();
      continue;
    }
    if (t.startsWith('## ')) {
      flushPara();
      flushBullets();
      const text = t.slice(3).trim();
      blocks.push({ type: 'h2', text, runs: parseInlineMarks(text) });
      continue;
    }
    if (t.startsWith('- ')) {
      flushPara();
      bullets.push(t.slice(2).trim());
      continue;
    }
    flushBullets();
    para.push(t);
  }
  flushPara();
  flushBullets();
  return blocks;
}
