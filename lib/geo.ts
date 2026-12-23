import { DFW_LOCATIONS } from '../constants';
import { Location } from '../types';

export interface Place extends Location {
  key: string;
}

const ACRONYMS = new Set(['unt', 'uta', 'utd']);

const placeLabel = (key: string) =>
  ACRONYMS.has(key) ? key.toUpperCase() : key.replace(/\b\w/g, c => c.toUpperCase());

export const PLACES: Place[] = Object.entries(DFW_LOCATIONS).map(([key, p]) => ({
  key,
  name: placeLabel(key),
  address: p.defaultAddress,
  lat: p.lat,
  lng: p.lng,
}));

/** Autocomplete: names that start with the query come first, then other name and address matches. */
export const searchPlaces = (query: string, limit = 5): Place[] => {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const rank = (p: Place) => (p.key.startsWith(q) ? 0 : p.key.includes(q) ? 1 : p.address.toLowerCase().includes(q) ? 2 : 3);
  return PLACES.filter(p => rank(p) < 3).sort((a, b) => rank(a) - rank(b)).slice(0, limit);
};

/** Exact (case-insensitive) lookup. Returns null for unknown text instead of guessing a point. */
export const findPlace = (name: string): Location | null => {
  const key = name.trim().toLowerCase();
  const p = PLACES.find(x => x.key === key);
  return p ? { name: p.name, address: p.address, lat: p.lat, lng: p.lng } : null;
};

export const milesBetween = (a: Location, b: Location) => {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};
