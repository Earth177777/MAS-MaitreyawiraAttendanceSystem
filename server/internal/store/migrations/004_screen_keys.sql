-- A screen's key is either a long manual key, or a secret held in the admin's password app.
-- This replaces the short-lived codes of migration 003.
DROP TABLE pairings;
DROP TABLE connect_failures;

ALTER TABLE devices ALTER COLUMN token_hash DROP NOT NULL; -- none until a computer connects
ALTER TABLE devices
    ADD COLUMN totp_secret       bytea,
    ADD COLUMN totp_last_step    bigint NOT NULL DEFAULT 0,
    ADD COLUMN totp_failures     int NOT NULL DEFAULT 0,
    ADD COLUMN totp_locked_until timestamptz;

CREATE UNIQUE INDEX devices_name_in_use ON devices (lower(name)) WHERE revoked_at IS NULL;
