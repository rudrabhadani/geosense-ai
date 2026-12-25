import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { config } from "./config.js";
import { verifyToken } from "./middleware/auth.js";

let io: Server | null = null;

/** Socket.IO server: each logged-in browser joins a private room so alerts reach only its owner. */
export function initRealtime(server: HttpServer) {
  io = new Server(server, { cors: { origin: config.clientOrigin } });
  io.use((socket, next) => {
    try {
      socket.data.userId = verifyToken(String(socket.handshake.auth.token ?? ""));
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });
  io.on("connection", (socket) => socket.join(`user:${socket.data.userId}`));
  return io;
}

export function emitToUser(userId: string, event: string, data: unknown) {
  io?.to(`user:${userId}`).emit(event, data);
}
