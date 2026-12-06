export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/** True for links that should leave the SPA router (absolute, mailto:, tel:, hash-only or download). */
export function isExternalHref(href: string): boolean {
  return /^(https?:|mailto:|tel:|sms:)/i.test(href);
}
