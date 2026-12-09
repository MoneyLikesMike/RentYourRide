/**
 * Match Stripe Connect transfers to admin payout parts by metadata / description.
 * Never match by amount alone (bedev has many $130.50 / $43.50 rows).
 * Amount is required to mark a row Sent: booking/part hit with a different
 * amount (more than $0.01) is an Amount mismatch — never write that transfer back.
 */

export type TransferPartKind =
  | 'trip'
  | 'charges'
  | 'extension'
  | 'late_cancel'
  | 'unknown';

export type StripeTransferLike = {
  id: string;
  amountCents: number;
  createdAt: string;
  bookingId?: string | null;
  extensionId?: string | null;
  kind?: string | null;
  part?: string | null;
  description?: string | null;
  destination?: string | null;
};

export type MatchedTransferHit = StripeTransferLike & {
  partKind: TransferPartKind;
  partNumber: number | null;
};

/** Infer which payout slice a Stripe transfer belongs to. */
export function classifyTransferPart(input: {
  description?: string | null;
  extensionId?: string | null;
  kind?: string | null;
  part?: string | null;
}): { partKind: TransferPartKind; partNumber: number | null } {
  const desc = String(input.description || '');
  const kind = String(input.kind || '').toLowerCase();
  const partRaw = String(input.part || '').toLowerCase();
  const partNumber = /^\d+$/.test(partRaw) ? Number(partRaw) : null;

  if (input.extensionId || /extension/i.test(desc) || kind === 'extension' || partRaw === 'extension') {
    return { partKind: 'extension', partNumber };
  }
  if (
    /after-trip|after trip/i.test(desc) ||
    kind === 'charges' ||
    partRaw === 'charges' ||
    kind === 'after_trip'
  ) {
    return { partKind: 'charges', partNumber };
  }
  if (/late.?cancel|no.?show/i.test(desc) || kind === 'late_cancel' || partRaw === 'late_cancel') {
    return { partKind: 'late_cancel', partNumber };
  }
  if (kind === 'final' || kind === 'weekly' || partNumber != null || /· part \d+/i.test(desc)) {
    return { partKind: 'trip', partNumber: partNumber ?? 1 };
  }
  if (/host payout/i.test(desc) || kind === 'trip' || partRaw === 'trip') {
    return { partKind: 'trip', partNumber: partNumber ?? 1 };
  }
  return { partKind: 'unknown', partNumber };
}

export function transferFromStripeObject(transfer: {
  id: string;
  amount?: number | null;
  created?: number | null;
  description?: string | null;
  destination?: unknown;
  metadata?: Record<string, string> | null;
}): StripeTransferLike {
  const meta = transfer.metadata || {};
  return {
    id: transfer.id,
    amountCents: Number(transfer.amount) || 0,
    createdAt: transfer.created
      ? new Date(transfer.created * 1000).toISOString()
      : new Date(0).toISOString(),
    bookingId: meta.bookingId?.trim() || bookingIdFromDescription(transfer.description),
    extensionId: meta.extensionId?.trim() || null,
    kind: meta.kind?.trim() || null,
    part: meta.part?.trim() || null,
    description: transfer.description || null,
    destination: typeof transfer.destination === 'string' ? transfer.destination : null,
  };
}

const BOOKING_ID_IN_TEXT =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export function bookingIdFromDescription(description?: string | null): string | null {
  const match = String(description || '').match(BOOKING_ID_IN_TEXT);
  return match ? match[0] : null;
}

export function enrichTransfer(transfer: StripeTransferLike): MatchedTransferHit {
  const { partKind, partNumber } = classifyTransferPart(transfer);
  return { ...transfer, partKind, partNumber };
}

/** Within $0.01 (1¢). No expected amount → treat as matching. */
export function amountsMatchCents(
  expectedCents: number | null | undefined,
  actualCents: number,
): boolean {
  if (expectedCents == null || !Number.isFinite(expectedCents) || expectedCents <= 0) {
    return true;
  }
  if (!Number.isFinite(actualCents)) return false;
  return Math.abs(Math.round(expectedCents) - Math.round(actualCents)) <= 1;
}

export type PayoutMatchTarget = {
  key: string;
  bookingId: string;
  extensionId?: string | null;
  partKind: TransferPartKind;
  partNumber?: number | null;
  /** Row amount — required for Sent; mismatch → Amount mismatch. */
  expectedAmountCents?: number | null;
};

export type PayoutMatchTargetWithTransfer = PayoutMatchTarget & {
  /** Transfer already stored on the payout row (claims that transfer first). */
  existingTransferId?: string | null;
};

function transferFitsTarget(hit: MatchedTransferHit, target: PayoutMatchTarget): boolean {
  if (hit.extensionId) {
    return target.extensionId === hit.extensionId && target.partKind === 'extension';
  }
  if (!hit.bookingId || target.bookingId !== hit.bookingId) return false;
  if (target.partKind !== hit.partKind && hit.partKind !== 'unknown') return false;
  if (
    hit.partKind === 'trip' &&
    hit.partNumber != null &&
    target.partNumber != null &&
    hit.partNumber !== target.partNumber
  ) {
    return false;
  }
  if (hit.partKind === 'unknown') {
    return target.partKind === 'trip' || target.partKind === 'late_cancel';
  }
  return target.partKind === hit.partKind;
}

function pickPreferredHit(hits: MatchedTransferHit[]): MatchedTransferHit | undefined {
  if (!hits.length) return undefined;
  return [...hits].sort((a, b) => {
    const kindRank = (h: MatchedTransferHit) =>
      h.partKind === 'unknown' ? 1 : 0;
    const byKind = kindRank(a) - kindRank(b);
    if (byKind !== 0) return byKind;
    return Date.parse(a.createdAt) - Date.parse(b.createdAt);
  })[0];
}

