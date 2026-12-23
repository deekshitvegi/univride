import { describe, expect, it } from 'vitest';
import { CURRENT_USER as me, MOCK_RIDES } from '../constants';
import { Ride, RideType } from '../types';
import { findPlace, searchPlaces } from './geo';
import { findMatches } from './matching';
import { parseTrip } from './parseTrip';
import { bookRide, cancelHurtsSomeone, cancelRide, completeRide } from './rides';
import { migrateThreads, prepareRides } from './store';
import { nextOccurrence, parseClock } from './time';

const now = new Date(2026, 0, 14, 12, 0).getTime(); // a Wednesday, noon
const at = (day: number, h: number, m = 0) => new Date(2026, 0, day, h, m).getTime();
const rides = prepareRides([], now);
const byId = (id: string) => rides.find(r => r.id === id)!;
const LATER = now + 60000;

describe('places', () => {
  it('suggests the place being typed', () => {
    expect(searchPlaces('denton')[0].name).toBe('Denton');
    expect(searchPlaces('dal')[0].name).toBe('Dallas');
    expect(searchPlaces('fort')[0].name).toBe('Fort Worth');
    expect(searchPlaces('d')).toEqual([]);
  });
  it('never invents coordinates for unknown text', () => {
    expect(findPlace('  UNT ')?.name).toBe('UNT');
    expect(findPlace('atlantis')).toBeNull();
    expect(findPlace('')).toBeNull();
  });
});

describe('time', () => {
  it('parses clocks', () => {
    expect(parseClock('2:30 PM')).toBe(870);
    expect(parseClock('12am')).toBe(0);
    expect(parseClock('12pm')).toBe(720);
    expect(parseClock('14:05')).toBe(845);
    for (const bad of ['13pm', '9', 'soon', '10:75']) expect(parseClock(bad)).toBeNull();
  });
  it('rolls to tomorrow once the time has passed', () => {
    expect(nextOccurrence(870, now)).toBe(at(14, 14, 30));
    expect(nextOccurrence(600, now)).toBe(at(15, 10));
  });
});

describe('matching', () => {
  const trip = { type: RideType.REQUEST, from: findPlace('uta')!, to: findPlace('dallas')!, departsAt: at(14, 17) };
  it('finds the nearby opposite-role ride', () => {
    const m = findMatches(trip, rides, me.id, now);
    expect(m.map(x => x.ride.id)).toEqual(['r_4']);
    expect(m[0].minutesApart).toBe(30);
    expect(m[0].score).toBeGreaterThan(80);
  });
  it('ignores other days, full rides, booked rides and my own', () => {
    expect(findMatches({ ...trip, departsAt: at(16, 17) }, rides, me.id, now)).toEqual([]);
    for (const patch of [{ seats: 0 }, { isBookedByCurrentUser: true }, { host: me }, { status: 'CANCELLED' as const }])
      expect(findMatches(trip, [{ ...byId('r_4'), ...patch }], me.id, now)).toEqual([]);
  });
  it('pairs drivers with requests and ranks the closer one first', () => {
    const near: Ride = { ...byId('r_2'), id: 'near', departsAt: at(14, 17) };
    const far: Ride = { ...near, id: 'far', departsAt: at(14, 19) };
    expect(findMatches({ ...trip, type: RideType.OFFER }, [far, near], me.id, now).map(x => x.ride.id)).toEqual(['near', 'far']);
  });
});

