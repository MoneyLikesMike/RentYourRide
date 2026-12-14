import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SCENES } from './scenes.generated';
import { withSceneCalendar } from './sceneCalendar';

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
