import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { db, getUserById, toPublicProfile } from '../db/database.js';
import { parseCookies, SESSION_COOKIE, userFromSessionToken } from '../modules/auth.js';
import { domainEvents } from './events.js';
import { districtSpawns, districtForPosition, type DistrictId, type PresenceState, type PresenceUser, type PublicProfile } from '../../shared/types.js';
import { randomUUID } from 'node:crypto';
import { notify } from '../modules/notifications.js';

interface SocketData {
  userId: string;
  profile: PublicProfile;
}

const WORLD_BOUND = 72;
const MAX_SPEED = 14;
const presence = new Map<string, PresenceUser>();
const socketsByUser = new Map<string, Set<string>>();
const waveAttempts = new Map<string, number[]>();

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

const blockCache = new Map<string, Set<string>>();
function blockedIdsFor(viewerId: string): Set<string> {
  const cached = blockCache.get(viewerId);
  if (cached) return cached;
  const rows = db.prepare(`SELECT blocked_id AS id FROM blocks WHERE blocker_id=?
    UNION SELECT blocker_id AS id FROM blocks WHERE blocked_id=?`).all(viewerId, viewerId) as Array<{ id: string }>;
  const set = new Set(rows.map((row) => row.id));
  blockCache.set(viewerId, set);
  return set;
}
function canSee(viewerId: string, targetId: string): boolean {
  if (viewerId === targetId) return false;
  return !blockedIdsFor(viewerId).has(targetId);
}
const INTEREST_RADIUS = 60;
function nearby(viewer: PresenceUser | undefined, item: PresenceUser): boolean {
  if (!viewer) return true;
  return Math.hypot(viewer.position[0] - item.position[0], viewer.position[2] - item.position[2]) <= INTEREST_RADIUS;
}
function stateOf(item: PresenceUser): PresenceState {
  return { userId: item.userId, position: item.position, rotation: item.rotation, moving: item.moving, district: item.district, updatedAt: item.updatedAt };
}
function snapshotFor(viewerId: string): { profiles: PublicProfile[]; states: PresenceState[] } {
  const blocked = blockedIdsFor(viewerId);
  const items = [...presence.values()].filter((item) => item.userId !== viewerId && !blocked.has(item.userId));
  return { profiles: items.map((item) => item.profile), states: items.map(stateOf) };
}
const dirtyStates = new Set<string>();
let flushTimer: ReturnType<typeof setInterval> | null = null;
function emitState(io: Server, item: PresenceUser, _exceptUserId?: string): void {
  dirtyStates.add(item.userId);
  if (flushTimer) return;
  flushTimer = setInterval(() => {
    if (dirtyStates.size === 0) return;
    const items = [...dirtyStates].map((id) => presence.get(id)).filter(Boolean) as PresenceUser[];
    dirtyStates.clear();
    for (const [viewerId, socketIds] of socketsByUser) {
      const viewer = presence.get(viewerId);
      const states = items.filter((item) => item.userId !== viewerId && canSee(viewerId, item.userId) && nearby(viewer, item)).map(stateOf);
      if (states.length === 0) continue;
      for (const socketId of socketIds) io.to(socketId).emit('presence:states', states);
    }
  }, 100);
  flushTimer.unref();
}
function emitProfile(io: Server, item: PresenceUser, exceptUserId?: string): void {
  for (const [viewerId, socketIds] of socketsByUser) {
    if (viewerId === exceptUserId || !canSee(viewerId, item.userId)) continue;
    for (const socketId of socketIds) io.to(socketId).emit('presence:profile', { profile: item.profile, state: stateOf(item) });
  }
}
function emitRemove(io: Server, userId: string): void {
  for (const [viewerId, socketIds] of socketsByUser) {
    if (viewerId === userId) continue;
    for (const socketId of socketIds) io.to(socketId).emit('presence:remove', userId);
  }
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
    for (const id of Object.keys(demoPaths)) { const item = presence.get(id); if (item) emitState(io, item); }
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
      const spawn = districtSpawns[profile.district] || districtSpawns.rajwada;
      presence.set(userId, {
        userId,
        profile,
        position: [spawn[0] + Math.random() * 2 - 1, 0, spawn[2] + Math.random() * 2 - 1],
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

    socket.emit('presence:snapshot', snapshotFor(userId));
    emitProfile(io, presence.get(userId)!, userId);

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
      emitState(io, current, userId);
    });

    socket.on('presence:teleport', (district: unknown) => {
      if (typeof district !== 'string' || !(district in districtSpawns)) return;
      const current = presence.get(userId);
      if (!current) return;
      const center = districtSpawns[district as DistrictId];
      current.position = [center[0], 0, center[2]];
      current.district = district as DistrictId;
      current.moving = false;
      current.updatedAt = Date.now();
      emitState(io, current, userId);
    });


    socket.on('wave:send', (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const recipientId = (payload as { recipientId?: unknown }).recipientId;
      if (typeof recipientId !== 'string' || recipientId === userId || !canSee(userId, recipientId)) return;
      const sender = presence.get(userId);
      const recipient = presence.get(recipientId);
      if (!sender || !recipient) return;
      const distance = Math.hypot(sender.position[0] - recipient.position[0], sender.position[2] - recipient.position[2]);
      if (distance > 9) {
        socket.emit('wave:error', 'Move closer before waving.');
        return;
      }
      const nowMs = Date.now();
      const attempts = (waveAttempts.get(userId) || []).filter((time) => nowMs - time < 60 * 1000);
      if (attempts.length >= 10) {
        socket.emit('wave:error', 'Wave limit reached. Please wait a minute.');
        return;
      }
      attempts.push(nowMs);
      waveAttempts.set(userId, attempts);
      const recent = db.prepare(`SELECT id FROM waves WHERE sender_id=? AND recipient_id=? AND status='pending' AND expires_at>?`)
        .get(userId, recipientId, new Date().toISOString()) as { id: string } | undefined;
      if (recent) return;
      const id = randomUUID();
      const now = new Date();
      db.prepare('INSERT INTO waves (id,sender_id,recipient_id,status,expires_at,created_at,updated_at) VALUES (?,?,?,\'pending\',?,?,?)')
        .run(id, userId, recipientId, new Date(now.getTime() + 5 * 60 * 1000).toISOString(), now.toISOString(), now.toISOString());
      if (!recipient.profile.isDemo) notify(recipientId, 'wave', 'Someone waved at you', `${profile.name} is nearby and would like to chat.`);
      io.to(`user:${recipientId}`).emit('wave:request', {
        id, sender: profile, recipientId, status: 'pending', conversationId: '', createdAt: now.toISOString(),
      });
      socket.emit('wave:sent', { id, recipientId });
    });

    socket.on('typing', (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const data = payload as { recipientId?: unknown; conversationId?: unknown; isTyping?: unknown };
      if (typeof data.recipientId !== 'string' || typeof data.conversationId !== 'string') return;
      if (!canSee(userId, data.recipientId)) return;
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
        emitRemove(io, userId);
      }
    });
  });

  domainEvents.on('profile-updated', (profile: PublicProfile) => {
    const current = presence.get(profile.id);
    if (current) {
      current.profile = profile;
      emitProfile(io, current, profile.id);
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
    blockCache.delete(blockerId);
    blockCache.delete(blockedId);
    io.to(`user:${blockerId}`).emit('presence:remove', blockedId);
    io.to(`user:${blockedId}`).emit('presence:remove', blockerId);
  });
  domainEvents.on('wave-responded', ({ senderId, recipientId, status, conversationId }: { senderId: string; recipientId: string; status: string; conversationId: string }) => {
    if (!canSee(senderId, recipientId)) return;
    const recipient = getUserById(recipientId);
    io.to(`user:${senderId}`).emit('wave:responded', {
      status, conversationId, profile: recipient ? toPublicProfile(recipient) : null,
    });
  });

  return io;
}
