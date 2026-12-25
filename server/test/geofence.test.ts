import { describe, expect, it } from "vitest";
import { distanceM, evaluate, type Fence } from "../src/services/geofence.js";

const college = { lat: 22.5525, lng: 72.9237 }; // Anand, Gujarat

describe("distanceM", () => {
  it("is zero for the same point", () => {
    expect(distanceM(college, college)).toBe(0);
  });

  it("matches a known distance (Ahmedabad to Anand is about 64 km)", () => {
    const ahmedabad = { lat: 23.0225, lng: 72.5714 };
    expect(distanceM(ahmedabad, college) / 1000).toBeCloseTo(63.6, 0);
  });
});

describe("evaluate", () => {
  const fence: Fence = { id: "z1", ...college, radiusM: 500, notifyOn: "both" };
  const near = { lat: 22.5545, lng: 72.9237 }; // ~220 m north
  const far = { lat: 22.5725, lng: 72.9237 }; // ~2.2 km north

  it("fires 'enter' once when crossing into a zone", () => {
    const first = evaluate(near, [fence], new Set());
    expect(first.events).toEqual([{ zoneId: "z1", type: "enter" }]);
    const second = evaluate(near, [fence], first.inside);
    expect(second.events).toEqual([]); // still inside: no duplicate alert
  });

  it("fires 'exit' when leaving", () => {
    const { events, inside } = evaluate(far, [fence], new Set(["z1"]));
    expect(events).toEqual([{ zoneId: "z1", type: "exit" }]);
    expect(inside.size).toBe(0);
  });

  it("respects notifyOn", () => {
    const enterOnly: Fence = { ...fence, notifyOn: "enter" };
    expect(evaluate(far, [enterOnly], new Set(["z1"])).events).toEqual([]);
    const exitOnly: Fence = { ...fence, notifyOn: "exit" };
    expect(evaluate(near, [exitOnly], new Set()).events).toEqual([]);
  });
});
