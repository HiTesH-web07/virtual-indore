export type Intent =
  | 'looking_for_opportunities'
  | 'open_to_referrals'
  | 'hiring'
  | 'mentoring'
  | 'collaborating'
  | 'exploring'
  | 'do_not_disturb';

export interface AvatarConfig {
  skinTone: string;
  hairStyle: 'short' | 'curly' | 'long' | 'bun' | 'bald';
  hairColor: string;
  outfitColor: string;
  accentColor: string;
  accessory: 'none' | 'glasses' | 'cap' | 'bag';
}

export interface PublicProfile {
  id: string;
  name: string;
  headline: string;
  role: string;
  company: string;
  location: string;
  skills: string[];
  education: string;
  experience: string;
  interests: string[];
  intent: Intent;
  bio: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  avatar: AvatarConfig;
  isDemo: boolean;
  isGuest: boolean;
  verifiedCompany: string;
  district: DistrictId;
}

export interface CurrentUser extends PublicProfile {
  email: string;
  onboardingComplete: boolean;
  emailVerified: boolean;
  verifiedCompanyDomain: string;
  isAdmin: boolean;
}

export type DistrictId = 'rajwada' | 'vijay-nagar' | 'new-palasia' | 'apollo-tower' | 'high-street-apollo' | 'the-hub';

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  district: DistrictId;
  type: string;
  experience: string;
  skills: string[];
  description: string;
  applyUrl: string;
  postedBy: string;
  postedByName: string;
  expiresAt: string;
  createdAt: string;
  isDemo: boolean;
}

export type ConnectionStatus = 'pending' | 'accepted' | 'declined';
export interface Connection {
  id: string;
  requesterId: string;
  recipientId: string;
  status: ConnectionStatus;
  note: string;
  createdAt: string;
  profile: PublicProfile;
  direction: 'incoming' | 'outgoing';
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  profile: PublicProfile;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

export type ReferralStatus = 'sent' | 'viewed' | 'accepted' | 'declined' | 'needs_information' | 'submitted';
export interface Referral {
  id: string;
  requesterId: string;
  recipientId: string;
  company: string;
  jobTitle: string;
  jobUrl: string;
  fitNote: string;
  resumeUrl: string;
  status: ReferralStatus;
  createdAt: string;
  updatedAt: string;
  profile: PublicProfile;
  direction: 'incoming' | 'outgoing';
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface PresenceState {
  userId: string;
  position: [number, number, number];
  rotation: number;
  moving: boolean;
  district: DistrictId;
  updatedAt: number;
}

export interface PresenceUser extends PresenceState {
  profile: PublicProfile;
}

export interface PresenceSnapshot {
  profiles: PublicProfile[];
  states: PresenceState[];
}

export interface WaveRequest {
  id: string;
  sender: PublicProfile;
  recipientId: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  conversationId: string;
  createdAt: string;
}

export interface ReferralHour {
  eventKey: string;
  title: string;
  district: DistrictId;
  startsAt: string;
  endsAt: string;
  rsvpCount: number;
  rsvped: boolean;
  attendees: PublicProfile[];
}

export const referralTransitions: Record<ReferralStatus, ReferralStatus[]> = {
  sent: ['viewed', 'needs_information', 'declined'],
  viewed: ['accepted', 'needs_information', 'declined'],
  needs_information: ['viewed', 'declined'],
  accepted: ['submitted'],
  declined: [],
  submitted: [],
};

export const intentLabels: Record<Intent, string> = {
  looking_for_opportunities: 'Looking for opportunities',
  open_to_referrals: 'Open to referrals',
  hiring: 'Hiring',
  mentoring: 'Open to mentoring',
  collaborating: 'Looking for collaborators',
  exploring: 'Exploring',
  do_not_disturb: 'Do not disturb',
};

export const districtLabels: Record<DistrictId, string> = {
  rajwada: 'Rajwada Plaza',
  'vijay-nagar': 'Vijay Nagar',
  'new-palasia': 'New Palasia',
  'apollo-tower': 'Apollo Tower',
  'high-street-apollo': 'High Street Apollo',
  'the-hub': 'The Hub',
};

export const districtCenters: Record<DistrictId, [number, number, number]> = {
  rajwada: [0, 0, 18],
  'vijay-nagar': [-34, 0, -28],
  'new-palasia': [34, 0, -24],
  'apollo-tower': [0, 0, -48],
  'high-street-apollo': [-38, 0, -62],
  'the-hub': [-56, 0, -52],
};

/** Collision-free arrival points. These are deliberately separate from district centres. */
export const districtSpawns: Record<DistrictId, [number, number, number]> = {
  rajwada: [0, 0, 9.5],
  'vijay-nagar': [-34, 0, -19],
  'new-palasia': [34, 0, -15],
  'apollo-tower': [0, 0, -47],
  'high-street-apollo': [-38, 0, -51],
  'the-hub': [-44, 0, -43],
};

export function districtForPosition(x: number, z: number): DistrictId {
  let best: DistrictId = 'rajwada';
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [id, center] of Object.entries(districtCenters) as [DistrictId, [number, number, number]][]) {
    const distance = (x - center[0]) ** 2 + (z - center[2]) ** 2;
    if (distance < bestDistance) {
      best = id;
      bestDistance = distance;
    }
  }
  return best;
}
