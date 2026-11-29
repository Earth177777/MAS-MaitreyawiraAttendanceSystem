-- Support multiple active password-app keys per screen group so adding a key for another admin does not revoke existing ones.
CREATE TABLE group_keys (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id       bigint NOT NULL REFERENCES screen_groups (id) ON DELETE CASCADE,
    label          text NOT NULL DEFAULT '',
    totp_secret    bytea NOT NULL,
    totp_last_step bigint NOT NULL DEFAULT 0,
    created_at     timestamptz NOT NULL DEFAULT now(),
    last_used_at   timestamptz,
    revoked_at     timestamptz
);

CREATE INDEX group_keys_group_active ON group_keys (group_id) WHERE revoked_at IS NULL;

INSERT INTO group_keys (group_id, label, totp_secret, totp_last_step)
SELECT id, 'Default key', totp_secret, totp_last_step
FROM screen_groups
WHERE totp_secret IS NOT NULL;

ALTER TABLE screen_groups DROP COLUMN totp_secret, DROP COLUMN totp_last_step;