/**
 * Attach each transfer to at most one target. Metadata booking/extension + part
 * win; amount is never used as a sole key, but a booking/part hit only counts as
 * Sent when amounts match within $0.01. Otherwise the row is Amount mismatch.
 *
 * Existing transfer ids on rows claim first. Prefer amount-matching transfers
 * when several fit the same booking/part (e.g. trip payout + GLC adjustment).
 */
export function matchTransfersToTargets(
  transfers: StripeTransferLike[],
  targets: PayoutMatchTargetWithTransfer[],
): {
  byTargetKey: Map<string, MatchedTransferHit>;
  amountMismatches: Map<string, MatchedTransferHit>;
  unmatched: MatchedTransferHit[];
} {
  const byTargetKey = new Map<string, MatchedTransferHit>();
  const amountMismatches = new Map<string, MatchedTransferHit>();
  const unmatched: MatchedTransferHit[] = [];
  const usedTargets = new Set<string>();
  const usedTransferIds = new Set<string>();

  const enriched = transfers.map(enrichTransfer);
  const byTransferId = new Map(enriched.map((hit) => [hit.id, hit]));

  // 1) Rows that already name a transfer claim that slot. Even when the named
  // transfer is missing from the feed, the slot stays closed so a different
  // transfer cannot "match" then disappear (not written back, not unmatched).
  // Wrong amount on an existing id → Amount mismatch (still claims the slot).
  for (const target of targets) {
    const existing = (target.existingTransferId || '').trim();
    if (!existing) continue;
    usedTargets.add(target.key);
    if (usedTransferIds.has(existing)) continue;
    const hit = byTransferId.get(existing);
    if (!hit) continue;
    usedTransferIds.add(existing);
    if (!amountsMatchCents(target.expectedAmountCents, hit.amountCents)) {
      amountMismatches.set(target.key, hit);
    } else {
      byTargetKey.set(target.key, hit);
    }
  }

  const openTargets = () => targets.filter((t) => !usedTargets.has(t.key));
  const availableHits = () => enriched.filter((h) => !usedTransferIds.has(h.id));

  // 2) Prefer booking/part + amount matches → Sent candidates.
  for (const target of openTargets()) {
    if ((target.existingTransferId || '').trim()) continue;
    const candidates = availableHits().filter(
      (hit) =>
        transferFitsTarget(hit, target) &&
        amountsMatchCents(target.expectedAmountCents, hit.amountCents),
    );
    const pick = pickPreferredHit(candidates);
    if (!pick) continue;
    usedTargets.add(target.key);
    usedTransferIds.add(pick.id);
    byTargetKey.set(target.key, pick);
  }

  // 3) Remaining booking/part hits with a different amount → Amount mismatch.
  for (const target of openTargets()) {
    if ((target.existingTransferId || '').trim()) continue;
    const candidates = availableHits().filter((hit) => transferFitsTarget(hit, target));
    const pick = pickPreferredHit(candidates);
    if (!pick) continue;
    usedTargets.add(target.key);
    usedTransferIds.add(pick.id);
    amountMismatches.set(target.key, pick);
  }

  // 4) Leftover transfers stay unmatched.
  for (const hit of enriched) {
    if (usedTransferIds.has(hit.id)) continue;
    unmatched.push(hit);
  }

  return { byTargetKey, amountMismatches, unmatched };
}

/** Every stripe_events transfer id must land on a row or in unmatched. */
export function assertTransfersAccountedFor(
  eventTransferIds: string[],
  matchedTransferIds: string[],
  unmatchedTransferIds: string[],
): { missing: string[] } {
  const accounted = new Set([...matchedTransferIds, ...unmatchedTransferIds]);
  const missing = eventTransferIds.filter((id) => id && !accounted.has(id));
  return { missing };
}

/** Bedev fixtures Claude called out (amounts that collide across many trips). */
export const BEDEV_FOUR_TRANSFERS: StripeTransferLike[] = [
  {
    id: 'tr_3Uj2t4BeaPQAEbXm0qO2Nfj1',
    amountCents: 13050,
    createdAt: '2026-12-07T21:00:01.000Z',
    bookingId: '7e87c236-f835-4f10-8c73-3172d2ef3bf5',
    kind: 'final',
    part: '1',
    description:
      'RentYourRide host payout · booking 7e87c236-f835-4f10-8c73-3172d2ef3bf5 · part 1',
  },
  {
    id: 'tr_3Uk833BeaPQAEbXm0BxrWOmf',
    amountCents: 4350,
    createdAt: '2026-12-07T21:43:12.000Z',
    bookingId: '78a754b4-8442-4169-aa42-52f93eaf92a4',
    description:
      'RentYourRide host payout · booking 78a754b4-8442-4169-aa42-52f93eaf92a4',
  },
  {
    id: 'tr_3UjSs1BeaPQAEbXm1OMKWTqB',
    amountCents: 6350,
    createdAt: '2026-12-06T00:00:02.000Z',
    bookingId: '552373e1-c33d-46d7-9e90-c0c4d3336882',
    description:
      'RentYourRide host payout · booking 552373e1-c33d-46d7-9e90-c0c4d3336882',
  },
  {
    id: 'tr_3UjQ3pBeaPQAEbXm19Iw1cDR',
    amountCents: 5000,
    createdAt: '2026-12-05T21:00:03.000Z',
    bookingId: '635ea96d-9b98-4577-a1f0-2f1d4a5bbd50',
    description:
      'After-trip charges · booking 635ea96d-9b98-4577-a1f0-2f1d4a5bbd50',
  },
];
