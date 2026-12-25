import { Schema, model, type InferSchemaType, type Types } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true },
);

const pointSchema = new Schema(
  {
    type: { type: String, enum: ["Point"], default: "Point", required: true },
    coordinates: { type: [Number], required: true }, // [lng, lat] - GeoJSON order
  },
  { _id: false },
);

// A geofence: a circle on the map. Stored as GeoJSON so MongoDB's 2dsphere index can query it.
const zoneSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    center: { type: pointSchema, required: true },
    radiusM: { type: Number, required: true, min: 20, max: 50_000 },
    notifyOn: { type: String, enum: ["enter", "exit", "both"], default: "both" },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
zoneSchema.index({ center: "2dsphere" });

// Anything that reports a location: the user's browser or an IoT tracker (ESP8266 + GPS).
const deviceSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    kind: { type: String, enum: ["browser", "iot"], required: true },
    apiKeyHash: { type: String, index: true, sparse: true }, // IoT devices only; raw key shown once
    lastLocation: { lat: Number, lng: Number, at: Date },
    insideZoneIds: { type: [Schema.Types.ObjectId], default: [] }, // state for enter/exit detection
  },
  { timestamps: true },
);

const alertSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    zoneId: { type: Schema.Types.ObjectId, ref: "Zone", required: true },
    deviceId: { type: Schema.Types.ObjectId, ref: "Device", required: true },
    zoneName: String,
    deviceName: String,
    type: { type: String, enum: ["enter", "exit"], required: true },
    location: { lat: Number, lng: Number },
  },
  { timestamps: true },
);
alertSchema.index({ userId: 1, createdAt: -1 });

export const User = model("User", userSchema);
export const Zone = model("Zone", zoneSchema);
export const Device = model("Device", deviceSchema);
export const Alert = model("Alert", alertSchema);

export type ZoneDoc = InferSchemaType<typeof zoneSchema> & { _id: Types.ObjectId };

export function serializeZone(z: ZoneDoc) {
  const [lng, lat] = z.center.coordinates;
  return { id: z._id.toString(), name: z.name, lat, lng, radiusM: z.radiusM, notifyOn: z.notifyOn, active: z.active };
}
