import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AFTER_TRIP_CHARGES_ARTICLE_BODY,
  parseArticleBlocks,
  parseInlineParts,
} from './articleMarkdown';

describe('articleMarkdown', () => {
  it('starts a bullet list right after a paragraph line (help-after-trip-charges)', () => {
    const blocks = parseArticleBlocks(AFTER_TRIP_CHARGES_ARTICLE_BODY);
    assert.equal(blocks[0]?.kind, 'paragraph');
    assert.match(
      (blocks[0] as { text: string }).text,
      /with photos:$|with photos:$/i,
    );
    assert.ok(
      (blocks[0] as { text: string }).text.includes('with photos:'),
    );
    assert.ok(
      !(blocks[0] as { text: string }).text.includes('- **Cleaning'),
      'bullets must not run into the paragraph',
    );

    assert.equal(blocks[1]?.kind, 'list');
    const list = blocks[1] as { ordered: boolean; items: string[] };
    assert.equal(list.ordered, false);
    assert.equal(list.items.length, 4);
    assert.equal(list.items[0], '**Cleaning:** $150 + $10');
    assert.equal(list.items[1], '**Smoking or pets:** $150 + $10');
    assert.match(list.items[3]!, /\*What if I return the car late\?\*/);

    assert.equal(blocks[2]?.kind, 'paragraph');
    assert.match((blocks[2] as { text: string }).text, /You'll see each charge/);
  });

  it('renders *italic* and **bold** inline', () => {
    const parts = parseInlineParts(
      'Late return: as in *What if I return the car late?* — **Cleaning:** $150',
    );
    assert.deepEqual(
      parts.filter((p) => p.type !== 'text'),
      [
        { type: 'italic', text: 'What if I return the car late?' },
        { type: 'bold', text: 'Cleaning:' },
      ],
    );
    const joined = parts.map((p) => (p.type === 'text' ? p.text : `[${p.type}]`)).join('');
    assert.ok(!joined.includes('*What'));
    assert.ok(!joined.includes('**Cleaning'));
  });

  it('still supports blank-line separated lists and numbered lists', () => {
    const blocks = parseArticleBlocks(
      'Intro.\n\n- one\n- two\n\n1. first\n2. second',
    );
    assert.equal(blocks.length, 3);
    assert.equal(blocks[0]?.kind, 'paragraph');
    assert.equal(blocks[1]?.kind, 'list');
    assert.equal((blocks[1] as { ordered: boolean }).ordered, false);
    assert.equal(blocks[2]?.kind, 'list');
    assert.equal((blocks[2] as { ordered: boolean }).ordered, true);
  });
});
