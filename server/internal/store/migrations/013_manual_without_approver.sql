-- Manual entry no longer needs an approver (the owner's decision). It still needs a
-- reason. Earlier entries keep the approver they recorded.
ALTER TABLE checkin_events DROP CONSTRAINT checkin_events_check;
ALTER TABLE checkin_events ADD CONSTRAINT checkin_events_manual_reason
    CHECK (method <> 'manual' OR length(btrim(reason)) > 0);
