import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  db,
  defaultAvatar,
  getUserByEmail,
  getUserById,
  toCurrentUser,
  toPublicProfile,
  type UserRow,
} from '../db/database.js';
import { clearSession, createSession, currentUser, hashPassword, requireUser, verifyPassword } from './auth.js';
import { notify } from './notifications.js';
import { domainEvents } from '../realtime/events.js';
import type { Connection, Conversation, Job, Message, NotificationItem, Referral } from '../../shared/types.js';

const intentSchema = z.enum([
  'looking_for_opportunities', 'open_to_referrals', 'hiring', 'mentoring',
  'collaborating', 'exploring', 'do_not_disturb',
]);
const districtSchema = z.enum(['rajwada', 'vijay-nagar', 'new-palasia', 'apollo-tower']);
const avatarSchema = z.object({
  skinTone: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  hairStyle: z.enum(['short', 'curly', 'long', 'bun', 'bald']),
  hairColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  outfitColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accessory: z.enum(['none', 'glasses', 'cap', 'bag']),
});
const optionalUrl = z.string().trim().max(500).refine((value) => value === '' || /^https?:\/\//i.test(value), 'Use a full http or https URL.');

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  headline: z.string().trim().max(140),
  role: z.string().trim().max(80),
  company: z.string().trim().max(100),
  location: z.string().trim().max(100),
  skills: z.array(z.string().trim().min(1).max(40)).max(16),
  education: z.string().trim().max(160),
  experience: z.string().trim().max(80),
  interests: z.array(z.string().trim().min(1).max(50)).max(12),
  intent: intentSchema,
  bio: z.string().trim().max(700),
  linkedinUrl: optionalUrl,
  githubUrl: optionalUrl,
  portfolioUrl: optionalUrl,
  avatar: avatarSchema,
  district: districtSchema,
});

function validationError(error: z.ZodError): string {
  return error.issues[0]?.message || 'Please check the details and try again.';
}

