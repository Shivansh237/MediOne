export function formatDay(isoDate, options = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString('en-IN', options);
}

export function shortDay(isoDate) {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short' });
}

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysIso(isoDate, days) {
  const d = new Date(`${isoDate}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
