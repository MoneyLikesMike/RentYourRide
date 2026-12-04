/**
 * Seeds Help articles from design/redesign/05-account/HELP-ARTICLES.md into
 * the articles table with category `help` and summary prefix `help-topic:<tag>`.
 * Skips the cancellation article until Michael answers the ⚠︎ late-cancel line.
 *
 * Safe to re-run: matched on slug and updated in place.
 *
 * Usage on the API host:  node seed-help-articles.js
 * Locally (with DATABASE_URL): node apps/api/scripts/seed-help-articles.js
 */
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const MD_CANDIDATES = [
  path.resolve(__dirname, '../../../design/redesign/05-account/HELP-ARTICLES.md'),
  path.resolve(__dirname, '../../design/redesign/05-account/HELP-ARTICLES.md'),
  '/app/design/redesign/05-account/HELP-ARTICLES.md',
];

function slugify(title) {
  return String(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function parseHelpMarkdown(md) {
  const rows = [];
  const sections = md.split(/\n## /).slice(1);
  for (const section of sections) {
    const lines = section.split('\n');
    const header = lines[0] || '';
    // Title · `topic` · optional popular
    const m = header.match(/^(.+?)\s*·\s*`([a-z]+)`(?:\s*·\s*(popular))?/i);
    if (!m) continue;
    const title = m[1].trim();
    const topic = m[2].trim();
    const popular = Boolean(m[3]);
    const body = lines.slice(1).join('\n').trim();
    if (/⚠︎|⚠/.test(body)) {
      console.log(`skip (needs Michael): ${title}`);
      continue;
    }
    if (!body) continue;
    rows.push({
      slug: `help-${slugify(title)}`,
      title,
      topic,
      popular,
      body,
      summary: `help-topic:${topic}${popular ? ' · popular' : ''}`,
    });
  }
  return rows;
}

async function main() {
  const mdPath = MD_CANDIDATES.find((p) => fs.existsSync(p));
  if (!mdPath) {
    throw new Error(`HELP-ARTICLES.md not found. Tried:\n${MD_CANDIDATES.join('\n')}`);
  }
  const articles = parseHelpMarkdown(fs.readFileSync(mdPath, 'utf8'));
  console.log(`Parsed ${articles.length} help articles from ${mdPath}`);

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === '0' ? false : { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    for (const a of articles) {
      const existing = await client.query('SELECT id FROM articles WHERE slug = $1', [a.slug]);
      if (existing.rowCount) {
        await client.query(
          `UPDATE articles
           SET title = $2, category = 'help', summary = $3, body = $4,
               author = 'Rent Your Ride', published = true,
               published_at = COALESCE(published_at, NOW()),
               updated_at = NOW()
           WHERE slug = $1`,
          [a.slug, a.title, a.summary, a.body],
        );
        console.log(`updated ${a.slug}`);
      } else {
        await client.query(
          `INSERT INTO articles
             (id, slug, title, category, author, summary, body, published, published_at, created_at, updated_at)
           VALUES ($1, $2, $3, 'help', 'Rent Your Ride', $4, $5, true, NOW(), NOW(), NOW())`,
          [randomUUID(), a.slug, a.title, a.summary, a.body],
        );
        console.log(`inserted ${a.slug}`);
      }
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
