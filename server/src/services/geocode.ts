import { distanceM, type LatLng } from "./geofence.js";

interface NominatimResult {
  display_name: string;
  lat: string;
  lon: string;
}

/** Free geocoding with OpenStreetMap Nominatim (no API key; their policy requires a User-Agent). */
export async function searchPlaces(query: string, near?: LatLng) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({ q: query, format: "json", limit: "5" }).toString();
  const res = await fetch(url, { headers: { "User-Agent": "GeoSense-AI/1.0 (portfolio project)" } });
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const results = (await res.json()) as NominatimResult[];
  return results.map((r) => {
    const point = { lat: Number(r.lat), lng: Number(r.lon) };
    return {
      name: r.display_name,
      ...point,
      distance_from_user_km: near ? Math.round(distanceM(near, point) / 100) / 10 : undefined,
    };
  });
}
