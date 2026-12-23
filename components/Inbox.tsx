import React from 'react';
import { User } from '../types';
import { Threads } from '../lib/store';
import { formatAgo } from '../lib/time';
import { Avatar } from './ui';

export const isUnread = (threads: Threads, read: Record<string, number>, userId: string) => {
  const last = threads[userId]?.[threads[userId].length - 1];
  return !!last && last.senderId === userId && last.timestamp > (read[userId] ?? 0);
};

export const Inbox: React.FC<{ people: Map<string, User>; threads: Threads; read: Record<string, number>; meId: string; onOpen: (user: User) => void }> = ({ people, threads, read, meId, onOpen }) => {
  const rows = Object.keys(threads)
    .filter(id => people.has(id) && threads[id].length > 0)
    .map(id => ({ user: people.get(id)!, last: threads[id][threads[id].length - 1], unread: isUnread(threads, read, id) }))
    .sort((a, b) => b.last.timestamp - a.last.timestamp);

  return (
    <div className="h-full overflow-y-auto pb-24 md:pb-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 px-5 pt-6 pb-3">Messages</h1>
      {rows.length === 0 && <p className="px-5 text-slate-600">No conversations yet. Message a driver or rider to start one.</p>}
      <ul>
        {rows.map(({ user, last, unread }) => (
          <li key={user.id}>
            <button type="button" onClick={() => onOpen(user)} className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-slate-50">
              <Avatar user={user} className="w-12 h-12" />
              <span className="flex-1 min-w-0">
                <span className={`block text-slate-900 truncate ${unread ? 'font-bold' : 'font-medium'}`}>{user.name}</span>
                <span className={`block text-sm truncate ${unread ? 'text-slate-900 font-medium' : 'text-slate-600'}`}>{last.senderId === meId && 'You: '}{last.text}</span>
              </span>
              <span className="flex flex-col items-end gap-1.5 text-xs text-slate-600">
                {formatAgo(last.timestamp)}
                {unread && <span className="w-2.5 h-2.5 rounded-full bg-brand-600"><span className="sr-only">Unread</span></span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
