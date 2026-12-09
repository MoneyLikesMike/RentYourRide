/** Mirror of website help topics — articles store `help-topic:<id>` in summary. */
export const HELP_TOPICS = [
  {
    id: 'booking',
    title: 'Booking and paying',
  },
  {
    id: 'trips',
    title: 'Trips and check-in',
  },
  {
    id: 'hosting',
    title: 'Hosting',
  },
  {
    id: 'payouts',
    title: 'Payouts',
  },
  {
    id: 'account',
    title: 'Account and licence',
  },
  {
    id: 'damage',
    title: 'Damage and charges',
  },
] as const;

export type HelpTopicId = (typeof HELP_TOPICS)[number]['id'];

export function parseHelpSummary(summary: string | null | undefined): {
  topicId: HelpTopicId | '';
  popular: boolean;
  blurb: string;
} {
  const raw = String(summary || '').trim();
  const match = /^help-topic:([a-z]+)(?:\s*·\s*popular)?(?:\n([\s\S]*))?$/i.exec(raw);
  if (!match) {
    return { topicId: '', popular: false, blurb: raw };
  }
  const id = match[1]!.toLowerCase() as HelpTopicId;
  const known = HELP_TOPICS.some((t) => t.id === id);
  const popular = /\bpopular\b/i.test(raw.split('\n')[0] || '');
  return {
    topicId: known ? id : '',
    popular,
    blurb: (match[2] || '').trim(),
  };
}

/** Format the website reads: `help-topic:<id>[ · popular][\nblurb]`. */
export function composeHelpSummary(input: {
  topicId: string;
  popular: boolean;
  blurb: string;
}): string {
  const topic = String(input.topicId || '').trim().toLowerCase();
  const blurb = String(input.blurb || '').trim();
  if (!topic) return blurb;
  const head = `help-topic:${topic}${input.popular ? ' · popular' : ''}`;
  return blurb ? `${head}\n${blurb}` : head;
}

export function articlePublicPath(category: string, slug: string): string {
  const s = slug || '…';
  if (String(category || '').toLowerCase() === 'help') {
    return `rentyourride.ca/help/article/${s}`;
  }
  return `rentyourride.ca/news/${s}`;
}
