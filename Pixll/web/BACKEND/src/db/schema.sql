-- MediOne database schema (PostgreSQL 13+). Safe to run repeatedly.
-- Mirrors the models from the auth baseline: users, care relationships,
-- medications, schedule rules, dose instances, AI schedule drafts, audit events.

DO $$ BEGIN CREATE TYPE user_role AS ENUM ('ELDER', 'CAREGIVER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE dose_status AS ENUM ('PENDING', 'TAKEN', 'SKIPPED', 'MISSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE draft_status AS ENUM ('PENDING', 'APPROVED', 'DISCARDED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE medication_status AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS users (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email                   text NOT NULL UNIQUE,
  password_hash           text NOT NULL,
  role                    user_role NOT NULL,
  display_name            text NOT NULL,
  timezone                text NOT NULL DEFAULT 'Asia/Kolkata',
  phone                   text,
  emergency_contact_name  text,
  emergency_contact_phone text,
  routine                 jsonb NOT NULL DEFAULT
    '{"wake":"07:00","breakfast":"08:00","lunch":"13:00","dinner":"20:00","bed":"22:00"}',
  settings                jsonb NOT NULL DEFAULT '{}',
  session_version         integer NOT NULL DEFAULT 0,
  active                  boolean NOT NULL DEFAULT true,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS care_relationships (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  caregiver_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  elder_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  active       boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (caregiver_id, elder_id)
);

CREATE TABLE IF NOT EXISTS medications (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  elder_id              uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                  text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  strength              text,
  form                  text NOT NULL DEFAULT 'tablet',
  dose_quantity         numeric(7, 2) NOT NULL DEFAULT 1 CHECK (dose_quantity > 0),
  dose_unit             text NOT NULL DEFAULT 'tablet',
  instructions          text NOT NULL DEFAULT '',
  food_timing           text NOT NULL DEFAULT 'any'
    CHECK (food_timing IN ('any', 'before_food', 'with_food', 'after_food', 'empty_stomach')),
  status                medication_status NOT NULL DEFAULT 'ACTIVE',
  quantity_remaining    numeric(9, 2) CHECK (quantity_remaining >= 0),
  refill_threshold_days integer NOT NULL DEFAULT 5 CHECK (refill_threshold_days >= 0),
  source                text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ai_draft')),
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS medications_elder_status_idx ON medications (elder_id, status);

CREATE TABLE IF NOT EXISTS schedule_rules (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medication_id    uuid NOT NULL UNIQUE REFERENCES medications(id) ON DELETE CASCADE,
  times            jsonb NOT NULL DEFAULT '[]',          -- ["08:00", "20:00"]
  days_of_week     jsonb NOT NULL DEFAULT '["EVERY_DAY"]', -- or ["MON","WED"]
  start_date       date NOT NULL DEFAULT CURRENT_DATE,
  end_date         date,
  reminder_enabled boolean NOT NULL DEFAULT true,
  active           boolean NOT NULL DEFAULT true,
  -- Doses before this instant are never generated, so a schedule created or
  -- changed at 2 PM does not show the morning's doses as missed.
  effective_from   timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dose_instances (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medication_id     uuid NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
  elder_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scheduled_for_utc timestamptz NOT NULL,
  local_date        date NOT NULL,
  local_time        text NOT NULL,
  status            dose_status NOT NULL DEFAULT 'PENDING',
  logged_at         timestamptz,
  logged_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  source            text,
  note              text,
  idempotency_key   text UNIQUE,
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (medication_id, scheduled_for_utc)
);
CREATE INDEX IF NOT EXISTS dose_instances_elder_date_idx ON dose_instances (elder_id, local_date);
CREATE INDEX IF NOT EXISTS dose_instances_elder_status_idx
  ON dose_instances (elder_id, status, scheduled_for_utc);

CREATE TABLE IF NOT EXISTS ai_schedule_drafts (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  elder_id             uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  draft_json           jsonb NOT NULL,
  rationale_json       jsonb NOT NULL DEFAULT '[]',
  warnings_json        jsonb NOT NULL DEFAULT '[]',
  missing_info_json    jsonb NOT NULL DEFAULT '[]',
  status               draft_status NOT NULL DEFAULT 'PENDING',
  approved_by_user_id  uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at          timestamptz,
  expires_at           timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  created_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_schedule_drafts_elder_status_idx
  ON ai_schedule_drafts (elder_id, status);

CREATE TABLE IF NOT EXISTS audit_events (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action        text NOT NULL,
  entity_type   text NOT NULL,
  entity_id     text NOT NULL,
  metadata      jsonb,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_events_entity_idx ON audit_events (entity_type, entity_id);

-- One-time codes an elder shares so a family member can follow their day.
-- Only a hash of the code is stored.
CREATE TABLE IF NOT EXISTS care_invites (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  elder_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash   text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  used_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS care_invites_elder_idx ON care_invites (elder_id);
