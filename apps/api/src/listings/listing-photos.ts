/**
 * Host photos are one ordered list. A PATCH replaces the list.
 * Guests see the cover first, then the guided slots, then extras.
 */

export const GUIDED_PHOTO_SLOTS = [
  'front',
  'back',
  'driver_side',
  'passenger_side',
  'front_interior',
  'back_interior',
] as const;

export type ListingPhoto = {
  uri: string;
  slot: string | null;
  order: number;
  cover: boolean;
};

export function isLocalMediaUri(uri: unknown): boolean {
  return typeof uri === 'string' && /^(file|content|ph|assets-library):/i.test(uri);
}

function asStill(item: unknown): ListingPhoto | null {
  if (typeof item === 'string') {
    const uri = item.trim();
    if (!uri) return null;
    return { uri, slot: null, order: 0, cover: false };
  }
  if (!item || typeof item !== 'object') return null;
  const row = item as { uri?: string; url?: string; type?: string; slot?: string; order?: number; cover?: boolean };
  if (row.type === 'video') return null;
  const uri = typeof row.uri === 'string' ? row.uri : typeof row.url === 'string' ? row.url : '';
  if (!uri || isLocalMediaUri(uri)) return null;
  const slot = typeof row.slot === 'string' ? row.slot : null;
  return {
    uri,
    slot,
    order: Number.isFinite(row.order) ? Number(row.order) : 0,
    cover: row.cover === true,
  };
}

/** One still per guided slot, extras in their own order, exactly one cover. */
export function replaceListingPhotos(input: unknown): ListingPhoto[] {
  const raw = (Array.isArray(input) ? input : []).map(asStill).filter((photo): photo is ListingPhoto => !!photo);
  const marked = raw.find((photo) => photo.cover);
  const guided: Array<ListingPhoto | undefined> = [];
  const extras: ListingPhoto[] = [];
  for (const photo of raw) {
    const slotIndex = GUIDED_PHOTO_SLOTS.indexOf(photo.slot as (typeof GUIDED_PHOTO_SLOTS)[number]);
    if (slotIndex >= 0) {
      guided[slotIndex] = { ...photo, slot: GUIDED_PHOTO_SLOTS[slotIndex], order: slotIndex };
    } else {
      extras.push({ ...photo, slot: null });
    }
  }
  extras.sort((a, b) => a.order - b.order);
  const all = [
    ...guided.filter((photo): photo is ListingPhoto => !!photo),
    ...extras.map((photo, index) => ({ ...photo, order: index })),
  ];
  if (!all.length) return [];
  const coverIndex = marked
    ? all.findIndex((photo) => photo.uri === marked.uri && photo.slot === (GUIDED_PHOTO_SLOTS.includes(marked.slot as (typeof GUIDED_PHOTO_SLOTS)[number]) ? marked.slot : null))
    : 0;
  const chosen = coverIndex >= 0 ? coverIndex : 0;
  return all.map((photo, index) => ({ ...photo, cover: index === chosen }));
}

/** Cover, then guided slots, then extras. */
export function orderPhotosForGuests(input: unknown): ListingPhoto[] {
  const photos = replaceListingPhotos(input);
  const cover = photos.find((photo) => photo.cover);
  const guided = GUIDED_PHOTO_SLOTS
    .map((slot) => photos.find((photo) => photo.slot === slot))
    .filter((photo): photo is ListingPhoto => !!photo && photo !== cover);
  const extras = photos.filter((photo) => !photo.slot && photo !== cover);
  return [cover, ...guided, ...extras].filter((photo): photo is ListingPhoto => !!photo);
}
