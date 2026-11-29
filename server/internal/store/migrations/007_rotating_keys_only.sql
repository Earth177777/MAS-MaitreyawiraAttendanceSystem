-- Screen keys are rotating password-app codes only; the long manual key is removed.
-- A group that had a manual key now has no key until an admin makes one.
-- Computers already connected keep their own private keys, so they stay connected.
ALTER TABLE screen_groups DROP COLUMN key_type, DROP COLUMN key_hash;
