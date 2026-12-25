import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name} (see .env.example)`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  mongoUri: process.env.MONGODB_URI ?? "mongodb://localhost:27017/geosense",
  jwtSecret: process.env.NODE_ENV === "test" ? "test-secret" : required("JWT_SECRET"),
  jwtExpiresIn: "7d",
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:5175",
};
