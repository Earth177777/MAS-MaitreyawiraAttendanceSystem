-- MAS Attendance schema. Webtinous · by Continous Group
CREATE TABLE users (
    id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username              text NOT NULL UNIQUE,
    role                  text NOT NULL CHECK (role IN ('admin', 'approver')),
    password_hash         text NOT NULL,
    pin_hash              text NOT NULL DEFAULT '',
    password_failures     int NOT NULL DEFAULT 0,
    password_locked_until timestamptz,
    pin_failures          int NOT NULL DEFAULT 0,
    pin_locked_until      timestamptz,
    active                boolean NOT NULL DEFAULT true
);

CREATE TABLE auth_sessions (
    token_hash bytea PRIMARY KEY,
    user_id    bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

CREATE TABLE staff (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    staff_code text NOT NULL UNIQUE,
    name       text NOT NULL,
    group_name text NOT NULL DEFAULT '',
    active     boolean NOT NULL DEFAULT true
);

-- One card per person for now. Whether a person may hold more is not decided.
CREATE TABLE cards (
    card_number text PRIMARY KEY,
    staff_id    bigint NOT NULL UNIQUE REFERENCES staff (id)
);

CREATE TABLE devices (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name         text NOT NULL,
    token_hash   bytea NOT NULL UNIQUE,
    revoked_at   timestamptz,
    last_seen_at timestamptz
);

CREATE TABLE schedule (
    only_row      boolean PRIMARY KEY DEFAULT true CHECK (only_row),
    name          text NOT NULL,
    opens         text NOT NULL,
    late_after    text NOT NULL,
    checkout_from text NOT NULL,
    timezone      text NOT NULL
);

-- The rules of a day, copied when the day is first used.
CREATE TABLE workdays (
    work_date     date PRIMARY KEY,
    late_after    text NOT NULL,
    checkout_from text NOT NULL,
    timezone      text NOT NULL
);

CREATE TABLE checkin_events (
    id          uuid PRIMARY KEY,
    device_id   bigint NOT NULL REFERENCES devices (id),
    staff_id    bigint REFERENCES staff (id),
    method      text NOT NULL CHECK (method IN ('card', 'manual')),
    submitted   text NOT NULL,
    captured_at timestamptz NOT NULL,
    received_at timestamptz NOT NULL,
    work_date   date NOT NULL REFERENCES workdays (work_date),
    approver_id bigint REFERENCES users (id),
    reason      text NOT NULL DEFAULT '',
    clock_flag  boolean NOT NULL DEFAULT false,
    CHECK (method <> 'manual' OR (approver_id IS NOT NULL AND length(btrim(reason)) > 0))
);
CREATE INDEX checkin_events_day ON checkin_events (work_date, staff_id);

CREATE TABLE record_overrides (
    staff_id  bigint NOT NULL REFERENCES staff (id),
    work_date date NOT NULL REFERENCES workdays (work_date),
    status    text NOT NULL CHECK (status IN ('on_time', 'late', 'excused', 'absent')),
    time_in   text NOT NULL DEFAULT '',
    time_out  text NOT NULL DEFAULT '',
    PRIMARY KEY (staff_id, work_date)
);

CREATE TABLE record_changes (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    staff_id   bigint NOT NULL REFERENCES staff (id),
    work_date  date NOT NULL,
    user_id    bigint NOT NULL REFERENCES users (id),
    changed_at timestamptz NOT NULL,
    old_value  jsonb NOT NULL,
    new_value  jsonb NOT NULL,
    reason     text NOT NULL CHECK (length(btrim(reason)) > 0)
);
CREATE INDEX record_changes_person_day ON record_changes (staff_id, work_date);

CREATE TABLE banner (
    only_row     boolean PRIMARY KEY DEFAULT true CHECK (only_row),
    content_type text NOT NULL,
    image        bytea NOT NULL,
    version      bigint NOT NULL
);

-- Captured events and change history are never edited or removed by the product.
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% rows cannot be changed or removed', TG_TABLE_NAME;
END $$;

CREATE TRIGGER checkin_events_fixed BEFORE UPDATE OR DELETE ON checkin_events
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER record_changes_fixed BEFORE UPDATE OR DELETE ON record_changes
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
