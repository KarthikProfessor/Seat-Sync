const db = require('../db/pool');
const config = require('../config');
const payments = require('./payments');
const AppError = require('../utils/AppError');

/*
 * Booking lifecycle
 *
 *   pending  --(payment verified)-->  confirmed  --(cancel)--> cancelled (+ refund)
 *      |  \--(cancel)--> cancelled
 *      \--(hold expires, seat taken by someone else)--> expired
 *
 * A pending booking holds its seats until expires_at. After that the seats count as free:
 * the next person to book one simply takes it over. Free events skip payment entirely.
 *
 * Lock ordering (prevents deadlocks): every transaction that locks seat rows locks them
 * in ascending id order, and always locks seats *before* the booking row.
 */

const { SEAT_TAKEN_SQL } = require('../db/sql');

const EFFECTIVE_STATUS_SQL = `CASE WHEN b.status = 'pending' AND b.expires_at <= now() THEN 'expired' ELSE b.status END`;

const BOOKING_SELECT = `
  SELECT b.id, b.event_id, ${EFFECTIVE_STATUS_SQL} AS status, b.total_cents, b.created_at,
         b.expires_at, b.paid_at, b.cancelled_at, b.payment_id, b.refund_status,
         e.title AS event_title, e.venue, e.starts_at, e.category,
         COALESCE(json_agg(json_build_object('id', s.id, 'row', s.row_label, 'number', s.seat_number)
                  ORDER BY s.row_label, s.seat_number) FILTER (WHERE s.id IS NOT NULL), '[]') AS seats
    FROM bookings b
    JOIN events e ON e.id = b.event_id
    LEFT JOIN booking_seats bs ON bs.booking_id = b.id
    LEFT JOIN seats s ON s.id = bs.seat_id`;

async function getBookingById(client, id) {
  const { rows } = await client.query(`${BOOKING_SELECT} WHERE b.id = $1 GROUP BY b.id, e.id`, [id]);
  return rows[0];
}

/**
 * Reserves one or more seats atomically.
 *
 *  - Seat rows are locked with SELECT ... FOR UPDATE (ascending id), so racing transactions
 *    are serialized; the losers see the seat taken and get a 409.
 *  - A seat whose previous hold has expired is taken over, and that stale booking is expired.
 *  - An optional Idempotency-Key makes client retries safe.
 */