const authAttempts = new Map<string, { count: number; resetAt: number }>();
function rateLimited(key: string, limit = 12, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const existing = authAttempts.get(key);
  if (!existing || existing.resetAt <= now) {
    authAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  existing.count += 1;
  return existing.count > limit;
}

interface JobRow {
  id: string; title: string; company: string; location: string; district: Job['district'];
  type: string; experience: string; skills_json: string; description: string; apply_url: string;
  posted_by: string; posted_by_name: string; expires_at: string; is_demo: number; created_at: string;
}
function toJob(row: JobRow): Job {
  return {
    id: row.id, title: row.title, company: row.company, location: row.location, district: row.district,
    type: row.type, experience: row.experience,
    skills: JSON.parse(row.skills_json) as string[], description: row.description, applyUrl: row.apply_url,
    postedBy: row.posted_by, postedByName: row.posted_by_name, expiresAt: row.expires_at,
    createdAt: row.created_at, isDemo: row.is_demo === 1,
  };
}

function blockedBetween(a: string, b: string): boolean {
  return Boolean(db.prepare('SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)').get(a, b, b, a));
}

function connectionState(viewerId: string, otherId: string): string {
  const row = db.prepare(`SELECT status FROM connections WHERE
    (requester_id=? AND recipient_id=?) OR (requester_id=? AND recipient_id=?)`)
    .get(viewerId, otherId, otherId, viewerId) as { status: string } | undefined;
  return row?.status || 'none';
}

export async function registerApi(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async () => ({
    ok: true,
    service: 'virtual-indore',
    time: new Date().toISOString(),
    database: 'sqlite',
  }));

  app.post('/api/auth/register', async (request, reply) => {
    if (rateLimited(`register:${request.ip}`)) return reply.code(429).send({ error: 'Too many attempts. Please wait and try again.' });
    const parsed = z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().email().max(160),
      password: z.string().min(8).max(128),
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationError(parsed.error) });
    if (getUserByEmail(parsed.data.email)) return reply.code(409).send({ error: 'An account with this email already exists.' });

    const id = randomUUID();
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO users (
      id,email,password_hash,name,avatar_json,created_at,updated_at
    ) VALUES (?,?,?,?,?,?,?)`).run(
      id, parsed.data.email.toLowerCase(), hashPassword(parsed.data.password), parsed.data.name,
      JSON.stringify(defaultAvatar), now, now,
    );
    createSession(reply, id, request);
    return { user: toCurrentUser(getUserById(id)!) };
  });

  app.post('/api/auth/login', async (request, reply) => {
    if (rateLimited(`login:${request.ip}`)) return reply.code(429).send({ error: 'Too many attempts. Please wait and try again.' });
    const parsed = z.object({
      email: z.string().trim().email().max(160),
      password: z.string().min(1).max(128),
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationError(parsed.error) });
    const user = getUserByEmail(parsed.data.email);
    if (!user || user.is_demo === 1 || !verifyPassword(parsed.data.password, user.password_hash)) {
      return reply.code(401).send({ error: 'Email or password is incorrect.' });
    }
    createSession(reply, user.id, request);
    return { user: toCurrentUser(user) };
  });

  app.post('/api/auth/demo', async (request, reply) => {
    if (rateLimited(`demo:${request.ip}`, 20)) return reply.code(429).send({ error: 'Too many demo sessions. Please wait and try again.' });
    const id = randomUUID();
    const now = new Date().toISOString();
    const suffix = id.slice(0, 6).toUpperCase();
    db.prepare(`INSERT INTO users (
      id,email,password_hash,name,headline,role,company,skills_json,education,experience,interests_json,
      intent,bio,avatar_json,onboarding_complete,district,created_at,updated_at
    ) VALUES (?,?,NULL,?,?,?,?,?,?,?,?,?,?,?,1,'rajwada',?,?)`).run(
      id,
      `guest-${id}@guest.virtualindore.local`,
      `Guest Explorer ${suffix}`,
      'Exploring Indore’s professional community',
      'Software Engineer',
      'Open to opportunities',
      JSON.stringify(['React', 'Node.js', 'TypeScript']),
      'B.Tech, Computer Science',
      'Early career',
      JSON.stringify(['Startups', 'Mentoring', 'Product engineering']),
      'looking_for_opportunities',
      'I am exploring Virtual Indore and meeting professionals across the city.',
      JSON.stringify({ ...defaultAvatar, outfitColor: '#7c3aed', accentColor: '#facc15' }),
      now,
      now,
    );
    createSession(reply, id, request);
    return { user: toCurrentUser(getUserById(id)!) };
  });

  app.post('/api/auth/logout', async (request, reply) => {
    clearSession(request, reply);
    return { ok: true };
  });

  app.get('/api/me', async (request, reply) => {
    const user = currentUser(request);
    if (!user) return reply.code(401).send({ error: 'Not signed in.' });
    return { user: toCurrentUser(user) };
  });

  app.put('/api/me/profile', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const parsed = profileSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationError(parsed.error) });
    const p = parsed.data;
    db.prepare(`UPDATE users SET
      name=?,headline=?,role=?,company=?,location=?,skills_json=?,education=?,experience=?,
      interests_json=?,intent=?,bio=?,linkedin_url=?,github_url=?,portfolio_url=?,avatar_json=?,
      district=?,onboarding_complete=1,updated_at=? WHERE id=?`).run(
      p.name, p.headline, p.role, p.company, p.location, JSON.stringify(p.skills), p.education,
      p.experience, JSON.stringify(p.interests), p.intent, p.bio, p.linkedinUrl, p.githubUrl,
      p.portfolioUrl, JSON.stringify(p.avatar), p.district, new Date().toISOString(), user.id,
    );
    const updated = getUserById(user.id)!;
    domainEvents.emit('profile-updated', toPublicProfile(updated));
    return { user: toCurrentUser(updated) };
  });

  app.get('/api/directory', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const query = z.object({
      q: z.string().trim().max(100).optional().default(''),
      intent: intentSchema.optional(),
      district: districtSchema.optional(),
    }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: validationError(query.error) });
    const rows = db.prepare(`SELECT * FROM users WHERE id != ?
      AND id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id=?)
      AND id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id=?)
      ORDER BY is_demo DESC, name ASC LIMIT 200`).all(user.id, user.id, user.id) as UserRow[];
    const needle = query.data.q.toLowerCase();
    const people = rows.map(toPublicProfile).filter((profile) => {
      if (query.data.intent && profile.intent !== query.data.intent) return false;
      if (query.data.district && profile.district !== query.data.district) return false;
      if (!needle) return true;
      return [profile.name, profile.headline, profile.role, profile.company, ...profile.skills]
        .join(' ').toLowerCase().includes(needle);
    }).map((profile) => ({ ...profile, connectionStatus: connectionState(user.id, profile.id) }));
    return { people };
  });

  app.get('/api/jobs', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = db.prepare(`SELECT jobs.*, users.name AS posted_by_name FROM jobs
      JOIN users ON users.id=jobs.posted_by
      WHERE jobs.expires_at > ? ORDER BY jobs.created_at DESC LIMIT 100`)
      .all(new Date().toISOString()) as JobRow[];
    return { jobs: rows.map(toJob) };
  });

  app.post('/api/jobs', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const parsed = z.object({
      title: z.string().trim().min(3).max(100),
      company: z.string().trim().min(2).max(100),
      location: z.string().trim().min(2).max(120),
      district: districtSchema,
      type: z.string().trim().min(2).max(40),
      experience: z.string().trim().min(1).max(60),
      skills: z.array(z.string().trim().min(1).max(40)).max(12),
      description: z.string().trim().min(30).max(2000),
      applyUrl: optionalUrl,
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationError(parsed.error) });
    const id = randomUUID();
    const now = new Date();
    const expires = new Date(now.getTime() + 45 * 24 * 60 * 60 * 1000);
    const j = parsed.data;
    db.prepare(`INSERT INTO jobs (
      id,title,company,location,district,type,experience,skills_json,description,apply_url,
      posted_by,expires_at,is_demo,created_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?)`).run(
      id, j.title, j.company, j.location, j.district, j.type, j.experience,
      JSON.stringify(j.skills), j.description, j.applyUrl, user.id, expires.toISOString(), now.toISOString(),
    );
    const row = db.prepare(`SELECT jobs.*, users.name AS posted_by_name FROM jobs JOIN users ON users.id=jobs.posted_by WHERE jobs.id=?`)
      .get(id) as JobRow;
    return reply.code(201).send({ job: toJob(row) });
  });

  app.get('/api/connections', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = db.prepare(`SELECT * FROM connections WHERE requester_id=? OR recipient_id=?
      ORDER BY created_at DESC`).all(user.id, user.id) as Array<{
        id: string; requester_id: string; recipient_id: string; status: Connection['status'];
        note: string; created_at: string;
      }>;
    const connections: Connection[] = rows.flatMap((row) => {
      const otherId = row.requester_id === user.id ? row.recipient_id : row.requester_id;
      const other = getUserById(otherId);
      if (!other) return [];
      return [{
        id: row.id, requesterId: row.requester_id, recipientId: row.recipient_id,
        status: row.status, note: row.note, createdAt: row.created_at,
        profile: toPublicProfile(other),
        direction: row.requester_id === user.id ? 'outgoing' : 'incoming',
      }];
    });
    return { connections };
  });

  app.post('/api/connections', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const parsed = z.object({
      recipientId: z.string().min(1),
      note: z.string().trim().max(500).optional().default(''),
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationError(parsed.error) });
    const recipient = getUserById(parsed.data.recipientId);
    if (!recipient || recipient.id === user.id) return reply.code(404).send({ error: 'That professional could not be found.' });
    if (blockedBetween(user.id, recipient.id)) return reply.code(403).send({ error: 'You cannot connect with this user.' });
    const existing = db.prepare(`SELECT * FROM connections WHERE
      (requester_id=? AND recipient_id=?) OR (requester_id=? AND recipient_id=?)`)
      .get(user.id, recipient.id, recipient.id, user.id) as { id: string; status: string } | undefined;
    if (existing) return reply.code(409).send({ error: `A connection already exists with status: ${existing.status}.` });
    const id = randomUUID();
    const now = new Date().toISOString();
    db.prepare('INSERT INTO connections (id,requester_id,recipient_id,status,note,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(id, user.id, recipient.id, 'pending', parsed.data.note, now, now);
    if (recipient.is_demo === 0) {
      notify(recipient.id, 'connection', 'New connection request', `${user.name} would like to connect with you.`);
      domainEvents.emit('user-notification', recipient.id);
    }
    return reply.code(201).send({ id, status: 'pending' });
  });

  app.patch('/api/connections/:id', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
    const body = z.object({ status: z.enum(['accepted', 'declined']) }).safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: 'Invalid connection update.' });
    const row = db.prepare('SELECT * FROM connections WHERE id=?').get(params.data.id) as {
      requester_id: string; recipient_id: string; status: string;
    } | undefined;
    if (!row || row.recipient_id !== user.id) return reply.code(404).send({ error: 'Connection request not found.' });
    db.prepare('UPDATE connections SET status=?,updated_at=? WHERE id=?')
      .run(body.data.status, new Date().toISOString(), params.data.id);
    notify(row.requester_id, 'connection', 'Connection updated', `${user.name} ${body.data.status} your connection request.`);
    domainEvents.emit('user-notification', row.requester_id);
    return { ok: true, status: body.data.status };
  });

  app.get('/api/conversations', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = db.prepare('SELECT * FROM conversations WHERE user_low_id=? OR user_high_id=? ORDER BY updated_at DESC')
      .all(user.id, user.id) as Array<{ id: string; user_low_id: string; user_high_id: string; updated_at: string }>;
    const conversations: Conversation[] = rows.flatMap((row) => {
      const otherId = row.user_low_id === user.id ? row.user_high_id : row.user_low_id;
      const other = getUserById(otherId);
      if (!other) return [];
      const last = db.prepare('SELECT body,created_at FROM messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT 1')
        .get(row.id) as { body: string; created_at: string } | undefined;
      const unread = db.prepare('SELECT COUNT(*) AS count FROM messages WHERE conversation_id=? AND sender_id!=? AND read_at IS NULL')
        .get(row.id, user.id) as { count: number };
      return [{
        id: row.id, profile: toPublicProfile(other), lastMessage: last?.body || '',
        lastMessageAt: last?.created_at || row.updated_at, unreadCount: unread.count,
      }];
    });
    return { conversations };
  });

  app.post('/api/conversations', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const parsed = z.object({ recipientId: z.string().min(1) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationError(parsed.error) });
    const recipient = getUserById(parsed.data.recipientId);
    if (!recipient || recipient.id === user.id) return reply.code(404).send({ error: 'That professional could not be found.' });
    if (blockedBetween(user.id, recipient.id)) return reply.code(403).send({ error: 'You cannot message this user.' });
    if (recipient.is_demo === 0 && connectionState(user.id, recipient.id) !== 'accepted') {
      return reply.code(403).send({ error: 'Connect first, then you can message each other.' });
    }
    const [low, high] = [user.id, recipient.id].sort();
    let row = db.prepare('SELECT id FROM conversations WHERE user_low_id=? AND user_high_id=?')
      .get(low, high) as { id: string } | undefined;
    if (!row) {
      const id = randomUUID();
      const now = new Date().toISOString();
      db.prepare('INSERT INTO conversations (id,user_low_id,user_high_id,created_at,updated_at) VALUES (?,?,?,?,?)')
        .run(id, low, high, now, now);
      row = { id };
    }
    return { conversationId: row.id, profile: toPublicProfile(recipient) };
  });

  app.get('/api/conversations/:id/messages', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'Invalid conversation.' });
    const conversation = db.prepare('SELECT * FROM conversations WHERE id=?').get(params.data.id) as {
      user_low_id: string; user_high_id: string;
    } | undefined;
    if (!conversation || ![conversation.user_low_id, conversation.user_high_id].includes(user.id)) {
      return reply.code(404).send({ error: 'Conversation not found.' });
    }
    db.prepare('UPDATE messages SET read_at=? WHERE conversation_id=? AND sender_id!=? AND read_at IS NULL')
      .run(new Date().toISOString(), params.data.id, user.id);
    const rows = db.prepare('SELECT * FROM messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 300')
      .all(params.data.id) as Array<{ id: string; conversation_id: string; sender_id: string; body: string; created_at: string }>;
    const messages: Message[] = rows.map((row) => ({
      id: row.id, conversationId: row.conversation_id, senderId: row.sender_id,
      body: row.body, createdAt: row.created_at,
    }));
    return { messages };
  });

  app.post('/api/conversations/:id/messages', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
    const body = z.object({ body: z.string().trim().min(1).max(2000) }).safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: 'Message cannot be empty.' });
    const conversation = db.prepare('SELECT * FROM conversations WHERE id=?').get(params.data.id) as {
      user_low_id: string; user_high_id: string;
    } | undefined;
    if (!conversation || ![conversation.user_low_id, conversation.user_high_id].includes(user.id)) {
      return reply.code(404).send({ error: 'Conversation not found.' });
    }
    const recipientId = conversation.user_low_id === user.id ? conversation.user_high_id : conversation.user_low_id;
    if (blockedBetween(user.id, recipientId)) return reply.code(403).send({ error: 'You cannot message this user.' });
    const message: Message = {
      id: randomUUID(), conversationId: params.data.id, senderId: user.id,
      body: body.data.body, createdAt: new Date().toISOString(),
    };
    db.prepare('INSERT INTO messages (id,conversation_id,sender_id,body,created_at) VALUES (?,?,?,?,?)')
      .run(message.id, message.conversationId, message.senderId, message.body, message.createdAt);
    db.prepare('UPDATE conversations SET updated_at=? WHERE id=?').run(message.createdAt, params.data.id);
    const recipient = getUserById(recipientId);
    if (recipient && recipient.is_demo === 0) {
      notify(recipientId, 'message', `Message from ${user.name}`, body.data.body.slice(0, 140));
    }
    domainEvents.emit('message-created', { recipientId, message });
    return reply.code(201).send({ message });
  });

  app.get('/api/referrals', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = db.prepare('SELECT * FROM referrals WHERE requester_id=? OR recipient_id=? ORDER BY created_at DESC')
      .all(user.id, user.id) as Array<{
        id: string; requester_id: string; recipient_id: string; company: string; job_title: string;
        job_url: string; fit_note: string; resume_url: string; status: Referral['status'];
        created_at: string; updated_at: string;
      }>;
    const referrals: Referral[] = rows.flatMap((row) => {
      const otherId = row.requester_id === user.id ? row.recipient_id : row.requester_id;
      const other = getUserById(otherId);
      if (!other) return [];
      return [{
        id: row.id, requesterId: row.requester_id, recipientId: row.recipient_id,
        company: row.company, jobTitle: row.job_title, jobUrl: row.job_url, fitNote: row.fit_note,
        resumeUrl: row.resume_url, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at,
        profile: toPublicProfile(other), direction: row.requester_id === user.id ? 'outgoing' : 'incoming',
      }];
    });
    return { referrals };
  });

  app.post('/api/referrals', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const parsed = z.object({
      recipientId: z.string().min(1),
      company: z.string().trim().min(2).max(100),
      jobTitle: z.string().trim().min(2).max(120),
      jobUrl: optionalUrl,
      fitNote: z.string().trim().min(30).max(1200),
      resumeUrl: optionalUrl,
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: validationError(parsed.error) });
    const recipient = getUserById(parsed.data.recipientId);
    if (!recipient || recipient.id === user.id) return reply.code(404).send({ error: 'That professional could not be found.' });
    if (recipient.intent === 'do_not_disturb') return reply.code(403).send({ error: 'This person is not accepting requests right now.' });
    if (blockedBetween(user.id, recipient.id)) return reply.code(403).send({ error: 'You cannot request a referral from this user.' });
    const recent = db.prepare(`SELECT COUNT(*) AS count FROM referrals WHERE requester_id=? AND created_at > ?`)
      .get(user.id, new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()) as { count: number };
    if (recent.count >= 10) return reply.code(429).send({ error: 'Daily referral request limit reached. Quality over quantity.' });
    const id = randomUUID();
    const now = new Date().toISOString();
    const r = parsed.data;
    db.prepare(`INSERT INTO referrals (
      id,requester_id,recipient_id,company,job_title,job_url,fit_note,resume_url,status,created_at,updated_at
    ) VALUES (?,?,?,?,?,?,?,?, 'sent',?,?)`).run(
      id, user.id, recipient.id, r.company, r.jobTitle, r.jobUrl, r.fitNote, r.resumeUrl, now, now,
    );
    if (recipient.is_demo === 0) {
      notify(recipient.id, 'referral', 'New referral request', `${user.name} requested a referral for ${r.jobTitle} at ${r.company}.`);
      domainEvents.emit('user-notification', recipient.id);
    }
    return reply.code(201).send({ id, status: 'sent' });
  });

  app.patch('/api/referrals/:id', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
    const body = z.object({
      status: z.enum(['viewed', 'accepted', 'declined', 'needs_information', 'submitted']),
    }).safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: 'Invalid referral update.' });
    const row = db.prepare('SELECT * FROM referrals WHERE id=?').get(params.data.id) as {
      requester_id: string; recipient_id: string;
    } | undefined;
    if (!row || row.recipient_id !== user.id) return reply.code(404).send({ error: 'Referral request not found.' });
    db.prepare('UPDATE referrals SET status=?,updated_at=? WHERE id=?')
      .run(body.data.status, new Date().toISOString(), params.data.id);
    notify(row.requester_id, 'referral', 'Referral status updated', `${user.name} marked your referral as ${body.data.status.replaceAll('_', ' ')}.`);
    domainEvents.emit('user-notification', row.requester_id);
    return { ok: true, status: body.data.status };
  });

  app.get('/api/notifications', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50')
      .all(user.id) as Array<{ id: string; type: string; title: string; body: string; is_read: number; created_at: string }>;
    const notifications: NotificationItem[] = rows.map((row) => ({
      id: row.id, type: row.type, title: row.title, body: row.body,
      isRead: row.is_read === 1, createdAt: row.created_at,
    }));
    return { notifications };
  });

  app.post('/api/notifications/read', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    db.prepare('UPDATE notifications SET is_read=1 WHERE user_id=?').run(user.id);
    return { ok: true };
  });

  app.post('/api/users/:id/block', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
    if (!params.success || params.data.id === user.id) return reply.code(400).send({ error: 'Invalid user.' });
    db.prepare('INSERT OR IGNORE INTO blocks (blocker_id,blocked_id,created_at) VALUES (?,?,?)')
      .run(user.id, params.data.id, new Date().toISOString());
    domainEvents.emit('user-blocked', { blockerId: user.id, blockedId: params.data.id });
    return { ok: true };
  });

  app.post('/api/users/:id/report', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
    const body = z.object({ reason: z.string().trim().min(5).max(500) }).safeParse(request.body);
    if (!params.success || !body.success || params.data.id === user.id) {
      return reply.code(400).send({ error: 'Please provide a short reason for the report.' });
    }
    db.prepare('INSERT INTO reports (id,reporter_id,reported_id,reason,created_at) VALUES (?,?,?,?,?)')
      .run(randomUUID(), user.id, params.data.id, body.data.reason, new Date().toISOString());
    return { ok: true };
  });
}
