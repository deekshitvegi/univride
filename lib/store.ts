import { CURRENT_USER, MOCK_RIDES, SAMPLE_CHATS } from '../constants';
import { ChatMessage, Ride, User } from '../types';
import { nextOccurrence, parseClock } from './time';

export type Threads = Record<string, ChatMessage[]>; // keyed by the other person's user id

const KEYS = { rides: 'uniride_rides', user: 'uniride_user', chats: 'uniride_chats', read: 'uniride_read' } as const;

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) ?? fallback) : fallback;
  } catch {
    return fallback;
  }
};

export const save = (key: keyof typeof KEYS, value: unknown) => {
  try {
    localStorage.setItem(KEYS[key], JSON.stringify(value));
  } catch (e) {
    console.warn('Could not save', key, e); // private mode or storage full
  }
};

const sampleIds = new Set(MOCK_RIDES.map(r => r.id));

/** Adds missing sample rides and keeps unbooked samples in the future so the demo never goes stale. */
export const prepareRides = (stored: Ride[], now: number): Ride[] => {
  const known = new Set(stored.map(r => r.id));
  return [...stored, ...MOCK_RIDES.filter(r => !known.has(r.id))].map(r => {
    if (!sampleIds.has(r.id) || r.status !== 'OPEN' || r.isBookedByCurrentUser) return r;
    if (r.departsAt && r.departsAt > now) return r;
    return { ...r, departsAt: nextOccurrence(parseClock(r.time) ?? 720, now) };
  });
};

/** Earlier versions kept one thread per ride plus one per person. Merge them into one per person. */
export const migrateThreads = (stored: Threads, rides: Ride[]): Threads => {
  const out: Threads = {};
  for (const [key, messages] of Object.entries(stored)) {
    const id = key.startsWith('ride_')
      ? rides.find(r => r.id === key.slice(5))?.host.id
      : key.replace(/^dm_/, '');
    if (!id || !Array.isArray(messages) || messages.length === 0) continue;
    out[id] = [...(out[id] || []), ...messages].sort((a, b) => a.timestamp - b.timestamp);
  }
  return out;
};

export const loadUser = (): User => ({ ...CURRENT_USER, ...read<Partial<User>>(KEYS.user, {}) });
export const loadRides = (now = Date.now()): Ride[] => prepareRides(read<Ride[]>(KEYS.rides, []), now);
export const loadThreads = (rides: Ride[], now = Date.now()): Threads => ({
  ...SAMPLE_CHATS(now),
  ...migrateThreads(read<Threads>(KEYS.chats, {}), rides),
});
export const loadRead = () => read<Record<string, number>>(KEYS.read, {});
