/** Duration phrase for "usually replies within [time]". Empty until the API sends one. */
export function hostReplyPhrase(listing) {
  const raw = listing?.hostReplyTime || listing?.typicalReplyTime || listing?.replyTime;
  const text = raw != null ? String(raw).trim() : '';
  if (!text) return '';
  return text.replace(/^within\s+/i, '');
}
