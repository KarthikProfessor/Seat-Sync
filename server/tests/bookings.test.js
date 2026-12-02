const request = require('supertest');
const { app, pool, resetDb, createUser, createEvent } = require('./helpers');

let admin;
let event;
beforeEach(async () => {
  await resetDb();
  admin = await createUser({ role: 'admin' });
  event = await createEvent(admin.token);
});
afterAll(() => pool.end());

const book = (token, seatIds, headers = {}) =>
  request(app)
    .post('/api/bookings')
    .set('Authorization', `Bearer ${token}`)
    .set(headers)
    .send({ eventId: event.id, seatIds });

describe('bookings', () => {
  it('holds seats as a pending booking and calculates the total', async () => {
    const { token } = await createUser();
    const res = await book(token, [event.seats[0].id, event.seats[1].id]);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('pending');
    expect(new Date(res.body.expires_at) > new Date()).toBe(true);
    expect(res.body.total_cents).toBe(100000);
    expect(res.body.seats.map((s) => `${s.row}${s.number}`)).toEqual(['A1', 'A2']);
  });

  it('rejects a seat that is already booked', async () => {
    const u1 = await createUser();
    const u2 = await createUser();
    await book(u1.token, [event.seats[0].id]);
    const res = await book(u2.token, [event.seats[0].id, event.seats[1].id]);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SEAT_UNAVAILABLE');
    // the whole request failed, so A2 must still be free
    const { rows } = await pool.query('SELECT booking_id FROM seats WHERE id = $1', [event.seats[1].id]);
    expect(rows[0].booking_id).toBeNull();
  });

  it('rejects seats from a different event', async () => {
    const other = await createEvent(admin.token, { title: 'Other' });
    const { token } = await createUser();
    const res = await book(token, [other.seats[0].id]);
    expect(res.status).toBe(400);
  });

  it('allows exactly one winner when 50 users race for the same seat', async () => {
    const users = await Promise.all(Array.from({ length: 50 }, () => createUser()));
    const seatId = event.seats[0].id;

    const results = await Promise.all(users.map((u) => book(u.token, [seatId])));

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(49);
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM booking_seats WHERE seat_id = $1', [seatId]);
    expect(rows[0].n).toBe(1);
  });

  it('never deadlocks or double-books with overlapping multi-seat requests', async () => {
    const users = await Promise.all(Array.from({ length: 30 }, () => createUser()));
    const ids = event.seats.map((s) => s.id);
    // each user wants 3 consecutive seats, in shuffled order, so the requests overlap heavily
    const results = await Promise.all(
      users.map((u, i) => {
        const start = i % (ids.length - 2);
        return book(u.token, [ids[start + 2], ids[start], ids[start + 1]]);
      }),
    );
    expect(results.every((r) => [201, 409].includes(r.status))).toBe(true);
    const { rows } = await pool.query(
      'SELECT seat_id, COUNT(*)::int AS n FROM booking_seats GROUP BY seat_id HAVING COUNT(*) > 1',
    );
    expect(rows).toEqual([]);
  });

  it('treats a retried request with the same Idempotency-Key as one booking', async () => {
    const { token } = await createUser();
    const headers = { 'Idempotency-Key': 'checkout-abc-123' };
    const [a, b] = await Promise.all([
      book(token, [event.seats[0].id], headers),
      book(token, [event.seats[0].id], headers),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body.id).toBe(b.body.id);
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM bookings');
    expect(rows[0].n).toBe(1);
  });

  it('cancels a booking and releases its seats', async () => {
    const owner = await createUser();
    const other = await createUser();
    const { body: booking } = await book(owner.token, [event.seats[0].id]);

    const forbidden = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(forbidden.status).toBe(404);

    const res = await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    expect(res.body.seats).toHaveLength(1); // history is kept

    expect((await book(other.token, [event.seats[0].id])).status).toBe(201);
  });

  it('lists the current user\'s bookings', async () => {
    const { token } = await createUser();
    await book(token, [event.seats[0].id]);
    await book(token, [event.seats[3].id]);
    const res = await request(app).get('/api/bookings/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].event_title).toBe('Test Concert');
  });
});
