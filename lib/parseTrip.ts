import { Location, RideType } from '../types';
import { findPlace, PLACES } from './geo';
import { atMinutes, nextOccurrence, parseClock } from './time';

export interface ParsedTrip {
  type?: RideType;
  from?: Location;
  to?: Location;
  departsAt?: number;
}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Reads sentences like "Need a ride from Denton to Irving tomorrow at 2:30pm". Works offline. */
export const parseTrip = (input: string, now = Date.now()): ParsedTrip => {
  const text = input.toLowerCase();
  const result: ParsedTrip = {};

  if (/\b(driving|drive|offer|offering|seats?|my car|can take|giving)\b/.test(text)) result.type = RideType.OFFER;
  else if (/\b(need|looking for|want|request)\b/.test(text)) result.type = RideType.REQUEST;

  // Longest names first, blanking each hit so "fort worth" is not matched twice.
  let rest = text;
  const found: { key: string; at: number }[] = [];
  for (const { key } of [...PLACES].sort((a, b) => b.key.length - a.key.length)) {
    const m = rest.match(new RegExp(`\\b${key}\\b`));
    if (!m) continue;
    found.push({ key, at: m.index! });
    rest = rest.slice(0, m.index!) + ' '.repeat(key.length) + rest.slice(m.index! + key.length);
  }
  found.sort((a, b) => a.at - b.at);
  const after = (word: string) => found.find(f => new RegExp(`\\b${word}\\s+$`).test(text.slice(0, f.at)));
  const to = after('to');
  const from = after('from') ?? found.find(f => f !== to);
  const dest = to ?? found.find(f => f !== from);
  if (from) result.from = findPlace(from.key)!;
  if (dest) result.to = findPlace(dest.key)!;

  const clock = text.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm)|\d{1,2}:\d{2})\b/);
  const minutes = clock ? parseClock(clock[1]) : /\bnoon\b/.test(text) ? 720 : null;
  if (minutes !== null) {
    const day = new Date(now);
    const weekday = DAYS.findIndex(d => new RegExp(`\\b${d}\\b`).test(text));
    if (/\btomorrow\b/.test(text)) {
      day.setDate(day.getDate() + 1);
      result.departsAt = atMinutes(day, minutes);
    } else if (weekday >= 0) {
      day.setDate(day.getDate() + ((weekday - day.getDay() + 7) % 7));
      result.departsAt = atMinutes(day, minutes);
      if (result.departsAt <= now) {
        day.setDate(day.getDate() + 7);
        result.departsAt = atMinutes(day, minutes);
      }
    } else if (/\b(today|tonight)\b/.test(text)) result.departsAt = atMinutes(day, minutes);
    else result.departsAt = nextOccurrence(minutes, now);
  }
  return result;
};
