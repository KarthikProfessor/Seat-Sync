const request = require('supertest');
const { app, pool, resetDb, createUser, createEvent } = require('./helpers');

let admin;
beforeEach(async () => {
  await resetDb();
  admin = await createUser({ role: 'admin' });
});
afterAll(() => pool.end());

describe('events', () => {
  it('generates the seat map for a new event', async () => {
    const event = await createEvent(admin.token, { rows: 3, seatsPerRow: 4 });
    expect(event.seats).toHaveLength(12);
    expect(event.seats[0]).toMatchObject({ row_label: 'A', seat_number: 1, booked: false });
    expect(event.seats[11]).toMatchObject({ row_label: 'C', seat_number: 4 });
  });

  it('paginates the event list with seat availability', async () => {
    for (let i = 0; i < 3; i += 1) await createEvent(admin.token, { title: `Event ${i}` });
    const res = await request(app).get('/api/events?page=2&limit=2');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
    expect(res.body.data[0]).toMatchObject({ total_seats: 10, available_seats: 10 });
  });

  it('returns 404 for unknown events and 400 for bad ids', async () => {
    expect((await request(app).get('/api/events/999')).status).toBe(404);
    expect((await request(app).get('/api/events/abc')).status).toBe(400);
  });
});
