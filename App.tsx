import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChatMessage, Location, Ride, RideType, User, ViewState } from './types';
import { MOCK_USERS } from './constants';
import { ChatView } from './components/ChatView';
import { Inbox, isUnread } from './components/Inbox';
import { RadarMap } from './components/RadarMap';
import { RideCard } from './components/RideCard';
import { NewTrip, TripPlanner } from './components/TripPlanner';
import { Avatar, firstName, Icon, Logo } from './components/ui';
import { UserProfile } from './components/UserProfile';
import { milesBetween } from './lib/geo';
import { findMatches } from './lib/matching';
import { bookRide, cancelHurtsSomeone, cancelRide, completeRide, isActive, isDriving, isPast, newPin } from './lib/rides';
import { loadRead, loadRides, loadThreads, loadUser, save } from './lib/store';
import { formatClock } from './lib/time';

type Filter = 'ALL' | RideType | 'MINE';
const FILTERS: [Filter, string][] = [['ALL', 'All'], [RideType.OFFER, 'Drivers'], [RideType.REQUEST, 'Riders'], ['MINE', 'My rides']];

/** Road route from OSRM, or a straight-line estimate when it is unreachable. */
const fetchRoute = async (from: Location, to: Location) => {
  try {
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=simplified&geometries=geojson`, { signal: AbortSignal.timeout(6000) });
    const route = (await res.json()).routes?.[0];
    if (route) {
      return {
        tripDistance: route.distance * 0.000621371,
        tripDuration: `${Math.round(route.duration / 60)} min`,
        routeGeometry: route.geometry.coordinates.map((c: number[]) => [c[1], c[0]]),
      };
    }
  } catch (e) {
    console.warn('Route lookup failed', e);
  }
  const miles = milesBetween(from, to) * 1.3;
  return { tripDistance: miles, tripDuration: `~${Math.round(miles * 1.8)} min`, routeGeometry: null };
};

let messageCount = 0;
const message = (senderId: string, text: string): ChatMessage => ({
  id: `m_${Date.now()}_${messageCount++}`,
  senderId,
  text,
  timestamp: Date.now(),
  isSystem: senderId === 'system',
});

export default function App() {
  const [me, setMe] = useState(loadUser);
  const [rides, setRides] = useState(() => loadRides());
  const [threads, setThreads] = useState(() => loadThreads(rides));
  const [read, setRead] = useState(loadRead);

  const [view, setView] = useState(ViewState.HOME);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [sheetOpen, setSheetOpen] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null); // null = me
  const [chat, setChat] = useState<{ userId: string; rideId?: string; from: ViewState } | null>(null);
  const [pending, setPending] = useState<{ rideId: string; accepted: boolean } | null>(null);
  const [toast, setToast] = useState('');

  useEffect(() => save('user', me), [me]);
  useEffect(() => save('rides', rides), [rides]);
  useEffect(() => save('chats', threads), [threads]);
  useEffect(() => save('read', read), [read]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Fill in road routes once. Merge by id so anything booked or posted meanwhile is kept.
  const hydrated = useRef(false);
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    rides.filter(r => !r.routeGeometry && isActive(r)).forEach(async r => {
      const route = await fetchRoute(r.from, r.to);
      setRides(prev => prev.map(x => (x.id === r.id ? { ...x, ...route } : x)));
    });
  }, []);

  const people = useMemo(() => new Map([...MOCK_USERS, ...rides.map(r => r.host)].filter(u => u.id !== me.id).map(u => [u.id, u])), [rides, me.id]);

  // Reading a thread marks it read, including messages that arrive while it is open.
  const chatUserId = view === ViewState.CHAT ? chat?.userId : undefined;
  const openThread = chatUserId ? threads[chatUserId] ?? [] : [];
  useEffect(() => {
    if (chatUserId) setRead(r => ({ ...r, [chatUserId]: Date.now() }));
  }, [chatUserId, openThread.length]);

  const post = (userId: string, ...msgs: ChatMessage[]) => setThreads(t => ({ ...t, [userId]: [...(t[userId] ?? []), ...msgs] }));

  const openChat = (user: User, ride?: Ride) => {
    if (user.id === me.id) return;
    setChat({ userId: user.id, rideId: ride?.id, from: view === ViewState.CHAT ? chat!.from : view });
    setSelectedId(null);
    setView(ViewState.CHAT);
  };
  const openProfile = (user: User) => {
    setProfileId(user.id === me.id ? null : user.id);
    setView(ViewState.PROFILE);
  };

  const postTrip = async (trip: NewTrip) => {
    const route = await fetchRoute(trip.from, trip.to);
    const ride: Ride = {
      id: `r_${Date.now()}`,
      host: me,
      ...trip,
      ...route,
      time: formatClock(trip.departsAt),
      price: Math.max(5, Math.round(route.tripDistance * (trip.type === RideType.OFFER ? 0.4 : 0.6))),
      status: 'OPEN',
    };
    setRides(prev => [ride, ...prev]);
    setFilter('MINE');
    setToast(trip.type === RideType.OFFER ? 'Ride offer posted' : 'Ride request posted');
  };

  const startBooking = (ride: Ride) => {
    openChat(ride.host, ride);
    if (ride.isBookedByCurrentUser || pending?.rideId === ride.id) return;
    const offer = ride.type === RideType.OFFER;
    post(ride.host.id, message(me.id, offer
      ? `Hi ${firstName(ride.host)}! Can I join your ride to ${ride.to.name}?`
      : `Hi ${firstName(ride.host)}! I can drive you to ${ride.to.name} for $${ride.price}.`));
    setPending({ rideId: ride.id, accepted: false });
    // Sample students answer by themselves; a backend would deliver this to a real person.
    setTimeout(() => {
      post(ride.host.id, message(ride.host.id, offer ? 'Yes, I have a seat. Confirm the booking and it’s yours.' : 'That works for me! Confirm and I’ll be ready.'));
      setPending(p => (p?.rideId === ride.id ? { ...p, accepted: true } : p));
    }, 1000);
  };

  const confirmBooking = () => {
    const ride = rides.find(r => r.id === pending?.rideId);
    setPending(null);
    if (!ride) return;
    const booked = bookRide(ride, me, newPin(), Date.now());
    if (booked === ride) return setToast('This ride is no longer available');
    setRides(prev => prev.map(r => (r.id === ride.id ? booked : r)));
    post(ride.host.id, message('system', isDriving(booked, me.id)
      ? `Booking confirmed. Ask ${firstName(ride.host)} for the PIN at drop-off.`
      : 'Booking confirmed. Keep your PIN private until you arrive.'));
  };

  const cancel = (ride: Ride) => {
    const penalty = cancelHurtsSomeone(ride, me);
    setRides(prev => prev.map(r => (r.id === ride.id ? cancelRide(r, me) : r)));
    if (penalty) setMe(u => ({ ...u, trustScore: Math.max(0, u.trustScore - 5), cancellations: u.cancellations + 1 }));
    if (ride.host.id !== me.id) post(ride.host.id, message('system', 'You cancelled this booking. Trust score −5.'));
    setSelectedId(null);
    setToast(penalty ? 'Cancelled. Your trust score dropped by 5' : 'Ride cancelled');
  };

  const askPin = (ride: Ride) => {
    post(ride.host.id, message(me.id, 'We’re here! What’s your PIN?'));
    setTimeout(() => post(ride.host.id, message(ride.host.id, `Thanks for the ride! It’s ${ride.verificationCode}.`)), 800);
  };

  const complete = (ride: Ride, pin: string): string | null => {
    const result = completeRide(ride, pin, rides, Date.now());
    if (result.ok === false) return result.reason;
    setRides(prev => prev.map(r => (r.id === ride.id ? result.ride : r)));
    setMe(u => ({ ...u, trustScore: Math.min(100, u.trustScore + result.points), ridesCompleted: u.ridesCompleted + 1 }));
    post(ride.host.id, message('system', result.points ? 'Ride completed. Trust score +1.' : 'Ride completed. No points for repeat rides with the same person.'));
    setToast('Ride completed');
    return null;
  };

  const updateMe = (user: User) => {
    setMe(user);
    setRides(prev => prev.map(r => (r.host.id === user.id ? { ...r, host: user } : r)));
    setToast('Profile saved');
  };

  const visible = useMemo(() => rides
    .filter(r => filter === 'MINE'
      ? isActive(r) && (r.host.id === me.id || r.isBookedByCurrentUser)
      : isActive(r) && !isPast(r) && (filter === 'ALL' || r.type === filter))
    .sort((a, b) => (a.departsAt ?? 0) - (b.departsAt ?? 0)), [rides, filter, me.id]);

  const selectRide = useCallback((ride: Ride) => { setSelectedId(ride.id); setSheetOpen(false); setView(ViewState.HOME); }, []);
  const selected = rides.find(r => r.id === selectedId);
  const unread = Object.keys(threads).filter(id => people.has(id) && isUnread(threads, read, id)).length;

  const card = (ride: Ride, onSelect?: (r: Ride) => void) => (
    <RideCard key={ride.id} ride={ride} me={me} onSelect={onSelect}
      matches={ride.host.id === me.id ? findMatches(ride, rides, me.id) : undefined}
      onChat={r => openChat(r.host, r)} onBook={startBooking} onViewProfile={openProfile} onCancel={cancel} />
  );

  const goTo = (v: ViewState) => { if (v === ViewState.PROFILE) setProfileId(null); if (v === ViewState.HOME) setSheetOpen(true); setSelectedId(null); setView(v); };
  const tabs = ([[ViewState.HOME, 'Rides', 'car'], [ViewState.MESSAGES, 'Messages', 'chat'], [ViewState.PROFILE, 'Profile', 'user']] as const).map(([v, label, icon]) => {
    const on = view === v || (v === ViewState.MESSAGES && view === ViewState.CHAT);
    return (
      <button key={v} type="button" onClick={() => goTo(v)} aria-current={on ? 'page' : undefined}
        className={`flex-1 md:flex-none flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 md:px-2 md:py-2 md:rounded-xl text-xs md:text-sm font-semibold transition-colors ${on ? 'text-brand-700 md:bg-brand-50' : 'text-slate-600 hover:text-slate-900'}`}>
        <span className="relative">
          <Icon name={icon} className="w-6 h-6 md:w-5 md:h-5" />
          {v === ViewState.MESSAGES && unread > 0 && <span className="absolute -top-1 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] leading-4 text-center">{unread}<span className="sr-only"> unread</span></span>}
        </span>
        {label}
      </button>
    );
  });

  const profileUser = profileId ? people.get(profileId) ?? me : me;
  const chatUser = chat && people.get(chat.userId);
  // Prefer the ride this chat was opened from, otherwise any ride booked with this person.
  const chatRide = chat ? rides.find(r => r.id === chat.rideId && isActive(r)) ?? rides.find(r => r.host.id === chat.userId && r.isBookedByCurrentUser && isActive(r)) ?? null : null;
  const home = view === ViewState.HOME;

  return (
    <div className="h-dvh w-screen flex overflow-hidden bg-slate-100 font-sans text-slate-900">
      <main className={`z-20 flex flex-col bg-white md:static md:h-full md:w-[440px] md:shrink-0 md:border-r md:border-slate-200 md:translate-y-0 md:rounded-none md:shadow-none absolute inset-x-0 bottom-0 ${home ? `h-[66dvh] rounded-t-3xl shadow-[0_-8px_30px_rgba(15,23,42,0.18)] transition-transform duration-300 ${sheetOpen ? '' : 'translate-y-[calc(100%-7rem)]'}` : 'top-0'}`}>
        <header className="hidden md:flex items-center justify-between gap-3 px-4 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5"><Logo /><span className="text-lg font-extrabold tracking-tight">UniRide</span></div>
          <nav className="flex" aria-label="Main">{tabs}</nav>
        </header>

        {home && (
          <button type="button" onClick={() => setSheetOpen(!sheetOpen)} aria-expanded={sheetOpen} className="md:hidden shrink-0 h-12 flex flex-col items-center justify-center gap-1.5">
            <span className="w-10 h-1 rounded-full bg-slate-300" />
            <span className="text-xs font-semibold text-slate-600">{sheetOpen ? 'Show map' : `${visible.length} rides nearby`}</span>
          </button>
        )}

        <div className="flex-1 min-h-0">
          {/* Kept mounted so a half-written trip survives switching tabs */}
          <div className={`h-full overflow-y-auto px-4 md:px-5 pb-24 md:pt-5 md:pb-6 ${home ? '' : 'hidden'}`}>
            <TripPlanner rides={rides} userId={me.id} onPost={postTrip} onOpenMatch={r => openChat(r.host, r)} />
            <div className="mt-6 mb-3 flex gap-2" role="group" aria-label="Filter rides">
              {FILTERS.map(([value, label]) => (
                <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${filter === value ? 'bg-slate-900 border-slate-900 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>{label}</button>
              ))}
            </div>
            <div className="space-y-3">
              {visible.map(r => card(r, selectRide))}
              {visible.length === 0 && <p className="py-8 text-center text-slate-600">{filter === 'MINE' ? 'You have no upcoming rides. Post one above or join a driver.' : 'No rides here yet. Post yours above.'}</p>}
            </div>
          </div>
          {view === ViewState.MESSAGES && <Inbox people={people} threads={threads} read={read} meId={me.id} onOpen={u => openChat(u)} />}
          {view === ViewState.PROFILE && (
            <UserProfile key={profileUser.id} user={profileUser} isMe={profileUser.id === me.id} rides={rides} onUpdate={updateMe} onChat={u => openChat(u)}
              onBack={profileUser.id === me.id ? undefined : () => goTo(ViewState.HOME)} />
          )}
          {view === ViewState.CHAT && chat && chatUser && (
            <ChatView key={chat.userId} me={me} other={chatUser} ride={chatRide} messages={openThread}
              booking={!pending || pending.rideId !== chatRide?.id ? 'none' : pending.accepted ? 'accepted' : 'waiting'}
              onBack={() => setView(chat.from)} onViewProfile={openProfile} onSend={t => post(chat.userId, message(me.id, t))}
              onConfirmBooking={confirmBooking} onCancelBooking={cancel} onAskPin={askPin} onComplete={complete} />
          )}
        </div>
      </main>

      <section aria-label="Map" className={`absolute inset-0 md:relative md:inset-auto md:flex-1 ${home ? '' : 'invisible md:visible'}`}>
        <RadarMap className="w-full h-full" rides={visible} userLocation={me.location} onRideClick={selectRide} selectedRideId={selectedId} />
        <div className="md:hidden absolute top-4 inset-x-4 z-10 flex justify-between pointer-events-none">
          <div className="flex items-center gap-2.5 bg-white rounded-2xl p-1.5 pr-4 shadow-lg pointer-events-auto"><Logo /><span className="text-lg font-extrabold tracking-tight">UniRide</span></div>
          <button type="button" onClick={() => goTo(ViewState.PROFILE)} aria-label="Your profile" className="rounded-full border-2 border-white shadow-lg pointer-events-auto h-fit"><Avatar user={me} /></button>
        </div>
      </section>

      {selected && home && (
        <div className="absolute z-30 inset-x-3 bottom-20 md:bottom-6 md:left-[464px] md:right-6 animate-slide-up">
          <div className="relative max-w-md mx-auto rounded-2xl shadow-2xl">
            <button type="button" onClick={() => setSelectedId(null)} aria-label="Close" className="absolute -top-3 -right-1 z-10 p-1.5 rounded-full bg-slate-900 text-white shadow-lg"><Icon name="close" className="w-4 h-4" /></button>
            {card(selected)}
          </div>
        </div>
      )}

      {view !== ViewState.CHAT && (
        <nav aria-label="Main" className="md:hidden absolute bottom-0 inset-x-0 z-40 flex bg-white border-t border-slate-200 h-16 pb-[env(safe-area-inset-bottom)] box-content">{tabs}</nav>
      )}
      <div role="status" className="absolute z-50 top-5 inset-x-4 flex justify-center pointer-events-none">
        {toast && <p className="rounded-full bg-slate-900 text-white text-sm font-medium px-4 py-2.5 shadow-xl animate-fade-in">{toast}</p>}
      </div>
    </div>
  );
}
