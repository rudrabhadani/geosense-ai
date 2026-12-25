# GeoSense AI: smart geofencing with real-time alerts

A full-stack **MERN-style** app (MongoDB, Express, React, Node.js) in TypeScript. You draw zones on a map, or describe them in plain English to an AI assistant, and get **real-time alerts** when your phone or an **IoT GPS tracker (ESP8266)** enters or leaves a zone.

## Features
- **JWT authentication:** register and login with bcrypt-hashed passwords, rate-limited auth routes, and protected APIs
- **Geofences on a map:** click the map to place a zone, then set its radius (20 m to 50 km) and choose alerts on enter, exit or both. Zones can be paused, resumed and deleted.
- **Live tracking:** the browser's Geolocation API (`watchPosition`) streams your position to the server
- **IoT devices:** register a tracker to get a one-time API key (only its SHA-256 hash is stored). The device posts GPS fixes to `/api/iot/location`. Arduino code is in `firmware/`.
- **Geofence engine:** haversine distance with **state-based enter/exit detection**, so an alert fires once per crossing, not on every ping
- **Real-time alerts** pushed over **Socket.IO** (WebSockets), with a private room per user, browser notifications, and saved alert history
- **AI assistant (Claude tool calling):** "Alert me when I reach within 500 m of Anand railway station". The AI looks up real coordinates with OpenStreetMap, then creates the zone. It can also list and delete zones.
- **Tests:** 11 automated tests (Vitest + Supertest + in-memory MongoDB) covering auth, validation, user data isolation, alert detection and IoT key checks

## Architecture
```
 Phone browser ──(Geolocation API)──┐
                                    ▼
 ESP8266 + GPS ──POST /api/iot/location (X-Device-Key)──► Express API ──► MongoDB
                                    │                        │  (users, zones, devices, alerts)
 React dashboard ◄── Socket.IO ─────┘                        │
   (map, zones, alerts)        "alert" events                ├─► Geofence engine (haversine + state)
                                                             └─► Claude tool-calling agent ──► OpenStreetMap geocoding
```

## Tech stack
| Layer | Tech |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Leaflet (react-leaflet), Socket.IO client |
| Backend | Node.js, Express 5, TypeScript, Socket.IO, Zod validation, Helmet, express-rate-limit |
| Database | MongoDB + Mongoose (GeoJSON points, 2dsphere index) |
| Auth | JWT, bcrypt, hashed device API keys |
| AI | Anthropic Claude API (tool runner, 4 tools), OpenStreetMap Nominatim |
| IoT | ESP8266 (Arduino), NEO-6M GPS, HTTP |
| Testing | Vitest, Supertest, mongodb-memory-server |

## Run locally
```bash
# API (terminal 1)
cd server
npm install
cp .env.example .env          # set JWT_SECRET and ANTHROPIC_API_KEY
npm run dev:memory            # uses an in-memory MongoDB (no install needed; data resets on restart)
# or: npm run dev             # uses MONGODB_URI (local MongoDB or a free MongoDB Atlas cluster)

# Web app (terminal 2)
cd client
npm install
npm run dev                   # open http://localhost:5175

# Tests
cd server && npm test
```

### Try the IoT flow without hardware
1. In the dashboard, create a zone and add an IoT device. Copy its key.
2. Run `npm run simulate -- <DEVICE_KEY> <zone lat> <zone lng>` from `server/`. A simulated tracker walks through the zone, and the alerts appear live in the dashboard.

## API
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/register` · `/api/auth/login` | none | Returns a JWT |
| GET | `/api/auth/me` | JWT | Current user |
| GET/POST | `/api/zones` | JWT | List or create zones |
| PATCH/DELETE | `/api/zones/:id` | JWT | Update (rename, radius, pause) or delete |
| GET/POST/DELETE | `/api/devices` | JWT | IoT devices (the key is shown once on create) |
| POST | `/api/locations` | JWT | Location from the browser |
| POST | `/api/iot/location` | `X-Device-Key` | Location from an IoT device |
| GET | `/api/alerts` | JWT | Alert history, newest first |
| POST | `/api/ai/command` | JWT | Natural-language zone management |

The ESP8266 sketch in `firmware/` is a reference implementation and has not been tested on hardware.
