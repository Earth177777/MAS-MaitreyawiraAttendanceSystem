-- Face data needs a record that the person's consent was given: when it was recorded, and
-- by which admin. Data saved earlier has no such record. It is kept, but not used for
-- check-in until an admin records consent. Nothing is deleted here.
ALTER TABLE face_data
    ADD COLUMN consented_at timestamptz,
    ADD COLUMN consent_recorded_by text,
    ADD CONSTRAINT face_consent_complete CHECK ((consented_at IS NULL) = (consent_recorded_by IS NULL));
