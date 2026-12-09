import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BEDEV_FOUR_TRANSFERS,
  assertTransfersAccountedFor,
  classifyTransferPart,
  matchTransfersToTargets,
  type PayoutMatchTarget,
} from './admin-transfer-match';

describe('admin-transfer-match', () => {
  it('classifies part from metadata and description', () => {
    assert.deepEqual(
      classifyTransferPart({ kind: 'final', part: '1' }),
      { partKind: 'trip', partNumber: 1 },
    );
    assert.deepEqual(
      classifyTransferPart({
        description: 'After-trip charges · booking 635ea96d-9b98-4577-a1f0-2f1d4a5bbd50',
      }),
      { partKind: 'charges', partNumber: null },
    );
    assert.deepEqual(
      classifyTransferPart({ extensionId: 'ext-1' }),
      { partKind: 'extension', partNumber: null },
    );
    assert.deepEqual(
      classifyTransferPart({
        description: 'RentYourRide host payout · booking 78a754b4-8442-4169-aa42-52f93eaf92a4',
      }),
      { partKind: 'trip', partNumber: 1 },
    );
  });

  it('matches the four bedev feed transfers by metadata, not amount', () => {
    // Same amounts as the four transfers — must not steal matches by cents.
    const heldSameAmounts: PayoutMatchTarget[] = [
      {
        key: '7ba2:trip:1',
        bookingId: '7ba2aaaa-0000-4000-8000-000000007ba2',
        partKind: 'trip',
        partNumber: 1,
      },
      {
        key: 'fa81:extension',
        bookingId: 'fa81bbbb-0000-4000-8000-00000000fa81',
        extensionId: 'ext-fa81',
        partKind: 'extension',
      },
    ];
    const realTargets: PayoutMatchTarget[] = [
      {
        key: '7e87:trip:1',
        bookingId: '7e87c236-f835-4f10-8c73-3172d2ef3bf5',
        partKind: 'trip',
        partNumber: 1,
      },
      {
        key: '78a7:trip:1',
        bookingId: '78a754b4-8442-4169-aa42-52f93eaf92a4',
        partKind: 'trip',
        partNumber: 1,
      },
      {
        key: '5523:trip:1',
        bookingId: '552373e1-c33d-46d7-9e90-c0c4d3336882',
        partKind: 'trip',
        partNumber: 1,
      },
      {
        key: '635e:charges',
        bookingId: '635ea96d-9b98-4577-a1f0-2f1d4a5bbd50',
        partKind: 'charges',
      },
    ];

    const { byTargetKey, unmatched } = matchTransfersToTargets(BEDEV_FOUR_TRANSFERS, [
      ...heldSameAmounts,
      ...realTargets,
    ]);

    assert.equal(byTargetKey.get('7e87:trip:1')?.id, 'tr_3Uj2t4BeaPQAEbXm0qO2Nfj1');
    assert.equal(byTargetKey.get('78a7:trip:1')?.id, 'tr_3Uk833BeaPQAEbXm0BxrWOmf');
    assert.equal(byTargetKey.get('5523:trip:1')?.id, 'tr_3UjSs1BeaPQAEbXm1OMKWTqB');
    assert.equal(byTargetKey.get('635e:charges')?.id, 'tr_3UjQ3pBeaPQAEbXm19Iw1cDR');
    assert.equal(byTargetKey.has('7ba2:trip:1'), false);
    assert.equal(byTargetKey.has('fa81:extension'), false);
    assert.equal(unmatched.length, 0);
  });

  it('does not map an after-trip transfer onto the trip row', () => {
    const transfers = [
      {
        id: 'tr_3Uk3I6BeaPQAEbXm0after',
        amountCents: 19000,
        createdAt: '2026-12-07T21:00:00.000Z',
        bookingId: '72a8cccc-0000-4000-8000-0000000072a8',
        description: 'After-trip charges · booking 72a8cccc-0000-4000-8000-0000000072a8',
      },
    ];
    const targets: PayoutMatchTarget[] = [
      {
        key: '72a8:trip:1',
        bookingId: '72a8cccc-0000-4000-8000-0000000072a8',
        partKind: 'trip',
        partNumber: 1,
      },
      {
        key: '72a8:charges',
        bookingId: '72a8cccc-0000-4000-8000-0000000072a8',
        partKind: 'charges',
      },
    ];
    const { byTargetKey } = matchTransfersToTargets(transfers, targets);
    assert.equal(byTargetKey.has('72a8:trip:1'), false);
    assert.equal(byTargetKey.get('72a8:charges')?.id, 'tr_3Uk3I6BeaPQAEbXm0after');
    assert.equal(byTargetKey.get('72a8:charges')?.amountCents, 19000);
  });

  it('lists unmatched when booking/part target is missing', () => {
    const { unmatched } = matchTransfersToTargets(BEDEV_FOUR_TRANSFERS, [
      {
        key: 'other:trip:1',
        bookingId: '00000000-0000-4000-8000-000000000000',
        partKind: 'trip',
        partNumber: 1,
      },
    ]);
    assert.equal(unmatched.length, 4);
    assert.deepEqual(
      unmatched.map((row) => row.id).sort(),
      BEDEV_FOUR_TRANSFERS.map((row) => row.id).sort(),
    );
  });

  it('keeps a second transfer unmatched when the row already has another transferId', () => {
    const existing = BEDEV_FOUR_TRANSFERS[0]!;
    const orphan = {
      id: 'tr_orphan13050',
      amountCents: 13050,
      createdAt: '2026-12-07T21:00:01.000Z',
      bookingId: existing.bookingId,
      kind: 'final',
      part: '1',
      description: existing.description,
    };
    const { byTargetKey, unmatched } = matchTransfersToTargets([existing, orphan], [
      {
        key: '7e87:trip:1',
        bookingId: existing.bookingId!,
        partKind: 'trip',
        partNumber: 1,
        existingTransferId: existing.id,
      },
    ]);
    assert.equal(byTargetKey.get('7e87:trip:1')?.id, existing.id);
    assert.equal(unmatched.length, 1);
    assert.equal(unmatched[0]!.id, 'tr_orphan13050');
  });

  it('lists a transfer as unmatched when the row already names a different missing id', () => {
    // Row claims tr_stale (not in feed). Live transfer must not vanish from Unmatched.
    const live = {
      id: 'tr_live13050',
      amountCents: 13050,
      createdAt: '2026-12-07T22:00:00.000Z',
      bookingId: '7e87c236-f835-4f10-8c73-3172d2ef3bf5',
      kind: 'final',
      part: '1',
      description:
        'RentYourRide host payout · booking 7e87c236-f835-4f10-8c73-3172d2ef3bf5 · part 1',
    };
    const { byTargetKey, unmatched } = matchTransfersToTargets([live], [
      {
        key: '7e87:trip:1',
        bookingId: live.bookingId!,
        partKind: 'trip',
        partNumber: 1,
        existingTransferId: 'tr_stale_missing',
      },
    ]);
    assert.equal(byTargetKey.has('7e87:trip:1'), false);
    assert.equal(unmatched.length, 1);
    assert.equal(unmatched[0]!.id, 'tr_live13050');
  });

  it('lists transfers with no booking metadata as unmatched', () => {
    const bare = {
      id: 'tr_nobooking',
      amountCents: 13050,
      createdAt: '2026-12-07T22:00:00.000Z',
      bookingId: null,
      description: null,
    };
    const { unmatched } = matchTransfersToTargets([bare], [
      {
        key: 'other:trip:1',
        bookingId: '00000000-0000-4000-8000-000000000000',
        partKind: 'trip',
        partNumber: 1,
      },
    ]);
    assert.equal(unmatched.length, 1);
    assert.equal(unmatched[0]!.id, 'tr_nobooking');
  });

  it('accounts for every stripe_events transfer on a row or in Unmatched', () => {
    const eventIds = BEDEV_FOUR_TRANSFERS.map((t) => t.id);
    const { byTargetKey, unmatched } = matchTransfersToTargets(BEDEV_FOUR_TRANSFERS, [
      {
        key: '7e87:trip:1',
        bookingId: '7e87c236-f835-4f10-8c73-3172d2ef3bf5',
        partKind: 'trip',
        partNumber: 1,
      },
      {
        key: '78a7:trip:1',
        bookingId: '78a754b4-8442-4169-aa42-52f93eaf92a4',
        partKind: 'trip',
        partNumber: 1,
      },
      {
        key: '5523:trip:1',
        bookingId: '552373e1-c33d-46d7-9e90-c0c4d3336882',
        partKind: 'trip',
        partNumber: 1,
      },
      {
        key: '635e:charges',
        bookingId: '635ea96d-9b98-4577-a1f0-2f1d4a5bbd50',
        partKind: 'charges',
      },
    ]);
    const { missing } = assertTransfersAccountedFor(
      eventIds,
      [...byTargetKey.values()].map((h) => h.id),
      unmatched.map((h) => h.id),
    );
    assert.deepEqual(missing, []);
  });
});