describe('booking', () => {
  it('takes a seat, and cancelling gives it back', () => {
    const booked = bookRide(byId('r_1'), me, '1234', now);
    expect(booked).toMatchObject({ seats: 2, status: 'OPEN', isBookedByCurrentUser: true });
    expect(booked.passenger?.id).toBe(me.id);
    expect(bookRide(booked, me, '9999', now)).toBe(booked);
    expect(cancelRide(booked, me)).toMatchObject({ seats: 3, status: 'OPEN', isBookedByCurrentUser: false, passenger: undefined });
  });
  it('makes the requester the passenger when I drive', () => {
    const booked = bookRide(byId('r_2'), me, '1234', now);
    expect(booked.status).toBe('BOOKED');
    expect(booked.passenger?.id).toBe('u_2');
  });
  it('only penalises cancellations that affect someone', () => {
    const mine: Ride = { ...byId('r_1'), host: me };
    expect(cancelHurtsSomeone(mine, me)).toBe(false);
    expect(cancelHurtsSomeone(bookRide(byId('r_1'), me, '1', now), me)).toBe(true);
    expect(cancelRide(mine, me).status).toBe('CANCELLED');
  });
  it('completes with the right PIN and keeps the original host', () => {
    const booked = bookRide(byId('r_2'), me, '1234', now);
    expect(completeRide(booked, '1234', rides, now).ok).toBe(false); // too soon
    expect(completeRide(booked, '0000', rides, LATER).ok).toBe(false);
    const done = completeRide(booked, '1234', rides, LATER);
    expect(done).toMatchObject({ ok: true, points: 1, ride: { status: 'COMPLETED', host: { id: 'u_2' } } });
    if (done.ok) expect(completeRide(done.ride, '1234', rides, LATER).ok).toBe(false);
  });
  it('gives no points for repeat rides with the same person, but does for new people', () => {
    const past: Ride = { ...bookRide(byId('r_4'), me, '1', now), status: 'COMPLETED' };
    expect(completeRide(bookRide(byId('r_6'), me, '1234', now), '1234', [past], LATER)).toMatchObject({ points: 0 });
    expect(completeRide(bookRide(byId('r_1'), me, '1234', now), '1234', [past], LATER)).toMatchObject({ points: 1 });
  });
});

describe('parseTrip', () => {
  it('reads a full request', () => {
    const t = parseTrip('Need a ride from Denton to Irving tomorrow at 2:30pm', now);
    expect(t).toMatchObject({ type: RideType.REQUEST, from: { name: 'Denton' }, to: { name: 'Irving' }, departsAt: at(15, 14, 30) });
  });
  it('reads offers, reversed order and weekdays', () => {
    const t = parseTrip('Driving to Fort Worth from UTA friday 9am, 3 seats', now);
    expect(t).toMatchObject({ type: RideType.OFFER, from: { name: 'UTA' }, to: { name: 'Fort Worth' }, departsAt: at(16, 9) });
    expect(parseTrip('plano to allen', now)).toMatchObject({ from: { name: 'Plano' }, to: { name: 'Allen' } });
    expect(parseTrip('ride to dallas', now)).toMatchObject({ to: { name: 'Dallas' } });
    expect(parseTrip('ride to dallas', now).from).toBeUndefined();
    expect(parseTrip('hello', now)).toEqual({});
  });
});

describe('saved data', () => {
  it('keeps saved rides, adds missing samples and refreshes stale ones', () => {
    const own: Ride = { ...MOCK_RIDES[0], id: 'mine', departsAt: 1 };
    const out = prepareRides([own, { ...MOCK_RIDES[0], departsAt: 1 }], now);
    expect(out).toHaveLength(MOCK_RIDES.length + 1);
    expect(out[0].departsAt).toBe(1);
    expect(out[1].departsAt).toBeGreaterThan(now);
  });
  it('merges old per-ride threads into one per person', () => {
    const msg = (id: string, timestamp: number) => ({ id, senderId: 'u_1', text: id, timestamp });
    expect(migrateThreads({ ride_r_1: [msg('b', 2)], dm_u_1: [msg('a', 1)], ride_gone: [msg('x', 1)] }, rides)).toEqual({ u_1: [msg('a', 1), msg('b', 2)] });
    const current = { u_2: [msg('c', 1)] };
    expect(migrateThreads(current, rides)).toEqual(current);
  });
});
