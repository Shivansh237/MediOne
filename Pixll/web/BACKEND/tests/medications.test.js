import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { link, makeUser, medicine, pool, resetDatabase } from './helpers.js';

let elder;

beforeAll(async () => {
  await resetDatabase();
  elder = await makeUser();
});
afterAll(() => pool.end());

const base = () => `/api/elders/${elder.user.id}/medications`;

describe('medicines', () => {
  it('adds a medicine with sorted times and works out the supply', async () => {
    const res = await elder.agent.post(base()).send(medicine()).expect(201);
    expect(res.body.schedule.times).toEqual(['09:00', '21:00']);
    // 10 tablets at 2 a day = 5 days, which is at the default threshold of 5.
    expect(res.body.supply).toMatchObject({ daysLeft: 5, refillAlert: true });
  });

  it('explains what is wrong with bad input', async () => {
    const res = await elder.agent
      .post(base())
      .send(medicine({ schedule: { times: ['25:00'] } }));
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/24-hour/);
  });

  it('lists, searches and filters', async () => {
    await elder.agent.post(base()).send(medicine({ name: 'Amlodipine', schedule: { times: ['14:00'] } }));
    const all = await elder.agent.get(base()).expect(200);
    expect(all.body.map((m) => m.name)).toEqual(['Amlodipine', 'Metformin']);

    const found = await elder.agent.get(`${base()}?search=met`).expect(200);
    expect(found.body).toHaveLength(1);
  });

  it('pauses, refills and reschedules', async () => {
    const created = await elder.agent.post(base()).send(medicine({ name: 'Telmisartan', schedule: { times: ['07:00'] } }));
    const id = created.body.id;

    const paused = await elder.agent.patch(`${base()}/${id}/status`).send({ status: 'PAUSED' }).expect(200);
    expect(paused.body.status).toBe('PAUSED');

    const refilled = await elder.agent.post(`${base()}/${id}/refill`).send({ quantityAdded: 30 }).expect(200);
    expect(refilled.body.quantityRemaining).toBe(40);

    const moved = await elder.agent.patch(`${base()}/${id}`).send({ schedule: { times: ['08:00'] } }).expect(200);
    expect(moved.body.schedule.times).toEqual(['08:00']);
  });

  it('keeps elders out of each other’s records', async () => {
    const other = await makeUser();
    await other.agent.get(base()).expect(403);
  });

  it('lets a linked caregiver in, but not an unlinked one', async () => {
    const linked = await makeUser({ role: 'CAREGIVER' });
    const stranger = await makeUser({ role: 'CAREGIVER' });
    await link(linked.user.id, elder.user.id);

    await linked.agent.get(base()).expect(200);
    await stranger.agent.get(base()).expect(403);

    const summary = await linked.agent.get('/api/caregiver/elders').expect(200);
    expect(summary.body[0].id).toBe(elder.user.id);
  });

  it('rejects ids that are not uuids', async () => {
    await elder.agent.get(`${base()}/not-a-uuid`).expect(400);
  });

  it('deletes a medicine added by mistake, but never one with history', async () => {
    const mistake = await elder.agent.post(base()).send(medicine({ name: 'Typo-cillin' })).expect(201);
    expect(mistake.body.canDelete).toBe(true);
    await elder.agent.delete(`${base()}/${mistake.body.id}`).expect(200);
    await elder.agent.get(`${base()}/${mistake.body.id}`).expect(404);

    const real = await elder.agent.post(base()).send(medicine({ name: 'Losartan' })).expect(201);
    // One dose already taken, as if logged earlier today.
    await pool.query(
      `INSERT INTO dose_instances (medication_id, elder_id, scheduled_for_utc, local_date, local_time, status, logged_at)
       VALUES ($1, $2, now() - interval '1 hour', current_date, '09:00', 'TAKEN', now())`,
      [real.body.id, elder.user.id]
    );
    const after = await elder.agent.get(`${base()}/${real.body.id}`).expect(200);
    expect(after.body.canDelete).toBe(false);

    const refused = await elder.agent.delete(`${base()}/${real.body.id}`).expect(409);
    expect(refused.body.error.code).toBe('HAS_HISTORY');
  });

  it('lets family look but not change anything', async () => {
    const family = await makeUser({ role: 'CAREGIVER' });
    await link(family.user.id, elder.user.id);
    const { body: list } = await family.agent.get(base()).expect(200);
    const id = list[0].id;

    await family.agent.post(base()).send(medicine({ name: 'Sneaky' })).expect(403);
    await family.agent.patch(`${base()}/${id}`).send({ instructions: 'changed' }).expect(403);
    await family.agent.patch(`${base()}/${id}/status`).send({ status: 'PAUSED' }).expect(403);
    await family.agent.delete(`${base()}/${id}`).expect(403);
    await family.agent.post(`/api/elders/${elder.user.id}/doses/sync`).send({ actions: [] }).expect(403);
  });
});
