import { createServer } from "node:http";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { initRealtime } from "./realtime.js";

await mongoose.connect(config.mongoUri);
console.log("MongoDB connected");

const server = createServer(createApp());
initRealtime(server);
server.listen(config.port, () => console.log(`GeoSense API on http://localhost:${config.port}`));
