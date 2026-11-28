import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const aiReply = vi.hoisted(() => {
  process.env.GEMINI_RETRY_DELAYS_MS = '0,0';
  return vi.fn();
});
vi.mock('../src/services/ai.service.js', () => ({ generateAssistantReply: aiReply }));

import { makeUser, resetDatabase } from './helpers.js';

const busy = () => Object.assign(new Error('This model is experiencing high demand.'), { name: 'ApiError', status: 503 });
const badKey = () => Object.assign(new Error('API key not valid.'), { name: 'ApiError', status: 400 });
const answer = {
  reply: 'Here are your medicines in simple words.',
  intent: 'explain',
  medicines: [],
  scheduleDraft: { status: 'not_requested', entries: [], missingInformation: [], userApprovalRequired: false },
  warnings: [],
  missingInformation: [],
  requiresProfessionalReview: false,
};

let elder;
const ask = () => elder.agent.post(`/api/elders/${elder.user.id}/assistant/chat`).field('message', 'Explain my medicines');

beforeAll(async () => {
  await resetDatabase();
  elder = await makeUser();
});

// Braces matter: a function returned from beforeEach runs as a cleanup step.
beforeEach(() => {
  aiReply.mockReset();
});

describe('when Gemini is busy', () => {
  it('waits and tries again instead of showing an error', async () => {
    aiReply.mockRejectedValueOnce(busy()).mockResolvedValueOnce(answer);
    const res = await ask().expect(200);
    expect(res.body.reply).toBe(answer.reply);
    expect(aiReply).toHaveBeenCalledTimes(2);
  });

  it('gives a calm "busy" message if it stays busy', async () => {
    aiReply.mockImplementation(async () => { throw busy(); });
    const res = await ask().expect(503);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    expect(res.body.message).toMatch(/busy/);
    expect(aiReply).toHaveBeenCalledTimes(3);
  });

  it('does not retry errors that will not fix themselves', async () => {
    aiReply.mockImplementation(async () => { throw badKey(); });
    await ask().expect(502);
    expect(aiReply).toHaveBeenCalledTimes(1);
  });
});
