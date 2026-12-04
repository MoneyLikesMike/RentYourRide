import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  inboxTripLine,
  shortInboxDate,
  shortInboxTripRange,
  shortVehicleName,
} from './inbox-copy';

describe('inbox copy', () => {
  it('formats short dates as Dec 3', () => {
    const ms = Date.UTC(2026, 11, 3, 18); // Dec 3 afternoon UTC → still Dec 3 in Winnipeg
    assert.match(shortInboxDate(ms), /Dec 3/);
  });

  it('formats same-month ranges as Dec 3 – 5', () => {
    const start = Date.UTC(2026, 11, 3, 18);
    const end = Date.UTC(2026, 11, 5, 18);
    assert.match(shortInboxTripRange(start, end), /Dec 3 – 5/);
  });

  it('shortens vehicle to model', () => {
    assert.equal(shortVehicleName('2019 Ford Escape'), 'Escape');
  });

  it('builds one-line bodies', () => {
    assert.equal(
      inboxTripLine('Walk cancelled', '2019 Ford Escape', 'Dec 3 – 5'),
      'Walk cancelled · Escape · Dec 3 – 5',
    );
  });
});
