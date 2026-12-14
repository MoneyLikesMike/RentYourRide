import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hostGuestStats } from './host-guest-stats';

const row = (id: string, status: string, rating?: number) => ({ id, status, lifecycle: rating ? { hostReview: { rating } } : {} });

describe('hostGuestStats', () => {
  it('counts finished trips and averages the host ratings, leaving this booking out', () => {
    const rows = [row('a', 'completed', 5), row('b', 'completed', 4), row('c', 'completed'), row('this', 'active', 1), row('d', 'declined')];
    assert.deepEqual(hostGuestStats('this', rows), { rating: '4.5', trips: 3 });
  });
  it('a first-time guest has neither', () => {
    assert.deepEqual(hostGuestStats('this', [row('this', 'active')]), { rating: null, trips: null });
    assert.deepEqual(hostGuestStats('this', []), { rating: null, trips: null });
  });
});
