const request = require('supertest');
const app = require('../src/app');
const migrate = require('../src/db/migrate');
const { pool } = require('../src/db/pool');

async function resetDb() {
  await migrate();
  await pool.query('TRUNCATE booking_seats, seats, bookings, events, users RESTART IDENTITY CASCADE');
}

let counter = 0;
async function createUser({ role = 'user' } = {}) {
  counter += 1;
  const email = `user${counter}_${Date.now()}@test.dev`;
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: `User ${counter}`, email, password: 'password123' });
  if (role === 'admin') {
    await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [res.body.user.id]);
    const login = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
    return login.body;
  }
  return res.body;
}

async function createEvent(adminToken, overrides = {}) {
  const res = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      title: 'Test Concert',
      venue: 'Test Arena',
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      priceCents: 50000,
      rows: 2,
      seatsPerRow: 5,
      ...overrides,
    });
  const event = await request(app).get(`/api/events/${res.body.id}`);
  return event.body;
}

/** Runs the full checkout: create gateway order, "pay" on the mock gateway, verify. */
async function pay(token, bookingId) {
  const auth = { Authorization: `Bearer ${token}` };
  const order = await request(app).post(`/api/bookings/${bookingId}/payment-order`).set(auth);
  const paid = await request(app).post(`/api/payments/mock/${order.body.orderId}/complete`).set(auth);
  return request(app).post(`/api/bookings/${bookingId}/verify-payment`).set(auth).send(paid.body);
}

module.exports = { app, pool, resetDb, createUser, createEvent, pay };
