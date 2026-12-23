/** "2:30 PM", "2pm" or "14:30" -> minutes after midnight, or null. */
export const parseClock = (text: string): number | null => {
  const m = text.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  const half = m[3]?.toLowerCase();
  if (min > 59 || h > 23 || (half && (h < 1 || h > 12)) || (!half && !m[2])) return null;
  if (half) h = (h % 12) + (half === 'pm' ? 12 : 0);
  return h * 60 + min;
};

export const atMinutes = (day: Date, minutes: number) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(minutes / 60), minutes % 60).getTime();

/** Next time the clock shows `minutes`: later today, otherwise tomorrow. */
export const nextOccurrence = (minutes: number, now: number) => {
  const d = new Date(now);
  const today = atMinutes(d, minutes);
  if (today > now) return today;
  d.setDate(d.getDate() + 1);
  return atMinutes(d, minutes);
};

const pad = (n: number) => String(n).padStart(2, '0');
export const toDateInput = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const toTimeInput = (ts: number) => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** Local timestamp from <input type="date"> and <input type="time"> values. */
export const fromInputs = (date: string, time: string): number | null => {
  const ts = new Date(`${date}T${time}`).getTime();
  return date && time && !Number.isNaN(ts) ? ts : null;
};

export const formatClock = (ts: number) =>
  new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export const formatDay = (ts: number, now = Date.now()) => {
  const day = toDateInput(ts);
  const t = new Date(now);
  if (day === toDateInput(now)) return 'Today';
  if (day === toDateInput(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1).getTime())) return 'Tomorrow';
  return new Date(ts).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

export const formatAgo = (ts: number, now = Date.now()) => {
  const min = Math.floor((now - ts) / 60000);
  if (min < 1) return 'now';
  if (min < 60) return `${min}m`;
  if (min < 1440) return `${Math.floor(min / 60)}h`;
  return `${Math.floor(min / 1440)}d`;
};
