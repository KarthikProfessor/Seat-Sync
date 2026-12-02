-- Bookings now start as 'pending' (seats held) until payment is confirmed.
ALTER TABLE bookings DROP CONSTRAINT bookings_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check
  CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired'));
ALTER TABLE bookings ALTER COLUMN status SET DEFAULT 'pending';

ALTER TABLE bookings
  ADD COLUMN expires_at       TIMESTAMPTZ,
  ADD COLUMN payment_provider VARCHAR(20),
  ADD COLUMN payment_order_id VARCHAR(100) UNIQUE,
  ADD COLUMN payment_id       VARCHAR(100),
  ADD COLUMN paid_at          TIMESTAMPTZ,
  ADD COLUMN refund_status    VARCHAR(10) CHECK (refund_status IN ('initiated', 'failed')),
  ADD COLUMN refund_id        VARCHAR(100);

ALTER TABLE events
  ADD COLUMN category VARCHAR(20) NOT NULL DEFAULT 'Other';

CREATE INDEX idx_events_category ON events (category);
