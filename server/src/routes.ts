import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { Router, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { hashApiKey, requireAuth, requireDeviceKey, signToken, type AuthedRequest } from "./middleware/auth.js";
import { Alert, Device, serializeZone, User, Zone } from "./models.js";
import { runZoneAssistant } from "./services/aiAgent.js";
import { processLocation, serializeAlert } from "./services/tracking.js";

export const router = Router();

const latLng = { lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) };
const zoneInput = z.object({
  name: z.string().trim().min(1).max(80),
  ...latLng,
  radiusM: z.number().min(20).max(50_000),
  notifyOn: z.enum(["enter", "exit", "both"]).default("both"),
});

/** Validate a body with zod; on failure send 400 and return null. */
function parse<T extends z.ZodType>(schema: T, body: unknown, res: Response): z.infer<T> | null {
  const result = schema.safeParse(body);
  if (!result.success) {
    res.status(400).json({ error: "Invalid input", details: z.flattenError(result.error).fieldErrors });
    return null;
  }
  return result.data;
}

// ---------- Auth ----------
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false });

router.post("/auth/register", authLimiter, async (req, res) => {
  const body = parse(
    z.object({ name: z.string().trim().min(1).max(60), email: z.email(), password: z.string().min(8).max(100) }),
    req.body,
    res,
  );
  if (!body) return;
  if (await User.exists({ email: body.email.toLowerCase() })) return res.status(409).json({ error: "Email already registered" });
  const user = await User.create({ name: body.name, email: body.email, passwordHash: await bcrypt.hash(body.password, 10) });
  res.status(201).json({ token: signToken(user.id), user: { id: user.id, name: user.name, email: user.email } });
});

router.post("/auth/login", authLimiter, async (req, res) => {
  const body = parse(z.object({ email: z.email(), password: z.string() }), req.body, res);
  if (!body) return;
  const user = await User.findOne({ email: body.email.toLowerCase() });
  // Same message for unknown email and wrong password, so attackers can't discover accounts
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  res.json({ token: signToken(user.id), user: { id: user.id, name: user.name, email: user.email } });
});

router.get("/auth/me", requireAuth, async (req: AuthedRequest, res) => {
  const user = await User.findById(req.userId).select("name email");
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json({ id: user.id, name: user.name, email: user.email });
});

// ---------- Zones (geofences) ----------
router.get("/zones", requireAuth, async (req: AuthedRequest, res) => {
  const zones = await Zone.find({ userId: req.userId }).sort({ createdAt: -1 }).lean();
  res.json(zones.map(serializeZone));
});

router.post("/zones", requireAuth, async (req: AuthedRequest, res) => {
  const body = parse(zoneInput, req.body, res);
  if (!body) return;
  const zone = await Zone.create({
    userId: req.userId,
    name: body.name,
    center: { type: "Point", coordinates: [body.lng, body.lat] },
    radiusM: body.radiusM,
    notifyOn: body.notifyOn,
  });
  res.status(201).json(serializeZone(zone.toObject()));
});

router.patch("/zones/:id", requireAuth, async (req: AuthedRequest, res) => {
  const body = parse(zoneInput.partial().extend({ active: z.boolean().optional() }), req.body, res);
  if (!body) return;
  const zone = await Zone.findOne({ _id: req.params.id, userId: req.userId });
  if (!zone) return res.status(404).json({ error: "Zone not found" });
  const { lat, lng, ...rest } = body;
  zone.set(rest);
  if (lat !== undefined && lng !== undefined) zone.set("center.coordinates", [lng, lat]);
  await zone.save();
  res.json(serializeZone(zone.toObject()));
});

router.delete("/zones/:id", requireAuth, async (req: AuthedRequest, res) => {
  const result = await Zone.deleteOne({ _id: req.params.id, userId: req.userId });
  if (!result.deletedCount) return res.status(404).json({ error: "Zone not found" });
  res.status(204).end();
});

// ---------- Devices ----------
const serializeDevice = (d: InstanceType<typeof Device>) => ({
  id: d.id,
  name: d.name,
  kind: d.kind,
  lastLocation: d.lastLocation?.at ? d.lastLocation : null,
  insideZoneIds: d.insideZoneIds.map(String),
});

router.get("/devices", requireAuth, async (req: AuthedRequest, res) => {
  const devices = await Device.find({ userId: req.userId }).sort({ createdAt: 1 });
  res.json(devices.map(serializeDevice));
});

router.post("/devices", requireAuth, async (req: AuthedRequest, res) => {
  const body = parse(z.object({ name: z.string().trim().min(1).max(60) }), req.body, res);
  if (!body) return;
  const apiKey = `gs_${randomBytes(24).toString("hex")}`;
  const device = await Device.create({ userId: req.userId, name: body.name, kind: "iot", apiKeyHash: hashApiKey(apiKey) });
  // The raw key is returned only once; the database keeps just its hash
  res.status(201).json({ ...serializeDevice(device), apiKey });
});

router.delete("/devices/:id", requireAuth, async (req: AuthedRequest, res) => {
  const result = await Device.deleteOne({ _id: req.params.id, userId: req.userId });
  if (!result.deletedCount) return res.status(404).json({ error: "Device not found" });
  res.status(204).end();
});

// ---------- Location updates ----------
// From the logged-in browser (navigator.geolocation)
router.post("/locations", requireAuth, async (req: AuthedRequest, res) => {
  const body = parse(z.object(latLng), req.body, res);
  if (!body) return;
  const device =
    (await Device.findOne({ userId: req.userId, kind: "browser" })) ??
    (await Device.create({ userId: req.userId, name: "My phone / browser", kind: "browser" }));
  res.json(await processLocation(device, body));
});

// From an IoT tracker such as an ESP8266 with a GPS module
router.post("/iot/location", requireDeviceKey, async (req: AuthedRequest & { device?: InstanceType<typeof Device> }, res) => {
  const body = parse(z.object(latLng), req.body, res);
  if (!body) return;
  res.json(await processLocation(req.device!, body));
});

// ---------- Alerts ----------
router.get("/alerts", requireAuth, async (req: AuthedRequest, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const alerts = await Alert.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(limit);
  res.json(alerts.map(serializeAlert));
});

// ---------- AI assistant ----------
const aiLimiter = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: true, legacyHeaders: false });

router.post("/ai/command", requireAuth, aiLimiter, async (req: AuthedRequest, res) => {
  // `near` = the user's current position, so "the nearest metro station" resolves sensibly
  const body = parse(z.object({ prompt: z.string().trim().min(1).max(1000), near: z.object(latLng).optional() }), req.body, res);
  if (!body) return;
  res.json(await runZoneAssistant(req.userId!, body.prompt, body.near));
});
