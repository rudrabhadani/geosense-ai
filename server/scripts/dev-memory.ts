// Run the API against a throwaway in-memory MongoDB - no MongoDB install needed.
// Data is lost when the process stops; use `npm run dev` with a real MONGODB_URI to keep it.
import { MongoMemoryServer } from "mongodb-memory-server";

const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongo.getUri("geosense");
console.log("In-memory MongoDB started");
await import("../src/index.js");
