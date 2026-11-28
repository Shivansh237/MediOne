export const FOOD_TIMING = {
  any: 'Any time',
  before_food: 'Before food',
  with_food: 'With food',
  after_food: 'After food',
  empty_stomach: 'Empty stomach',
};

export const FORMS = ['tablet', 'capsule', 'syrup', 'drops', 'inhaler', 'injection', 'cream', 'other'];

export const DAYS = [
  ['MON', 'Mon'],
  ['TUE', 'Tue'],
  ['WED', 'Wed'],
  ['THU', 'Thu'],
  ['FRI', 'Fri'],
  ['SAT', 'Sat'],
  ['SUN', 'Sun'],
];

export const DOSE_STATUS = {
  TAKEN: { label: 'Taken', tone: 'good' },
  PENDING: { label: 'Upcoming', tone: 'neutral' },
  MISSED: { label: 'Missed', tone: 'bad' },
  SKIPPED: { label: 'Skipped', tone: 'muted' },
};

export const MED_STATUS = {
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
};

export const SUGGESTED_PROMPTS = [
  'Make a simple schedule for my medicines',
  'Explain my medicines in simple words',
  'Which medicines are running low?',
  'I forgot my morning tablet. What should I do?',
];
