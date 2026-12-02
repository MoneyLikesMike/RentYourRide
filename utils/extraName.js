/** Guest-facing extra names, matching Review and request. */
export function extraName(source) {
  const text = typeof source === 'string'
    ? source
    : `${source?.key || ''} ${source?.label || ''} ${source?.name || ''}`;
  const key = text.toLowerCase();
  if (/deliver/.test(key)) return 'Delivery';
  if (/clean/.test(key)) return 'Prepaid cleaning';
  if (/fuel/.test(key)) return 'Prepaid fuel';
  if (/unlimited|\bkms\b|kilomet/.test(key)) return 'Unlimited kilometres';
  if (source && typeof source === 'object') return source.label || source.name || 'Extra';
  return 'Extra';
}
