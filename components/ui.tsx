import React from 'react';
import { User } from '../types';

const PATHS = {
  car: 'M5 17h14M6 17l1.5-6.5A2 2 0 019.45 9h5.1a2 2 0 011.95 1.5L18 17M7.5 17v2M16.5 17v2M3 11l2 1M21 11l-2 1',
  chat: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.4-4 8-9 8a9.9 9.9 0 01-4.3-.9L3 20l1.4-3.7A7.4 7.4 0 013 12c0-4.4 4-8 9-8s9 3.6 9 8z',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  back: 'M15 19l-7-7 7-7',
  close: 'M6 18L18 6M6 6l12 12',
  send: 'M5 12h14M13 6l6 6-6 6',
  swap: 'M7 4v16m0 0l-3-3m3 3l3-3M17 20V4m0 0l-3 3m3-3l3 3',
  map: 'M9 20l-5.4-2.7A1 1 0 013 16.4V5.6a1 1 0 011.4-.9L9 7m0 13l6-3m-6 3V7m6 10l4.6 2.3a1 1 0 001.4-.9V7.6a1 1 0 00-.6-.9L15 4m0 13V4m0 0L9 7',
  check: 'M5 13l4 4L19 7',
  pin: 'M17.7 16.7L12 22l-5.7-5.3a8 8 0 1111.4 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z',
};

export const Icon: React.FC<{ name: keyof typeof PATHS; className?: string }> = ({ name, className = 'w-5 h-5' }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

export const Logo = () => (
  <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
    <Icon name="car" className="w-6 h-6" />
  </div>
);

const TONES = ['bg-sky-100 text-sky-800', 'bg-amber-100 text-amber-800', 'bg-rose-100 text-rose-800', 'bg-teal-100 text-teal-800', 'bg-indigo-100 text-indigo-800', 'bg-lime-100 text-lime-800'];

export const Avatar: React.FC<{ user: User; className?: string }> = ({ user, className = 'w-11 h-11 text-sm' }) => {
  const tone = TONES[[...user.id].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length];
  const initials = user.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  return (
    <span className={`relative inline-flex items-center justify-center rounded-full font-bold shrink-0 select-none ${tone} ${className}`} aria-hidden="true">
      {initials}
    </span>
  );
};

export const firstName = (user: User) => user.name.trim().split(/\s+/)[0] || 'Student';

export const trustTone = (score: number) => (score >= 90 ? 'text-emerald-700' : score >= 70 ? 'text-amber-700' : 'text-red-700');

export const inputClass =
  'w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-base md:text-sm text-slate-900 placeholder:text-slate-500 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200 transition-shadow';
export const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 text-white text-sm font-semibold px-4 py-2.5 hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-500 transition-colors';
export const quietButton =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold px-4 py-2.5 hover:bg-slate-50 transition-colors';

/** First press arms the button, second press within 3 seconds confirms. */
export const ConfirmButton: React.FC<{ label: string; onConfirm: () => void; className?: string }> = ({ label, onConfirm, className = '' }) => {
  const [armed, setArmed] = React.useState(false);
  React.useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      onClick={e => { e.stopPropagation(); if (armed) onConfirm(); setArmed(!armed); }}
      className={`rounded-xl border text-sm font-semibold px-3 py-2.5 transition-colors ${armed ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-red-200 text-red-700 hover:bg-red-50'} ${className}`}
    >
      {armed ? 'Tap to confirm' : label}
    </button>
  );
};
