import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const aiReply = vi.hoisted(() => vi.fn());
vi.mock('../src/services/ai.service.js', () => ({ generateAssistantReply: aiReply }));

import { makeUser, medicine, resetDatabase } from './helpers.js';
import { splitReply } from '../src/services/assistant-service.js';

const coldReply = {
  reply: [
    'Summary: You have a cold and fever and want to add Honeytus cough syrup.',
    '',
    'What may help:',
    '- Rest and drink plenty of warm fluids.',
    '- Steam or a warm salt-water gargle can ease a sore throat.',
    '',
    'See a doctor if:',
    '- The fever lasts more than 3 days or goes above 102°F.',
    '- You have trouble breathing or chest pain.',
  ].join('\n'),
  intent: 'other',
  medicines: [
    {
      name: 'Honeytus',
      strength: '',
      dosage: '3 teaspoons',
      frequency: '',
      timing: '',
      duration: '',
      instructions: '',
      sourceEvidence: 'add a dose of 3 honeytus cough syrups',
      confidence: 'clear',
    },
  ],
  scheduleDraft: { status: 'not_requested', entries: [], missingInformation: [], userApprovalRequired: false },
  warnings: [],
  missingInformation: [],
  requiresProfessionalReview: false,
};

let elder;
const api = (path) => `/api/elders/${elder.user.id}${path}`;

beforeAll(async () => {
  await resetDatabase();
  elder = await makeUser();
  await elder.agent.post(api('/medications')).send(medicine({ name: 'Metformin' })).expect(201);
});

// Braces matter: a function returned from beforeEach runs as a cleanup step.
beforeEach(() => {
  aiReply.mockReset();
});

describe('assistant answers', () => {
  it('splits a laid-out reply into summary, what helps and when to see a doctor', () => {
    const parts = splitReply(coldReply.reply);
    expect(parts.summary).toMatch(/cold and fever/);
    expect(parts.care).toHaveLength(2);
    expect(parts.doctor[1]).toMatch(/trouble breathing/);
  });

  it('falls back to plain text when the reply has no layout', () => {
    expect(splitReply('Please ask your pharmacist.')).toBeNull();
  });

  it('asks the model for the layout, and offers the named medicine as a draft to add', async () => {
    aiReply.mockResolvedValue(coldReply);
    const res = await elder.agent
      .post(api('/assistant/chat'))
      .field('message', 'I have cold and fever, I want to add a dose of 3 honeytus cough syrups')
      .expect(200);

    expect(aiReply.mock.calls[0][0].history[0].content).toContain('What may help:');
    expect(res.body.sections.summary).toMatch(/Honeytus/);
    expect(res.body.draft.entries).toHaveLength(1);
    expect(res.body.draft.entries[0]).toMatchObject({ medicineName: 'Honeytus', matchedMedicationId: null });

    // Nothing is added until the person approves, with a time they choose.
    const before = await elder.agent.get(api('/medications')).expect(200);
    expect(before.body.map((m) => m.name)).not.toContain('Honeytus');

    const entry = res.body.draft.entries[0];
    await elder.agent
      .post(api(`/drafts/${res.body.draft.id}/approve`))
      .send({ entries: [{ index: 0, name: entry.medicineName, doseQuantity: 3, doseUnit: 'teaspoon', times: ['21:00'] }] })
      .expect(200);
    const after = await elder.agent.get(api('/medications')).expect(200);
    expect(after.body.map((m) => m.name)).toContain('Honeytus');
  });

  it('does not offer to add a medicine that is already saved, or when nobody asked', async () => {
    aiReply.mockResolvedValue({
      ...coldReply,
      medicines: [{ ...coldReply.medicines[0], name: 'Metformin' }],
    });
    const saved = await elder.agent.post(api('/assistant/chat')).field('message', 'Can I add Metformin?').expect(200);
    expect(saved.body.draft).toBeNull();

    aiReply.mockResolvedValue(coldReply);
    const question = await elder.agent.post(api('/assistant/chat')).field('message', 'What is Honeytus for?').expect(200);
    expect(question.body.draft).toBeNull();
  });
});