async function createBooking({ userId, eventId, seatIds, idempotencyKey }) {
  return db.withTransaction(async (client) => {
    if (idempotencyKey) {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${userId}:${idempotencyKey}`]);
      const { rows } = await client.query(
        'SELECT id FROM bookings WHERE user_id = $1 AND idempotency_key = $2',
        [userId, idempotencyKey],
      );
      if (rows[0]) return { booking: await getBookingById(client, rows[0].id), replayed: true };
    }

    const { rows: [event] } = await client.query(
      'SELECT id, price_cents, starts_at FROM events WHERE id = $1',
      [eventId],
    );
    if (!event) throw new AppError(404, 'Event not found');
    if (new Date(event.starts_at) <= new Date()) {
      throw new AppError(400, 'Bookings are closed for this event', 'EVENT_STARTED');
    }

    const ids = [...new Set(seatIds)].sort((a, b) => a - b);
    const { rows: seats } = await client.query(
      `SELECT id, row_label, seat_number, booking_id
         FROM seats WHERE event_id = $1 AND id = ANY($2::int[])
        ORDER BY id
          FOR UPDATE`,
      [eventId, ids],
    );
    if (seats.length !== ids.length) {
      throw new AppError(400, 'One or more seats do not belong to this event', 'INVALID_SEAT');
    }

    // Read the holding bookings only after the seat locks are acquired, so we see their latest state.
    const holderIds = [...new Set(seats.map((s) => s.booking_id).filter(Boolean))];
    let staleIds = [];
    if (holderIds.length) {
      const { rows: holders } = await client.query(
        `SELECT b.id, ${SEAT_TAKEN_SQL} AS active FROM bookings b WHERE b.id = ANY($1::int[])`,
        [holderIds],
      );
      const active = new Set(holders.filter((h) => h.active).map((h) => h.id));
      const taken = seats.filter((s) => active.has(s.booking_id));
      if (taken.length) {
        const labels = taken.map((s) => `${s.row_label}${s.seat_number}`).join(', ');
        throw new AppError(409, `Seat(s) already booked: ${labels}`, 'SEAT_UNAVAILABLE');
      }
      staleIds = holders.filter((h) => !h.active).map((h) => h.id);
    }

    const isFree = event.price_cents === 0;
    const { rows: [booking] } = await client.query(
      `INSERT INTO bookings (user_id, event_id, total_cents, idempotency_key, status, expires_at)
       VALUES ($1, $2, $3, $4, $5::varchar, CASE WHEN $5::varchar = 'pending' THEN now() + make_interval(mins => $6) END)
       RETURNING id`,
      [userId, eventId, event.price_cents * ids.length, idempotencyKey || null,
        isFree ? 'confirmed' : 'pending', config.holdMinutes],
    );
    await client.query('UPDATE seats SET booking_id = $1 WHERE id = ANY($2::int[])', [booking.id, ids]);
    await client.query(
      'INSERT INTO booking_seats (booking_id, seat_id) SELECT $1, unnest($2::int[])',
      [booking.id, ids],
    );
    if (staleIds.length) {
      await client.query(
        "UPDATE bookings SET status = 'expired' WHERE id = ANY($1::int[]) AND status = 'pending'",
        [staleIds],
      );
    }
    return { booking: await getBookingById(client, booking.id), replayed: false };
  });
}

/** Creates (or returns the existing) gateway order for a pending booking. */
async function createPaymentOrder({ userId, bookingId }) {
  return db.withTransaction(async (client) => {
    const { rows: [b] } = await client.query(
      `SELECT b.*, b.expires_at > now() AS live FROM bookings b
        WHERE b.id = $1 AND b.user_id = $2 FOR UPDATE`,
      [bookingId, userId],
    );
    if (!b) throw new AppError(404, 'Booking not found');
    if (b.status !== 'pending') throw new AppError(409, `Booking is already ${b.status}`, 'NOT_PAYABLE');
    if (!b.live) throw new AppError(409, 'Your seat hold has expired. Please select seats again.', 'HOLD_EXPIRED');

    let orderId = b.payment_order_id;
    if (!orderId) {
      ({ orderId } = await payments.createOrder({
        amountPaise: b.total_cents,
        receipt: `booking_${b.id}`,
        notes: { bookingId: String(b.id) },
      }));
      await client.query(
        'UPDATE bookings SET payment_provider = $1, payment_order_id = $2 WHERE id = $3',
        [payments.name, orderId, b.id],
      );
    }
    return {
      bookingId: b.id,
      provider: payments.name,
      keyId: payments.keyId,
      orderId,
      amount: b.total_cents,
      currency: 'INR',
      expiresAt: b.expires_at,
    };
  });
}

/**
 * Marks the booking for a paid gateway order as confirmed. Idempotent, so it is safe to call
 * from both the browser callback and the gateway webhook.
 */
async function confirmPayment({ orderId, paymentId }) {
  const result = await db.withTransaction(async (client) => {
    const { rows: [ref] } = await client.query('SELECT id FROM bookings WHERE payment_order_id = $1', [orderId]);
    if (!ref) throw new AppError(404, 'No booking for this payment order');

    // Seats first, then the booking row, matching the global lock order.
    const { rows: held } = await client.query(
      'SELECT id FROM seats WHERE booking_id = $1 ORDER BY id FOR UPDATE',
      [ref.id],
    );
    const { rows: [b] } = await client.query(
      `SELECT b.*, (SELECT COUNT(*)::int FROM booking_seats WHERE booking_id = b.id) AS seat_count
         FROM bookings b WHERE b.id = $1 FOR UPDATE`,
      [ref.id],
    );
    if (b.status === 'confirmed') return { booking: await getBookingById(client, b.id) };
    if (b.status !== 'pending') return { conflict: `Booking is ${b.status}`, refundFor: b };

    // Paid late, but nobody took the seats in the meantime: still honour it.
    if (held.length !== b.seat_count) {
      await client.query("UPDATE bookings SET status = 'expired' WHERE id = $1", [b.id]);
      return { conflict: 'Your seat hold expired before payment completed', refundFor: b };
    }
    await client.query(
      `UPDATE bookings SET status = 'confirmed', payment_id = $1, paid_at = now(), expires_at = NULL
        WHERE id = $2`,
      [paymentId, b.id],
    );
    return { booking: await getBookingById(client, b.id) };
  });

  if (result.conflict) {
    // Money was taken for seats we can't give: refund it.
    await refundBooking({ ...result.refundFor, payment_id: paymentId });
    throw new AppError(409, `${result.conflict}. Your payment will be refunded.`, 'HOLD_EXPIRED');
  }
  return result.booking;
}

async function verifyPayment({ userId, bookingId, orderId, paymentId, signature }) {
  const { rows: [b] } = await db.query(
    'SELECT payment_order_id FROM bookings WHERE id = $1 AND user_id = $2',
    [bookingId, userId],
  );
  if (!b) throw new AppError(404, 'Booking not found');
  if (b.payment_order_id !== orderId || !payments.verifyPaymentSignature({ orderId, paymentId, signature })) {
    throw new AppError(400, 'Payment verification failed', 'INVALID_SIGNATURE');
  }
  return confirmPayment({ orderId, paymentId });
}

/** Best-effort refund; failures are recorded so they can be retried by an operator. */
async function refundBooking(b) {
  if (!b.payment_id) return;
  try {
    const { refundId } = await payments.refund({ paymentId: b.payment_id, amountPaise: b.total_cents });
    await db.query("UPDATE bookings SET refund_status = 'initiated', refund_id = $1 WHERE id = $2", [refundId, b.id]);
  } catch (err) {
    console.error(`Refund failed for booking ${b.id}:`, err.message);
    await db.query("UPDATE bookings SET refund_status = 'failed' WHERE id = $1", [b.id]);
  }
}

async function cancelBooking({ userId, bookingId }) {
  const booking = await db.withTransaction(async (client) => {
    await client.query('SELECT id FROM seats WHERE booking_id = $1 ORDER BY id FOR UPDATE', [bookingId]);
    const { rows: [b] } = await client.query(
      `SELECT b.*, e.starts_at FROM bookings b JOIN events e ON e.id = b.event_id
        WHERE b.id = $1 AND b.user_id = $2 FOR UPDATE OF b`,
      [bookingId, userId],
    );
    if (!b) throw new AppError(404, 'Booking not found');
    if (!['pending', 'confirmed'].includes(b.status)) throw new AppError(409, `Booking is already ${b.status}`);
    if (new Date(b.starts_at) <= new Date()) {
      throw new AppError(400, 'Cannot cancel after the event has started');
    }
    await client.query('UPDATE seats SET booking_id = NULL WHERE booking_id = $1', [bookingId]);
    await client.query(
      "UPDATE bookings SET status = 'cancelled', cancelled_at = now(), expires_at = NULL WHERE id = $1",
      [bookingId],
    );
    return b;
  });
  if (booking.status === 'confirmed') await refundBooking(booking);
  return getBookingById(db, bookingId);
}

async function getUserBooking({ userId, bookingId }) {
  const { rows } = await db.query(
    `${BOOKING_SELECT} WHERE b.id = $1 AND b.user_id = $2 GROUP BY b.id, e.id`,
    [bookingId, userId],
  );
  if (!rows[0]) throw new AppError(404, 'Booking not found');
  return rows[0];
}

async function listUserBookings(userId) {
  const { rows } = await db.query(
    `${BOOKING_SELECT} WHERE b.user_id = $1 GROUP BY b.id, e.id ORDER BY b.created_at DESC`,
    [userId],
  );
  return rows;
}

module.exports = {
  createBooking,
  createPaymentOrder,
  verifyPayment,
  confirmPayment,
  cancelBooking,
  getUserBooking,
  listUserBookings,
};
