import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';

const aiReply = vi.hoisted(() => vi.fn());
vi.mock('../src/services/ai.service.js', () => ({ generateAssistantReply: aiReply }));

import { makeUser, medicine, pool, resetDatabase } from './helpers.js';

let elder;
let amlodipineId;

const fakeAi = {
  reply: 'Here is a simpler schedule for you to review.',
  intent: 'schedule_request',
  medicines: [
    {
      name: 'Atorvastatin', strength: '10 mg', dosage: '1 tablet', frequency: 'once daily',
      timing: 'at bedtime', duration: '', instructions: '', sourceEvidence: 'Tab Atorvastatin 10 mg HS',
      confidence: 'uncertain',
    },
  ],
  scheduleDraft: {
    status: 'proposed',
    entries: [
      { medicineName: 'Amlodipine', dosage: '1 tablet', frequency: 'once daily', timing: 'after dinner', duration: '', sourceEvidence: 'Saved: Once daily' },
      { medicineName: 'Atorvastatin', dosage: '1 tablet', frequency: 'once daily', timing: 'at bedtime', duration: '', sourceEvidence: 'Tab Atorvastatin 10 mg HS' },
    ],
    missingInformation: [],
    userApprovalRequired: true,
  },
  warnings: [],
  missingInformation: [],
  requiresProfessionalReview: false,
};

beforeAll(async () => {
  await resetDatabase();
  elder = await makeUser();
  const res = await elder.agent
    .post(`/api/elders/${elder.user.id}/medications`)
    .send(medicine({ name: 'Amlodipine', strength: '5 mg', instructions: 'Once daily', foodTiming: 'any', schedule: { times: ['14:00'] } }));
  amlodipineId = res.body.id;
  aiReply.mockResolvedValue(fakeAi);
});
afterAll(() => pool.end());

const api = (path) => `/api/elders/${elder.user.id}${path}`;

async function askForDraft() {
  const res = await elder.agent.post(api('/assistant/chat')).field('message', 'Make me a simple schedule').expect(200);
  return res.body.draft;
}

describe('AI schedule drafts', () => {
  it('gives the AI the saved medicines and stores its proposal as a draft', async () => {
    const draft = await askForDraft();
    const context = aiReply.mock.calls[0][0].history[0].content;
    expect(context).toContain('Amlodipine 5 mg');
    expect(context).not.toContain(elder.email);

    expect(draft.status).toBe('PENDING');
    const [amlo, atorva] = draft.entries;
    expect(amlo.matchedMedicationId).toBe(amlodipineId);
    expect(amlo.suggestedTimes).toEqual(['20:30']);
    expect(atorva.matchedMedicationId).toBeNull();
    expect(atorva.suggestedTimes).toEqual(['22:00']);
    expect(draft.flags.map((f) => f.code)).toEqual(
      expect.arrayContaining(['BIG_TIME_CHANGE', 'HARD_TO_READ'])
    );
  });

  it('nothing changes until the user approves', async () => {
    await askForDraft();
    const meds = await elder.agent.get(api('/medications')).expect(200);
    expect(meds.body).toHaveLength(1);
    expect(meds.body[0].schedule.times).toEqual(['14:00']);
  });

  it('approving updates timing only for existing medicines and adds new ones', async () => {
    const draft = await askForDraft();
    const entries = draft.entries.map((e) => ({
      index: e.index,
      name: e.medicineName,
      strength: e.strength,
      doseQuantity: 2, // must not change the saved Amlodipine dose
      doseUnit: e.doseUnit,
      foodTiming: e.foodTiming,
      instructions: e.instructions,
      times: e.suggestedTimes,
    }));

    const res = await elder.agent.post(api(`/drafts/${draft.id}/approve`)).send({ entries }).expect(200);
    const [amlo, atorva] = res.body.medications;
    expect(amlo.id).toBe(amlodipineId);
    expect(amlo.schedule.times).toEqual(['20:30']);
    expect(amlo.doseQuantity).toBe(1);
    expect(atorva.source).toBe('ai_draft');

    const again = await elder.agent.post(api(`/drafts/${draft.id}/approve`)).send({ entries });
    expect(again.status).toBe(409);
  });

  it('refuses to save a medicine without a confirmed time', async () => {
    const draft = await askForDraft();
    const res = await elder.agent
      .post(api(`/drafts/${draft.id}/approve`))
      .send({ entries: [{ index: 0, name: 'Amlodipine', foodTiming: 'any', times: [] }] });
    expect(res.status).toBe(400);
  });

  it('a discarded draft cannot be approved', async () => {
    const draft = await askForDraft();
    await elder.agent.post(api(`/drafts/${draft.id}/discard`)).send({}).expect(200);
    const res = await elder.agent
      .post(api(`/drafts/${draft.id}/approve`))
      .send({ entries: [{ index: 0, name: 'Amlodipine', foodTiming: 'any', times: ['20:30'] }] });
    expect(res.status).toBe(409);
  });

  it('another elder cannot see or approve the draft', async () => {
    const draft = await askForDraft();
    const other = await makeUser();
    await other.agent.get(`/api/elders/${elder.user.id}/drafts/${draft.id}`).expect(403);
  });
});
