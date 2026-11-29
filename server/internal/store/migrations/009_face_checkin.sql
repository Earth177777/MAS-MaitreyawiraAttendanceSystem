-- Allow on-device face check-in events alongside card and manual.
ALTER TABLE checkin_events DROP CONSTRAINT checkin_events_method_check;
ALTER TABLE checkin_events ADD CONSTRAINT checkin_events_method_check CHECK (method IN ('card', 'manual', 'face'));
