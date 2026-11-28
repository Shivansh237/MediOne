import request from 'supertest';
import app from '../src/app.js';
import { pool } from '../src/lib/db.js';
import { applySchema } from '../src/db/setup.js';
import { createUser } from '../src/services/auth-service.js';

export async function resetDatabase() {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await applySchema();
}

export async function makeUser(overrides = {}) {
  const email = overrides.email ?? `user${Math.random().toString(36).slice(2, 8)}@test.dev`;
  const password = 'correct horse battery';
  const user = await createUser({ email, password, displayName: 'Test User', role: 'ELDER', ...overrides });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password }).expect(200);
  return { user, agent, email, password };
}

export async function link(caregiverId, elderId) {
  await pool.query('INSERT INTO care_relationships (caregiver_id, elder_id) VALUES ($1, $2)', [
    caregiverId,
    elderId,
  ]);
}

export const medicine = (overrides = {}) => ({
  name: 'Metformin',
  strength: '500 mg',
  doseQuantity: 1,
  doseUnit: 'tablet',
  instructions: 'Twice daily after food',
  foodTiming: 'after_food',
  quantityRemaining: 10,
  schedule: { times: ['21:00', '09:00'] },
  ...overrides,
});

export { app, pool, request };
