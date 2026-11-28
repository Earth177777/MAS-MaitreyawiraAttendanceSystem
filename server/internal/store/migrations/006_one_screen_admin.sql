-- A screen admin signs in with the screen group's name, so each group has one.
-- Should a group already have several, only the earliest stays active.
UPDATE users SET active = false
    WHERE role = 'screen_admin' AND active
      AND id NOT IN (SELECT min(id) FROM users WHERE role = 'screen_admin' AND active GROUP BY group_id);

CREATE UNIQUE INDEX one_screen_admin_per_group ON users (group_id) WHERE role = 'screen_admin' AND active;
