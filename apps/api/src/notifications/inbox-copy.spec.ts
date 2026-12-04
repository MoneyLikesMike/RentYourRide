import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  inboxTripLine,
  shortInboxDate,
  shortInboxTripRange,
  shortVehicleName,
  vehicleDisplayName,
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

  it('shortens year/make/model to model', () => {
    assert.equal(shortVehicleName('2019 Ford Escape'), 'Escape');
  });

  it('shortens a year make model without leaving a bracket fragment', () => {
    assert.equal(shortVehicleName('2019 Ford Focus (late cancel)'), 'Focus');
    assert.equal(shortVehicleName('Focus cancel)'), 'Focus');
  });

  it('keeps listing titles with brackets intact', () => {
    assert.equal(
      shortVehicleName('Section 3 QA Ride (late cancel)'),
      'Section 3 QA Ride',
    );
    assert.equal(
      vehicleDisplayName({ title: 'Section 3 QA Ride (late cancel)' }),
      'Section 3 QA Ride',
    );
    assert.equal(
      inboxTripLine('Cancelled · $153.40 back', 'Section 3 QA Ride (late cancel)', 'Dec 3 – 6'),
      'Cancelled · $153.40 back · Section 3 QA Ride · Dec 3 – 6',
    );
  });

  it('builds one-line bodies', () => {
    assert.equal(
      inboxTripLine('Walk cancelled', '2019 Ford Escape', 'Dec 3 – 5'),
      'Walk cancelled · Escape · Dec 3 – 5',
    );
  });
});
