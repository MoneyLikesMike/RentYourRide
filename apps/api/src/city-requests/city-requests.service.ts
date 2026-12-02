import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CityRequestEntity } from '../entities/city-request.entity';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function cityRequestKeys(city: string, email: string) {
  return {
    cityKey: city.trim().toLowerCase().replace(/\s+/g, ' '),
    emailKey: email.trim().toLowerCase(),
  };
}

export function isCityRequestEmail(email: string) {
  return EMAIL_RE.test(email.trim());
}

type CityRequestRepo = {
  findOne(opts: { where: { emailKey: string; cityKey: string } }): Promise<CityRequestEntity | null>;
  create(row: Partial<CityRequestEntity>): CityRequestEntity;
  save(row: CityRequestEntity): Promise<CityRequestEntity>;
  find?(opts: { order: { createdAt: 'DESC' }; take: number }): Promise<CityRequestEntity[]>;
};

function isUniqueViolation(err: unknown) {
  const row = err as { code?: string; driverError?: { code?: string } };
  return row?.code === '23505' || row?.driverError?.code === '23505';
}

/**
 * Saves a city request. A second request for the same email and city
 * returns success and keeps the original date.
 */
export async function recordCityRequest(
  repo: CityRequestRepo,
  input: { city: string; province?: string | null; email: string; userId?: string | null },
): Promise<{ ok: true }> {
  const city = input.city.trim();
  const email = input.email.trim();
  if (!city) throw new BadRequestException('City is required');
  if (!isCityRequestEmail(email)) throw new BadRequestException('Enter a valid email');
  const { cityKey, emailKey } = cityRequestKeys(city, email);
  const existing = await repo.findOne({ where: { emailKey, cityKey } });
  if (existing) return { ok: true };
  const row = repo.create({
    city,
    cityKey,
    province: (input.province || '').trim().slice(0, 80),
    email,
    emailKey,
    userId: input.userId || null,
  });
  try {
    await repo.save(row);
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: true };
    throw err;
  }
  return { ok: true };
}

@Injectable()
export class CityRequestsService {
  constructor(
    @InjectRepository(CityRequestEntity)
    private readonly requests: Repository<CityRequestEntity>,
  ) {}

  create(input: { city: string; province?: string | null; email: string; userId?: string | null }) {
    return recordCityRequest(this.requests, input);
  }

  async list() {
    const rows = await this.requests.find({
      order: { createdAt: 'DESC' },
      take: 500,
    });
    const byCity = new Map<string, { city: string; province: string; count: number }>();
    for (const row of rows) {
      const key = row.cityKey;
      const current = byCity.get(key);
      if (current) current.count += 1;
      else byCity.set(key, { city: row.city, province: row.province, count: 1 });
    }
    return {
      cities: [...byCity.values()].sort((a, b) => b.count - a.count),
      requests: rows.map((row) => ({
        id: row.id,
        city: row.city,
        province: row.province,
        email: row.email,
        userId: row.userId,
        createdAt: row.createdAt,
      })),
    };
  }
}
