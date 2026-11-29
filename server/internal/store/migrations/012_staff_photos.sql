-- A person's photo, shown on a check-in screen when they check in. It is kept apart from
-- the people list, so that lists do not carry pictures. It is not used to recognise faces.
CREATE TABLE staff_photos (
    staff_id   bigint PRIMARY KEY REFERENCES staff (id) ON DELETE CASCADE,
    image      bytea NOT NULL,
    updated_at timestamptz NOT NULL
);
