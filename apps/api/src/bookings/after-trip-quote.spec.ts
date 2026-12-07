import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  exampleFacts,
  previewCharges,
  quoteCharges,
  quoteSelection,
  type ChargeFacts,
  type ChargeSelection,
} from './after-trip-charges';

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const DEFAULTS: ChargeSelection[] = [{ type: 'extra_km' }, { type: 'fuel' }, { type: 'late' }];

describe('after-trip preview (additive)', () => {
  it('keeps the default rows and totals, and appends the rows the host can turn on', () => {
    const before = quoteCharges(exampleFacts());
    const preview = previewCharges(exampleFacts());
    assert.deepEqual(preview.items.slice(0, before.items.length), before.items);
    assert.equal(preview.hostCents, before.hostCents);
    assert.equal(preview.guestCents, before.guestCents);
    assert.equal(preview.processingCents, before.processingCents);
    assert.equal(preview.tripFeeCents, before.tripFeeCents);
    assert.deepEqual(
      preview.items.map((item) => [item.type, item.defaultOn]),
      [
        ['extra_km', true],
        ['fuel', true],
        ['late', true],
        ['cleaning', false],
        ['smoking', false],
        ['improper_return', false],
      ],
    );
  });

  it('leaves out cleaning when prepaid cleaning was bought', () => {
    const facts = exampleFacts();
    facts.prepaidCleanBought = true;
    assert.equal(previewCharges(facts).items.some((item) => item.type === 'cleaning'), false);
  });
});

describe('after-trip quote for the host selection', () => {
  it('12b example: host gets $123.00, guest pays $157.05', () => {
    const quote = quoteSelection(exampleFacts(), DEFAULTS);
    assert.equal(quote.hostCents, 12300);
    assert.equal(quote.guestCents, 15705);
    assert.equal(quote.processingCents, 1375);
    assert.equal(quote.tripFeeCents, 580);
    assert.deepEqual(quote.missing, []);
  });

  it('adds cleaning without a photo and reports the photo as missing', () => {
    const quote = quoteSelection(exampleFacts(), [...DEFAULTS, { type: 'cleaning' }]);
    assert.equal(quote.hostCents, 12300 + 16000);
    assert.deepEqual(quote.missing, [{ type: 'cleaning', need: 'photo' }]);
  });

  it('unlimited km: extra kilometres cannot be quoted', () => {
    const facts = exampleFacts();
    facts.includedKm = null;
    const quote = quoteSelection(facts, [{ type: 'extra_km' }]);
    assert.equal(quote.items.length, 0);
    assert.equal(quote.guestCents, 0);
  });

  it('prepaid fuel: fuel cannot be quoted', () => {
    const facts = exampleFacts();
    facts.prepaidFuelBought = true;
    const quote = quoteSelection(facts, [{ type: 'fuel' }]);
    assert.equal(quote.items.length, 0);
  });

  it('fuel by receipt counts $0 until a valid amount is typed', () => {
    const facts = exampleFacts();
    facts.prepaidFuelPriceCents = null;
    const empty = quoteSelection(facts, [{ type: 'fuel' }]);
    assert.equal(empty.hostCents, 0);
    assert.deepEqual(empty.missing, [
      { type: 'fuel', need: 'amount' },
      { type: 'fuel', need: 'photo' },
    ]);
    const typed = quoteSelection(facts, [{ type: 'fuel', amountCents: 4500, photoUris: ['r.jpg'] }]);
    assert.equal(typed.hostCents, 5500);
    assert.deepEqual(typed.missing, []);
  });

  it('late 29 min free, 31 min half a day, 2 h a day, 26 h two days', () => {
    const due = Date.parse('2026-12-06T16:00:00Z');
    const facts = (late: number): ChargeFacts => ({
      ...exampleFacts(),
      returnDueMs: due,
      guestEndedAt: due + late,
      pickupKm: 0,
      returnKm: 0,
      returnFuel: 'F',
    });
    assert.equal(quoteSelection(facts(29 * MINUTE), [{ type: 'late' }]).items.length, 0);
    const half = quoteSelection(facts(31 * MINUTE), [{ type: 'late' }]);
    assert.equal(half.items[0].guestCents, 2900 + 2000);
    assert.equal(half.tripFeeCents, 290);
    const day = quoteSelection(facts(2 * HOUR), [{ type: 'late' }]);
    assert.equal(day.items[0].guestCents, 5800 + 2000);
    assert.equal(day.items[0].hostCents, 4350 + 2000);
    const two = quoteSelection(facts(26 * HOUR), [{ type: 'late' }]);
    assert.equal(two.items[0].guestCents, 11600 + 2000);
  });

  it('processing fee is at least $1.00', () => {
    const facts = exampleFacts();
    facts.returnKm = Number(facts.pickupKm) + 401;
    const quote = quoteSelection(facts, [{ type: 'extra_km' }]);
    assert.equal(quote.items[0].guestCents, 25);
    assert.equal(quote.processingCents, 100);
    assert.equal(quote.guestCents, 125);
  });

  it('improper return needs a note', () => {
    const quote = quoteSelection(exampleFacts(), [{ type: 'improper_return' }]);
    assert.equal(quote.hostCents, 5000);
    assert.deepEqual(quote.missing, [{ type: 'improper_return', need: 'note' }]);
  });
});
