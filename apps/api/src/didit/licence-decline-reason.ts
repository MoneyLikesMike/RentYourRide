type DiditWarningLike = {
  short_description?: string;
  long_description?: string;
  description?: string;
  message?: string;
  feature?: string;
  risk?: string;
};

export type LicenceDecisionLike = {
  warnings?: DiditWarningLike[];
  reasons?: string[];
  decline_reasons?: string[];
  id_verifications?: Array<{ warnings?: DiditWarningLike[] }>;
};

/** Drop tokens that look like document or ID numbers. */
export function scrubIdentityText(raw?: string | null): string {
  if (!raw) return '';
  const text = raw
    .replace(/\b(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{4,}\b/g, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,])/g, '$1')
    .trim()
    .replace(/^[,.\s]+|[,.\s]+$/g, '');
  if (text.length < 3) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function humanizeCode(code?: string): string {
  const raw = (code || '').trim();
  if (!raw || /\d/.test(raw)) return '';
  const words = raw.replace(/[_./-]+/g, ' ').toLowerCase();
  if (words.length < 3) return '';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function warningText(warning: DiditWarningLike): string {
  const short = scrubIdentityText(
    warning.short_description || warning.description || warning.message,
  );
  if (short) return short;
  const long = scrubIdentityText(warning.long_description);
  if (long) return long.length > 160 ? `${long.slice(0, 157).trim()}…` : long;
  return humanizeCode(warning.risk || warning.feature);
}

/** Plain words for a declined licence. Never includes a document number. */
export function plainLicenceDeclineReason(decision?: LicenceDecisionLike | null): string | null {
  if (!decision) return null;
  const phrases: string[] = [];
  const add = (raw?: string | null) => {
    const text = scrubIdentityText(raw);
    if (!text) return;
    if (phrases.some((row) => row.toLowerCase() === text.toLowerCase())) return;
    phrases.push(text);
  };
  for (const warning of decision.warnings ?? []) add(warningText(warning));
  for (const entry of decision.id_verifications ?? []) {
    for (const warning of entry.warnings ?? []) add(warningText(warning));
  }
  for (const reason of [...(decision.reasons ?? []), ...(decision.decline_reasons ?? [])]) {
    add(reason);
  }
  if (!phrases.length) return null;
  return phrases.slice(0, 3).join('. ').slice(0, 512);
}
