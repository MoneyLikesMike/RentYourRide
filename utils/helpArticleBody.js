/** Split studio markdown-lite body into blocks for mobile article view. */
export function parseArticleBody(body) {
  const lines = String(body || '').split('\n');
  const blocks = [];
  let para = [];
  let bullets = [];

  const flushPara = () => {
    if (para.length) {
      blocks.push({ type: 'p', text: para.join(' ').trim() });
      para = [];
    }
  };
  const flushBullets = () => {
    if (bullets.length) {
      blocks.push({ type: 'bullets', items: [...bullets] });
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
      blocks.push({ type: 'h2', text: t.slice(3).trim() });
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