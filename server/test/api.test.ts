import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

let mongo: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

async function register(email: string) {
  const res = await request(app).post("/api/auth/register").send({ name: "Test", email, password: "password123" });
  expect(res.status).toBe(201);
  return res.body.token as string;
}

const campus = { lat: 22.5525, lng: 72.9237 };
const inside = { lat: 22.5545, lng: 72.9237 }; // ~220 m from campus
const outside = { lat: 22.5725, lng: 72.9237 }; // ~2.2 km away

describe("auth", () => {
  it("registers, logs in and returns the profile", async () => {
    await register("rudra@example.com");
    const login = await request(app).post("/api/auth/login").send({ email: "RUDRA@example.com", password: "password123" });
    expect(login.status).toBe(200);
    const me = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${login.body.token}`);
    expect(me.body.email).toBe("rudra@example.com");
  });

  it("rejects duplicate emails, wrong passwords and missing tokens", async () => {
    await register("dup@example.com");
    const dup = await request(app).post("/api/auth/register").send({ name: "X", email: "dup@example.com", password: "password123" });
    expect(dup.status).toBe(409);
    const bad = await request(app).post("/api/auth/login").send({ email: "dup@example.com", password: "wrong-pass" });
    expect(bad.status).toBe(401);
    expect((await request(app).get("/api/zones")).status).toBe(401);
  });

  it("validates input", async () => {
    const res = await request(app).post("/api/auth/register").send({ name: "", email: "not-an-email", password: "short" });
    expect(res.status).toBe(400);
    expect(res.body.details).toHaveProperty("email");
  });
});

describe("zones and alerts", () => {
  it("creates enter and exit alerts when the browser location crosses a zone", async () => {
    const token = await register("tracker@example.com");
    const auth = { Authorization: `Bearer ${token}` };

    const zone = await request(app).post("/api/zones").set(auth).send({ name: "Campus", ...campus, radiusM: 500 });
    expect(zone.status).toBe(201);
    expect(zone.body).toMatchObject({ name: "Campus", lat: campus.lat, lng: campus.lng, notifyOn: "both" });

    const enter = await request(app).post("/api/locations").set(auth).send(inside);
    expect(enter.body.alerts).toHaveLength(1);
    expect(enter.body.alerts[0]).toMatchObject({ type: "enter", zoneName: "Campus" });

    const stay = await request(app).post("/api/locations").set(auth).send(inside);
    expect(stay.body.alerts).toHaveLength(0); // no duplicate alert while inside

    const exit = await request(app).post("/api/locations").set(auth).send(outside);
    expect(exit.body.alerts[0].type).toBe("exit");

    const history = await request(app).get("/api/alerts").set(auth);
    expect(history.body.map((a: { type: string }) => a.type)).toEqual(["exit", "enter"]); // newest first
  });

  it("keeps each user's zones private", async () => {
    const alice = await register("alice@example.com");
    const bob = await register("bob@example.com");
    const zone = await request(app)
      .post("/api/zones")
      .set("Authorization", `Bearer ${alice}`)
      .send({ name: "Home", ...campus, radiusM: 100 });

    const bobsZones = await request(app).get("/api/zones").set("Authorization", `Bearer ${bob}`);
    expect(bobsZones.body).toEqual([]);
    const del = await request(app).delete(`/api/zones/${zone.body.id}`).set("Authorization", `Bearer ${bob}`);
    expect(del.status).toBe(404);
  });
});

describe("IoT devices", () => {
  it("accepts locations signed with the device key and rejects unknown keys", async () => {
    const token = await register("iot@example.com");
    const auth = { Authorization: `Bearer ${token}` };
    await request(app).post("/api/zones").set(auth).send({ name: "Lab", ...campus, radiusM: 500, notifyOn: "enter" });

    const device = await request(app).post("/api/devices").set(auth).send({ name: "ESP8266 tracker" });
    expect(device.body.apiKey).toMatch(/^gs_/);

    const ping = await request(app).post("/api/iot/location").set("X-Device-Key", device.body.apiKey).send(inside);
    expect(ping.status).toBe(200);
    expect(ping.body.alerts[0]).toMatchObject({ type: "enter", deviceName: "ESP8266 tracker" });

    const listed = await request(app).get("/api/devices").set(auth);
    expect(listed.body[0]).not.toHaveProperty("apiKey"); // key is shown only once

    const forged = await request(app).post("/api/iot/location").set("X-Device-Key", "gs_fake").send(inside);
    expect(forged.status).toBe(401);
  });
});
