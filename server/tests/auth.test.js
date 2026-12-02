const request = require('supertest');
const { app, pool, resetDb, createUser } = require('./helpers');

beforeEach(resetDb);
afterAll(() => pool.end());

describe('auth', () => {
  it('registers a user and returns a token without the password hash', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Karthik', email: 'K@Example.com', password: 'password123' });
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toEqual({ id: 1, name: 'Karthik', email: 'k@example.com', role: 'user' });
  });

  it('rejects duplicate emails with 409', async () => {
    const body = { name: 'A User', email: 'dup@example.com', password: 'password123' };
    await request(app).post('/api/auth/register').send(body);
    const res = await request(app).post('/api/auth/register').send(body);
    expect(res.status).toBe(409);
  });

  it('validates input', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'nope', password: '1' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects wrong passwords', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Bob', email: 'b@x.com', password: 'password123' });
    const res = await request(app).post('/api/auth/login').send({ email: 'b@x.com', password: 'wrongpass' });
    expect(res.status).toBe(401);
  });

  it('protects /me and accepts a valid token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const { token } = await createUser();
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });

  it('only lets admins create events', async () => {
    const { token } = await createUser();
    const res = await request(app).post('/api/events').set('Authorization', `Bearer ${token}`).send({});
    expect(res.status).toBe(403);
  });
});
