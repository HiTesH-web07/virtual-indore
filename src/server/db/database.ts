import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { AvatarConfig, CurrentUser, DistrictId, Intent, PublicProfile } from '../../shared/types.js';

export interface UserRow {
  id: string;
  email: string;
  password_hash: string | null;
  name: string;
  headline: string;
  role: string;
  company: string;
  location: string;
  skills_json: string;
  education: string;
  experience: string;
  interests_json: string;
  intent: Intent;
  bio: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
  avatar_json: string;
  is_demo: number;
  is_guest: number;
  email_verified_at: string | null;
  verified_company: string;
  verified_company_domain: string;
  is_admin: number;
  onboarding_complete: number;
  district: DistrictId;
  created_at: string;
  updated_at: string;
}

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
mkdirSync(dataDir, { recursive: true });

export const db = new Database(path.join(dataDir, 'virtual-indore.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT,
  name TEXT NOT NULL,
  headline TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT 'Indore, Madhya Pradesh',
  skills_json TEXT NOT NULL DEFAULT '[]',
  education TEXT NOT NULL DEFAULT '',
  experience TEXT NOT NULL DEFAULT '',
  interests_json TEXT NOT NULL DEFAULT '[]',
  intent TEXT NOT NULL DEFAULT 'exploring',
  bio TEXT NOT NULL DEFAULT '',
  linkedin_url TEXT NOT NULL DEFAULT '',
  github_url TEXT NOT NULL DEFAULT '',
  portfolio_url TEXT NOT NULL DEFAULT '',
  avatar_json TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  onboarding_complete INTEGER NOT NULL DEFAULT 0,
  district TEXT NOT NULL DEFAULT 'rajwada',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(requester_id, recipient_id)
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  user_low_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_low_id, user_high_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  location TEXT NOT NULL,
  district TEXT NOT NULL,
  type TEXT NOT NULL,
  experience TEXT NOT NULL,
  skills_json TEXT NOT NULL DEFAULT '[]',
  description TEXT NOT NULL,
  apply_url TEXT NOT NULL DEFAULT '',
  posted_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company TEXT NOT NULL,
  job_title TEXT NOT NULL,
  job_url TEXT NOT NULL DEFAULT '',
  fit_note TEXT NOT NULL,
  resume_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'sent',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY(blocker_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);


function addColumn(table: string, column: string, definition: string): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!columns.some((item) => item.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
addColumn('users', 'is_guest', 'INTEGER NOT NULL DEFAULT 0');
addColumn('users', 'email_verified_at', 'TEXT');
addColumn('users', 'verified_company', "TEXT NOT NULL DEFAULT ''");
addColumn('users', 'verified_company_domain', "TEXT NOT NULL DEFAULT ''");
addColumn('users', 'is_admin', 'INTEGER NOT NULL DEFAULT 0');
addColumn('conversations', 'source', "TEXT NOT NULL DEFAULT 'connection'");
addColumn('jobs', 'status', "TEXT NOT NULL DEFAULT 'approved'");
addColumn('reports', 'status', "TEXT NOT NULL DEFAULT 'open'");
addColumn('reports', 'resolved_at', 'TEXT');
addColumn('reports', 'resolved_by', 'TEXT');

db.exec(`
CREATE TABLE IF NOT EXISTS auth_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,
  email TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  secret_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_tokens_lookup ON auth_tokens(purpose,email,created_at DESC);

CREATE TABLE IF NOT EXISTS waves (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_waves_recipient ON waves(recipient_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS event_rsvps (
  event_key TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY(event_key,user_id)
);
`);

/** Guests are temporary demo identities and must not accumulate forever. */
export function cleanupExpiredGuests(now = new Date()): number {
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  return db.prepare("DELETE FROM users WHERE is_guest=1 AND created_at < ?").run(cutoff).changes;
}
cleanupExpiredGuests();
const guestCleanupTimer = setInterval(() => cleanupExpiredGuests(), 60 * 60 * 1000);
guestCleanupTimer.unref();

export const defaultAvatar: AvatarConfig = {
  skinTone: '#b7794c',
  hairStyle: 'short',
  hairColor: '#17120f',
  outfitColor: '#173f5f',
  accentColor: '#f2a541',
  accessory: 'none',
};

function parseArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function toPublicProfile(row: UserRow): PublicProfile {
  let avatar = defaultAvatar;
  try {
    avatar = { ...defaultAvatar, ...(JSON.parse(row.avatar_json) as Partial<AvatarConfig>) };
  } catch {
    avatar = defaultAvatar;
  }
  return {
    id: row.id,
    name: row.name,
    headline: row.headline,
    role: row.role,
    company: row.company,
    location: row.location,
    skills: parseArray(row.skills_json),
    education: row.education,
    experience: row.experience,
    interests: parseArray(row.interests_json),
    intent: row.intent,
    bio: row.bio,
    linkedinUrl: row.linkedin_url,
    githubUrl: row.github_url,
    portfolioUrl: row.portfolio_url,
    avatar,
    isDemo: row.is_demo === 1,
    isGuest: row.is_guest === 1,
    verifiedCompany: row.is_demo === 1 ? '' : (row.verified_company || ''),
    district: row.district,
  };
}

export function toCurrentUser(row: UserRow): CurrentUser {
  return {
    ...toPublicProfile(row),
    email: row.email,
    onboardingComplete: row.onboarding_complete === 1,
    emailVerified: Boolean(row.email_verified_at),
    verifiedCompanyDomain: row.verified_company_domain || '',
    isAdmin: Boolean(row.email_verified_at) && (row.is_admin === 1 || (process.env.ADMIN_EMAILS || '').split(',').map((item) => item.trim().toLowerCase()).includes(row.email.toLowerCase())),
  };
}

export function getUserById(id: string): UserRow | undefined {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
}

export function getUserByEmail(email: string): UserRow | undefined {
  return db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email) as UserRow | undefined;
}

const now = new Date().toISOString();
const demoUsers: Array<Omit<UserRow, 'password_hash' | 'created_at' | 'updated_at' | 'is_demo' | 'is_guest' | 'email_verified_at' | 'verified_company' | 'verified_company_domain' | 'is_admin' | 'onboarding_complete'>> = [
  {
    id: 'demo-aarav', email: 'aarav@demo.virtualindore.local', name: 'Aarav Sharma',
    headline: 'Senior Software Engineer · Building developer platforms', role: 'Senior Software Engineer', company: 'NovaStack',
    location: 'Vijay Nagar, Indore', skills_json: JSON.stringify(['React', 'Node.js', 'TypeScript', 'System Design']),
    education: 'B.Tech, Computer Science', experience: '6 years', interests_json: JSON.stringify(['Mentoring', 'Open source', 'Product engineering']),
    intent: 'open_to_referrals', bio: 'I help early-career engineers prepare for product-company interviews and understand how large systems are built.',
    linkedin_url: '', github_url: '', portfolio_url: '', district: 'vijay-nagar',
    avatar_json: JSON.stringify({ skinTone: '#a96a42', hairStyle: 'short', hairColor: '#17120f', outfitColor: '#123c69', accentColor: '#f2a541', accessory: 'glasses' }),
  },
  {
    id: 'demo-meera', email: 'meera@demo.virtualindore.local', name: 'Meera Patil',
    headline: 'Product Designer · Fintech and consumer experiences', role: 'Product Designer', company: 'PayNest',
    location: 'New Palasia, Indore', skills_json: JSON.stringify(['UX Research', 'Figma', 'Design Systems', 'Prototyping']),
    education: 'B.Des, Communication Design', experience: '4 years', interests_json: JSON.stringify(['Design critique', 'Startups', 'Accessibility']),
    intent: 'collaborating', bio: 'Designing calm, trustworthy financial products. Happy to review portfolios and discuss product thinking.',
    linkedin_url: '', github_url: '', portfolio_url: '', district: 'new-palasia',
    avatar_json: JSON.stringify({ skinTone: '#c98a5e', hairStyle: 'long', hairColor: '#241611', outfitColor: '#6d2e46', accentColor: '#f4d35e', accessory: 'bag' }),
  },
  {
    id: 'demo-kabir', email: 'kabir@demo.virtualindore.local', name: 'Kabir Khan',
    headline: 'Founder · Building AI tools for local businesses', role: 'Founder', company: 'DukaanAI',
    location: 'New Palasia, Indore', skills_json: JSON.stringify(['AI Products', 'Sales', 'Python', 'Automation']),
    education: 'MBA, Entrepreneurship', experience: '8 years', interests_json: JSON.stringify(['Startups', 'AI', 'Local commerce']),
    intent: 'hiring', bio: 'We are building practical AI workflows for Indian retailers and looking for curious full-stack engineers.',
    linkedin_url: '', github_url: '', portfolio_url: '', district: 'new-palasia',
    avatar_json: JSON.stringify({ skinTone: '#8f5a36', hairStyle: 'curly', hairColor: '#120d0b', outfitColor: '#14532d', accentColor: '#f8f4e3', accessory: 'none' }),
  },
  {
    id: 'demo-sana', email: 'sana@demo.virtualindore.local', name: 'Sana Sheikh',
    headline: 'Data Engineer · Real-time analytics pipelines', role: 'Data Engineer', company: 'CloudKendra',
    location: 'Apollo Tower, Indore', skills_json: JSON.stringify(['Python', 'SQL', 'Kafka', 'dbt', 'AWS']),
    education: 'M.Tech, Data Science', experience: '5 years', interests_json: JSON.stringify(['Data communities', 'Mentoring', 'Analytics']),
    intent: 'mentoring', bio: 'I mentor students moving from SQL basics to production data engineering.',
    linkedin_url: '', github_url: '', portfolio_url: '', district: 'apollo-tower',
    avatar_json: JSON.stringify({ skinTone: '#b7794c', hairStyle: 'bun', hairColor: '#1d130e', outfitColor: '#274156', accentColor: '#7bd3ea', accessory: 'glasses' }),
  },
  {
    id: 'demo-rohan', email: 'rohan@demo.virtualindore.local', name: 'Rohan Verma',
    headline: 'Frontend Engineer · React and delightful interfaces', role: 'Frontend Engineer', company: 'PixelWorks',
    location: 'Rajwada, Indore', skills_json: JSON.stringify(['React', 'TypeScript', 'Three.js', 'CSS']),
    education: 'B.Tech, Information Technology', experience: '3 years', interests_json: JSON.stringify(['Creative coding', 'WebGL', 'Indore food walks']),
    intent: 'exploring', bio: 'Exploring how playful interfaces can make professional communities feel more human.',
    linkedin_url: '', github_url: '', portfolio_url: '', district: 'rajwada',
    avatar_json: JSON.stringify({ skinTone: '#c08352', hairStyle: 'short', hairColor: '#20140d', outfitColor: '#7c2d12', accentColor: '#fde68a', accessory: 'cap' }),
  },
  {
    id: 'demo-ishita', email: 'ishita@demo.virtualindore.local', name: 'Ishita Jain',
    headline: 'Engineering Manager · Hiring backend and platform engineers', role: 'Engineering Manager', company: 'NovaStack',
    location: 'Vijay Nagar, Indore', skills_json: JSON.stringify(['Engineering Leadership', 'Java', 'Distributed Systems', 'Hiring']),
    education: 'B.E., Computer Engineering', experience: '11 years', interests_json: JSON.stringify(['Leadership', 'Women in tech', 'Architecture']),
    intent: 'hiring', bio: 'Building platform teams in Indore and happy to explain what strong engineering applications look like.',
    linkedin_url: '', github_url: '', portfolio_url: '', district: 'vijay-nagar',
    avatar_json: JSON.stringify({ skinTone: '#d09a6b', hairStyle: 'long', hairColor: '#2b1a12', outfitColor: '#312e81', accentColor: '#f9a8d4', accessory: 'bag' }),
  },
];

const insertDemoUser = db.prepare(`
INSERT OR IGNORE INTO users (
  id,email,password_hash,name,headline,role,company,location,skills_json,education,experience,
  interests_json,intent,bio,linkedin_url,github_url,portfolio_url,avatar_json,is_demo,
  onboarding_complete,district,created_at,updated_at
) VALUES (@id,@email,NULL,@name,@headline,@role,@company,@location,@skills_json,@education,@experience,
  @interests_json,@intent,@bio,@linkedin_url,@github_url,@portfolio_url,@avatar_json,1,1,@district,@now,@now)
`);
for (const user of demoUsers) insertDemoUser.run({ ...user, now });
db.prepare("UPDATE users SET verified_company=company, email_verified_at=COALESCE(email_verified_at,?) WHERE is_demo=1").run(now);

const expiry = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString();
const demoJobs = [
  ['demo-job-1', 'Software Engineer I', 'NovaStack', 'Vijay Nagar, Indore · Hybrid', 'vijay-nagar', 'Full-time', '0–2 years', ['React', 'Node.js', 'TypeScript', 'SQL'], 'Build customer-facing workflow tools with a product engineering team. Strong fundamentals and curiosity matter more than a long framework list.', 'demo-ishita'],
  ['demo-job-2', 'Founding Full-Stack Engineer', 'DukaanAI', 'New Palasia, Indore · On-site', 'new-palasia', 'Full-time', '1–4 years', ['TypeScript', 'Python', 'PostgreSQL', 'AI APIs'], 'Own product features end to end, speak with local businesses, and ship practical AI automation every week.', 'demo-kabir'],
  ['demo-job-3', 'Product Design Intern', 'PayNest', 'New Palasia, Indore · Hybrid', 'new-palasia', 'Internship', 'Students & recent graduates', ['Figma', 'UX Research', 'Prototyping'], 'Work with designers and engineers on onboarding, payments, and design-system components.', 'demo-meera'],
  ['demo-job-4', 'Data Engineer', 'CloudKendra', 'Apollo Tower, Indore · Hybrid', 'apollo-tower', 'Full-time', '2–5 years', ['Python', 'SQL', 'Kafka', 'dbt'], 'Build reliable real-time pipelines and data models for operational analytics.', 'demo-sana'],
] as const;

const insertDemoJob = db.prepare(`
INSERT OR IGNORE INTO jobs (
  id,title,company,location,district,type,experience,skills_json,description,apply_url,
  posted_by,expires_at,is_demo,created_at
) VALUES (?,?,?,?,?,?,?,?,?,'',?,?,1,?)
`);
for (const [id, title, company, location, district, type, experience, skills, description, postedBy] of demoJobs) {
  insertDemoJob.run(id, title, company, location, district, type, experience, JSON.stringify(skills), description, postedBy, expiry, now);
}
