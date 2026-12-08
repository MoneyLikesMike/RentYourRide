import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Guards the TypeORM orderBy bug that 500'd GET /v1/messaging/search:
 * raw DB column names in orderBy break getMany ("reading 'databaseName'").
 */
describe('messaging search query builder', () => {
  it('orders by entity property m.createdAt, not raw m.created_at', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, 'messaging.service.ts'), 'utf8');
    const start = src.indexOf('async searchMessages');
    const end = src.indexOf('private mergeHostSettings', start);
    assert.ok(start >= 0 && end > start, 'searchMessages body not found');
    const body = src.slice(start, end);
    assert.match(body, /\.orderBy\(\s*['"]m\.createdAt['"]/);
    assert.equal(/\borderBy\(\s*['"]m\.created_at['"]/.test(body), false);
    assert.match(body, /\.innerJoin\(\s*['"]m\.conversation['"]/);
  });
});
