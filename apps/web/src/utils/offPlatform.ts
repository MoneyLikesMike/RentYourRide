/** Same pattern as mobile `ChatThreadScreen.js` / API `messaging-rules.ts`. */
export const OFF_PLATFORM_RE =
  /\b(e[-\s]?transfer|interac|cash|paypal|venmo|wire(?:\s+transfer)?)\b/i;

export function isOffPlatformText(text: string): boolean {
  return OFF_PLATFORM_RE.test(String(text || ''));
}
