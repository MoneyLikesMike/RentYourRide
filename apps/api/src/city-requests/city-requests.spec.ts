import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { CityRequestEntity } from '../entities/city-request.entity';
import { cityRequestKeys, isCityRequestEmail, recordCityRequest } from './city-requests.service';

function memoryRepo() {
  const rows: CityRequestEntity[] = [];
  return {
    rows,
    async findOne({ where }: { where: { emailKey: string; cityKey: string } }) {
      return rows.find((row) => row.emailKey === where.emailKey && row.cityKey === where.cityKey) || null;
    },
    create(row: Partial<CityRequestEntity>) {
      return row as CityRequestEntity;
    },
    async save(row: CityRequestEntity) {
      const clash = rows.find((item) => item.emailKey === row.emailKey && item.cityKey === row.cityKey);
      if (clash) {
        const err = new Error('duplicate') as Error & { code: string };
        err.code = '23505';
        throw err;
      }
      rows.push({
        ...row,
        id: `id-${rows.length + 1}`,
        createdAt: new Date('2026-11-27T12:00:00.000Z'),
      });
      return rows[rows.length - 1];
    },
  };
}

describe('city request keys', () => {
  it('matches the same email and city ignoring case and extra spaces', () => {
    assert.deepEqual(cityRequestKeys('  Winnipeg ', 'Mike@Example.com'), {
      cityKey: 'winnipeg',
      emailKey: 'mike@example.com',
    });
    assert.equal(isCityRequestEmail('not-an-email'), false);
    assert.equal(isCityRequestEmail('a@b.co'), true);
  });
});

describe('recordCityRequest', () => {
  it('stores the first request and treats a repeat as success', async () => {
    const repo = memoryRepo();
    const first = await recordCityRequest(repo, {
      city: 'Brandon',
      province: 'MB',
      email: 'guest@example.com',
    });
    const again = await recordCityRequest(repo, {
      city: ' brandon ',
      province: 'Manitoba',
      email: 'Guest@example.com',
      userId: 'user-1',
    });
    assert.deepEqual(first, { ok: true });
    assert.deepEqual(again, { ok: true });
    assert.equal(repo.rows.length, 1);
    assert.equal(repo.rows[0].city, 'Brandon');
    assert.equal(repo.rows[0].email, 'guest@example.com');
    assert.equal(repo.rows[0].province, 'MB');
    assert.equal(repo.rows[0].userId, null);
  });

  it('returns success when the database unique index wins a race', async () => {
    const repo = memoryRepo();
    await recordCityRequest(repo, { city: 'Brandon', email: 'guest@example.com' });
    repo.findOne = async () => null;
    const saved = await recordCityRequest(repo, {
      city: 'Brandon',
      email: 'guest@example.com',
    });
    assert.deepEqual(saved, { ok: true });
    assert.equal(repo.rows.length, 1);
  });

  it('rejects a missing city or a bad email', async () => {
    const repo = memoryRepo();
    await assert.rejects(
      () => recordCityRequest(repo, { city: '  ', email: 'a@b.co' }),
      (err: unknown) => err instanceof BadRequestException,
    );
    await assert.rejects(
      () => recordCityRequest(repo, { city: 'Brandon', email: 'nope' }),
      (err: unknown) => err instanceof BadRequestException,
    );
    assert.equal(repo.rows.length, 0);
  });
});
