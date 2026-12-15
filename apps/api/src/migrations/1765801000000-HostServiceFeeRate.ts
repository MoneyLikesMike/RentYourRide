import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Per-host service fee rate (null = platform default 25%).
 * Snapshotted onto booking/extension pricing at create time.
 */
export class HostServiceFeeRate1765801000000 implements MigrationInterface {
  name = 'HostServiceFeeRate1765801000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "host_service_fee_rate" numeric(5,4)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "host_service_fee_rate"`);
  }
}
