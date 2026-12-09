import { formatMoney, formatWinnipegDate } from './format';

export type CrispTemplateId = 'licence' | 'stripe' | 'bank' | 'trip';

export function crispTemplateLabel(id: CrispTemplateId): string {
  const map: Record<CrispTemplateId, string> = {
    licence: 'Licence check',
    stripe: 'Stripe setup',
    bank: 'Bank returned',
    trip: 'Trip',
  };
  return map[id];
}

export function licenceCrispText(input?: {
  tripStart?: string | number | Date | null;
}): string {
  let label = '[date]';
  if (input?.tripStart != null) {
    const formatted = formatWinnipegDate(input.tripStart);
    if (formatted !== '—') label = formatted;
  }
  return `Finish your licence check to keep your ${label} trip`;
}

export function stripeCrispText(input?: {
  amountCents?: number | null;
  linkUrl?: string | null;
}): string {
  const amount =
    input?.amountCents != null && Number.isFinite(input.amountCents)
      ? formatMoney(input.amountCents).replace(/^\$/, '')
      : '[x]';
  let text = `Stripe needs one more thing before it can send your $${amount}`;
  const link = input?.linkUrl?.trim();
  if (link) text += `\n\nFinish here: ${link}`;
  return text;
}

export function bankCrispText(): string {
  return 'Your payout was returned by your bank: add a new bank account';
}

export function tripCrispText(input?: { tripNumber?: string | null }): string {
  const num = input?.tripNumber?.trim() || 'RYR-XXXX';
  return `About your trip ${num}`;
}

export function crispMessageForTemplate(
  template: CrispTemplateId,
  data?: {
    tripStart?: string | number | Date | null;
    amountCents?: number | null;
    linkUrl?: string | null;
    tripNumber?: string | null;
  },
): string {
  switch (template) {
    case 'licence':
      return licenceCrispText(data);
    case 'stripe':
      return stripeCrispText(data);
    case 'bank':
      return bankCrispText();
    case 'trip':
      return tripCrispText(data);
    default:
      return '';
  }
}