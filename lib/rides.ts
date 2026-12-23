import { Ride, RideType, User } from '../types';

export const isPast = (ride: Ride, now = Date.now()) => ride.departsAt !== undefined && ride.departsAt < now;

export const isJoinable = (ride: Ride, now = Date.now()) =>
  ride.status === 'OPEN' && ride.seats > 0 && !isPast(ride, now);

export const isActive = (ride: Ride) => ride.status === 'OPEN' || ride.status === 'BOOKED';

/** True when `userId` is behind the wheel: they host an offer, or accepted someone's request. */
export const isDriving = (ride: Ride, userId: string) =>
  ride.type === RideType.OFFER ? ride.host.id === userId : !!ride.isBookedByCurrentUser;

export const newPin = () => String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));

export const bookRide = (ride: Ride, me: User, pin: string, now: number): Ride => {
  if (ride.isBookedByCurrentUser || ride.host.id === me.id || !isJoinable(ride, now)) return ride;
  const isOffer = ride.type === RideType.OFFER;
  const seats = isOffer ? ride.seats - 1 : ride.seats;
  return {
    ...ride,
    seats,
    status: isOffer && seats > 0 ? 'OPEN' : 'BOOKED',
    isBookedByCurrentUser: true,
    verificationCode: pin,
    // The rider: whoever booked an offer, or the student who posted the request.
    passenger: isOffer ? me : ride.host,
    bookedAt: now,
  };
};

export const cancelRide = (ride: Ride, me: User): Ride => {
  if (!isActive(ride)) return ride;
  if (ride.host.id === me.id) return { ...ride, status: 'CANCELLED' };
  if (!ride.isBookedByCurrentUser) return ride;
  return {
    ...ride,
    status: 'OPEN',
    seats: ride.type === RideType.OFFER ? ride.seats + 1 : ride.seats,
    isBookedByCurrentUser: false,
    verificationCode: undefined,
    passenger: undefined,
    bookedAt: undefined,
  };
};

/** Cancelling only costs trust when it lets someone else down. */
export const cancelHurtsSomeone = (ride: Ride, me: User) =>
  isActive(ride) && (ride.host.id === me.id ? !!ride.passenger : !!ride.isBookedByCurrentUser);

export const LOCK_MS = 5000; // short for the demo; a real launch should wait for the departure time

export type CompletionResult = { ok: true; ride: Ride; points: number } | { ok: false; reason: string };

export const completeRide = (ride: Ride, pin: string, rides: Ride[], now: number): CompletionResult => {
  if (!isActive(ride) || !ride.passenger || !ride.verificationCode) return { ok: false, reason: 'This ride has no active booking.' };
  if (ride.bookedAt && now - ride.bookedAt < LOCK_MS) return { ok: false, reason: 'This ride was only just booked. Try again in a few seconds.' };
  if (pin !== ride.verificationCode) return { ok: false, reason: 'That PIN does not match. Check the four digits and try again.' };
  // The same two people can only earn trust from each other once.
  const pair = (r: Ride) => [r.host.id, r.passenger?.id].sort().join('|');
  const repeat = rides.some(r => r.id !== ride.id && r.status === 'COMPLETED' && r.passenger && pair(r) === pair(ride));
  return { ok: true, points: repeat ? 0 : 1, ride: { ...ride, status: 'COMPLETED', completedAt: now } };
};
