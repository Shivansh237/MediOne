import { minutesBetween } from './time.js';

// Fixed checks on what the user entered. They never claim a medicine is safe
// or unsafe; they point out things worth asking a pharmacist about.
//
// plan: [{ name, times, foodTiming, instructions, confidence, replacesTimes }]
// existing: other active medicines that stay as they are.

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const WITH_FOOD = ['with_food', 'after_food'];

export function checkSchedule(plan, existing = []) {
  const flags = [];
  const all = [...plan, ...existing];

  const bySlot = new Map();
  for (const med of all) {
    for (const time of med.times || []) {
      if (!bySlot.has(time)) bySlot.set(time, []);
      bySlot.get(time).push(med);
    }
  }

  for (const [time, meds] of bySlot) {
    const empty = meds.find((m) => m.foodTiming === 'empty_stomach');
    const fed = meds.find((m) => WITH_FOOD.includes(m.foodTiming));
    if (empty && fed) {
      flags.push({
        level: 'caution',
        code: 'FOOD_CLASH',
        medicines: [empty.name, fed.name],
        message: `${empty.name} is for an empty stomach and ${fed.name} is taken with food, both at ${time}. Ask your pharmacist how to space them.`,
      });
    }
    if (meds.length > 4) {
      flags.push({
        level: 'caution',
        code: 'CROWDED_TIME',
        medicines: meds.map((m) => m.name),
        message: `${meds.length} medicines at ${time}. Ask your pharmacist if any can be taken at another time.`,
      });
    }
  }

  plan.forEach((med, i) => {
    const twin =
      plan.find((other, j) => j !== i && sameName(other.name, med.name)) ||
      (!med.replacesTimes && existing.find((other) => sameName(other.name, med.name)));
    if (twin && !flags.some((f) => f.code === 'DUPLICATE' && f.medicines.includes(med.name))) {
      flags.push({
        level: 'caution',
        code: 'DUPLICATE',
        medicines: [med.name],
        message: `You may have ${med.name} listed twice. Ask your pharmacist if both are needed.`,
      });
    }

    if (med.replacesTimes?.length === 1 && med.times?.length === 1) {
      const moved = minutesBetween(med.replacesTimes[0], med.times[0]);
      if (moved > 4 * 60) {
        const hours = Math.round(moved / 30) / 2;
        flags.push({
          level: 'caution',
          code: 'BIG_TIME_CHANGE',
          medicines: [med.name],
          message: `This moves ${med.name} by ${hours} hours. Ask your pharmacist how to switch to the new time.`,
        });
      }
    }

    if (med.foodTiming === 'any' && !med.instructions?.trim()) {
      flags.push({
        level: 'info',
        code: 'NO_INSTRUCTIONS',
        medicines: [med.name],
        message: `No food instructions saved for ${med.name}. Check the label or ask your pharmacist.`,
      });
    }

    if (med.confidence && med.confidence !== 'clear' && med.confidence !== 'not_available') {
      flags.push({
        level: 'caution',
        code: 'HARD_TO_READ',
        medicines: [med.name],
        message: `Part of the prescription for ${med.name} was hard to read. Check it against the paper before approving.`,
      });
    }
  });

  return flags;
}
