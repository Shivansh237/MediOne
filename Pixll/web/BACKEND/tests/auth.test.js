import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { app, makeUser, pool, request, resetDatabase } from './helpers.js';

beforeAll(resetDatabase);
afterAll(() => pool.end());

describe('auth', () => {
  it('rejects a wrong password with a generic message', async () => {
    const { email } = await makeUser();
    const res = await request(app).post('/api/auth/login').send({ email, password: 'wrong password' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('signs in with a cookie and never returns the password hash', async () => {
    const { agent, email } = await makeUser();
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.email).toBe(email);
    expect(me.body.passwordHash).toBeUndefined();
  });

  it('gives the Android app a bearer token', async () => {
    const { email, password } = await makeUser();
    const login = await request(app)
      .post('/api/auth/login')
      .set('X-Client-Platform', 'native')
      .send({ email, password })
      .expect(200);
    expect(login.body.token).toBeTruthy();

    await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`).expect(200);
  });

  it('does not hand the raw token to the website', async () => {
    const { email, password } = await makeUser();
    const login = await request(app).post('/api/auth/login').send({ email, password }).expect(200);
    expect(login.body.token).toBeUndefined();
  });

  it('logout ends every session for that user', async () => {
    const { agent, email, password } = await makeUser();
    const phone = await request(app)
      .post('/api/auth/login')
      .set('X-Client-Platform', 'native')
      .send({ email, password });

    await agent.post('/api/auth/logout').send({}).expect(200);
    await agent.get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Authorization', `Bearer ${phone.body.token}`).expect(401);
  });

  it('registers an elder and refuses a duplicate email', async () => {
    const body = { displayName: 'Kamala', email: 'kamala@test.dev', password: 'a good password' };
    const first = await request(app).post('/api/auth/register').send(body).expect(201);
    expect(first.body.role).toBe('ELDER');
    const again = await request(app).post('/api/auth/register').send(body);
    expect(again.status).toBe(409);
  });

  it('updates the routine and merges settings', async () => {
    const { agent } = await makeUser();
    await agent.patch('/api/auth/me').send({ settings: { theme: 'dark' } }).expect(200);
    const res = await agent
      .patch('/api/auth/me')
      .send({
        settings: { textSize: 'large' },
        routine: { wake: '06:00', breakfast: '07:30', lunch: '12:30', dinner: '19:30', bed: '21:30' },
      })
      .expect(200);
    expect(res.body.settings).toEqual({ theme: 'dark', textSize: 'large' });
    expect(res.body.routine.breakfast).toBe('07:30');
  });
});
