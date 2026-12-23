import { Location, Ride, RideType } from '../types';
import { milesBetween } from './geo';
import { isJoinable } from './rides';

export interface Trip {
  type: RideType;
  from: Location;
  to: Location;
  departsAt?: number;
}

export interface RideMatch {
  ride: Ride;
  score: number; // 0-100
  pickupMiles: number;
  dropoffMiles: number;
  minutesApart?: number;
}

export const MAX_DETOUR_MILES = 10; // at each end of the trip
export const MAX_MINUTES_APART = 180;

/**
 * Rides that could be shared with `trip`: the opposite role, still joinable, with both
 * ends nearby and leaving around the same time. Best match first.
 */
export const findMatches = (trip: Trip, rides: Ride[], userId: string, now = Date.now()): RideMatch[] => {
  const matches: RideMatch[] = [];
  for (const ride of rides) {
    if (ride.type === trip.type || ride.host.id === userId || ride.isBookedByCurrentUser || !isJoinable(ride, now)) continue;
    const pickupMiles = milesBetween(trip.from, ride.from);
    const dropoffMiles = milesBetween(trip.to, ride.to);
    if (pickupMiles > MAX_DETOUR_MILES || dropoffMiles > MAX_DETOUR_MILES) continue;
    const minutesApart = trip.departsAt && ride.departsAt
      ? Math.round(Math.abs(trip.departsAt - ride.departsAt) / 60000)
      : undefined;
    if (minutesApart !== undefined && minutesApart > MAX_MINUTES_APART) continue;
    const distancePenalty = ((pickupMiles + dropoffMiles) / (2 * MAX_DETOUR_MILES)) * 50;
    const timePenalty = ((minutesApart ?? MAX_MINUTES_APART / 2) / MAX_MINUTES_APART) * 35;
    const trustPenalty = ((100 - ride.host.trustScore) / 100) * 15;
    matches.push({ ride, pickupMiles, dropoffMiles, minutesApart, score: Math.round(100 - distancePenalty - timePenalty - trustPenalty) });
  }
  return matches.sort((a, b) => b.score - a.score);
};
