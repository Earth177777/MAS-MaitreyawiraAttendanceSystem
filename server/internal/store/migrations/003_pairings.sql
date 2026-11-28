-- Connecting a screen with a code that changes every minute.
CREATE TABLE pairings (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name         text NOT NULL,
    -- The rotating codes are worked out from this value. It never leaves the server.
    secret       bytea NOT NULL,
    expires_at   timestamptz NOT NULL,
    cancelled_at timestamptz,
    device_id    bigint REFERENCES devices (id)
);

-- Wrong codes, kept for a few minutes to limit guessing.
CREATE TABLE connect_failures (
    at timestamptz NOT NULL
);
