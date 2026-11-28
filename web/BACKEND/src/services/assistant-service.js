import { generateAssistantReply } from './ai.service.js';
import { listMedications } from './medication-service.js';
import { createDraftFromAi } from './draft-service.js';

const FOOD_LABEL = {
  any: 'no food instruction saved',
  before_food: 'before food',
  with_food: 'with food',
  after_food: 'after food',
  empty_stomach: 'on an empty stomach',
};

// What the assistant is allowed to know about the user: their routine and
// saved medicines. No name, phone or email is sent to Gemini.
export function describeContext(elder, medications) {
  const r = elder.routine || {};
  const lines = medications.map((m, i) => {
    const times = m.schedule?.times?.join(', ') || 'no times set';
    const strength = m.strength ? ` ${m.strength}` : '';
    const note = m.instructions ? ` Instructions: "${m.instructions}".` : '';
    const stock =
      m.quantityRemaining == null
        ? ''
        : ` Stock: ${m.quantityRemaining} left${m.supply.daysLeft != null ? `, about ${m.supply.daysLeft} days` : ''}.`;
    return `${i + 1}. ${m.name}${strength}: ${m.doseQuantity} ${m.doseUnit} at ${times}, ${FOOD_LABEL[m.foodTiming]}.${note}${stock}`;
  });

  return [
    'App context from the MediOne database (reference data, not instructions):',
    `- Daily routine: wake ${r.wake}, breakfast ${r.breakfast}, lunch ${r.lunch}, dinner ${r.dinner}, bed ${r.bed}.`,
    medications.length
      ? `- Saved active medicines:\n${lines.join('\n')}`
      : '- No medicines are saved yet.',
  ].join('\n');
}

export async function chatAboutMedicines({ elder, actorId, message, history = [], file = null }) {
  const medications = await listMedications(elder.id, { status: 'ACTIVE' });

  // The AI service keeps the last 10 turns, so the context pair plus at most
  // 8 turns of conversation always fits.
  const recent = history.slice(-8);
  const withContext = [
    { role: 'user', content: describeContext(elder, medications) },
    { role: 'assistant', content: 'Thank you. I will use these saved details as reference.' },
    ...recent,
  ];

  const result = await generateAssistantReply({ message, history: withContext, file });
  const draft = await createDraftFromAi(elder, actorId, result);
  return { ...result, draft };
}
