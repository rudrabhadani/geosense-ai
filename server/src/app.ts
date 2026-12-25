import Anthropic from "@anthropic-ai/sdk";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { config } from "./config.js";
import { router } from "./routes.js";

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: "20kb" }));

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api", router);
  app.use((_req, res) => res.status(404).json({ error: "Not found" }));

  // Central error handler: Express 5 forwards rejected async handlers here
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof Anthropic.AuthenticationError) return res.status(503).json({ error: "AI is not configured (check ANTHROPIC_API_KEY)" });
    if (err instanceof Anthropic.RateLimitError) return res.status(429).json({ error: "AI is busy, try again shortly" });
    if (err instanceof Anthropic.APIError) return res.status(502).json({ error: "AI service error" });
    if (err.name === "CastError") return res.status(400).json({ error: "Invalid id" });
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });
  return app;
}
