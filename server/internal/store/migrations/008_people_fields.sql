-- People fields: rename section to class and add face_data table for face status.
-- Existing staff without a card remain readable until edited; new and edited people require a card code.
ALTER TABLE staff RENAME COLUMN section TO class;

CREATE TABLE face_data (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    staff_id   bigint NOT NULL REFERENCES staff (id) ON DELETE CASCADE,
    template   bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX face_data_staff ON face_data (staff_id);
