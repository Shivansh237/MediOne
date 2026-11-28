// Turns the AI's free-text timing ("twice daily after food", "8 AM and 8 PM")
// into clock times the user can confirm. This is plain rules, not AI: explicit
// times win; otherwise meal words map onto the user's own routine. Anything we
// can't place is left empty for the user to fill in.

const DEFAULT_ROUTINE = { wake: '07:00', breakfast: '08:00', lunch: '13:00', dinner: '20:00', bed: '22:00' };

const pad = (n) => String(n).padStart(2, '0');

function shift(time, minutes) {
  const [h, m] = time.split(':').map(Number);
  const total = (h * 60 + m + minutes + 24 * 60) % (24 * 60);
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

export function explicitTimes(text) {
  const found = [];
  const re = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/gi;
  let match;
  while ((match = re.exec(text))) {
    let hours = Number(match[1]);
    const minutes = Number(match[2] || 0);
    const pm = match[3].toLowerCase().startsWith('p');
    if (hours < 1 || hours > 12 || minutes > 59) continue;
    if (pm && hours !== 12) hours += 12;
    if (!pm && hours === 12) hours = 0;
    found.push(`${pad(hours)}:${pad(minutes)}`);
  }
  const twentyFour = /\b([01]\d|2[0-3]):([0-5]\d)\b(?!\s*[ap]\.?m)/gi;
  while ((match = twentyFour.exec(text))) found.push(`${match[1]}:${match[2]}`);
  return [...new Set(found)].sort();
}

function timesPerDay(text) {
  if (/\b(qid|four times|4 times)\b/.test(text)) return 4;
  if (/\b(tds|tid|thrice|three times|3 times)\b/.test(text)) return 3;
  if (/\b(bd|bid|twice|two times|2 times)\b|1-0-1/.test(text)) return 2;
  if (/\b(od|once|one time|daily|every day|at night|bedtime|hs)\b|1-0-0|0-0-1/.test(text)) return 1;
  return 0;
}

export function suggestTimes(entry, routine = DEFAULT_ROUTINE) {
  const r = { ...DEFAULT_ROUTINE, ...(routine || {}) };
  const text = [entry.frequency, entry.timing, entry.instructions, entry.dosage]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const explicit = explicitTimes(text);
  if (explicit.length) {
    return { times: explicit, basis: 'explicit', reason: 'Times written on the prescription.' };
  }

  const after = /\bafter (food|meals?|breakfast|lunch|dinner)\b|\bpc\b/.test(text);
  const before = /\bbefore (food|meals?|breakfast|lunch|dinner)\b|\bac\b|empty stomach/.test(text);
  const meal = (time) => (after ? shift(time, 30) : before ? shift(time, -30) : time);
  const mentionsFood = after || before || /\bwith (food|meals?|breakfast|lunch|dinner)\b/.test(text);
  const mealNote = after ? 'after' : before ? 'before' : 'with';

  // Slots named in the text ("morning", "night", "after lunch").
  const named = [];
  if (/\b(morning|breakfast)\b/.test(text)) named.push(meal(r.breakfast));
  if (/\b(afternoon|lunch|noon)\b/.test(text)) named.push(meal(r.lunch));
  if (/\b(evening|dinner|supper)\b/.test(text)) named.push(meal(r.dinner));
  if (/\b(bedtime|at night|night|hs)\b/.test(text) && !/\bdinner\b/.test(text)) named.push(r.bed);

  const perDay = timesPerDay(text);
  if (named.length && (!perDay || named.length === perDay)) {
    return {
      times: [...new Set(named)].sort(),
      basis: 'routine',
      reason: 'Matched to your daily routine. Please check these times.',
    };
  }

  const slots = {
    1: [meal(r.breakfast)],
    2: [meal(r.breakfast), meal(r.dinner)],
    3: [meal(r.breakfast), meal(r.lunch), meal(r.dinner)],
    4: ['08:00', '12:00', '16:00', '20:00'],
  }[perDay];
  if (slots) {
    const label = { 1: 'Once a day', 2: 'Twice a day', 3: 'Three times a day', 4: 'Four times a day' }[perDay];
    return {
      times: slots,
      basis: 'routine',
      reason:
        perDay === 4
          ? `${label}: spread evenly through the day. Please check these times.`
          : mentionsFood
            ? `${label}: placed ${mealNote} your meals from your routine. Please check these times.`
            : `${label}: placed at your usual meal times. Please check these times.`,
    };
  }

  return { times: [], basis: 'none', reason: 'The timing is not clear. Please choose the times.' };
}

// "1 tablet", "½ tab", "10 ml" -> { quantity, unit }
export function parseDose(text = '') {
  const cleaned = text.toLowerCase().replace('½', '0.5').replace('¼', '0.25');
  const match = cleaned.match(
    /(\d+(?:\.\d+)?)\s*(tablespoons?|tbsp|teaspoons?|tsp|spoons?|tablets?|tabs?|capsules?|caps?|ml|drops?|puffs?|units?|sachets?)?/
  );
  if (!match) return { quantity: 1, unit: 'tablet' };
  const quantity = Number(match[1]) || 1;
  const raw = match[2] || 'tablet';
  // Syrups are usually measured in spoons: "2 tsp", "1 teaspoon".
  const unit = /^(tablespoon|tbsp)/.test(raw)
    ? 'tablespoon'
    : /^(teaspoon|tsp|spoon)/.test(raw)
      ? 'teaspoon'
      : raw.startsWith('tab')
        ? 'tablet'
        : raw.startsWith('cap')
          ? 'capsule'
          : raw.replace(/s$/, '');
  return { quantity: quantity > 0 && quantity <= 100 ? quantity : 1, unit };
}

export function guessFoodTiming(text = '') {
  const t = text.toLowerCase();
  if (/empty stomach/.test(t)) return 'empty_stomach';
  if (/\bbefore (food|meals?|breakfast|lunch|dinner)\b/.test(t)) return 'before_food';
  if (/\bafter (food|meals?|breakfast|lunch|dinner)\b/.test(t)) return 'after_food';
  if (/\bwith (food|meals?|breakfast|lunch|dinner|milk)\b/.test(t)) return 'with_food';
  return 'any';
}
