# GeoSense AI: smart geofencing with real-time IoT alerts

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-010101?logo=socketdotio&logoColor=white)
![Claude API](https://img.shields.io/badge/Claude_API-D97757?logo=anthropic&logoColor=white)
![Tests](https://img.shields.io/badge/tests-11_passing-brightgreen)

A full-stack TypeScript app (MongoDB, Express, React, Node.js). Draw zones on a map, or describe them in plain English to an AI assistant, and get **live alerts** when your phone or an **IoT GPS tracker (ESP8266)** enters or leaves a zone.

![A simulated GPS tracker walks through the GCET campus zone; the "entered" and "left" alerts appear live](docs/live-demo.gif)

*A simulated GPS tracker walks north through the "GCET campus" zone in Anand. The server detects the crossings and pushes "entered" and then "left" to the dashboard over WebSockets, once each.*

## Screenshots

| Dashboard: zones, devices and the AI assistant | Live alerts after a tracker crosses a zone |
| --- | --- |
| ![Dashboard with three zones on the map of Anand](docs/dashboard.png) | ![Alerts panel showing entered and left GCET campus](docs/live-alerts.png) |

## Features
- **Geofences on a map:** click the map to place a zone, set its radius (20 m to 50 km), and choose alerts on enter, exit or both. Zones can be paused, resumed and deleted.
- **Live tracking:** the browser's Geolocation API streams your position, and IoT trackers post GPS fixes to `/api/iot/location`.
- **Real-time alerts** over **Socket.IO**, with a private room per user, browser notifications and saved alert history.
- **AI assistant (Claude tool calling):** "Alert me when I reach within 500 m of Anand railway station". The assistant looks up real coordinates on OpenStreetMap, then creates the zone. It can also list and delete zones.
- **Secure by default:** JWT authentication with bcrypt, rate-limited auth routes, Zod validation on every request, Helmet headers and per-user data isolation.
- **IoT devices:** registering a tracker gives a one-time API key; only its SHA-256 hash is stored. Arduino code for an ESP8266 with a NEO-6M GPS is in `firmware/`.

## Key engineering decisions
| Problem | Decision |
| --- | --- |
| A tracker sends a fix every few seconds, but an alert should fire once per crossing | Each device stores the set of zones it is inside. The engine compares the new set with the old one: newly inside = **enter**, newly outside = **exit**. |
| Latitude and longitude are not flat x/y coordinates | Distance uses the **haversine** formula (great-circle distance), tested against a known distance (Ahmedabad to Anand, about 64 km). |
| Alerts must reach only their owner, in real time | The Socket.IO handshake carries the JWT; the server verifies it and joins the socket to a private room `user:<id>`. Alerts are emitted only to that room. |
| One user must never see another user's zones | Every query filters by the user id from the verified JWT, never from the request body. A test proves a second user sees none of the first user's zones, and deleting one returns 404. |
| A leaked database must not leak device keys | Device keys are shown once and stored only as SHA-256 hashes, like passwords. |
| The AI must not guess coordinates | The model gets 4 tools (`search_place`, `list_zones`, `create_zone`, `delete_zone`) and real OpenStreetMap results; the tool loop is capped at 6 rounds and the AI route is rate-limited. |
| Fast geographic queries as zones grow | Zone centers are stored as GeoJSON points with a MongoDB **2dsphere** index. |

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

## Tests
11 automated tests, run against a real MongoDB engine in memory (`cd server && npm test`):

| Area | What is checked |
| --- | --- |
| Geofence engine | Haversine distance (zero for the same point; Ahmedabad to Anand about 64 km); "enter" fires once when crossing in; "exit" fires on leaving; `notifyOn` is respected |
| Auth | Register, login and profile; duplicate email, wrong password and missing token are rejected; input is validated |
| Zones and alerts | Enter and exit alerts when a location crosses a zone; each user's zones stay private |
| IoT devices | Locations signed with the device key are accepted; unknown keys are rejected |

## Run locally
```bash
# API (terminal 1)
cd server
npm install
cp .env.example .env          # set JWT_SECRET (and ANTHROPIC_API_KEY for the AI assistant)
npm run dev:memory            # in-memory MongoDB: no install needed, data resets on restart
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
2. From `server/`, run `npm run simulate -- <DEVICE_KEY> <zone lat> <zone lng>`. A simulated tracker walks through the zone and the alerts appear live, as in the GIF above.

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

## What I would add to scale it
- The Socket.IO Redis adapter, so several API servers share the same user rooms behind a load balancer
- A queue for incoming locations, so bursts from many trackers don't slow the API
- A `$geoWithin` query on the 2dsphere index to check only zones near each fix, plus caching of active zones

## Notes
- The screenshots and GIF use a simulated tracker (`npm run simulate`); the map is OpenStreetMap.
- The ESP8266 sketch in `firmware/` is a reference implementation and has not been tested on hardware.

## Author
**Rudra Bhadani** · B.Tech in Internet of Things, G H Patel College of Engineering & Technology · [LinkedIn](https://www.linkedin.com/in/rudra-bhadani) · rudrabhadani8@gmail.com
