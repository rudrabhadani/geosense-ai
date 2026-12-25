// Simulates an IoT GPS tracker walking past a point, posting a location every second.
// Usage: npx tsx scripts/simulate-device.ts <DEVICE_KEY> <lat> <lng>
// Create a zone around <lat>,<lng> first and watch the alerts appear live in the dashboard.
const [key, lat, lng] = process.argv.slice(2);
if (!key || !lat || !lng) {
  console.error("Usage: npx tsx scripts/simulate-device.ts <DEVICE_KEY> <lat> <lng>");
  process.exit(1);
}

const API = process.env.API_URL ?? "http://localhost:4000";
const target = { lat: Number(lat), lng: Number(lng) };
const STEPS = 30;
const START_OFFSET = 0.02; // ~2.2 km south of the target; walks north through it

for (let i = 0; i <= STEPS; i++) {
  const point = { lat: target.lat - START_OFFSET + (2 * START_OFFSET * i) / STEPS, lng: target.lng };
  const res = await fetch(`${API}/api/iot/location`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Device-Key": key },
    body: JSON.stringify(point),
  });
  const body = (await res.json()) as { alerts?: { type: string; zoneName: string }[]; error?: string };
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  const alerts = body.alerts?.map((a) => `${a.type.toUpperCase()} ${a.zoneName}`).join(", ");
  console.log(`step ${i}: ${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}${alerts ? `  <- ${alerts}` : ""}`);
  await new Promise((r) => setTimeout(r, 1000));
}
