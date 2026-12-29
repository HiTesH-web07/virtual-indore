import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  Bell, BriefcaseBusiness, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Gauge, Hand, List, LogOut,
  MapPin, MessageCircle, ShieldCheck, Sparkles, UserRound, Users, X,
} from 'lucide-react';
import type {
  Connection, Conversation, CurrentUser, DistrictId, Job, Message, NotificationItem,
  PresenceSnapshot, PresenceState, PresenceUser, PublicProfile, Referral, ReferralHour, WaveRequest,
} from '../shared/types';
import { districtCenters, districtLabels } from '../shared/types';
import { api } from './lib/api';
import { AuthModal, BrandMark, Landing, ProfileEditor } from './components/Onboarding';
import {
  AdminPanel, JobsPanel, MessagesPanel, NotificationsPanel, PeoplePanel, ProfilePanel, ReferralHourPanel, ReferralModal,
  ReferralsPanel, type AdminJob, type AdminReport, type DirectoryPerson,
} from './components/Panels';
import { WorldCanvas, type LocalMovement } from './world/WorldCanvas';

type Panel = 'people' | 'jobs' | 'messages' | 'referrals' | 'events' | 'notifications' | 'profile' | 'admin' | null;

const panelCopy: Record<Exclude<Panel, null>, { title: string; subtitle: string }> = {
  people: { title: 'People in Indore', subtitle: 'Discover professionals by intent, skill, company and district.' },
  jobs: { title: 'Opportunities', subtitle: 'Open roles shared by people and companies in the city.' },
  messages: { title: 'Messages', subtitle: 'Professional conversations with your connections.' },
  referrals: { title: 'Referral requests', subtitle: 'Track every request from sent to submitted.' },
  events: { title: 'Referral Hour', subtitle: 'A weekly Vijay Nagar meetup for verified employees and referral seekers.' },
  notifications: { title: 'Notifications', subtitle: 'Updates from your network and the city.' },
  admin: { title: 'Admin moderation', subtitle: 'Review reports and moderate job posts.' },
  profile: { title: 'Professional profile', subtitle: 'Connect, message or request a referral with context.' },
};


