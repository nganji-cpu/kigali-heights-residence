-- Migration 002: walk-in reservations support
-- Adds booking source and creator tracking for admin/staff-recorded walk-ins.
-- Safe to run once; the npm db:migrate runner is idempotent and preferred.

ALTER TABLE bookings
  ADD COLUMN source ENUM('ONLINE', 'WALK_IN') NOT NULL DEFAULT 'ONLINE' AFTER status,
  ADD COLUMN created_by_user_id INT UNSIGNED NULL AFTER source,
  ADD KEY idx_bookings_source (source),
  ADD KEY idx_bookings_created_by (created_by_user_id),
  ADD CONSTRAINT fk_bookings_created_by
    FOREIGN KEY (created_by_user_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE SET NULL;
