CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(10) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE events (
  id           SERIAL PRIMARY KEY,
  title        VARCHAR(200) NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  venue        VARCHAR(200) NOT NULL,
  starts_at    TIMESTAMPTZ NOT NULL,
  price_cents  INTEGER NOT NULL CHECK (price_cents >= 0),
  created_by   INTEGER NOT NULL REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE bookings (
  id               SERIAL PRIMARY KEY,
  user_id          INTEGER NOT NULL REFERENCES users(id),
  event_id         INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  status           VARCHAR(10) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  total_cents      INTEGER NOT NULL,
  idempotency_key  VARCHAR(100),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at     TIMESTAMPTZ,
  UNIQUE (user_id, idempotency_key)
);

CREATE TABLE seats (
  id          SERIAL PRIMARY KEY,
  event_id    INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  row_label   VARCHAR(2) NOT NULL,
  seat_number INTEGER NOT NULL,
  booking_id  INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  UNIQUE (event_id, row_label, seat_number)
);

-- History of which seats belonged to which booking (kept after cancellation)
CREATE TABLE booking_seats (
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  seat_id    INTEGER NOT NULL REFERENCES seats(id) ON DELETE CASCADE,
  PRIMARY KEY (booking_id, seat_id)
);

CREATE INDEX idx_events_starts_at ON events (starts_at);
CREATE INDEX idx_seats_event ON seats (event_id);
CREATE INDEX idx_bookings_user ON bookings (user_id, created_at DESC);
