import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapLifecyclePhotos, resolveImageUrl } from './admin.mapper';

describe('mapLifecyclePhotos', () => {
  it('resolves urls and keeps null createdAt when missing', () => {
    const rows = mapLifecyclePhotos(['/uploads/a.jpg', { uri: '/uploads/b.jpg' }]);
    assert.equal(rows.length, 2);
    assert.match(rows[0]!.photo, /\/uploads\/a\.jpg$/);
    assert.equal(rows[0]!.createdAt, null);
    assert.match(rows[1]!.photo, /\/uploads\/b\.jpg$/);
    assert.equal(rows[1]!.createdAt, null);
  });

  it('never fabricates createdAt and parses real timestamps', () => {
    const iso = '2026-12-07T18:00:00.000Z';
    const rows = mapLifecyclePhotos([
      { photo: '/x.jpg', createdAt: iso },
      { url: '/y.jpg', at: 1_765_132_800_000 },
      { photo: '/z.jpg' },
    ]);
    assert.equal(rows.length, 3);
    assert.equal(rows[0]!.createdAt?.toISOString(), iso);
    assert.equal(rows[1]!.createdAt?.getTime(), 1_765_132_800_000);
    assert.equal(rows[2]!.createdAt, null);
  });

  it('resolveImageUrl leaves absolute urls unchanged', () => {
    assert.equal(resolveImageUrl('https://cdn.example/x.png'), 'https://cdn.example/x.png');
    assert.match(resolveImageUrl('/rel.png'), /rel\.png$/);
  });

  it('drops QA seed entries with no URL so broken images never render', () => {
    const rows = mapLifecyclePhotos([
      { id: 'qa-check-in' },
      { id: 'qa-return', photo: '' },
      { photo: '/uploads/real.jpg', createdAt: '2026-12-01T12:00:00.000Z' },
    ]);
    assert.equal(rows.length, 1);
    assert.match(rows[0]!.photo, /\/uploads\/real\.jpg$/);
  });
});