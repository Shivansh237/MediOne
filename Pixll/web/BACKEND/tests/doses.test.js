import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { makeUser, medicine, pool, resetDatabase } from './helpers.js';
import { addDays, localToday, utcToLocal } from '../src/lib/time.js';

let elder;
let medId;

beforeAll(async () => {
  await resetDatabase();
  elder = await makeUser();
  const res = await elder.agent
    .post(`/api/elders/${elder.user.id}/medications`)
    .send(medicine({ quantityRemaining: 10 }));
  medId = res.body.id;
});
afterAll(() => pool.end());

const api = (path) => `/api/elders/${elder.user.id}${path}`;

// A dose row at a fixed offset from now, independent of the wall clock.
async function doseAt(minutesFromNow, status = 'PENDING') {
  const at = new Date(Date.now() + minutesFromNow * 60000);
  const local = utcToLocal(at, 'Asia/Kolkata');
  const { rows } = await pool.query(
    `INSERT INTO dose_instances (medication_id, elder_id, scheduled_for_utc, local_date, local_time, status)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [medId, elder.user.id, at, local.date, local.time, status]
  );
  return { id: rows[0].id, at, local };
}

const stock = async () =>
  (await pool.query('SELECT quantity_remaining FROM medications WHERE id = $1', [medId])).rows[0]
    .quantity_remaining;

describe('doses', () => {
  it('expands the schedule into tomorrow’s doses', async () => {
    const tomorrow = addDays(localToday('Asia/Kolkata'), 1);
    const res = await elder.agent.get(api(`/doses?date=${tomorrow}`)).expect(200);
    expect(res.body.doses.map((d) => d.time)).toEqual(['09:00', '21:00']);
    expect(res.body.doses.every((d) => d.status === 'PENDING')).toBe(true);
  });

  it('marking taken uses one dose of stock, and undo gives it back', async () => {
    const dose = await doseAt(-20);
    const before = await stock();

    const taken = await elder.agent.post(api(`/doses/${dose.id}`)).send({ status: 'TAKEN' }).expect(200);
    expect(taken.body.status).toBe('TAKEN');
    expect(await stock()).toBe(before - 1);

    await elder.agent.post(api(`/doses/${dose.id}`)).send({ status: 'PENDING' }).expect(200);
    expect(await stock()).toBe(before);
  });

  it('a repeated request with the same key only counts once', async () => {
    const dose = await doseAt(-10);
    const before = await stock();
    const body = { status: 'TAKEN', idempotencyKey: 'tap-1234567890' };
    await elder.agent.post(api(`/doses/${dose.id}`)).send(body).expect(200);
    await elder.agent.post(api(`/doses/${dose.id}`)).send(body).expect(200);
    expect(await stock()).toBe(before - 1);
  });

  it('turns an unmarked dose into missed after the grace period', async () => {
    const dose = await doseAt(-120);
    const res = await elder.agent.get(api(`/doses?date=${dose.local.date}`)).expect(200);
    expect(res.body.doses.find((d) => d.id === dose.id).status).toBe('MISSED');
  });

  it('replays offline taps without double counting', async () => {
    const at = new Date(Date.now() - 15 * 60000);
    at.setSeconds(0, 0);
    const action = {
      medicationId: medId,
      scheduledForUtc: at.toISOString(),
      status: 'TAKEN',
      idempotencyKey: 'offline-abcdef123456',
      loggedAt: new Date().toISOString(),
    };
    const before = await stock();
    const first = await elder.agent.post(api('/doses/sync')).send({ actions: [action] }).expect(200);
    expect(first.body.results[0]).toMatchObject({ ok: true });
    expect(first.body.results[0].dose.source).toBe('offline_sync');

    await elder.agent.post(api('/doses/sync')).send({ actions: [action] }).expect(200);
    expect(await stock()).toBe(before - 1);
  });

  it('will not log a dose days ahead', async () => {
    const dose = await doseAt(60 * 48);
    const res = await elder.agent.post(api(`/doses/${dose.id}`)).send({ status: 'TAKEN' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('TOO_EARLY');
  });

  it('builds the dashboard, adherence and history', async () => {
    const dash = await elder.agent.get(api('/dashboard')).expect(200);
    expect(dash.body).toHaveProperty('progress');
    expect(dash.body.refillAlerts.length).toBeGreaterThanOrEqual(0);

    const adherence = await elder.agent.get(api('/adherence?days=7')).expect(200);
    expect(adherence.body.series).toHaveLength(7);

    const history = await elder.agent.get(api('/history?status=TAKEN')).expect(200);
    expect(history.body.doses.every((d) => d.status === 'TAKEN')).toBe(true);
  });
});
