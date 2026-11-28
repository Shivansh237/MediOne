import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';

dayjs.extend(utc);
dayjs.extend(timezone);

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

// Servers run in UTC, so "today" must always be computed in the user's timezone.
export function localToday(tz = DEFAULT_TIMEZONE) {
  return dayjs().tz(tz).format('YYYY-MM-DD');
}

export function localDateTimeToUtc(date, time, tz = DEFAULT_TIMEZONE) {
  return dayjs.tz(`${date}T${time}:00`, tz).toDate();
}

export function utcToLocal(instant, tz = DEFAULT_TIMEZONE) {
  const local = dayjs(instant).tz(tz);
  return { date: local.format('YYYY-MM-DD'), time: local.format('HH:mm') };
}

export function weekdayOf(date) {
  return WEEKDAYS[dayjs.utc(date).day()];
}

export function addDays(date, days) {
  return dayjs.utc(date).add(days, 'day').format('YYYY-MM-DD');
}

export function minutesBetween(timeA, timeB) {
  const toMinutes = (value) => {
    const [hours, minutes] = value.split(':').map(Number);
    return hours * 60 + minutes;
  };
  return Math.abs(toMinutes(timeA) - toMinutes(timeB));
}

export function isValidTimezone(tz) {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
