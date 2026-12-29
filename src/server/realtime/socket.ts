import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { db, getUserById, toPublicProfile } from '../db/database.js';
import { parseCookies, SESSION_COOKIE, userFromSessionToken } from '../modules/auth.js';
import { domainEvents } from './events.js';
import { districtCenters, districtForPosition, type DistrictId, type PresenceUser, type PublicProfile } from '../../shared/types.js';

interface SocketData {
  userId: string;
  profile: PublicProfile;
}

const WORLD_BOUND = 72;
const MAX_SPEED = 14;
const presence = new Map<string, PresenceUser>();
const socketsByUser = new Map<string, Set<string>>();

const demoPaths: Record<string, Array<[number, number]>> = {
  'demo-aarav': [[-38, -22], [-28, -22], [-28, -34], [-38, -34]],
  'demo-meera': [[28, -18], [40, -18], [40, -30], [28, -30]],
  'demo-kabir': [[24, -28], [36, -28], [36, -16], [24, -16]],
  'demo-sana': [[-8, -42], [8, -42], [8, -54], [-8, -54]],
  'demo-rohan': [[-12, 24], [12, 24], [12, 12], [-12, 12]],
  'demo-ishita': [[-42, -32], [-24, -32], [-24, -20], [-42, -20]],
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function publicPresenceFor(viewerId: string): PresenceUser[] {
  const blocked = new Set<string>();
  const rows = db.prepare(`SELECT blocked_id AS id FROM blocks WHERE blocker_id=?
    UNION SELECT blocker_id AS id FROM blocks WHERE blocked_id=?`).all(viewerId, viewerId) as Array<{ id: string }>;
  for (const row of rows) blocked.add(row.id);
  return [...presence.values()].filter((item) => item.userId !== viewerId && !blocked.has(item.userId));
}

export function attachRealtime(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: true, credentials: true },
    transports: ['websocket', 'polling'],
    pingInterval: 20000,
    pingTimeout: 25000,
  });

  for (const [id, path] of Object.entries(demoPaths)) {
    const row = getUserById(id);
    if (!row) continue;
    const [x, z] = path[0];
    presence.set(id, {
      userId: id,
      profile: toPublicProfile(row),
      position: [x, 0, z],
      rotation: 0,
      moving: true,
      district: districtForPosition(x, z),
      updatedAt: Date.now(),
    });
  }

  let demoTick = 0;
  const demoTimer = setInterval(() => {
    demoTick += 1;
    for (const [id, path] of Object.entries(demoPaths)) {
      const current = presence.get(id);
      if (!current) continue;
      const segmentLength = 90;
      const segment = Math.floor(demoTick / segmentLength) % path.length;
      const nextSegment = (segment + 1) % path.length;
      const progress = (demoTick % segmentLength) / segmentLength;
      const [x1, z1] = path[segment];
      const [x2, z2] = path[nextSegment];
      const x = x1 + (x2 - x1) * progress;
      const z = z1 + (z2 - z1) * progress;
      current.position = [x, 0, z];
      current.rotation = Math.atan2(x2 - x1, z2 - z1);
      current.district = districtForPosition(x, z);
      current.updatedAt = Date.now();
    }
    io.emit('presence:snapshot', [...presence.values()]);
  }, 250);
  demoTimer.unref();

  io.use((socket, next) => {
    const cookies = parseCookies(socket.handshake.headers.cookie);
    const user = userFromSessionToken(cookies[SESSION_COOKIE]);
    if (!user) return next(new Error('unauthorized'));
    socket.data = { userId: user.id, profile: toPublicProfile(user) } satisfies SocketData;
    next();
  });

  io.on('connection', (socket: Socket) => {
    const { userId, profile } = socket.data as SocketData;
    const existingSockets = socketsByUser.get(userId) || new Set<string>();
    existingSockets.add(socket.id);
    socketsByUser.set(userId, existingSockets);
    socket.join(`user:${userId}`);

    if (!presence.has(userId)) {
      const spawn = districtCenters[profile.district] || districtCenters.rajwada;
      presence.set(userId, {
        userId,
        profile,
        position: [spawn[0] + Math.random() * 4 - 2, 0, spawn[2] + Math.random() * 4 - 2],
        rotation: Math.PI,
        moving: false,
        district: profile.district,
        updatedAt: Date.now(),
      });
    } else {
      const current = presence.get(userId)!;
      current.profile = profile;
      current.updatedAt = Date.now();
    }

    socket.emit('presence:snapshot', publicPresenceFor(userId));
    socket.broadcast.emit('presence:upsert', presence.get(userId));

    socket.on('presence:move', (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const data = payload as { position?: unknown; rotation?: unknown; moving?: unknown };
      if (!Array.isArray(data.position) || data.position.length !== 3) return;
      const [rawX, , rawZ] = data.position;
      if (typeof rawX !== 'number' || typeof rawZ !== 'number' || !Number.isFinite(rawX) || !Number.isFinite(rawZ)) return;
      const current = presence.get(userId);
      if (!current) return;
      const now = Date.now();
      const elapsed = Math.max(0.05, Math.min(1, (now - current.updatedAt) / 1000));
      const targetX = clamp(rawX, -WORLD_BOUND, WORLD_BOUND);
      const targetZ = clamp(rawZ, -WORLD_BOUND, WORLD_BOUND);
      const dx = targetX - current.position[0];
      const dz = targetZ - current.position[2];
      const distance = Math.hypot(dx, dz);
      const maxDistance = MAX_SPEED * elapsed + 1.5;
      const scale = distance > maxDistance ? maxDistance / distance : 1;
      const x = current.position[0] + dx * scale;
      const z = current.position[2] + dz * scale;
      current.position = [x, 0, z];
      current.rotation = typeof data.rotation === 'number' && Number.isFinite(data.rotation) ? data.rotation : current.rotation;
      current.moving = data.moving === true;
      current.district = districtForPosition(x, z);
      current.updatedAt = now;
      socket.broadcast.emit('presence:upsert', current);
    });

    socket.on('presence:teleport', (district: unknown) => {
      if (typeof district !== 'string' || !(district in districtCenters)) return;
      const current = presence.get(userId);
      if (!current) return;
      const center = districtCenters[district as DistrictId];
      current.position = [center[0], 0, center[2]];
      current.district = district as DistrictId;
      current.moving = false;
      current.updatedAt = Date.now();
      io.emit('presence:upsert', current);
    });

    socket.on('typing', (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const data = payload as { recipientId?: unknown; conversationId?: unknown; isTyping?: unknown };
      if (typeof data.recipientId !== 'string' || typeof data.conversationId !== 'string') return;
      io.to(`user:${data.recipientId}`).emit('typing', {
        conversationId: data.conversationId,
        senderId: userId,
        isTyping: data.isTyping === true,
      });
    });

    socket.on('disconnect', () => {
      const sockets = socketsByUser.get(userId);
      sockets?.delete(socket.id);
      if (!sockets || sockets.size === 0) {
        socketsByUser.delete(userId);
        presence.delete(userId);
        io.emit('presence:remove', userId);
      }
    });
  });

  domainEvents.on('profile-updated', (profile: PublicProfile) => {
    const current = presence.get(profile.id);
    if (current) {
      current.profile = profile;
      io.emit('presence:upsert', current);
    }
  });
  domainEvents.on('message-created', ({ recipientId, message }: { recipientId: string; message: unknown }) => {
    io.to(`user:${recipientId}`).emit('message:new', message);
    io.to(`user:${recipientId}`).emit('notification:new');
  });
  domainEvents.on('user-notification', (userId: string) => {
    io.to(`user:${userId}`).emit('notification:new');
  });
  domainEvents.on('user-blocked', ({ blockerId, blockedId }: { blockerId: string; blockedId: string }) => {
    io.to(`user:${blockerId}`).emit('presence:remove', blockedId);
    io.to(`user:${blockedId}`).emit('presence:remove', blockerId);
  });

  return io;
}
