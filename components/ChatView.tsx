import React, { useEffect, useRef, useState } from 'react';
import { ChatMessage, Ride, RideType, User } from '../types';
import { isActive, isDriving } from '../lib/rides';
import { formatClock, formatDay } from '../lib/time';
import { Avatar, ConfirmButton, firstName, Icon, inputClass, primaryButton } from './ui';

interface Props {
  me: User;
  other: User;
  ride: Ride | null;
  messages: ChatMessage[];
  booking: 'none' | 'waiting' | 'accepted';
  onBack: () => void;
  onViewProfile: (user: User) => void;
  onSend: (text: string) => void;
  onConfirmBooking: () => void;
  onCancelBooking: (ride: Ride) => void;
  onAskPin: (ride: Ride) => void;
  onComplete: (ride: Ride, pin: string) => string | null; // error text, or null when done
}

const quickReplies = (ride: Ride | null, name: string) =>
  !ride ? [`Hi ${name}!`, 'Are you driving this week?']
  : ride.isBookedByCurrentUser ? ['I’m on my way', 'Running 5 minutes late', 'Where should we meet?']
  : ride.type === RideType.OFFER ? ['Is this ride still available?', 'Where is the pickup spot?', 'Do you have room for a bag?']
  : ['I can drive you', 'Where should I pick you up?', 'Is the time flexible?'];

export const ChatView: React.FC<Props> = ({ me, other, ride, messages, booking, onBack, onViewProfile, onSend, onConfirmBooking, onCancelBooking, onAskPin, onComplete }) => {
  const [draft, setDraft] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [aiReplies, setAiReplies] = useState<string[] | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const last = messages[messages.length - 1];

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [messages.length, booking]);

  useEffect(() => {
    setAiReplies(null);
    if (!import.meta.env.VITE_API_KEY || !last || last.senderId !== other.id) return;
    let live = true;
    import('../services/geminiService')
      .then(s => s.getChatSuggestion(ride ? `Carpool from ${ride.from.name} to ${ride.to.name}` : 'Student carpool chat', messages.map(m => m.text)))
      .then(r => { if (live && Array.isArray(r) && r.length) setAiReplies(r); })
      .catch(() => {});
    return () => { live = false; };
  }, [last?.id]);

  const send = (text: string) => {
    if (!text.trim()) return;
    onSend(text.trim());
    setDraft('');
  };

  const booked = !!ride && isActive(ride) && !!ride.isBookedByCurrentUser;
  const driving = booked && isDriving(ride, me.id);
  const complete = (code: string) => {
    const problem = onComplete(ride!, code);
    setError(problem ?? '');
    if (!problem) setPin('');
  };

  return (
    <div className="flex flex-col h-full bg-white">
      <header className="flex items-center gap-2 p-3 border-b border-slate-200">
        <button type="button" onClick={onBack} aria-label="Back" className="p-2 rounded-full text-slate-700 hover:bg-slate-100"><Icon name="back" /></button>
        <button type="button" onClick={() => onViewProfile(other)} className="flex items-center gap-3 min-w-0 flex-1 text-left">
          <Avatar user={other} className="w-10 h-10 text-sm" />
          <span className="min-w-0">
            <span className="block font-semibold text-slate-900 truncate">{other.name}</span>
            <span className="block text-xs text-slate-600 truncate">
              {ride ? `${ride.from.name} to ${ride.to.name}${ride.departsAt ? `, ${formatDay(ride.departsAt)} ${formatClock(ride.departsAt)}` : ''}` : other.university}
            </span>
          </span>
        </button>
        {booked && <ConfirmButton label="Cancel" onConfirm={() => onCancelBooking(ride)} className="!py-1.5" />}
      </header>

      {booking === 'accepted' && ride && (
        <div className="flex items-center gap-3 px-4 py-3 bg-brand-50 border-b border-brand-100">
          <p className="flex-1 text-sm text-brand-900"><b>{firstName(other)} accepted.</b> ${ride.price}{ride.type === RideType.OFFER ? ' for your seat.' : ' for the trip.'}</p>
          <button type="button" onClick={onConfirmBooking} className={primaryButton}>Confirm booking</button>
        </div>
      )}

      {booked && (
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-sm">
          {driving ? (
            <form onSubmit={e => { e.preventDefault(); complete(pin); }}>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pin" className="text-slate-700">At drop-off, enter {firstName(other)}’s PIN</label>
                <button type="button" onClick={() => onAskPin(ride)} className="font-semibold text-brand-700 hover:underline">Ask for PIN</button>
              </div>
              <div className="mt-2 flex gap-2">
                <input id="pin" inputMode="numeric" maxLength={4} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} placeholder="0000" className={`${inputClass} font-mono tracking-widest text-center`} />
                <button type="submit" disabled={pin.length !== 4} className={`${primaryButton} whitespace-nowrap`}>Complete ride</button>
              </div>
            </form>
          ) : (
            <div className="flex items-center gap-3">
              <p className="flex-1 text-slate-700">Your PIN is <b className="font-mono text-base tracking-widest text-slate-900">{ride.verificationCode}</b></p>
              <button type="button" onClick={() => complete(ride.verificationCode!)} className={primaryButton}>I’ve arrived, share PIN</button>
            </div>
          )}
          {error && <p role="alert" className="mt-2 font-medium text-red-700">{error}</p>}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-2" role="log" aria-label="Messages">
        <p className="text-xs text-slate-600 text-center pb-2">Demo: {firstName(other)} is a sample student and booking replies are automatic.</p>
        {messages.map(m => m.isSystem ? (
          <p key={m.id} className="text-xs text-slate-600 text-center py-2">{m.text}</p>
        ) : (
          <div key={m.id} className={`flex ${m.senderId === me.id ? 'justify-end' : 'justify-start'}`}>
            <p className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-[15px] break-words ${m.senderId === me.id ? 'bg-brand-600 text-white rounded-br-md' : 'bg-slate-100 text-slate-900 rounded-bl-md'}`}>{m.text}</p>
          </div>
        ))}
        {booking === 'waiting' && <p className="text-sm text-slate-600">{firstName(other)} is typing…</p>}
        <div ref={endRef} />
      </div>

      <div className="border-t border-slate-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2.5">
          {(aiReplies ?? quickReplies(ride, firstName(other))).map(r => (
            <button key={r} type="button" onClick={() => send(r)} className="whitespace-nowrap rounded-full border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">{r}</button>
          ))}
        </div>
        <form onSubmit={e => { e.preventDefault(); send(draft); }} className="flex gap-2">
          <input aria-label="Message" value={draft} onChange={e => setDraft(e.target.value)} placeholder={`Message ${firstName(other)}`} className={inputClass} />
          <button type="submit" disabled={!draft.trim()} aria-label="Send" className={primaryButton}><Icon name="send" /></button>
        </form>
      </div>
    </div>
  );
};
