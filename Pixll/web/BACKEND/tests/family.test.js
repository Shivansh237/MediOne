import { beforeAll, describe, expect, it } from 'vitest';
import { app, makeUser, pool, request, resetDatabase } from './helpers.js';

let elder;
let caregiver;

beforeAll(async () => {
  await resetDatabase();
  elder = await makeUser({ displayName: 'Lakshmi' });
  caregiver = await makeUser({ role: 'CAREGIVER', displayName: 'Arjun' });
});

describe('family linking', () => {
  it('lets someone sign up as a family member', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ displayName: 'Meera', email: 'meera@test.dev', password: 'long enough pw', role: 'CAREGIVER' })
      .expect(201);
    expect(res.body.role).toBe('CAREGIVER');
  });

  it('only the elder can make a code', async () => {
    const id = elder.user.id;
    await caregiver.agent.post(`/api/elders/${id}/family/invite`).expect(403);

    const res = await elder.agent.post(`/api/elders/${id}/family/invite`).expect(201);
    expect(res.body.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(new Date(res.body.expiresAt) > new Date()).toBe(true);
  });

  it('links with a code typed in any style, and the code works only once', async () => {
    const id = elder.user.id;
    const { body } = await elder.agent.post(`/api/elders/${id}/family/invite`).expect(201);
    const typed = `${body.code.slice(0, 3).toLowerCase()} ${body.code.slice(3)}`;

    const linked = await caregiver.agent.post('/api/caregiver/link').send({ code: typed }).expect(201);
    expect(linked.body).toMatchObject({ elderId: id, displayName: 'Lakshmi' });

    // The caregiver can now see the elder's day...
    await caregiver.agent.get(`/api/elders/${id}/dashboard`).expect(200);
    const list = await caregiver.agent.get('/api/caregiver/elders').expect(200);
    expect(list.body.map((e) => e.id)).toContain(id);

    // ...and the elder sees who is linked.
    const family = await elder.agent.get(`/api/elders/${id}/family`).expect(200);
    expect(family.body.caregivers.map((c) => c.displayName)).toEqual(['Arjun']);

    const other = await makeUser({ role: 'CAREGIVER' });
    const reused = await other.agent.post('/api/caregiver/link').send({ code: body.code }).expect(404);
    expect(reused.body.error.code).toBe('INVALID_CODE');
  });

  it('a new code replaces the old one, and expired codes are refused', async () => {
    const id = elder.user.id;
    const first = await elder.agent.post(`/api/elders/${id}/family/invite`).expect(201);
    const second = await elder.agent.post(`/api/elders/${id}/family/invite`).expect(201);

    const late = await makeUser({ role: 'CAREGIVER' });
    await late.agent.post('/api/caregiver/link').send({ code: first.body.code }).expect(404);

    await pool.query(`UPDATE care_invites SET expires_at = now() - interval '1 minute'`);
    const expired = await late.agent.post('/api/caregiver/link').send({ code: second.body.code }).expect(410);
    expect(expired.body.error.code).toBe('CODE_EXPIRED');
  });

  it('the elder can remove a caregiver, who then loses access', async () => {
    const id = elder.user.id;
    await elder.agent.delete(`/api/elders/${id}/family/${caregiver.user.id}`).expect(200);
    await caregiver.agent.get(`/api/elders/${id}/dashboard`).expect(403);
    const family = await elder.agent.get(`/api/elders/${id}/family`).expect(200);
    expect(family.body.caregivers).toEqual([]);
  });

  it('elders cannot use the caregiver link endpoint', async () => {
    await elder.agent.post('/api/caregiver/link').send({ code: 'ABC234' }).expect(403);
  });
});