function Minimap({ presence, localMovement, currentDistrict, onTravel }: {
  presence: PresenceUser[];
  localMovement: LocalMovement | null;
  currentDistrict: DistrictId;
  onTravel: (district: DistrictId) => void;
}) {
  const project = (x: number, z: number) => ({
    left: `${Math.min(96, Math.max(4, ((x + 72) / 144) * 100))}%`,
    top: `${Math.min(94, Math.max(6, ((z + 72) / 130) * 100))}%`,
  });
  return (
    <div className="hud-card minimap" aria-label="Virtual Indore minimap">
      <div className="minimap-header"><span>Indore map</span><strong>{districtLabels[currentDistrict]}</strong></div>
      <div className="minimap-surface">
        <span className="minimap-road vertical" />
        <span className="minimap-road horizontal" />
        {(Object.entries(districtCenters) as Array<[DistrictId, [number, number, number]]>).map(([district, center]) => (
          <button
            key={district}
            type="button"
            aria-label={`Go to ${districtLabels[district]}`}
            className={`minimap-district ${district === currentDistrict ? 'active' : ''}`}
            style={project(center[0], center[2])}
            title={`Go to ${districtLabels[district]}`}
            onClick={() => onTravel(district)}
          />
        ))}
        {presence.map((item) => (
          <span
            key={item.userId}
            className={`minimap-person ${item.profile.isDemo ? 'demo' : ''}`}
            style={project(item.position[0], item.position[2])}
            title={item.profile.name}
          />
        ))}
        {localMovement && (
          <span
            className="minimap-self"
            style={{
              ...project(localMovement.position[0], localMovement.position[2]),
              transform: `translate(-50%, -50%) rotate(${(-localMovement.rotation * 180 / Math.PI) + 180}deg)`,
            }}
            title="You"
          />
        )}
        {(Object.entries(districtCenters) as Array<[DistrictId, [number, number, number]]>).map(([district, center]) => (
          <button
            key={`label-${district}`}
            type="button"
            className="minimap-label"
            style={{ ...project(center[0], center[2]), transform: 'translate(-50%, 10px)' }}
            onClick={() => onTravel(district)}
          >
            {districtLabels[district].replace(' Plaza', '').replace(' Apollo', '')}
          </button>
        ))}
      </div>
      <div className="minimap-attribution">© OpenStreetMap contributors</div>
    </div>
  );
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [entered, setEntered] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [people, setPeople] = useState<DirectoryPerson[]>([]);
  const [directoryTotal, setDirectoryTotal] = useState(0);
  const [directoryHasMore, setDirectoryHasMore] = useState(false);
  const [directoryPage, setDirectoryPage] = useState(1);
  const directoryQueryRef = useRef({ q: '', intent: '', district: '' });
  const [jobs, setJobs] = useState<Job[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesHasMore, setMessagesHasMore] = useState(false);
  const [messagesBefore, setMessagesBefore] = useState<string | null>(null);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [presence, setPresence] = useState<PresenceUser[]>([]);
  const [waves, setWaves] = useState<WaveRequest[]>([]);
  const [referralHour, setReferralHour] = useState<ReferralHour | null>(null);
  const [adminReports, setAdminReports] = useState<AdminReport[]>([]);
  const [adminJobs, setAdminJobs] = useState<AdminJob[]>([]);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() => localStorage.getItem('virtual-indore-view') === '2d' ? '2d' : '3d');
  const [quality, setQuality] = useState<'low' | 'high'>(() => localStorage.getItem('virtual-indore-quality') === 'low' ? 'low' : 'high');
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'reset'>('register');
  const [resetToken, setResetToken] = useState('');
  const [selectedProfile, setSelectedProfile] = useState<PublicProfile | null>(null);
  const [referralTarget, setReferralTarget] = useState<{ profile: PublicProfile; job?: Job | null } | null>(null);
  const [teleport, setTeleport] = useState<{ district: DistrictId; nonce: number } | null>(null);
  const [localMovement, setLocalMovement] = useState<LocalMovement | null>(null);
  const [mobileVector, setMobileVector] = useState({ x: 0, z: 0 });
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const activeConversationRef = useRef<Conversation | null>(null);
  activeConversationRef.current = activeConversation;

  const showToast = useCallback((message: string, error = false) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  const loadDirectory = useCallback(async (page = 1, append = false) => {
    const { q, intent, district } = directoryQueryRef.current;
    const params = new URLSearchParams({ page: String(page), pageSize: '24' });
    if (q) params.set('q', q);
    if (intent) params.set('intent', intent);
    if (district) params.set('district', district);
    const result = await api<{ people: DirectoryPerson[]; total: number; hasMore: boolean; page: number }>(`/api/directory?${params}`);
    setPeople((current) => append ? [...current, ...result.people.filter((person) => !current.some((item) => item.id === person.id))] : result.people);
    setDirectoryTotal(result.total);
    setDirectoryHasMore(result.hasMore);
    setDirectoryPage(result.page);
  }, []);

  const refreshData = useCallback(async () => {
    if (!user) return;
    try {
      const [jobsResult, connectionsResult, conversationsResult, referralsResult, notificationsResult, wavesResult, eventResult] = await Promise.all([
        api<{ jobs: Job[] }>('/api/jobs'),
        api<{ connections: Connection[] }>('/api/connections'),
        api<{ conversations: Conversation[] }>('/api/conversations'),
        api<{ referrals: Referral[] }>('/api/referrals'),
        api<{ notifications: NotificationItem[] }>('/api/notifications'),
        api<{ waves: WaveRequest[] }>('/api/waves'),
        api<{ event: ReferralHour }>('/api/events/referral-hour'),
      ]);
      await loadDirectory(1, false);
      setJobs(jobsResult.jobs);
      setConnections(connectionsResult.connections);
      setConversations(conversationsResult.conversations);
      setReferrals(referralsResult.referrals);
      setNotifications(notificationsResult.notifications);
      setWaves(wavesResult.waves);
      setReferralHour(eventResult.event);
      if (user.isAdmin) {
        const admin = await api<{ reports: AdminReport[]; jobs: AdminJob[] }>('/api/admin/overview');
        setAdminReports(admin.reports);
        setAdminJobs(admin.jobs);
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not refresh city data.', true);
    }
  }, [user, showToast, loadDirectory]);

  const searchDirectory = useCallback((q: string, intent: string, district: string) => {
    const next = { q, intent, district };
    if (JSON.stringify(next) === JSON.stringify(directoryQueryRef.current)) return;
    directoryQueryRef.current = next;
    void loadDirectory(1, false).catch((error) => showToast(error instanceof Error ? error.message : 'Could not search people.', true));
  }, [loadDirectory, showToast]);

  useEffect(() => {
    api<{ user: CurrentUser }>('/api/me')
      .then((result) => setUser(result.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get('verifyToken');
    const nextResetToken = params.get('resetToken');
    if (verifyToken) {
      void api('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ token: verifyToken }) })
        .then(() => {
          showToast('Email verified. Welcome to Virtual Indore.');
          setUser((current) => current ? { ...current, emailVerified: true } : current);
        })
        .catch((error) => showToast(error instanceof Error ? error.message : 'Verification link expired.', true))
        .finally(() => window.history.replaceState({}, '', window.location.pathname));
    }
    if (nextResetToken) {
      setResetToken(nextResetToken);
      setAuthMode('reset');
      setAuthOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [showToast]);

  useEffect(() => {
    if (entered && user) void refreshData();
  }, [entered, user, refreshData]);

  useEffect(() => { localStorage.setItem('virtual-indore-view', viewMode); }, [viewMode]);
  useEffect(() => { localStorage.setItem('virtual-indore-quality', quality); }, [quality]);

  useEffect(() => {
    if (!entered || !user) return;
    const socket = io({ withCredentials: true, transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('presence:snapshot', (snapshot: PresenceSnapshot) => {
      const profiles = new Map(snapshot.profiles.map((profile) => [profile.id, profile]));
      setPresence(snapshot.states.flatMap((state) => {
        const profile = profiles.get(state.userId);
        return profile && state.userId !== user.id ? [{ ...state, profile }] : [];
      }));
    });
    socket.on('presence:profile', ({ profile, state }: { profile: PublicProfile; state: PresenceState }) => {
      if (profile.id === user.id) return;
      setPresence((current) => [...current.filter((entry) => entry.userId !== profile.id), { ...state, profile }]);
    });
    socket.on('presence:states', (states: PresenceState[]) => {
      const byId = new Map(states.filter((state) => state.userId !== user.id).map((state) => [state.userId, state]));
      if (byId.size === 0) return;
      setPresence((current) => current.map((entry) => byId.has(entry.userId) ? { ...entry, ...byId.get(entry.userId) } : entry));
    });
    socket.on('presence:remove', (userId: string) => {
      setPresence((current) => current.filter((item) => item.userId !== userId));
    });
    socket.on('wave:request', (wave: WaveRequest) => {
      setWaves((current) => current.some((item) => item.id === wave.id) ? current : [wave, ...current]);
      showToast(`${wave.sender.name} waved at you nearby.`);
    });
    socket.on('wave:sent', () => showToast('Wave sent. If they accept, a chat will open.'));
    socket.on('wave:error', (message: string) => showToast(message, true));
    socket.on('wave:responded', (result: { status: string; conversationId: string; profile: PublicProfile | null }) => {
      if (result.status === 'accepted' && result.profile && result.conversationId) {
        showToast(`${result.profile.name} accepted your wave.`);
        setActiveConversation({ id: result.conversationId, profile: result.profile, lastMessage: '', lastMessageAt: new Date().toISOString(), unreadCount: 0 });
        setPanel('messages');
        void api<{ messages: Message[]; hasMore: boolean; nextBefore: string | null }>(`/api/conversations/${result.conversationId}/messages`)
          .then((loaded) => { setMessages(loaded.messages); setMessagesHasMore(loaded.hasMore); setMessagesBefore(loaded.nextBefore); });
      } else if (result.profile) showToast(`${result.profile.name} declined the wave.`);
      void refreshData();
    });
    socket.on('message:new', (message: Message) => {
      if (activeConversationRef.current?.id === message.conversationId) {
        setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message]);
      }
      void refreshData();
    });
    socket.on('notification:new', () => void refreshData());
    socket.on('connect_error', () => showToast('Realtime connection is reconnecting…', true));
    return () => {
      socket.disconnect();
      socketRef.current = null;
      setPresence([]);
    };
  }, [entered, user, refreshData, showToast]);

  const onlineIds = useMemo(() => new Set(presence.map((item) => item.userId)), [presence]);
  const unreadNotifications = notifications.filter((item) => !item.isRead).length;
  const unreadMessages = conversations.reduce((sum, item) => sum + item.unreadCount, 0);
  const pendingConnections = connections.filter((item) => item.direction === 'incoming' && item.status === 'pending').length;

  const nearest = useMemo(() => {
    if (!localMovement) return null;
    let best: { item: PresenceUser; distance: number } | null = null;
    for (const item of presence) {
      if (user && item.userId === user.id) continue;
      const distance = Math.hypot(
        item.position[0] - localMovement.position[0],
        item.position[2] - localMovement.position[2],
      );
      if (distance < 5.2 && (!best || distance < best.distance)) best = { item, distance };
    }
    return best;
  }, [presence, localMovement, user]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key.toLowerCase() === 'e' && nearest) {
        setSelectedProfile(nearest.item.profile);
        setPanel('profile');
      }
      if (event.key === 'Escape') {
        setPanel(null);
        setSelectedProfile(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nearest]);

  async function startDemo() {
    setBusy(true);
    try {
      const result = await api<{ user: CurrentUser }>('/api/auth/demo', { method: 'POST', body: '{}' });
      setUser(result.user);
      setEntered(true);
      showToast('Welcome to Virtual Indore. You are exploring as a guest.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not start the demo.', true);
    } finally {
      setBusy(false);
    }
  }

  function handleAuthSuccess(nextUser: CurrentUser) {
    setUser(nextUser);
    setAuthOpen(false);
    if (!nextUser.onboardingComplete) setProfileEditorOpen(true);
    else setEntered(true);
  }

  async function saveProfile(payload: Record<string, unknown>) {
    setBusy(true);
    try {
      const result = await api<{ user: CurrentUser }>('/api/me/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setUser(result.user);
      setProfileEditorOpen(false);
      setEntered(true);
      showToast('Your Virtual Indore identity is ready.');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await api('/api/auth/logout', { method: 'POST', body: '{}' }).catch(() => undefined);
    setUser(null);
    setEntered(false);
    setPanel(null);
    setSelectedProfile(null);
  }

  const handleLocalMove = useCallback((movement: LocalMovement) => {
    setLocalMovement(movement);
    socketRef.current?.emit('presence:move', movement);
  }, []);

  function travel(district: DistrictId) {
    setTeleport({ district, nonce: Date.now() });
    socketRef.current?.emit('presence:teleport', district);
    showToast(`Travelling to ${districtLabels[district]}.`);
  }

  function selectProfile(profile: PublicProfile) {
    if (user && profile.id === user.id) {
      setProfileEditorOpen(true);
      return;
    }
    setSelectedProfile(profile);
    setPanel('profile');
  }

  async function connect(profile: PublicProfile) {
    try {
      await api('/api/connections', {
        method: 'POST',
        body: JSON.stringify({ recipientId: profile.id, note: `Hi ${profile.name.split(' ')[0]}, I found you in Virtual Indore and would love to connect.` }),
      });
      showToast(profile.isDemo ? 'Demo connection request sent.' : `Connection request sent to ${profile.name}.`);
      await refreshData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not send the connection request.', true);
    }
  }

  async function respondConnection(id: string, status: 'accepted' | 'declined') {
    try {
      await api(`/api/connections/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      showToast(`Connection ${status}.`);
      await refreshData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update the connection.', true);
    }
  }

  async function openConversation(profile: PublicProfile) {
    try {
      const result = await api<{ conversationId: string; profile: PublicProfile }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ recipientId: profile.id }),
      });
      const conversation: Conversation = {
        id: result.conversationId, profile: result.profile, lastMessage: '', lastMessageAt: new Date().toISOString(), unreadCount: 0,
      };
      setActiveConversation(conversation);
      setPanel('messages');
      const messagesResult = await api<{ messages: Message[]; hasMore: boolean; nextBefore: string | null }>(`/api/conversations/${result.conversationId}/messages`);
      setMessages(messagesResult.messages);
      setMessagesHasMore(messagesResult.hasMore);
      setMessagesBefore(messagesResult.nextBefore);
      await refreshData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not open the conversation.', true);
    }
  }

  async function openExistingConversation(conversation: Conversation) {
    setActiveConversation(conversation);
    try {
      const result = await api<{ messages: Message[]; hasMore: boolean; nextBefore: string | null }>(`/api/conversations/${conversation.id}/messages`);
      setMessages(result.messages);
      setMessagesHasMore(result.hasMore);
      setMessagesBefore(result.nextBefore);
      await refreshData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not load messages.', true);
    }
  }

  async function sendMessage(body: string) {
    if (!activeConversation) return;
    try {
      const result = await api<{ message: Message }>(`/api/conversations/${activeConversation.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
      setMessages((current) => [...current, result.message]);
      await refreshData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not send the message.', true);
      throw error;
    }
  }

  async function loadOlderMessages() {
    if (!activeConversation || !messagesBefore) return;
    try {
      const result = await api<{ messages: Message[]; hasMore: boolean; nextBefore: string | null }>(
        `/api/conversations/${activeConversation.id}/messages?before=${encodeURIComponent(messagesBefore)}&limit=50`,
      );
      setMessages((current) => [...result.messages.filter((message) => !current.some((item) => item.id === message.id)), ...current]);
      setMessagesHasMore(result.hasMore);
      setMessagesBefore(result.nextBefore);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not load older messages.', true);
    }
  }

  function wave(profile: PublicProfile) {
    if (viewMode === '2d') {
      showToast('Switch to 3D and stand nearby to wave.', true);
      return;
    }
    socketRef.current?.emit('wave:send', { recipientId: profile.id });
  }

  async function respondWave(waveRequest: WaveRequest, status: 'accepted' | 'declined') {
    try {
      const result = await api<{ conversationId: string; profile: PublicProfile | null }>(`/api/waves/${waveRequest.id}/respond`, {
        method: 'POST', body: JSON.stringify({ status }),
      });
      setWaves((current) => current.filter((item) => item.id !== waveRequest.id));
      if (status === 'accepted' && result.conversationId) {
        const profile = result.profile || waveRequest.sender;
        setActiveConversation({ id: result.conversationId, profile, lastMessage: '', lastMessageAt: new Date().toISOString(), unreadCount: 0 });
        setPanel('messages');
        const loaded = await api<{ messages: Message[]; hasMore: boolean; nextBefore: string | null }>(`/api/conversations/${result.conversationId}/messages`);
        setMessages(loaded.messages);
        setMessagesHasMore(loaded.hasMore);
        setMessagesBefore(loaded.nextBefore);
      }
      await refreshData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not respond to the wave.', true);
    }
  }

  async function rsvpReferralHour(cancel = false) {
    try {
      await api('/api/events/referral-hour/rsvp', { method: cancel ? 'DELETE' : 'POST', body: '{}' });
      showToast(cancel ? 'Referral Hour RSVP cancelled.' : 'You are on the Referral Hour list.');
      await refreshData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update RSVP.', true);
    }
  }

  async function updateAdmin(kind: 'reports' | 'jobs', id: string, status: string) {
    try {
      await api(`/api/admin/${kind}/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      showToast('Moderation updated.');
      await refreshData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update moderation.', true);
    }
  }

  async function createJob(payload: Record<string, unknown>) {
    await api('/api/jobs', { method: 'POST', body: JSON.stringify(payload) });
    showToast('Opportunity shared with Virtual Indore.');
    await refreshData();
  }

  function referralForJob(job: Job) {
    const profile = people.find((person) => person.id === job.postedBy)
      || presence.find((item) => item.userId === job.postedBy)?.profile;
    if (!profile) {
      showToast('Open the People panel and choose an employee from this company.', true);
      setPanel('people');
      return;
    }
    setReferralTarget({ profile, job });
  }

  async function submitReferral(payload: Record<string, unknown>) {
    setBusy(true);
    try {
      await api('/api/referrals', { method: 'POST', body: JSON.stringify(payload) });
      setReferralTarget(null);
      setPanel('referrals');
      showToast('Referral request sent with your fit note.');
      await refreshData();
    } finally {
      setBusy(false);
    }
  }

  async function updateReferral(id: string, status: Referral['status']) {
    try {
      await api(`/api/referrals/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      showToast(`Referral marked as ${status.replaceAll('_', ' ')}.`);
      await refreshData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update the referral.', true);
    }
  }

  async function markNotificationsRead() {
    await api('/api/notifications/read', { method: 'POST', body: '{}' });
    await refreshData();
  }

  async function blockProfile(profile: PublicProfile) {
    if (!window.confirm(`Block ${profile.name}? You will no longer see each other in Virtual Indore.`)) return;
    await api(`/api/users/${profile.id}/block`, { method: 'POST', body: '{}' });
    setPanel(null);
    setSelectedProfile(null);
    showToast(`${profile.name} has been blocked.`);
    await refreshData();
  }

  async function reportProfile(profile: PublicProfile) {
    const reason = window.prompt(`Why are you reporting ${profile.name}?`);
    if (!reason?.trim()) return;
    await api(`/api/users/${profile.id}/report`, { method: 'POST', body: JSON.stringify({ reason }) });
    showToast('Report received. Thank you for keeping the city professional.');
  }

  if (loading) {
    return (
      <main className="loading-screen">
        <div><div className="loading-mark">VI</div><h1>Virtual Indore</h1><p>Opening Rajwada Plaza…</p></div>
      </main>
    );
  }

  if (!entered || !user) {
    return (
      <>
        <Landing
          user={user}
          busy={busy}
          onDemo={startDemo}
          onAuth={() => setAuthOpen(true)}
          onEnter={() => user?.onboardingComplete ? setEntered(true) : setProfileEditorOpen(true)}
          onEdit={() => setProfileEditorOpen(true)}
        />
        {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onSuccess={handleAuthSuccess} initialMode={authMode} resetToken={resetToken} />}
        {profileEditorOpen && user && (
          <ProfileEditor user={user} busy={busy} onClose={user.onboardingComplete ? () => setProfileEditorOpen(false) : undefined} onSave={saveProfile} onUserUpdate={setUser} />
        )}
        {toast && <div className={`toast ${toast.error ? 'error' : ''}`}>{toast.message}</div>}
      </>
    );
  }

  const currentDistrict = localMovement?.district || user.district;
  const selectedConnectionStatus = selectedProfile
    ? people.find((person) => person.id === selectedProfile.id)?.connectionStatus
    : undefined;

  const panelContent = panel ? (
    <aside className={`hud-card side-panel ${viewMode === '2d' ? 'list-panel' : ''}`}>
      <div className="panel-header">
        <div><h2>{panelCopy[panel].title}</h2><p>{panelCopy[panel].subtitle}</p></div>
        <button className="icon-btn" onClick={() => { setPanel(null); setSelectedProfile(null); }} aria-label="Close panel"><X size={20} /></button>
      </div>
      <div className="panel-body">
        {panel === 'people' && (
          <PeoplePanel
            people={people} connections={connections} onlineIds={onlineIds}
            total={directoryTotal} hasMore={directoryHasMore}
            onSearch={searchDirectory} onLoadMore={() => void loadDirectory(directoryPage + 1, true)}
            onSelect={selectProfile} onConnect={connect} onMessage={openConversation}
            onReferral={(profile) => setReferralTarget({ profile })}
            onRespondConnection={respondConnection} onTravel={travel}
          />
        )}
        {panel === 'profile' && selectedProfile && (
          <ProfilePanel
            profile={selectedProfile} connectionStatus={selectedConnectionStatus}
            canWave={Boolean(nearest && nearest.item.userId === selectedProfile.id)}
            onWave={wave}
            onConnect={connect} onMessage={openConversation}
            onReferral={(profile) => setReferralTarget({ profile })}
            onBlock={blockProfile} onReport={reportProfile} onTravel={travel}
          />
        )}
        {panel === 'jobs' && <JobsPanel jobs={jobs} canPost={!user.isGuest} onCreate={createJob} onReferralForJob={referralForJob} />}
        {panel === 'messages' && (
          <MessagesPanel
            conversations={conversations} activeConversation={activeConversation} messages={messages}
            currentUserId={user.id} hasMore={messagesHasMore} onLoadOlder={loadOlderMessages}
            onOpen={openExistingConversation}
            onBack={() => { setActiveConversation(null); setMessages([]); setMessagesHasMore(false); setMessagesBefore(null); }} onSend={sendMessage}
          />
        )}
        {panel === 'referrals' && <ReferralsPanel referrals={referrals} onUpdate={updateReferral} />}
        {panel === 'events' && (
          <ReferralHourPanel
            event={referralHour} isGuest={user.isGuest}
            onRsvp={() => void rsvpReferralHour(false)} onCancel={() => void rsvpReferralHour(true)}
            onTravel={travel} onSelect={selectProfile}
          />
        )}
        {panel === 'notifications' && <NotificationsPanel notifications={notifications} onMarkRead={markNotificationsRead} />}
        {panel === 'admin' && user.isAdmin && (
          <AdminPanel
            reports={adminReports} jobs={adminJobs}
            onReportStatus={(id, status) => void updateAdmin('reports', id, status)}
            onJobStatus={(id, status) => void updateAdmin('jobs', id, status)}
          />
        )}
      </div>
    </aside>
  ) : null;

  if (viewMode === '2d') {
    return (
      <main className="list-shell">
        <header className="list-header">
          <div className="brand"><BrandMark /><div>Virtual Indore<small>2D list mode · all networking features</small></div></div>
          <nav className="hud-actions" aria-label="Virtual Indore panels">
            <button className={`hud-btn ${panel === 'people' ? 'active' : ''}`} onClick={() => setPanel('people')} aria-label="People" title="People"><Users size={19} /><span>People</span></button>
            <button className={`hud-btn ${panel === 'jobs' ? 'active' : ''}`} onClick={() => setPanel('jobs')} aria-label="Jobs" title="Jobs"><BriefcaseBusiness size={19} /><span>Jobs</span></button>
            <button className={`hud-btn ${panel === 'messages' ? 'active' : ''}`} onClick={() => setPanel('messages')} aria-label="Messages" title="Messages"><MessageCircle size={19} /><span>Messages</span>{unreadMessages > 0 && <span className="badge">{unreadMessages}</span>}</button>
            <button className={`hud-btn ${panel === 'referrals' ? 'active' : ''}`} onClick={() => setPanel('referrals')} aria-label="Referrals" title="Referrals"><Sparkles size={19} /><span>Referrals</span></button>
            <button className={`hud-btn ${panel === 'events' ? 'active' : ''}`} onClick={() => setPanel('events')} aria-label="Referral Hour" title="Referral Hour"><CalendarDays size={19} /><span>Referral Hour</span></button>
            <button className={`hud-btn ${panel === 'notifications' ? 'active' : ''}`} onClick={() => setPanel('notifications')} aria-label="Alerts" title="Alerts"><Bell size={19} /><span>Alerts</span>{unreadNotifications > 0 && <span className="badge">{unreadNotifications}</span>}</button>
            {user.isAdmin && <button className={`hud-btn ${panel === 'admin' ? 'active' : ''}`} onClick={() => setPanel('admin')} aria-label="Admin" title="Admin"><ShieldCheck size={19} /><span>Admin</span></button>}
            <button className="hud-btn" onClick={() => setViewMode('3d')}><MapPin size={19} /><span>3D city</span></button>
          <button className="hud-btn" onClick={() => setProfileEditorOpen(true)} aria-label="Edit profile" title="Edit profile"><UserRound size={19} /></button>
            <button className="hud-btn" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={19} /></button>
          </nav>
        </header>
        <section className="list-home">
          <div className="list-summary hud-card">
            <h1>{districtLabels[currentDistrict]}</h1>
            <p>{presence.length + 1} professionals in the city · {user.name}{user.verifiedCompany ? ` · Verified ${user.verifiedCompany}` : ''}</p>
            <div className="district-bar list-districts">
              {(Object.entries(districtLabels) as Array<[DistrictId, string]>).map(([district, label]) => (
                <button key={district} className={`district-btn ${currentDistrict === district ? 'active' : ''}`} onClick={() => travel(district)}><MapPin size={16} /> {label}</button>
              ))}
            </div>
            {waves.map((waveRequest) => (
              <div className="wave-card" key={waveRequest.id}>
                <Hand size={20} /><p><strong>{waveRequest.sender.name}</strong> waved at you nearby.</p>
                <button className="btn btn-primary btn-small" onClick={() => void respondWave(waveRequest, 'accepted')}>Accept & chat</button>
                <button className="btn btn-secondary btn-small" onClick={() => void respondWave(waveRequest, 'declined')}>Decline</button>
              </div>
            ))}
          </div>
          {panelContent || (
            <div className="hud-card list-panel empty-list-panel">
              <h2>Network without the 3D load</h2>
              <p>People, jobs, messages, referrals, Referral Hour, notifications and profile tools all work here. Switch back to the 3D city whenever you want to meet nearby and wave.</p>
              <button className="btn btn-primary" onClick={() => setPanel('people')}>Browse people</button>
            </div>
          )}
        </section>
        {profileEditorOpen && <ProfileEditor user={user} busy={busy} onClose={() => setProfileEditorOpen(false)} onSave={saveProfile} onUserUpdate={setUser} />}
        {referralTarget && <ReferralModal profile={referralTarget.profile} initialJob={referralTarget.job} busy={busy} onClose={() => setReferralTarget(null)} onSubmit={submitReferral} />}
        {toast && <div className={`toast ${toast.error ? 'error' : ''}`}>{toast.message}</div>}
      </main>
    );
  }

  return (
    <main className="world-shell">
      <div className="world-canvas">
        <WorldCanvas
          user={user}
          presence={presence}
          selectedId={selectedProfile?.id}
          teleport={teleport}
          mobileVector={mobileVector}
          quality={quality}
          onSelect={selectProfile}
          onLocalMove={handleLocalMove}
        />
      </div>

      <header className="hud-top">
        <div className="hud-card location-card">
          <BrandMark />
          <div>
            <strong>{districtLabels[currentDistrict]}</strong>
            <span>{presence.length + 1} professionals in the city · {user.name}</span>
          </div>
        </div>
        <nav className="hud-actions" aria-label="Virtual Indore panels">
          <button className={`hud-btn ${panel === 'people' ? 'active' : ''}`} onClick={() => setPanel(panel === 'people' ? null : 'people')} aria-label="People" title="People">
            <Users size={19} /><span>People</span>{pendingConnections > 0 && <span className="badge">{pendingConnections}</span>}
          </button>
          <button className={`hud-btn ${panel === 'jobs' ? 'active' : ''}`} onClick={() => setPanel(panel === 'jobs' ? null : 'jobs')} aria-label="Jobs" title="Jobs">
            <BriefcaseBusiness size={19} /><span>Jobs</span>
          </button>
          <button className={`hud-btn ${panel === 'messages' ? 'active' : ''}`} onClick={() => setPanel(panel === 'messages' ? null : 'messages')} aria-label="Messages" title="Messages">
            <MessageCircle size={19} /><span>Messages</span>{unreadMessages > 0 && <span className="badge">{unreadMessages}</span>}
          </button>
          <button className={`hud-btn ${panel === 'referrals' ? 'active' : ''}`} onClick={() => setPanel(panel === 'referrals' ? null : 'referrals')} aria-label="Referrals" title="Referrals">
            <Sparkles size={19} /><span>Referrals</span>
          </button>
          <button className={`hud-btn ${panel === 'notifications' ? 'active' : ''}`} onClick={() => setPanel(panel === 'notifications' ? null : 'notifications')} aria-label="Alerts" title="Alerts">
            <Bell size={19} /><span>Alerts</span>{unreadNotifications > 0 && <span className="badge">{unreadNotifications}</span>}
          </button>
          <button className={`hud-btn ${panel === 'events' ? 'active' : ''}`} onClick={() => setPanel(panel === 'events' ? null : 'events')} aria-label="Referral Hour" title="Referral Hour">
            <CalendarDays size={19} /><span>Referral Hour</span>
          </button>
          {user.isAdmin && (
            <button className={`hud-btn ${panel === 'admin' ? 'active' : ''}`} onClick={() => setPanel(panel === 'admin' ? null : 'admin')} aria-label="Admin" title="Admin">
              <ShieldCheck size={19} /><span>Admin</span>
            </button>
          )}
          <button className="hud-btn" onClick={() => setViewMode('2d')} aria-label="Switch to 2D list mode" title="2D list mode"><List size={19} /><span>2D list</span></button>
          <button className="hud-btn" onClick={() => setQuality(quality === 'high' ? 'low' : 'high')} aria-label="Toggle graphics quality" title="Graphics quality">
            <Gauge size={19} /><span>{quality === 'high' ? 'High' : 'Low'}</span>
          </button>
          <button className="hud-btn" onClick={() => setProfileEditorOpen(true)} aria-label="Edit profile" title="Edit profile"><UserRound size={19} /></button>
          <button className="hud-btn" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={19} /></button>
        </nav>
      </header>

      {nearest && panel !== 'profile' && (
        <div className="hud-card nearby-toast">
          <MapPin size={20} color="#facc15" />
          <p><strong>{nearest.item.profile.name}</strong> is nearby · {nearest.item.profile.role} at {nearest.item.profile.company}</p>
          <button className="btn btn-primary btn-small" onClick={() => wave(nearest.item.profile)}><Hand size={15} /> Wave</button>
          <button className="btn btn-secondary btn-small" onClick={() => selectProfile(nearest.item.profile)}>View profile</button>
        </div>
      )}

      {waves.map((waveRequest) => (
        <div className="hud-card wave-toast" key={waveRequest.id}>
          <Hand size={20} color="#facc15" />
          <p><strong>{waveRequest.sender.name}</strong> waved at you nearby.</p>
          <button className="btn btn-primary btn-small" onClick={() => void respondWave(waveRequest, 'accepted')}>Accept & chat</button>
          <button className="btn btn-secondary btn-small" onClick={() => void respondWave(waveRequest, 'declined')}>Decline</button>
        </div>
      ))}

      <Minimap presence={presence} localMovement={localMovement} currentDistrict={currentDistrict} onTravel={travel} />

      <div className="hud-card controls-help">
        <strong>Explore the city</strong><br />
        <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to walk · <kbd>Shift</kbd> to move faster<br />
        Drag to look around · Scroll to zoom · <kbd>E</kbd> near a person
      </div>

      <div className="mobile-controls" aria-label="Movement controls">
        <button className="up" onPointerDown={() => setMobileVector({ x: 0, z: -1 })} onPointerUp={() => setMobileVector({ x: 0, z: 0 })} onPointerLeave={() => setMobileVector({ x: 0, z: 0 })}><ChevronUp /></button>
        <button className="left" onPointerDown={() => setMobileVector({ x: -1, z: 0 })} onPointerUp={() => setMobileVector({ x: 0, z: 0 })} onPointerLeave={() => setMobileVector({ x: 0, z: 0 })}><ChevronLeft /></button>
        <button className="down" onPointerDown={() => setMobileVector({ x: 0, z: 1 })} onPointerUp={() => setMobileVector({ x: 0, z: 0 })} onPointerLeave={() => setMobileVector({ x: 0, z: 0 })}><ChevronDown /></button>
        <button className="right" onPointerDown={() => setMobileVector({ x: 1, z: 0 })} onPointerUp={() => setMobileVector({ x: 0, z: 0 })} onPointerLeave={() => setMobileVector({ x: 0, z: 0 })}><ChevronRight /></button>
      </div>

      <nav className="hud-card district-bar" aria-label="Travel to district">
        {(Object.entries(districtLabels) as Array<[DistrictId, string]>).map(([district, label]) => (
          <button key={district} className={`district-btn ${currentDistrict === district ? 'active' : ''}`} onClick={() => travel(district)}>
            <MapPin size={16} /> {label}
          </button>
        ))}
      </nav>

      {panelContent}

      {profileEditorOpen && (
        <ProfileEditor user={user} busy={busy} onClose={() => setProfileEditorOpen(false)} onSave={saveProfile} onUserUpdate={setUser} />
      )}
      {referralTarget && (
        <ReferralModal
          profile={referralTarget.profile} initialJob={referralTarget.job} busy={busy}
          onClose={() => setReferralTarget(null)} onSubmit={submitReferral}
        />
      )}
      {toast && <div className={`toast ${toast.error ? 'error' : ''}`}>{toast.message}</div>}
    </main>
  );
}
