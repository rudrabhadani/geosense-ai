// Pure geofencing logic - no database, so it is easy to unit test.

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Fence {
  id: string;
  lat: number;
  lng: number;
  radiusM: number;
  notifyOn: "enter" | "exit" | "both";
}

export interface FenceEvent {
  zoneId: string;
  type: "enter" | "exit";
}

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance between two points in metres (haversine formula). */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/**
 * Compare a new position against every fence and the set of fences the device was inside before.
 * Returns the new inside-set and the enter/exit events the user asked to be notified about.
 * Comparing against previous state means an alert fires once per crossing, not on every ping.
 */
export function evaluate(point: LatLng, fences: Fence[], previouslyInside: Set<string>) {
  const inside = new Set<string>();
  const events: FenceEvent[] = [];
  for (const f of fences) {
    const isInside = distanceM(point, f) <= f.radiusM;
    const wasInside = previouslyInside.has(f.id);
    if (isInside) inside.add(f.id);
    if (isInside && !wasInside && f.notifyOn !== "exit") events.push({ zoneId: f.id, type: "enter" });
    if (!isInside && wasInside && f.notifyOn !== "enter") events.push({ zoneId: f.id, type: "exit" });
  }
  return { inside, events };
}
