import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { Device } from "../models.js";

export interface AuthedRequest extends Request {
  userId?: string;
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: config.jwtExpiresIn } as jwt.SignOptions);
}

export function verifyToken(token: string): string {
  const payload = jwt.verify(token, config.jwtSecret);
  if (typeof payload === "string" || !payload.sub) throw new Error("Invalid token");
  return payload.sub;
}

/** Requires `Authorization: Bearer <jwt>`; sets req.userId. */
export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing token" });
  try {
    req.userId = verifyToken(token);
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

export const hashApiKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** IoT devices authenticate with `X-Device-Key`. Only a SHA-256 hash of the key is stored. */
export async function requireDeviceKey(req: Request & { device?: InstanceType<typeof Device> }, res: Response, next: NextFunction) {
  const key = req.header("x-device-key");
  if (!key) return res.status(401).json({ error: "Missing X-Device-Key header" });
  const device = await Device.findOne({ apiKeyHash: hashApiKey(key), kind: "iot" });
  if (!device) return res.status(401).json({ error: "Unknown device key" });
  req.device = device;
  next();
}
