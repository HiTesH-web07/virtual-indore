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
  district: DistrictId;
}

export interface CurrentUser extends PublicProfile {
  email: string;
  onboardingComplete: boolean;
}

export type DistrictId = 'rajwada' | 'vijay-nagar' | 'new-palasia' | 'apollo-tower';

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

export interface PresenceUser {
  userId: string;
  profile: PublicProfile;
  position: [number, number, number];
  rotation: number;
  moving: boolean;
  district: DistrictId;
  updatedAt: number;
}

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
};

export const districtCenters: Record<DistrictId, [number, number, number]> = {
  rajwada: [0, 0, 18],
  'vijay-nagar': [-34, 0, -28],
  'new-palasia': [34, 0, -24],
  'apollo-tower': [0, 0, -48],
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
