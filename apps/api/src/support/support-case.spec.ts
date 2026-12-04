import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { supportCaseKind } from './support.service';

describe('support case kind', () => {
  it('marks a no-show dispute only when the trip is a no-show', () => {
    assert.equal(supportCaseKind(undefined, 'completed'), null);
    assert.equal(supportCaseKind('no_show_dispute', 'no_show'), 'no_show_dispute');
    assert.throws(() => supportCaseKind('no_show_dispute', 'completed'), /not a no-show/);
  });
});
