import React from 'react';
import { Ride, RideType, User } from '../types';
import { RideMatch } from '../lib/matching';
import { isActive, isDriving, isPast } from '../lib/rides';
import { formatClock, formatDay } from '../lib/time';
import { Avatar, ConfirmButton, firstName, Icon, primaryButton, quietButton, trustTone } from './ui';

export interface RideCardProps {
  ride: Ride;
  me: User;
  matches?: RideMatch[]; // for rides I posted
  onChat: (ride: Ride) => void;
  onBook: (ride: Ride) => void;
  onViewProfile: (user: User) => void;
  onCancel: (ride: Ride) => void;
  onSelect?: (ride: Ride) => void;
}

const mapsUrl = ({ from, to }: Ride) =>
  `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=driving`;

export const RideCard: React.FC<RideCardProps> = ({ ride, me, matches, onChat, onBook, onViewProfile, onCancel, onSelect }) => {
  const isOffer = ride.type === RideType.OFFER;
  const isHost = ride.host.id === me.id;
  const booked = !!ride.isBookedByCurrentUser;
  const active = isActive(ride);
  const past = isPast(ride);
  const status = ride.status === 'COMPLETED' ? 'Completed' : ride.status === 'CANCELLED' ? 'Cancelled' : booked ? 'Booked by you' : past ? 'Departed' : ride.status === 'BOOKED' ? 'Full' : null;
  const facts = [
    ride.tripDistance > 0 && `${Math.round(ride.tripDistance)} mi`,
    ride.tripDuration,
    isOffer && active && `${ride.seats} ${ride.seats === 1 ? 'seat' : 'seats'} left`,
  ].filter(Boolean);

  return (
    <article className="bg-white rounded-2xl border border-slate-200 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">
          {ride.departsAt ? `${formatDay(ride.departsAt)}, ${formatClock(ride.departsAt)}` : ride.time}
        </p>
        <p className="text-lg font-bold text-slate-900 tabular-nums">${ride.price}{isOffer && <span className="text-xs font-normal text-slate-600"> /seat</span>}</p>
      </div>

      <button type="button" onClick={() => onSelect?.(ride)} disabled={!onSelect} className="mt-2 w-full flex gap-3 text-left" aria-label={onSelect && `Show ${ride.from.name} to ${ride.to.name} on the map`}>
        <span className="flex flex-col items-center py-1.5" aria-hidden="true">
          <span className={`w-2.5 h-2.5 rounded-full border-2 ${isOffer ? 'border-emerald-600' : 'border-violet-600'}`} />
          <span className={`flex-1 my-0.5 border-l-2 ${isOffer ? 'border-emerald-300' : 'border-dashed border-violet-300'}`} />
          <span className={`w-2.5 h-2.5 rounded-full ${isOffer ? 'bg-emerald-600' : 'bg-violet-600'}`} />
        </span>
        <span className="min-w-0 space-y-1 text-[15px] font-medium text-slate-900">
          <span className="block truncate">{ride.from.name}</span>
          <span className="block truncate">{ride.to.name}</span>
        </span>
      </button>

      <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
        <span className={`font-semibold ${isOffer ? 'text-emerald-700' : 'text-violet-700'}`}>{isOffer ? 'Driver' : 'Needs a ride'}</span>
        {facts.map(f => <span key={String(f)}>· {f}</span>)}
        <a href={mapsUrl(ride)} target="_blank" rel="noreferrer" className="ml-auto font-semibold text-brand-700 hover:underline">Directions</a>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-3">
        <button type="button" onClick={() => onViewProfile(ride.host)} className="flex items-center gap-3 min-w-0 text-left flex-1">
          <Avatar user={ride.host} className="w-10 h-10 text-sm" />
          <span className="min-w-0">
            <span className="flex items-center gap-1 text-sm font-semibold text-slate-900">
              <span className="truncate">{isHost ? 'You' : ride.host.name}</span>
              {ride.host.isVerifiedStudent && <span title="Verified student" className="text-brand-600"><Icon name="check" className="w-4 h-4" /></span>}
            </span>
            <span className="block text-xs text-slate-600 truncate">
              {ride.host.university} · <span className={`font-semibold ${trustTone(ride.host.trustScore)}`}>{ride.host.trustScore} trust</span>
            </span>
          </span>
        </button>
        {status && <span className={`text-xs font-semibold rounded-full px-2.5 py-1 whitespace-nowrap ${booked && active ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-700'}`}>{status}</span>}
      </div>

      {active && booked && !isDriving(ride, me.id) && ride.verificationCode && (
        <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center justify-between gap-3 text-amber-900">
          <span className="text-xs">Your PIN. Give it to the driver when you arrive.</span>
          <span className="font-mono text-lg font-bold tracking-widest">{ride.verificationCode}</span>
        </div>
      )}

      {isHost && active && !past && matches && (
        matches.length > 0 ? (
          <ul className="mt-3 space-y-1.5">
            {matches.slice(0, 3).map(m => (
              <li key={m.ride.id}>
                <button type="button" onClick={() => onChat(m.ride)} className="w-full flex items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-left hover:bg-brand-100 transition-colors">
                  <span className="truncate text-slate-900"><b className="text-brand-700">{m.score}% match</b> {firstName(m.ride.host)}, {m.ride.departsAt ? formatClock(m.ride.departsAt) : m.ride.time}</span>
                  <span className="font-semibold text-brand-700">Message</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm text-slate-600">No matches yet.</p>
      )}

      {active && (
        <div className="mt-3 flex gap-2">
          {isHost ? (
            <ConfirmButton label="Cancel ride" onConfirm={() => onCancel(ride)} className="flex-1" />
          ) : booked ? (
            <>
              <button type="button" onClick={() => onChat(ride)} className={`${primaryButton} flex-1`}>Open chat</button>
              <ConfirmButton label="Cancel booking" onConfirm={() => onCancel(ride)} />
            </>
          ) : (
            <>
              <button type="button" onClick={() => onChat(ride)} className={quietButton}>Message</button>
              <button type="button" onClick={() => onBook(ride)} disabled={ride.status === 'BOOKED' || past} className={`${primaryButton} flex-1`}>
                {isOffer ? 'Join ride' : 'Give ride'}
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
};
