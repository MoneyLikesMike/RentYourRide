import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { diditSimulationAllowed } from './didit-simulation';

describe('diditSimulationAllowed', () => {
  it('allows only the bedev host', () => {
    assert.equal(diditSimulationAllowed('https://bedev.rentyourride.ca'), true);
    assert.equal(diditSimulationAllowed('https://bedev.rentyourride.ca/'), true);
    assert.equal(diditSimulationAllowed('https://backend.rentyourride.ca'), false);
    assert.equal(diditSimulationAllowed(''), false);
    assert.equal(diditSimulationAllowed(undefined), false);
    assert.equal(diditSimulationAllowed('https://bedev.rentyourride.ca.evil.example'), false);
  });
});
