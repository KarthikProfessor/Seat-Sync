const db = require('../db/pool');
const { SEAT_TAKEN_SQL } = require('../db/sql');
const AppError = require('../utils/AppError');

const CATEGORIES = ['Music', 'Comedy', 'Tech', 'Sports', 'Theatre', 'Other'];

async function listEvents({ page, limit, upcoming, q, category }) {
  const offset = (page - 1) * limit;
  const conditions = [];
  const params = [];
  if (upcoming) conditions.push('e.starts_at > now()');
  if (q) {
    params.push(`%${q}%`);
    conditions.push(`(e.title ILIKE $${params.length} OR e.venue ILIKE $${params.length})`);
  }
  if (category) {
    params.push(category);
    conditions.push(`e.category = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [{ rows }, { rows: countRows }] = await Promise.all([
    db.query(
      `SELECT e.id, e.title, e.description, e.venue, e.starts_at, e.price_cents, e.category,
              COUNT(s.id)::int AS total_seats,
              COUNT(s.id) FILTER (WHERE NOT COALESCE(${SEAT_TAKEN_SQL}, false))::int AS available_seats
         FROM events e
         LEFT JOIN seats s ON s.event_id = e.id
         LEFT JOIN bookings b ON b.id = s.booking_id
         ${where}
        GROUP BY e.id
        ORDER BY e.starts_at ASC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*)::int AS total FROM events e ${where}`, params),
  ]);
  const total = countRows[0].total;
  return { data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function getEvent(id) {
  const { rows } = await db.query(
    `SELECT id, title, description, venue, starts_at, price_cents, category FROM events WHERE id = $1`,
    [id],
  );
  if (!rows[0]) throw new AppError(404, 'Event not found');
  const { rows: seats } = await db.query(
    `SELECT s.id, s.row_label, s.seat_number, COALESCE(${SEAT_TAKEN_SQL}, false) AS booked
       FROM seats s LEFT JOIN bookings b ON b.id = s.booking_id
      WHERE s.event_id = $1 ORDER BY s.row_label, s.seat_number`,
    [id],
  );
  return { ...rows[0], seats };
}

/** Creates an event and generates its rows x seatsPerRow seat map in one transaction. */
async function createEvent({ title, description, venue, startsAt, priceCents, category, rows, seatsPerRow }, userId) {
  return db.withTransaction(async (client) => {
    const { rows: [event] } = await client.query(
      `INSERT INTO events (title, description, venue, starts_at, price_cents, category, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [title, description, venue, startsAt, priceCents, category, userId],
    );
    await client.query(
      `INSERT INTO seats (event_id, row_label, seat_number)
       SELECT $1, chr(64 + r), n
         FROM generate_series(1, $2::int) AS r, generate_series(1, $3::int) AS n`,
      [event.id, rows, seatsPerRow],
    );
    return event;
  });
}

module.exports = { CATEGORIES, listEvents, getEvent, createEvent };
