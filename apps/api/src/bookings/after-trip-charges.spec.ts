import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  exampleFacts,
  lateDayUnits,
  chargeWindowStartMs,
  quoteCharges,
  type ChargeFacts,
} from './after-trip-charges';

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

describe('after-trip charge example', () => {
  it('host gets $123.00 and the guest pays $157.05', () => {
    const quote = quoteCharges(exampleFacts());
    assert.equal(quote.hostCents, 12300);
    assert.equal(quote.guestCents, 15705);
    assert.equal(quote.processingCents, 1375);
    assert.equal(quote.tripFeeCents, 580);
    assert.deepEqual(quote.items.map((item) => item.type), ['extra_km', 'fuel', 'late']);
  });
});

describe('charge rules', () => {
  it('does not charge kilometres when the trip is unlimited', () => {
    const facts = exampleFacts();
    facts.includedKm = null;
    const quote = quoteCharges(facts);
    assert.equal(quote.items.some((item) => item.type === 'extra_km'), false);
  });

  it('does not charge fuel when prepaid fuel was bought', () => {
    const facts = exampleFacts();
    facts.prepaidFuelBought = true;
    const quote = quoteCharges(facts);
    assert.equal(quote.items.some((item) => item.type === 'fuel'), false);
  });

  it('uses a typed receipt amount between $1 and $200', () => {
    const facts = exampleFacts();
    facts.prepaidFuelPriceCents = null;
    facts.pickupFuel = null;
    const quote = quoteCharges(facts, [
      { type: 'fuel', amountCents: 4500, photoUris: ['receipt.jpg'] },
    ]);
    const fuel = quote.items[0];
    assert.equal(fuel.guestCents, 5500);
    assert.equal(fuel.hostCents, 5500);
    assert.throws(() => quoteCharges(facts, [{ type: 'fuel', amountCents: 50, photoUris: ['r.jpg'] }]));
    assert.throws(() => quoteCharges(facts, [{ type: 'fuel', amountCents: 4500 }]));
  });

  it('charges nothing at 29 min, half a day at 31 min, a day at 2 h, two days at 26 h', () => {
    const due = Date.parse('2026-12-06T16:00:00Z');
    const facts = (late: number): ChargeFacts => ({
      ...exampleFacts(),
      returnDueMs: due,
      guestEndedAt: due + late,
      pickupKm: 0,
      returnKm: 0,
      includedKm: 100,
      pickupFuel: 'F',
      returnFuel: 'F',
    });
    assert.deepEqual(lateDayUnits(29 * MINUTE), { days: 0, half: false });
    assert.equal(quoteCharges(facts(29 * MINUTE)).items.some((item) => item.type === 'late'), false);
    const half = quoteCharges(facts(31 * MINUTE)).items.find((item) => item.type === 'late');
    assert.equal(half?.guestCents, 2900 + 2000);
    const twoHours = quoteCharges(facts(2 * HOUR)).items.find((item) => item.type === 'late');
    assert.equal(twoHours?.guestCents, 5800 + 2000);
    const dayAndMore = quoteCharges(facts(26 * HOUR)).items.find((item) => item.type === 'late');
    assert.equal(dayAndMore?.guestCents, 5800 * 2 + 2000);
  });

  it('uses the approved return time and ignores a pending extension', () => {
    const original = Date.parse('2026-12-02T16:00:00Z');
    const approved = original + 3 * 24 * HOUR;
    const ended = original + 2 * HOUR + 12 * MINUTE;
    const pending = quoteCharges({ ...exampleFacts(), returnDueMs: original, guestEndedAt: ended, pickupKm: 0, returnKm: 0, includedKm: 100, returnFuel: 'F' });
    const extended = quoteCharges({ ...exampleFacts(), returnDueMs: approved, guestEndedAt: ended, pickupKm: 0, returnKm: 0, includedKm: 100, returnFuel: 'F' });
    assert.equal(pending.items.some((item) => item.type === 'late'), true);
    assert.equal(extended.items.some((item) => item.type === 'late'), false);
  });

  it('keeps a $1 minimum processing fee', () => {
    const facts = exampleFacts();
    facts.pickupKm = 100;
    facts.returnKm = 101;
    facts.includedKm = 0;
    facts.kmOverageFeeCents = 25;
    facts.returnFuel = 'F';
    facts.guestEndedAt = facts.returnDueMs;
    const quote = quoteCharges(facts, [{ type: 'extra_km' }]);
    assert.equal(quote.items[0].guestCents, 25);
    assert.equal(quote.processingCents, 100);
    assert.equal(quote.guestCents, 125);
  });

  it('opens the window from the host return, then the guest end, then the booked return', () => {
    assert.equal(chargeWindowStartMs({ hostReturnEndedAt: 30, guestEndedAt: 20, bookedReturnMs: 10 }), 30);
    assert.equal(chargeWindowStartMs({ hostReturnEndedAt: 0, guestEndedAt: 20, bookedReturnMs: 10 }), 20);
    assert.equal(chargeWindowStartMs({ guestEndedAt: null, bookedReturnMs: 10 }), 10);
  });

  it('closes the window 24 hours after it opens', () => {
    const facts = exampleFacts();
    facts.now = facts.windowStartMs + 24 * HOUR + 1;
    assert.equal(quoteCharges(facts).windowOpen, false);
  });
});
