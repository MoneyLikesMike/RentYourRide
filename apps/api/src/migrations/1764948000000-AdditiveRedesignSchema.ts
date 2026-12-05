import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Additive-only schema for redesign tables/columns needed by main.
 * No DROP, no timestamp rewrites, no index renames.
 */
export class AdditiveRedesignSchema1764948000000 implements MigrationInterface {
  name = 'AdditiveRedesignSchema1764948000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
CREATE TABLE IF NOT EXISTS "booking_charge_attempts" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "booking_id" uuid NOT NULL,
  "charge_key" character varying(160) NOT NULL,
  "status" character varying(24) NOT NULL DEFAULT 'pending',
  "payment_intent_id" character varying(128),
  "stripe_charge_id" character varying(128),
  "amount_cents" integer NOT NULL DEFAULT 0,
  "attempt_count" integer NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  CONSTRAINT "PK_bd9bbeb3486766f40f705e57ec5" PRIMARY KEY ("id")
)`);

    await queryRunner.query(`
CREATE UNIQUE INDEX IF NOT EXISTS "booking_charge_attempts_booking_key_uidx"
  ON "booking_charge_attempts" ("booking_id", "charge_key")`);

    await queryRunner.query(`
DO $$ BEGIN
  ALTER TABLE "booking_charge_attempts"
    ADD CONSTRAINT "FK_a6e81f139b35d0fdf4dd4ee1531"
    FOREIGN KEY ("booking_id") REFERENCES "bookings"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$`);

    await queryRunner.query(`
CREATE TABLE IF NOT EXISTS "city_requests" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "city" character varying(180) NOT NULL,
  "city_key" character varying(180) NOT NULL,
  "province" character varying(80) NOT NULL DEFAULT '',
  "email" character varying(180) NOT NULL,
  "email_key" character varying(180) NOT NULL,
  "user_id" uuid,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "PK_d3e6128c1f49459356c8b7d1cc9" PRIMARY KEY ("id")
)`);

    await queryRunner.query(`
CREATE UNIQUE INDEX IF NOT EXISTS "IDX_c797382aa27fa4b4bdce90462e"
  ON "city_requests" ("email_key", "city_key")`);

    await queryRunner.query(`
CREATE TABLE IF NOT EXISTS "support_cases" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "case_number" character varying(16) NOT NULL,
  "user_id" uuid NOT NULL,
  "topic" character varying(64) NOT NULL,
  "message" text NOT NULL,
  "booking_id" uuid,
  "kind" character varying(32),
  "photo_urls" jsonb,
  "user_email" character varying(255) NOT NULL,
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  CONSTRAINT "PK_c4cc80fe374d1965c37576527b5" PRIMARY KEY ("id")
)`);

    await queryRunner.query(`
CREATE UNIQUE INDEX IF NOT EXISTS "IDX_0d0ad9e22215d8ad76d7acec39"
  ON "support_cases" ("case_number")`);

    await queryRunner.query(`
CREATE INDEX IF NOT EXISTS "IDX_5a99a9d58af4a0e3093e2d1425"
  ON "support_cases" ("user_id")`);

    await queryRunner.query(`
CREATE TABLE IF NOT EXISTS "user_blocks" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "blocker_user_id" uuid NOT NULL,
  "blocked_user_id" uuid NOT NULL,
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  CONSTRAINT "PK_0bae5f5cab7574a84889462187c" PRIMARY KEY ("id")
)`);

    await queryRunner.query(`
CREATE UNIQUE INDEX IF NOT EXISTS "IDX_46f664babb3762215199b0dbf7"
  ON "user_blocks" ("blocker_user_id", "blocked_user_id")`);

    await queryRunner.query(`
DO $$ BEGIN
  ALTER TABLE "user_blocks"
    ADD CONSTRAINT "FK_072adea7adc2adeab130a2e5358"
    FOREIGN KEY ("blocker_user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$`);

    await queryRunner.query(`
DO $$ BEGIN
  ALTER TABLE "user_blocks"
    ADD CONSTRAINT "FK_fdb57b48a77dcae7569297fded7"
    FOREIGN KEY ("blocked_user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$`);

    await queryRunner.query(`
CREATE TABLE IF NOT EXISTS "auto_message_sends" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "booking_id" uuid NOT NULL,
  "kind" character varying(32) NOT NULL,
  "conversation_id" uuid,
  "sent_at" TIMESTAMP NOT NULL DEFAULT now(),
  CONSTRAINT "PK_d5140740ca1c577b9b666318dae" PRIMARY KEY ("id")
)`);

    await queryRunner.query(`
CREATE UNIQUE INDEX IF NOT EXISTS "IDX_523fa7fb41a72013b9cf4951e1"
  ON "auto_message_sends" ("booking_id", "kind")`);

    await queryRunner.query(`ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "reply_deadline" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "decline_reason" text`);
    await queryRunner.query(`ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "guest_archived_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "host_archived_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "guest_muted_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "host_muted_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "in_app_notifications" ADD COLUMN IF NOT EXISTS "route_data" jsonb`);

    await queryRunner.query(`ALTER TABLE "listings" ALTER COLUMN "host_rating" SET DEFAULT '0'`);

    // Epoch ms stored as text/number in lifecycle JSON → timestamptz.
    // Main writes reply_deadline on create/update; expiry queries the column (no lifecycle fallback).
    await queryRunner.query(`
UPDATE "bookings"
SET "reply_deadline" = to_timestamp((lifecycle->>'hostReplyDeadline')::double precision / 1000.0)
WHERE "reply_deadline" IS NULL
  AND lifecycle ? 'hostReplyDeadline'
  AND (lifecycle->>'hostReplyDeadline') ~ '^[0-9]+(\\.[0-9]+)?$'`);

    await queryRunner.query(`
CREATE UNIQUE INDEX IF NOT EXISTS "bookings_stripe_payment_intent_id_uidx"
  ON "bookings" ("stripe_payment_intent_id")
  WHERE "stripe_payment_intent_id" IS NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "bookings_stripe_payment_intent_id_uidx"`);
    await queryRunner.query(`ALTER TABLE "in_app_notifications" DROP COLUMN IF EXISTS "route_data"`);
    await queryRunner.query(`ALTER TABLE "conversations" DROP COLUMN IF EXISTS "host_muted_at"`);
    await queryRunner.query(`ALTER TABLE "conversations" DROP COLUMN IF EXISTS "guest_muted_at"`);
    await queryRunner.query(`ALTER TABLE "conversations" DROP COLUMN IF EXISTS "host_archived_at"`);
    await queryRunner.query(`ALTER TABLE "conversations" DROP COLUMN IF EXISTS "guest_archived_at"`);
    await queryRunner.query(`ALTER TABLE "bookings" DROP COLUMN IF EXISTS "decline_reason"`);
    await queryRunner.query(`ALTER TABLE "bookings" DROP COLUMN IF EXISTS "reply_deadline"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "auto_message_sends"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_blocks"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "support_cases"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "city_requests"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "booking_charge_attempts"`);
  }
}
