import type http from "node:http";
import { Server } from "socket.io";
import { prisma } from "./db";
import { verifyToken } from "./utils/jwt";

// ─────────────────────────────────────────────────────────────
// Live Circle chat over Socket.IO
//
// The browser connects with its login token, then joins a room for each
// Circle it has open. The REST routes broadcast into those rooms (new
// messages, reaction counts, new members), and members can send a
// short-lived "typing" signal to each other.
//
// Events to the browser:  message:new, message:reactions, member:joined, typing
// Events from the browser: circle:join (with ack), circle:leave, typing
// ─────────────────────────────────────────────────────────────

let io: Server | null = null;

const room = (circleId: string) => `circle:${circleId}`;

export async function isCircleMember(circleId: string, userId: string) {
  const membership = await prisma.circleMember.findUnique({
    where: { circleId_userId: { circleId, userId } },
    select: { userId: true },
  });
  return membership !== null;
}

export function initRealtime(server: http.Server, corsOrigin: string[]) {
  io = new Server(server, { cors: { origin: corsOrigin, credentials: true } });

  // Only logged-in users can connect
  io.use(async (socket, next) => {
    try {
      const token: unknown = socket.handshake.auth?.["token"];
      if (typeof token !== "string") throw new Error("missing token");
      const { userId } = verifyToken(token);
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, displayName: true },
      });
      if (!user) throw new Error("unknown user");
      socket.data.userId = user.id;
      socket.data.displayName = user.displayName;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const userId: string = socket.data.userId;

    // Join a Circle's room, only if this user is a member
    socket.on("circle:join", async (circleId: unknown, ack?: (res: { ok: boolean }) => void) => {
      const ok =
        typeof circleId === "string" && (await isCircleMember(circleId, userId).catch(() => false));
      if (ok) await socket.join(room(circleId));
      if (typeof ack === "function") ack({ ok });
    });

    socket.on("circle:leave", (circleId: unknown) => {
      if (typeof circleId === "string") void socket.leave(room(circleId));
    });

    // "<name> is typing…" for everyone else in the room
    socket.on("typing", (payload: unknown) => {
      const circleId = (payload as { circleId?: unknown } | null)?.circleId;
      if (typeof circleId !== "string" || !socket.rooms.has(room(circleId))) return;
      socket.to(room(circleId)).emit("typing", {
        circleId,
        userId,
        displayName: socket.data.displayName as string,
      });
    });
  });

  return io;
}

/** Send an event to everyone with this Circle open. A no-op if realtime isn't running (e.g. tests). */
export function emitToCircle(circleId: string, event: string, payload: unknown) {
  io?.to(room(circleId)).emit(event, payload);
}
