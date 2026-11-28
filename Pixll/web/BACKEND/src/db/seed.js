// Resets the demo accounts with a realistic two weeks of data.
// Run before every rehearsal: npm run seed
// On the server, `npm run seed:daily` runs at start-up and only reseeds when
// the demo data is missing or was made on an earlier day, so the history
// always ends today.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../lib/db.js';
import { applySchema } from './setup.js';
import { addDays, localDateTimeToUtc, localToday } from '../lib/time.js';
import { ensureDosesForDate } from '../services/dose-service.js';

const TZ = 'Asia/Kolkata';
export const ELDER_EMAIL = 'elder@medione.demo';
export const CAREGIVER_EMAIL = 'caregiver@medione.demo';

// Lakshmi's medicines, entered as the doctor wrote them, at scattered times.
// The AI demo turns these 5 reminder times into 3.
const MEDICINES = [
  { name: 'Telmisartan', strength: '40 mg', times: ['07:00'], instructions: 'Once daily in the morning', foodTiming: 'any', quantity: 24 },
  { name: 'Glimepiride', strength: '1 mg', times: ['08:00'], instructions: 'Once daily with breakfast', foodTiming: 'with_food', quantity: 20 },
  { name: 'Metformin', strength: '500 mg', times: ['09:00', '21:30'], instructions: 'Twice daily after breakfast and dinner', foodTiming: 'after_food', quantity: 9 },
  { name: 'Amlodipine', strength: '5 mg', times: ['14:00'], instructions: 'Once daily', foodTiming: 'any', quantity: 30 },
];

// A few slips so the history chart looks like a real fortnight.
const SLIPS = {
  '-11:Metformin:21:30': 'MISSED',
  '-8:Amlodipine:14:00': 'SKIPPED',
  '-5:Telmisartan:07:00': 'MISSED',
  '-3:Metformin:21:30': 'MISSED',
  '-2:Amlodipine:14:00': 'SKIPPED',
};

const HISTORY_DAYS = 14;

export async function seedDemo({ elderPassword, caregiverPassword }) {
  const today = localToday(TZ);
  const start = addDays(today, -HISTORY_DAYS);
  const startedAt = localDateTimeToUtc(start, '00:00', TZ);

  return withTransaction(async (db) => {
    await db.query('DELETE FROM users WHERE email = ANY($1)', [[ELDER_EMAIL, CAREGIVER_EMAIL]]);

    const elderRow = await db.query(
      `INSERT INTO users (email, password_hash, role, display_name, timezone, phone,
                          emergency_contact_name, emergency_contact_phone, routine, settings)
       VALUES ($1, $2, 'ELDER', 'Lakshmi Rao', $3, '+91 90000 11111', 'Arjun Rao (son)',
               '+91 90000 22222', $4, '{"theme":"system","textSize":"large","reminders":true}')
       RETURNING id`,
      [
        ELDER_EMAIL,
        await bcrypt.hash(elderPassword, 12),
        TZ,
        JSON.stringify({ wake: '06:30', breakfast: '08:00', lunch: '13:00', dinner: '20:00', bed: '22:00' }),
      ]
    );
    const elder = { id: elderRow.rows[0].id, timezone: TZ };

    const caregiverRow = await db.query(
      `INSERT INTO users (email, password_hash, role, display_name, timezone, phone)
       VALUES ($1, $2, 'CAREGIVER', 'Arjun Rao', $3, '+91 90000 22222') RETURNING id`,
      [CAREGIVER_EMAIL, await bcrypt.hash(caregiverPassword, 12), TZ]
    );
    await db.query('INSERT INTO care_relationships (caregiver_id, elder_id) VALUES ($1, $2)', [
      caregiverRow.rows[0].id,
      elder.id,
    ]);

    for (const med of MEDICINES) {
      const { rows } = await db.query(
        `INSERT INTO medications (elder_id, name, strength, instructions, food_timing,
                                  quantity_remaining, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $7) RETURNING id`,
        [elder.id, med.name, med.strength, med.instructions, med.foodTiming, med.quantity, startedAt]
      );
      med.id = rows[0].id;
      await db.query(
        `INSERT INTO schedule_rules (medication_id, times, start_date, effective_from)
         VALUES ($1, $2, $3, $4)`,
        [med.id, JSON.stringify(med.times), start, startedAt]
      );

      for (let offset = -HISTORY_DAYS + 1; offset <= -1; offset++) {
        const date = addDays(today, offset);
        for (const time of med.times) {
          const at = localDateTimeToUtc(date, time, TZ);
          const status = SLIPS[`${offset}:${med.name}:${time}`] ?? 'TAKEN';
          const loggedAt = status === 'MISSED' ? null : new Date(+at + (5 + ((offset * 7) % 15)) * 60000);
          await db.query(
            `INSERT INTO dose_instances (medication_id, elder_id, scheduled_for_utc, local_date,
                                         local_time, status, logged_at, logged_by_user_id, source)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [med.id, elder.id, at, date, time, status, loggedAt, status === 'MISSED' ? null : elder.id, status === 'MISSED' ? null : 'app']
          );
        }
      }
    }

    // Today: everything already due is marked taken, the rest is upcoming.
    await ensureDosesForDate(elder, today, db);
    await db.query(
      `UPDATE dose_instances
       SET status = 'TAKEN', logged_at = scheduled_for_utc + interval '8 minutes',
           logged_by_user_id = $1, source = 'app'
       WHERE elder_id = $1 AND local_date = $2 AND scheduled_for_utc < now()`,
      [elder.id, today]
    );

    return { elderId: elder.id, caregiverId: caregiverRow.rows[0].id };
  });
}

// True when the demo elder exists and was created today (demo time zone).
export async function demoIsFresh() {
  const { rows } = await pool.query(
    `SELECT (created_at AT TIME ZONE $2)::date = (now() AT TIME ZONE $2)::date AS fresh
     FROM users WHERE email = $1`,
    [ELDER_EMAIL, TZ]
  );
  return Boolean(rows[0]?.fresh);
}

const runDirectly = process.argv[1]?.endsWith('seed.js');

if (runDirectly) {
  const onlyIfStale = process.argv.includes('--if-stale');
  const elderPassword = process.env.DEMO_ELDER_PASSWORD;
  const caregiverPassword = process.env.DEMO_CAREGIVER_PASSWORD;
  const missing =
    !elderPassword || !caregiverPassword || elderPassword.length < 8 || caregiverPassword.length < 8;

  if (missing) {
    console.error('Set DEMO_ELDER_PASSWORD and DEMO_CAREGIVER_PASSWORD (8+ characters) in .env first.');
    // At start-up this must never stop the server from booting.
    process.exit(onlyIfStale ? 0 : 1);
  }

  applySchema()
    .then(async () => {
      if (onlyIfStale && (await demoIsFresh())) {
        console.log('Demo data is from today; leaving it as it is.');
        return;
      }
      const { elderId } = await seedDemo({ elderPassword, caregiverPassword });
      console.log('Demo data ready.');
      console.log(`  Elder:     ${ELDER_EMAIL}  (Lakshmi Rao, ${elderId})`);
      console.log(`  Caregiver: ${CAREGIVER_EMAIL}  (Arjun Rao)`);
    })
    .catch((error) => {
      console.error('Seed failed:', error.message);
      if (!onlyIfStale) process.exitCode = 1;
    })
    .finally(() => pool.end());
}
