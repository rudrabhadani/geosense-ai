// Natural-language zone management: "Alert me when I reach within 500 m of GH Patel College".
// Claude plans the steps and calls these tools; the SDK's tool runner drives the loop.

import Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { serializeZone, Zone } from "../models.js";
import type { LatLng } from "./geofence.js";
import { searchPlaces } from "./geocode.js";

const MODEL = "claude-opus-5-5";
let client: Anthropic | null = null; // created on first use; reads ANTHROPIC_API_KEY

const SYSTEM_PROMPT = `You are GeoSense, an assistant that manages a user's geofences (circular alert zones on a map).
- To create a zone for a named place, first call search_place to get real coordinates. Never invent coordinates.
- If search_place returns several plausible matches, prefer the one closest to the user's current location (when given).
- Default radius: 200 m for a building, 500 m for a campus or neighbourhood, 2000 m for a city area, unless the user says otherwise.
- notify_on: "enter" for "when I reach/arrive", "exit" for "when I leave", "both" if unclear.
- Use list_zones before deleting or when the user asks what zones exist.
- Reply in one or two short sentences saying exactly what you did (zone name, radius, trigger).`;

export async function runZoneAssistant(userId: string, prompt: string, near?: LatLng) {
  let changed = false;

  const tools = [
    betaZodTool({
      name: "search_place",
      description: "Find coordinates for a place name or address using OpenStreetMap. Returns up to 5 matches.",
      inputSchema: z.object({ query: z.string().min(2).describe("Place name or address, include the city") }),
      run: async ({ query }) => JSON.stringify(await searchPlaces(query, near)),
    }),
    betaZodTool({
      name: "list_zones",
      description: "List the user's existing alert zones.",
      inputSchema: z.object({}),
      run: async () => JSON.stringify((await Zone.find({ userId }).lean()).map(serializeZone)),
    }),
    betaZodTool({
      name: "create_zone",
      description: "Create a circular alert zone.",
      inputSchema: z.object({
        name: z.string().min(1).max(80),
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        radius_m: z.number().min(20).max(50_000),
        notify_on: z.enum(["enter", "exit", "both"]),
      }),
      run: async (z_) => {
        const zone = await Zone.create({
          userId,
          name: z_.name,
          center: { type: "Point", coordinates: [z_.lng, z_.lat] },
          radiusM: z_.radius_m,
          notifyOn: z_.notify_on,
        });
        changed = true;
        return JSON.stringify(serializeZone(zone.toObject()));
      },
    }),
    betaZodTool({
      name: "delete_zone",
      description: "Delete one of the user's zones by id (get ids from list_zones).",
      inputSchema: z.object({ zone_id: z.string() }),
      run: async ({ zone_id }) => {
        const result = await Zone.deleteOne({ _id: zone_id, userId }).catch(() => ({ deletedCount: 0 }));
        if (result.deletedCount) changed = true;
        return result.deletedCount ? "Deleted" : "No such zone";
      },
    }),
  ];

  const context = near ? `\n\n(User's current location: ${near.lat.toFixed(5)}, ${near.lng.toFixed(5)})` : "";

  client ??= new Anthropic();
  const final = await client.beta.messages.toolRunner({
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM_PROMPT,
    tools,
    messages: [{ role: "user", content: prompt + context }],
    thinking: { type: "adaptive" },
    output_config: { effort: "low" },
    max_iterations: 6, // safety cap on tool rounds
    // If a safety classifier declines, the API retries on a recommended fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });

  if (final.stop_reason === "refusal") return { reply: "Sorry, I can't help with that.", changed };
  const reply = final.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
  return { reply: reply || "Done.", changed };
}
