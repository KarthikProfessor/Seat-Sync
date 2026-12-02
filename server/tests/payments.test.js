const crypto = require('crypto');
const request = require('supertest');
const { app, pool, resetDb, createUser, createEvent, pay } = require('./helpers');

let admin;
let event;
beforeEach(async () => {
  await resetDb();
  admin = await createUser({ role: 'admin' });
  event = await createEvent(admin.token);
});
afterAll(() => pool.end());

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const book = (token, seatIds, eventId = event.id) =>
  request(app).post('/api/bookings').set(auth(token)).send({ eventId, seatIds });
const expireHold = (bookingId) =>
  pool.query("UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1", [bookingId]);

describe('payments', () => {
  it('confirms a booking after a verified payment', async () => {
    const { token } = await createUser();
    const { body: booking } = await book(token, [event.seats[0].id]);

    const order = await request(app).post(`/api/bookings/${booking.id}/payment-order`).set(auth(token));
    expect(order.status).toBe(200);
    expect(order.body).toMatchObject({ provider: 'mock', amount: 50000, currency: 'INR' });

    // asking again returns the same gateway order instead of creating a second one
    const again = await request(app).post(`/api/bookings/${booking.id}/payment-order`).set(auth(token));
    expect(again.body.orderId).toBe(order.body.orderId);

    const res = await pay(token, booking.id);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('confirmed');
    expect(res.body.payment_id).toMatch(/^mock_pay_/);
  });

  it('rejects a forged payment signature', async () => {
    const { token } = await createUser();
    const { body: booking } = await book(token, [event.seats[0].id]);
    const order = await request(app).post(`/api/bookings/${booking.id}/payment-order`).set(auth(token));
    const res = await request(app)
      .post(`/api/bookings/${booking.id}/verify-payment`)
      .set(auth(token))
      .send({ orderId: order.body.orderId, paymentId: 'pay_fake', signature: 'deadbeef' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SIGNATURE');
  });

  it('confirms free events immediately without payment', async () => {
    const free = await createEvent(admin.token, { title: 'Free Meetup', priceCents: 0 });
    const { token } = await createUser();
    const res = await book(token, [free.seats[0].id], free.id);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('confirmed');
  });

  it('releases seats when a hold expires and lets someone else book them', async () => {
    const u1 = await createUser();
    const u2 = await createUser();
    const { body: first } = await book(u1.token, [event.seats[0].id]);
    await expireHold(first.id);

    const seatMap = await request(app).get(`/api/events/${event.id}`);
    expect(seatMap.body.seats[0].booked).toBe(false);

    const second = await book(u2.token, [event.seats[0].id]);
    expect(second.status).toBe(201);

    const stale = await request(app).get(`/api/bookings/${first.id}`).set(auth(u1.token));
    expect(stale.body.status).toBe('expired');
    const order = await request(app).post(`/api/bookings/${first.id}/payment-order`).set(auth(u1.token));
    expect(order.status).toBe(409);
  });

  it('refunds a payment that arrives after the seats were given to someone else', async () => {
    const u1 = await createUser();
    const u2 = await createUser();
    const { body: first } = await book(u1.token, [event.seats[0].id]);
    const order = await request(app).post(`/api/bookings/${first.id}/payment-order`).set(auth(u1.token));
    await expireHold(first.id);
    await book(u2.token, [event.seats[0].id]);

    const paid = await request(app).post(`/api/payments/mock/${order.body.orderId}/complete`).set(auth(u1.token));
    const res = await request(app).post(`/api/bookings/${first.id}/verify-payment`).set(auth(u1.token)).send(paid.body);
    expect(res.status).toBe(409);
    const { rows } = await pool.query('SELECT status, refund_status FROM bookings WHERE id = $1', [first.id]);
    expect(rows[0]).toEqual({ status: 'expired', refund_status: 'initiated' });
  });

  it('still honours a late payment if nobody took the seats', async () => {
    const { token } = await createUser();
    const { body: booking } = await book(token, [event.seats[0].id]);
    const order = await request(app).post(`/api/bookings/${booking.id}/payment-order`).set(auth(token));
    await expireHold(booking.id);
    const paid = await request(app).post(`/api/payments/mock/${order.body.orderId}/complete`).set(auth(token));
    const res = await request(app).post(`/api/bookings/${booking.id}/verify-payment`).set(auth(token)).send(paid.body);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('confirmed');
  });

  it('confirms via a signed Razorpay webhook and ignores unsigned ones', async () => {
    const { token } = await createUser();
    const { body: booking } = await book(token, [event.seats[0].id]);
    const order = await request(app).post(`/api/bookings/${booking.id}/payment-order`).set(auth(token));
    const body = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_webhook_1', order_id: order.body.orderId } } },
    });
    const sig = crypto.createHmac('sha256', 'test-webhook-secret').update(body).digest('hex');

    const bad = await request(app).post('/api/payments/webhook/razorpay')
      .set('Content-Type', 'application/json').set('X-Razorpay-Signature', 'nope').send(body);
    expect(bad.status).toBe(400);

    const send = () => request(app).post('/api/payments/webhook/razorpay')
      .set('Content-Type', 'application/json').set('X-Razorpay-Signature', sig).send(body);
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200); // gateways retry; must be idempotent

    const res = await request(app).get(`/api/bookings/${booking.id}`).set(auth(token));
    expect(res.body).toMatchObject({ status: 'confirmed', payment_id: 'pay_webhook_1' });
  });

  it('refunds when a paid booking is cancelled', async () => {
    const { token } = await createUser();
    const { body: booking } = await book(token, [event.seats[0].id]);
    await pay(token, booking.id);
    const res = await request(app).post(`/api/bookings/${booking.id}/cancel`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'cancelled', refund_status: 'initiated' });
  });

  it('lets only one of many racing payers win an expired seat', async () => {
    const holder = await createUser();
    const { body: first } = await book(holder.token, [event.seats[0].id]);
    await expireHold(first.id);
    const users = await Promise.all(Array.from({ length: 20 }, () => createUser()));
    const results = await Promise.all(users.map((u) => book(u.token, [event.seats[0].id])));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
  });
});

describe('events search', () => {
  it('filters by text and category', async () => {
    await createEvent(admin.token, { title: 'Jazz Evening', category: 'Music' });
    await createEvent(admin.token, { title: 'Startup Talks', category: 'Tech', venue: 'T-Hub' });
    const byText = await request(app).get('/api/events?q=jazz');
    expect(byText.body.data.map((e) => e.title)).toEqual(['Jazz Evening']);
    const byVenue = await request(app).get('/api/events?q=t-hub');
    expect(byVenue.body.data.map((e) => e.title)).toEqual(['Startup Talks']);
    const byCategory = await request(app).get('/api/events?category=Tech');
    expect(byCategory.body.data).toHaveLength(1);
  });
});
