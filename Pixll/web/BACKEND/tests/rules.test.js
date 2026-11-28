import { describe, expect, it } from 'vitest';
import { explicitTimes, parseDose, suggestTimes } from '../src/lib/schedule-suggest.js';
import { checkSchedule } from '../src/lib/safety-rules.js';

const routine = { wake: '06:30', breakfast: '08:00', lunch: '13:00', dinner: '20:00', bed: '22:00' };

describe('time suggestions', () => {
  it.each([
    [{ frequency: 'twice daily', timing: 'after breakfast and dinner' }, ['08:30', '20:30']],
    [{ frequency: 'once daily', timing: 'in the morning' }, ['08:00']],
    [{ frequency: 'BD', timing: 'before food' }, ['07:30', '19:30']],
    [{ frequency: 'TDS', timing: '' }, ['08:00', '13:00', '20:00']],
    [{ frequency: 'once daily', timing: 'at night' }, ['22:00']],
    [{ frequency: '', timing: 'Take at 8 AM and 9:30 pm' }, ['08:00', '21:30']],
  ])('%o -> %o', (entry, times) => {
    expect(suggestTimes(entry, routine).times).toEqual(times);
  });

  it('leaves unclear timing for the user to choose', () => {
    expect(suggestTimes({ frequency: 'as directed', timing: '' }, routine)).toMatchObject({
      times: [],
      basis: 'none',
    });
  });

  it('reads 12-hour and 24-hour times', () => {
    expect(explicitTimes('12 pm, 12:15 am and 18:45')).toEqual(['00:15', '12:00', '18:45']);
  });

  it('parses doses', () => {
    expect(parseDose('1 tablet')).toEqual({ quantity: 1, unit: 'tablet' });
    expect(parseDose('½ tab')).toEqual({ quantity: 0.5, unit: 'tablet' });
    expect(parseDose('3 teaspoons')).toEqual({ quantity: 3, unit: 'teaspoon' });
    expect(parseDose('2 tsp')).toEqual({ quantity: 2, unit: 'teaspoon' });
    expect(parseDose('10 ml')).toEqual({ quantity: 10, unit: 'ml' });
  });
});

describe('safety checks', () => {
  it('flags empty-stomach and with-food medicines at the same time', () => {
    const flags = checkSchedule([
      { name: 'A', times: ['08:00'], foodTiming: 'empty_stomach', instructions: 'x' },
      { name: 'B', times: ['08:00'], foodTiming: 'with_food', instructions: 'x' },
    ]);
    expect(flags.map((f) => f.code)).toContain('FOOD_CLASH');
  });

  it('flags a crowded time slot and duplicates', () => {
    const plan = ['A', 'B', 'C', 'D', 'A'].map((name) => ({
      name, times: ['09:00'], foodTiming: 'with_food', instructions: 'x',
    }));
    const codes = checkSchedule(plan).map((f) => f.code);
    expect(codes).toContain('CROWDED_TIME');
    expect(codes).toContain('DUPLICATE');
  });

  it('never says anything is safe', () => {
    const flags = checkSchedule([{ name: 'A', times: ['08:00'], foodTiming: 'any', instructions: '' }]);
    expect(flags.every((f) => !/safe/i.test(f.message))).toBe(true);
  });
});
