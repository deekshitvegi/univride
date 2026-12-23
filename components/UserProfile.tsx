import React, { useState } from 'react';
import { Ride, User } from '../types';
import { MOCK_RIDE_HISTORY } from '../constants';
import { toDateInput } from '../lib/time';
import { Avatar, firstName, Icon, inputClass, primaryButton, quietButton, trustTone } from './ui';

interface Props {
  user: User;
  isMe: boolean;
  rides: Ride[];
  onBack?: () => void;
  onUpdate: (user: User) => void;
  onChat: (user: User) => void;
}

const rideDate = (r: Ride) =>
  r.date ?? (r.departsAt ? new Date(`${toDateInput(r.departsAt)}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : r.time);

export const UserProfile: React.FC<Props> = ({ user, isMe, rides, onBack, onUpdate, onChat }) => {
  const [draft, setDraft] = useState<User | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  const history = [
    ...rides
      .filter(r => (r.status === 'COMPLETED' || r.status === 'CANCELLED') && (r.host.id === user.id || r.passenger?.id === user.id || (isMe && r.isBookedByCurrentUser)))
      .sort((a, b) => (b.completedAt ?? b.departsAt ?? 0) - (a.completedAt ?? a.departsAt ?? 0)),
    ...MOCK_RIDE_HISTORY.filter(r => r.host.id === user.id),
  ];

  const locate = () => {
    if (!navigator.geolocation) return setError('This browser cannot share your location.');
    setError('');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const { latitude: lat, longitude: lng } = coords;
      let name = 'Current location';
      let address = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      try {
        const data = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)).json();
        if (data?.display_name) {
          const a = data.address ?? {};
          name = a.building || a.amenity || a.road || a.suburb || a.city || name;
          address = data.display_name;
        }
      } catch { /* the coordinates are enough */ }
      setDraft(d => d && { ...d, location: { name, address, lat, lng } });
      setLocating(false);
    }, () => {
      setError('Location is blocked. Allow it in your browser settings and try again.');
      setLocating(false);
    }, { timeout: 15000 });
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (!draft.name.trim()) return setError('Add your name.');
    onUpdate({ ...draft, name: draft.name.trim() });
    setDraft(null);
    setError('');
  };

  return (
    <div className="h-full overflow-y-auto px-5 pt-6 pb-24 md:pb-6">
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-1 -ml-1">
          {onBack && <button type="button" onClick={onBack} aria-label="Back" className="p-2 -ml-1 rounded-full text-slate-700 hover:bg-slate-100"><Icon name="back" /></button>}
          <Avatar user={draft ?? user} className="w-20 h-20 text-2xl" />
        </div>
        {isMe && !draft && <button type="button" onClick={() => setDraft(user)} className={quietButton}>Edit</button>}
      </div>

      {draft ? (
        <form onSubmit={save} className="mt-4 space-y-3">
          {([['Name', draft.name, 'name'], ['University', draft.university ?? '', 'university']] as const).map(([label, value, key]) => (
            <label key={key} className="block text-sm font-medium text-slate-700">{label}
              <input className={`${inputClass} mt-1`} value={value} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
            </label>
          ))}
          <label className="block text-sm font-medium text-slate-700">Bio
            <textarea rows={3} className={`${inputClass} mt-1 resize-none`} value={draft.bio ?? ''} onChange={e => setDraft({ ...draft, bio: e.target.value })} />
          </label>
          <div>
            <p className="text-sm font-medium text-slate-700">Home base</p>
            <div className="mt-1 flex items-center gap-3">
              <p className="flex-1 min-w-0 text-sm text-slate-900 truncate">{draft.location.name}</p>
              <button type="button" onClick={locate} disabled={locating} className={quietButton}>{locating ? 'Locating…' : 'Use my location'}</button>
            </div>
          </div>
          {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className={`${primaryButton} flex-1`}>Save</button>
            <button type="button" onClick={() => { setDraft(null); setError(''); }} className={quietButton}>Discard</button>
          </div>
        </form>
      ) : (
        <>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{user.name}</h1>
          <p className="text-slate-600">{user.university}{user.isVerifiedStudent && ', verified student'}</p>
          {user.bio && <p className="mt-3 text-slate-800">{user.bio}</p>}
          <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-600"><Icon name="pin" className="w-4 h-4 shrink-0" />{user.location.name}</p>
          {!isMe && <button type="button" onClick={() => onChat(user)} className={`${primaryButton} w-full mt-4`}>Message {firstName(user)}</button>}
        </>
      )}

      <dl className="mt-6 grid grid-cols-3 border-y border-slate-200 divide-x divide-slate-200">
        {([['Trust score', user.trustScore, trustTone(user.trustScore)], ['Rides', user.ridesCompleted, 'text-slate-900'], ['Cancelled', user.cancellations, 'text-slate-900']] as const).map(([label, value, tone]) => (
          <div key={label} className="flex flex-col-reverse py-3 px-3 first:pl-0">
            <dt className="text-xs text-slate-600">{label}</dt>
            <dd className={`text-2xl font-bold tabular-nums ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-6 text-lg font-bold text-slate-900">Ride history</h2>
      {history.length === 0 && <p className="mt-1 text-sm text-slate-600">No finished rides yet.</p>}
      <ul className="divide-y divide-slate-100">
        {history.map(r => (
          <li key={r.id} className="py-3 flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-900 truncate">{r.from.name} to {r.to.name}</span>
              <span className={`block text-xs ${r.status === 'CANCELLED' ? 'text-red-700' : 'text-slate-600'}`}>{rideDate(r)}, {r.status === 'CANCELLED' ? 'cancelled' : 'completed'}</span>
            </span>
            <span className="text-sm font-semibold text-slate-900 tabular-nums">${r.price}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
