import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { statementPdf } from './statement-pdf';

describe('statement PDF', () => {
  it('builds a PDF of the month lines', () => {
    const pdf = statementPdf(['November 2026', '5 trips', 'You earned $819.10']);
    const text = pdf.toString('latin1');
    assert.equal(text.startsWith('%PDF-1.4'), true);
    assert.match(text, /November 2026/);
    assert.match(text, /\$819.10/);
  });
});
