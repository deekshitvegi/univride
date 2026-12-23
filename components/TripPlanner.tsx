import React, { useMemo, useState } from 'react';
import { Location, Ride, RideType } from '../types';
import { findPlace, searchPlaces } from '../lib/geo';
import { findMatches, RideMatch } from '../lib/matching';
import { parseTrip } from '../lib/parseTrip';
import { formatClock, fromInputs, nextOccurrence, parseClock, toDateInput, toTimeInput } from '../lib/time';
import { firstName, Icon, inputClass, primaryButton } from './ui';

export interface NewTrip {
  type: RideType;
  from: Location;
  to: Location;
  departsAt: number;
  seats: number;
}

interface Props {
  rides: Ride[];
  userId: string;
  onPost: (trip: NewTrip) => Promise<void>;
  onOpenMatch: (ride: Ride) => void;
}

const PlaceInput: React.FC<{ label: string; value: string; placeholder: string; onChange: (v: string) => void }> = ({ label, value, placeholder, onChange }) => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const id = `place-${label.toLowerCase()}`;
  const options = open ? searchPlaces(value) : [];
  const choose = (name: string) => { onChange(name); setOpen(false); };
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">{label}</label>
      <input
        id={id}
        className={inputClass}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={options[active] ? `${id}-${options[active].key}` : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={e => { onChange(e.target.value); setOpen(true); setActive(0); }}
        onKeyDown={e => {
          if (!options.length) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((active + 1) % options.length); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((active - 1 + options.length) % options.length); }
          if (e.key === 'Enter') { e.preventDefault(); choose(options[active].name); }
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {options.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute top-full inset-x-0 mt-1 bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden z-30">
          {options.map((p, i) => (
            <li
              key={p.key}
              id={`${id}-${p.key}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={e => { e.preventDefault(); choose(p.name); }}
              onMouseEnter={() => setActive(i)}
              className={`px-3 py-2 cursor-pointer ${i === active ? 'bg-brand-50' : ''}`}
            >
              <div className="font-semibold text-sm text-slate-900">{p.name}</div>
              <div className="text-xs text-slate-600 truncate">{p.address}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const MatchRow: React.FC<{ match: RideMatch; onOpen: () => void }> = ({ match, onOpen }) => (
  <button type="button" onClick={onOpen} className="w-full flex items-center gap-3 text-left rounded-xl bg-white border border-brand-200 px-3 py-2.5 hover:border-brand-500 transition-colors">
    <span className="text-lg font-bold text-brand-700 tabular-nums w-11 shrink-0">{match.score}%</span>
    <span className="flex-1 min-w-0">
      <span className="block text-sm font-semibold text-slate-900 truncate">{firstName(match.ride.host)}, {match.ride.from.name} to {match.ride.to.name}</span>
      <span className="block text-xs text-slate-600">
        {match.ride.departsAt ? formatClock(match.ride.departsAt) : match.ride.time} · pickup {match.pickupMiles.toFixed(1)} mi from yours
      </span>
    </span>
    <span className="font-semibold text-slate-900 text-sm">${match.ride.price}</span>
  </button>
);

/** Looks up places outside the built-in list with OpenStreetMap, limited to North Texas. */
const geocode = async (text: string): Promise<Location | null> => {
  const known = findPlace(text);
  if (known) return known;
  try {
    const params = new URLSearchParams({ q: text, format: 'json', limit: '1', viewbox: '-97.8,33.6,-96.2,32.3', bounded: '1' });
    const [hit] = await (await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal: AbortSignal.timeout(6000) })).json();
    return hit ? { name: text.trim(), address: hit.display_name, lat: Number(hit.lat), lng: Number(hit.lon) } : null;
  } catch {
    return null;
  }
};

export const TripPlanner: React.FC<Props> = ({ rides, userId, onPost, onOpenMatch }) => {
  const [type, setType] = useState(RideType.REQUEST);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(() => toDateInput(Date.now()));
  const [time, setTime] = useState('');
  const [seats, setSeats] = useState(3);
  const [sentence, setSentence] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const matches = useMemo(() => {
    const a = findPlace(from);
    const b = findPlace(to);
    if (!a || !b || a.name === b.name) return null;
    return findMatches({ type, from: a, to: b, departsAt: fromInputs(date, time) ?? undefined }, rides, userId);
  }, [type, from, to, date, time, rides, userId]);

  const fillFromSentence = async () => {
    if (!sentence.trim()) return;
    setError('');
    const trip = parseTrip(sentence);
    let fromName = trip.from?.name;
    let toName = trip.to?.name;
    let departsAt = trip.departsAt;
    let role = trip.type;
    if ((!fromName || !toName) && import.meta.env.VITE_API_KEY) {
      setBusy(true);
      const { parseRideRequest } = await import('../services/geminiService');
      const ai = await parseRideRequest(sentence);
      fromName ??= ai?.from;
      toName ??= ai?.to;
      role ??= ai?.type;
      const minutes = parseClock(ai?.time ?? '');
      if (!departsAt && minutes !== null) departsAt = nextOccurrence(minutes, Date.now());
      setBusy(false);
    }
    if (!fromName && !toName) {
      setError('No places recognised. Try "Denton to Irving tomorrow 2pm".');
      return;
    }
    if (role) setType(role);
    if (fromName) setFrom(fromName);
    if (toName) setTo(toName);
    if (departsAt) { setDate(toDateInput(departsAt)); setTime(toTimeInput(departsAt)); }
    setSentence('');
  };

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!from.trim() || !to.trim()) return setError('Add a pickup and a drop-off.');
    const departsAt = fromInputs(date, time);
    if (!departsAt) return setError('Pick a date and time.');
    if (departsAt < Date.now()) return setError('That time has already passed.');
    setError('');
    setBusy(true);
    try {
      const a = await geocode(from);
      const b = await geocode(to);
      if (!a || !b) return setError(`Could not find "${(a ? to : from).trim()}" in North Texas. Try a city or a full address.`);
      if (a.lat === b.lat && a.lng === b.lng) return setError('Pickup and drop-off are the same place.');
      await onPost({ type, from: a, to: b, departsAt, seats: type === RideType.OFFER ? seats : 1 });
      setFrom(''); setTo(''); setTime('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={post} noValidate className="space-y-3">
      <div className="flex bg-slate-100 p-1 rounded-xl" role="group" aria-label="Your role">
        {[RideType.REQUEST, RideType.OFFER].map(t => (
          <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)}
            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors ${type === t ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}>
            {t === RideType.REQUEST ? 'I need a ride' : 'I’m driving'}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <input className={inputClass} value={sentence} onChange={e => setSentence(e.target.value)} aria-label="Describe your trip"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); fillFromSentence(); } }}
          placeholder="Denton to Irving tomorrow 2pm" />
        <button type="button" onClick={fillFromSentence} disabled={!sentence.trim() || busy} className="px-3 text-sm font-semibold text-brand-700 disabled:text-slate-500 whitespace-nowrap">Fill in</button>
      </div>

      <div className="flex items-center gap-2 border-t border-slate-200 pt-3">
        <div className="flex-1 space-y-2 min-w-0">
          <PlaceInput label="Pickup" value={from} onChange={setFrom} placeholder="Pickup city or address" />
          <PlaceInput label="Drop-off" value={to} onChange={setTo} placeholder="Drop-off city or address" />
        </div>
        <button type="button" aria-label="Swap pickup and drop-off" onClick={() => { setFrom(to); setTo(from); }} className="p-2.5 rounded-xl text-slate-600 hover:bg-slate-100"><Icon name="swap" /></button>
      </div>

      <div className="flex gap-2">
        <input type="date" aria-label="Date" min={toDateInput(Date.now())} value={date} onChange={e => setDate(e.target.value)} className={`${inputClass} min-w-0`} />
        <input type="time" aria-label="Time" value={time} onChange={e => setTime(e.target.value)} className={`${inputClass} min-w-0`} />
        {type === RideType.OFFER && (
          <select aria-label="Seats available" value={seats} onChange={e => setSeats(Number(e.target.value))} className={`${inputClass} min-w-0`}>
            {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n} {n === 1 ? 'seat' : 'seats'}</option>)}
          </select>
        )}
      </div>

      {matches && matches.length > 0 && (
        <section className="rounded-2xl bg-brand-50 p-3 space-y-2" aria-label="Matches">
          <h3 className="text-sm font-semibold text-brand-900">{type === RideType.REQUEST ? 'Already heading your way' : 'Riders on your route'}</h3>
          {matches.slice(0, 3).map(m => <MatchRow key={m.ride.id} match={m} onOpen={() => onOpenMatch(m.ride)} />)}
        </section>
      )}
      {matches?.length === 0 && <p className="text-sm text-slate-600">No matches yet. Post it so others can find you.</p>}

      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className={`${primaryButton} w-full py-3`}>
        {busy ? 'Working…' : type === RideType.OFFER ? 'Post ride offer' : 'Post ride request'}
      </button>
    </form>
  );
};
