import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SCENES } from './scenes.generated';
import { extensionCalendarFor, tripCalendarFor, tripGrid, withSceneCalendar } from './sceneCalendar';

const text = (html: string) => Array.from(html.matchAll(/>(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|\d{1,2})<\/text>/g)).map((m) => m[1]);

describe('withSceneCalendar', () => {
  for (const name of ['extensionRequested', 'extensionApproved', 'hostExtensionApproved'] as const) {
    it(`${name} shows the new return date`, () => {
      const out = withSceneCalendar(SCENES[name].html, { month: 'Jan', fromDay: 5, toDay: 6 });
      const shown = text(out);
      assert.ok(shown.includes('JAN'), 'month');
      assert.ok(shown.includes('5') && shown.includes('6'), 'days');
      assert.ok(!shown.includes('NOV'), 'old month gone');
      assert.ok(!/>(29|30|7)<\/text>/.test(out.replace(/\+\d+ day/g, '')), 'placeholder days gone');
    });
  }
  it('leaves scenes alone without a calendar', () => {
    assert.equal(withSceneCalendar(SCENES.tripStarted.html), SCENES.tripStarted.html);
  });
});

const ride = (patch: Record<string, unknown> = {}) => ({ timeZone: 'America/Winnipeg', ...patch });

describe('extensionCalendarFor', () => {
  const dayIn = (ms: number, tz: string) => Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, day: 'numeric' }).format(new Date(ms)));

  it('uses the new return day in the ride zone (midday Feb 12 is Feb 12)', () => {
    const prev = Date.UTC(2027, 1, 11, 18);
    const next = Date.UTC(2027, 1, 12, 18);
    const cal = extensionCalendarFor(ride(), null, prev, next)!;
    assert.deepEqual([cal.month, cal.fromDay, cal.toDay, cal.plusDays], ['Feb', 11, 12, 1]);
    const out = text(withSceneCalendar(SCENES.extensionApproved.html, cal));
    assert.ok(out.includes('FEB') && out.includes('11') && out.includes('12'));
  });

  it("late-night returns follow the ride's zone, not UTC and not a fixed default zone", () => {
    // 05:30 UTC is the evening before in Canada, and the Toronto and Winnipeg days can differ near midnight.
    for (const ms of [Date.UTC(2027, 1, 12, 4, 30), Date.UTC(2027, 1, 12, 5, 30), Date.UTC(2027, 1, 12, 6, 30)]) {
      const toronto = extensionCalendarFor({}, { timeZone: 'America/Toronto' }, undefined, ms)!;
      assert.equal(toronto.toDay, dayIn(ms, 'America/Toronto'));
      const vancouver = extensionCalendarFor({ timeZone: 'America/Vancouver' }, { timeZone: 'America/Toronto' }, undefined, ms)!;
      assert.equal(vancouver.toDay, dayIn(ms, 'America/Vancouver'), 'the saved booking zone wins over the listing');
      const fallback = extensionCalendarFor({}, {}, undefined, ms)!;
      assert.equal(fallback.toDay, dayIn(ms, 'America/Winnipeg'));
    }
  });

  it('counts calendar days in the badge, across a month end', () => {
    const cal = extensionCalendarFor(ride(), null, Date.UTC(2027, 0, 30, 18), Date.UTC(2027, 1, 2, 18))!;
    assert.equal(cal.plusDays, 3);
    const shown = withSceneCalendar(SCENES.extensionApproved.html, cal);
    assert.ok(shown.includes('>+3 days<') && !shown.includes('>+1 day<'));
    assert.ok(withSceneCalendar(SCENES.extensionApproved.html, { plusDays: 1 }).includes('>+1 day<'));
  });
});

describe('trip-confirmed calendar', () => {
  const dates = ride({ start: Date.UTC(2027, 1, 10, 16), end: Date.UTC(2027, 1, 12, 20), startDate: '2027-02-10', endDate: '2027-02-12' });
  const lit = (html: string) => Array.from(html.matchAll(/class="[a-z]+-day"[^>]*\/><text[^>]*>(\d+)<\/text>/g)).map((m) => Number(m[1]));
  const cells = (html: string) => Array.from(html.matchAll(/width="14" height="24"[^>]*\/><text[^>]*>(\d+)<\/text>/g)).map((m) => Number(m[1]));

  it('shows the trip\'s own month and days, not DECEMBER 4-6', () => {
    const cal = tripCalendarFor(dates, null, 'amara lee')!;
    const html = withSceneCalendar(SCENES.requestAccepted.html, cal);
    assert.deepEqual(text(html).filter((t) => /^[A-Z]{3}$/.test(t)), ['FEB']);
    assert.deepEqual(lit(html), [10, 11, 12]);
    // Week of Sun Feb 7 and the week after.
    assert.deepEqual(cells(html), [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  });

  it("uses the guest's real initial, not the sample A", () => {
    const html = withSceneCalendar(SCENES.requestAccepted.html, tripCalendarFor(dates, null, 'Quinn Okoye')!);
    assert.ok(html.includes('>Q</text>'));
    assert.ok(!html.includes('>A</text>'));
    assert.ok(withSceneCalendar(SCENES.requestAccepted.html, tripCalendarFor(dates, null, 'émile')!).includes('>É</text>'));
  });

  it('rolls the grid into the next month and lights only the days in view', () => {
    const grid = tripGrid({ y: 2027, m: 1, d: 28 }, { y: 2027, m: 2, d: 3 });
    assert.equal(grid.month, 'Jan');
    assert.deepEqual(grid.cells.filter((c) => c.on).map((c) => c.day), [28, 29, 30, 31, 1, 2, 3]);
  });

  it('the declined scene gets the same real calendar', () => {
    const html = withSceneCalendar(SCENES.requestDeclined.html, tripCalendarFor(dates, null, 'Amara')!);
    assert.deepEqual(text(html).filter((t) => /^[A-Z]{3}$/.test(t)), ['FEB']);
    assert.deepEqual(lit(html), [10, 11, 12]);
  });
});

describe('a merged outcome (two extension rows)', () => {
  it('runs from where the trip ended to where the folded trip ends, with every day added', () => {
    const prev = Date.UTC(2027, 3, 9, 16);
    const next = Date.UTC(2027, 3, 11, 14);
    const cal = extensionCalendarFor({ timeZone: 'America/Winnipeg' }, null, prev, next, 2)!;
    assert.deepEqual([cal.month, cal.fromDay, cal.toDay, cal.plusDays], ['Apr', 9, 11, 2]);
    const html = withSceneCalendar(SCENES.extensionApproved.html, cal);
    assert.ok(html.includes('>+2 days<'));
  });

  it('the server day count wins over the date gap', () => {
    const cal = extensionCalendarFor({ timeZone: 'America/Winnipeg' }, null, Date.UTC(2027, 3, 9, 16), Date.UTC(2027, 3, 10, 16), 3)!;
    assert.equal(cal.plusDays, 3);
  });
});
