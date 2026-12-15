#!/usr/bin/env node
// Writes dist/<route>/index.html shells for marketing, news and help routes
// with title, description, canonical, Open Graph and Twitter tags. The SPA
// still boots on top (nginx try_files … /index.html).
//
//   node scripts/prerender-marketing-meta.mjs <dist-dir> [apiOrigin] [siteOrigin]

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const distDir = process.argv[2] || 'apps/web/dist';
const apiOrigin = (process.argv[3] || 'https://bedev.rentyourride.ca').replace(/\/$/, '');
const siteOrigin = (process.argv[4] || 'https://fedev.rentyourride.ca').replace(/\/$/, '');
const DEFAULT_IMAGE = `${siteOrigin}/og-home.jpg`;

const STATIC = [
  {
    path: '/how-it-works',
    title: 'How Rent Your Ride Works | Guests and hosts',
    description:
      'From search to the open road — how guests book and how hosts list, hand over keys and get paid the day after each trip.',
  },
  {
    path: '/host',
    title: 'Host your ride | Earn with Rent Your Ride',
    description:
      'List your car in about 15 minutes. Verified guests, payouts the day after each trip, and smart pricing.',
  },
  {
    path: '/insurance',
    title: 'Protection and insurance | Rent Your Ride',
    description:
      'Udrive coverage in Manitoba and Saskatchewan, photos at both ends, and what to do if there’s damage.',
  },
  {
    path: '/about',
    title: 'About Rent Your Ride | Peer-to-peer car rental',
    description:
      'Built in Winnipeg, serving Manitoba and Saskatchewan — a diverse selection and a trusted community.',
  },
  {
    path: '/learn',
    title: 'Learn | Guides, FAQ and insurance',
    description: 'Guides for guests and hosts, common questions, and the Help centre.',
  },
  {
    path: '/help',
    title: 'Help centre | Rent Your Ride',
    description: 'Search help articles on booking, trips, hosting, payouts, account and damage.',
  },
  {
    path: '/help/accident',
    title: 'Accident or breakdown | Rent Your Ride Help',
    description: 'Call 911 if needed, then Rent Your Ride at 204-977-7677, and report damage in your trip.',
  },
  {
    path: '/help/message',
    title: 'Message us | Rent Your Ride Help',
    description: 'Send a support message with an optional trip and photos. We reply by email.',
  },
  {
    path: '/terms-conditions',
    title: 'Terms and policies | Rent Your Ride',
    description: 'Terms of Service, Privacy Policy, cancellation, fees and rental agreement terms.',
  },
  {
    path: '/news',
    title: 'News | Rent Your Ride',
    description: 'Company updates, platform updates, partnerships and press.',
  },
  {
    path: '/contact',
    title: 'Contact Rent Your Ride | Help and support',
    description: 'Help centre, message us, or call 204-977-7677 for trips happening now.',
  },
  {
    path: '/whats-new',
    title: "What's new on Rent Your Ride",
    description:
      "Everything that's new on the Rent Your Ride app and website, for guests and hosts, and where to find it.",
  },
  {
    path: '/download',
    title: 'Get the Rent Your Ride app | iPhone',
    description: 'Book, message and check in from your phone. Everything works on the website too.',
  },
  {
    path: '/invite',
    title: 'You’ve got $25 | Rent Your Ride',
    description: 'Welcome credit for new accounts — $25 off your first trip.',
  },
];

function escapeAttr(value) {
  return String(value).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}

function injectHead(html, { title, description, canonical, image, jsonLd }) {
  const safeTitle = escapeAttr(title);
  const safeDesc = escapeAttr(description);
  const safeCanon = escapeAttr(canonical);
  const safeImage = escapeAttr(image);

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`,
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${safeCanon}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${safeCanon}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeImage}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${safeImage}" />`,
  );

  const extras = [];
  if (!/property="og:type"/i.test(html)) {
    extras.push(`<meta property="og:type" content="website" />`);
  }
  if (!/name="twitter:card"/i.test(html)) {
    extras.push(`<meta name="twitter:card" content="summary_large_image" />`);
  }
  if (jsonLd) {
    extras.push(
      `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
    );
  }
  if (extras.length) {
    html = html.replace(/<\/head>/i, `${extras.join('\n')}\n</head>`);
  }
  return html;
}

async function writeRoute(shell, route) {
  const dir = join(distDir, route.path.replace(/^\//, ''));
  await mkdir(dir, { recursive: true });
  const canonical = `${siteOrigin}${route.path}`;
  const html = injectHead(shell, {
    title: route.title,
    description: route.description,
    canonical,
    image: route.image || DEFAULT_IMAGE,
    jsonLd: route.jsonLd,
  });
  await writeFile(join(dir, 'index.html'), html, 'utf8');
}

async function fetchJson(path) {
  const res = await fetch(`${apiOrigin}/${path}`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`);
  return res.json();
}

const shell = await readFile(join(distDir, 'index.html'), 'utf8');
let written = 0;

for (const route of STATIC) {
  await writeRoute(shell, route);
  written += 1;
}

try {
  const news = await fetchJson('v1/articles?limit=100');
  for (const article of Array.isArray(news) ? news : []) {
    if (!article?.slug || article.published === false) continue;
    const path =
      article.category === 'help'
        ? `/help/article/${article.slug}`
        : `/news/${article.slug}`;
    await writeRoute(shell, {
      path,
      title: `${article.title} | Rent Your Ride`,
      description: article.summary || article.title,
      image: article.coverImageUrl || DEFAULT_IMAGE,
    });
    written += 1;
  }
  console.log(`marketing-meta: wrote dynamic article shells`);
} catch (err) {
  console.warn(`marketing-meta: skipping articles (${err.message})`);
}

console.log(`marketing-meta: wrote ${written} routes → ${distDir}`);
