import { Alert, Device, Zone } from "../models.js";
import { emitToUser } from "../realtime.js";
import { evaluate, type LatLng } from "./geofence.js";

type DeviceDoc = InstanceType<typeof Device>;

/** Record a device's new position, detect zone crossings, save alerts and push them live. */
export async function processLocation(device: DeviceDoc, point: LatLng) {
  const userId = device.userId.toString();
  const zones = await Zone.find({ userId, active: true }).lean();
  const fences = zones.map((z) => ({
    id: z._id.toString(),
    lng: z.center.coordinates[0],
    lat: z.center.coordinates[1],
    radiusM: z.radiusM,
    notifyOn: z.notifyOn,
  }));

  const before = new Set(device.insideZoneIds.map((id) => id.toString()));
  const { inside, events } = evaluate(point, fences, before);

  device.lastLocation = { ...point, at: new Date() };
  device.set("insideZoneIds", [...inside]);
  await device.save();

  const zoneName = new Map(zones.map((z) => [z._id.toString(), z.name]));
  const alerts = await Alert.insertMany(
    events.map((e) => ({
      userId,
      zoneId: e.zoneId,
      deviceId: device._id,
      zoneName: zoneName.get(e.zoneId),
      deviceName: device.name,
      type: e.type,
      location: point,
    })),
  );

  emitToUser(userId, "device:location", { deviceId: device._id.toString(), name: device.name, ...point });
  for (const a of alerts) emitToUser(userId, "alert", serializeAlert(a));
  return { insideZoneIds: [...inside], alerts: alerts.map(serializeAlert) };
}

interface AlertLike {
  _id: { toString(): string };
  type: string;
  zoneId: { toString(): string };
  zoneName?: string | null;
  deviceName?: string | null;
  location?: unknown;
  createdAt?: Date;
}

export function serializeAlert(a: AlertLike) {
  return {
    id: a._id.toString(),
    type: a.type,
    zoneId: a.zoneId.toString(),
    zoneName: a.zoneName,
    deviceName: a.deviceName,
    location: a.location,
    createdAt: a.createdAt,
  };
}
