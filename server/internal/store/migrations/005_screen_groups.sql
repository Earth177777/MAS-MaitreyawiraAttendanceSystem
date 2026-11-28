-- One institution with several screen groups (Staff, Students, ...). Each group has its
-- own login key, settings, banners, people and records.
CREATE TABLE institution (
    only_row boolean PRIMARY KEY DEFAULT true CHECK (only_row),
    timezone text NOT NULL
);
INSERT INTO institution (timezone) SELECT timezone FROM schedule;

CREATE TABLE screen_groups (
    id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name              text NOT NULL,
    schedule_name     text NOT NULL DEFAULT 'Work day',
    opens             text NOT NULL DEFAULT '06:00',
    late_after        text NOT NULL DEFAULT '07:30',
    checkout_from     text NOT NULL DEFAULT '16:00',
    show_face         boolean NOT NULL DEFAULT true,
    allow_card        boolean NOT NULL DEFAULT true,
    allow_manual      boolean NOT NULL DEFAULT true,
    idle_seconds      int NOT NULL DEFAULT 45 CHECK (idle_seconds BETWEEN 10 AND 600),
    key_type          text NOT NULL DEFAULT '' CHECK (key_type IN ('', 'rotating', 'manual')),
    key_hash          bytea,
    totp_secret       bytea,
    totp_last_step    bigint NOT NULL DEFAULT 0,
    totp_failures     int NOT NULL DEFAULT 0,
    totp_locked_until timestamptz,
    CHECK (allow_card OR allow_manual)
);
CREATE UNIQUE INDEX screen_groups_name ON screen_groups (lower(name));

-- Everything that existed before belongs to the first group.
INSERT INTO screen_groups (name) VALUES ('Staff');
UPDATE screen_groups g SET schedule_name = s.name, opens = s.opens, late_after = s.late_after, checkout_from = s.checkout_from
    FROM schedule s;
DROP TABLE schedule;

ALTER TABLE staff RENAME COLUMN group_name TO section;
ALTER TABLE staff ADD COLUMN group_id bigint NOT NULL DEFAULT 1 REFERENCES screen_groups (id);
ALTER TABLE staff ALTER COLUMN group_id DROP DEFAULT;

-- A row in devices is now one connected computer. Keys belong to groups.
DELETE FROM devices WHERE token_hash IS NULL;
DROP INDEX devices_name_in_use;
ALTER TABLE devices DROP COLUMN totp_secret, DROP COLUMN totp_last_step, DROP COLUMN totp_failures, DROP COLUMN totp_locked_until;
ALTER TABLE devices ADD COLUMN group_id bigint NOT NULL DEFAULT 1 REFERENCES screen_groups (id);
ALTER TABLE devices ALTER COLUMN group_id DROP DEFAULT;
ALTER TABLE devices ALTER COLUMN token_hash SET NOT NULL;

ALTER TABLE banners ADD COLUMN group_id bigint NOT NULL DEFAULT 1 REFERENCES screen_groups (id);
ALTER TABLE banners ALTER COLUMN group_id DROP DEFAULT;

ALTER TABLE checkin_events DROP CONSTRAINT checkin_events_work_date_fkey;
ALTER TABLE record_overrides DROP CONSTRAINT record_overrides_work_date_fkey;
ALTER TABLE workdays DROP CONSTRAINT workdays_pkey;
ALTER TABLE workdays ADD COLUMN group_id bigint NOT NULL DEFAULT 1 REFERENCES screen_groups (id);
ALTER TABLE workdays ALTER COLUMN group_id DROP DEFAULT;
ALTER TABLE workdays ADD PRIMARY KEY (group_id, work_date);

-- Two kinds of admin. A whole admin also needs a long manual admin password;
-- a screen admin manages one group.
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'screen_admin', 'approver'));
ALTER TABLE users ADD COLUMN master_hash bytea, ADD COLUMN group_id bigint REFERENCES screen_groups (id);
ALTER TABLE users ADD CONSTRAINT screen_admin_has_group CHECK ((role = 'screen_admin') = (group_id IS NOT NULL));
