import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  Bell, BriefcaseBusiness, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, LogOut,
  MapPin, MessageCircle, Sparkles, UserRound, Users, X,
} from 'lucide-react';
import type {
  Connection, Conversation, CurrentUser, DistrictId, Job, Message, NotificationItem,
  PresenceUser, PublicProfile, Referral,
} from '../shared/types';
import { districtCenters, districtLabels } from '../shared/types';
import { api } from './lib/api';
import { AuthModal, BrandMark, Landing, ProfileEditor } from './components/Onboarding';
import {
  JobsPanel, MessagesPanel, NotificationsPanel, PeoplePanel, ProfilePanel, ReferralModal,
  ReferralsPanel, type DirectoryPerson,
} from './components/Panels';
import { WorldCanvas, type LocalMovement } from './world/WorldCanvas';

type Panel = 'people' | 'jobs' | 'messages' | 'referrals' | 'notifications' | 'profile' | null;

const panelCopy: Record<Exclude<Panel, null>, { title: string; subtitle: string }> = {
  people: { title: 'People in Indore', subtitle: 'Discover professionals by intent, skill, company and district.' },
  jobs: { title: 'Opportunities', subtitle: 'Open roles shared by people and companies in the city.' },
  messages: { title: 'Messages', subtitle: 'Professional conversations with your connections.' },
  referrals: { title: 'Referral requests', subtitle: 'Track every request from sent to submitted.' },
  notifications: { title: 'Notifications', subtitle: 'Updates from your network and the city.' },
  profile: { title: 'Professional profile', subtitle: 'Connect, message or request a referral with context.' },
};


function Minimap({ presence, localMovement, currentDistrict }: {
  presence: PresenceUser[];
  localMovement: LocalMovement | null;
  currentDistrict: DistrictId;
}) {
  const project = (x: number, z: number) => ({
    left: `${Math.min(96, Math.max(4, ((x + 72) / 144) * 100))}%`,
    top: `${Math.min(94, Math.max(6, ((z + 72) / 132) * 100))}%`,
  });
  return (
    <div className="hud-card minimap" aria-label="Virtual Indore minimap">
      <div className="minimap-header"><span>Indore map</span><strong>{districtLabels[currentDistrict]}</strong></div>
      <div className="minimap-surface">
        <span className="minimap-road vertical" />
        <span className="minimap-road horizontal" />
        {(Object.entries(districtCenters) as Array<[DistrictId, [number, number, number]]>).map(([district, center]) => (
          <span
            key={district}
            className={`minimap-district ${district === currentDistrict ? 'active' : ''}`}
            style={project(center[0], center[2])}
            title={districtLabels[district]}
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
        <span className="minimap-label rajwada">Rajwada</span>
        <span className="minimap-label vijay">Vijay Nagar</span>
        <span className="minimap-label palasia">New Palasia</span>
        <span className="minimap-label apollo">Apollo</span>
      </div>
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
  const [jobs, setJobs] = useState<Job[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [presence, setPresence] = useState<PresenceUser[]>([]);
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

  const refreshData = useCallback(async () => {
    if (!user) return;
    try {
      const [peopleResult, jobsResult, connectionsResult, conversationsResult, referralsResult, notificationsResult] = await Promise.all([
        api<{ people: DirectoryPerson[] }>('/api/directory'),
        api<{ jobs: Job[] }>('/api/jobs'),
        api<{ connections: Connection[] }>('/api/connections'),
        api<{ conversations: Conversation[] }>('/api/conversations'),
        api<{ referrals: Referral[] }>('/api/referrals'),
        api<{ notifications: NotificationItem[] }>('/api/notifications'),
      ]);
      setPeople(peopleResult.people);
      setJobs(jobsResult.jobs);
      setConnections(connectionsResult.connections);
      setConversations(conversationsResult.conversations);
      setReferrals(referralsResult.referrals);
      setNotifications(notificationsResult.notifications);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not refresh city data.', true);
    }
  }, [user, showToast]);

  useEffect(() => {
    api<{ user: CurrentUser }>('/api/me')
      .then((result) => setUser(result.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (entered && user) void refreshData();
  }, [entered, user, refreshData]);

  useEffect(() => {
    if (!entered || !user) return;
    const socket = io({ withCredentials: true, transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('presence:snapshot', (items: PresenceUser[]) => setPresence(items));
    socket.on('presence:upsert', (item: PresenceUser) => {
      setPresence((current) => {
        const next = current.filter((entry) => entry.userId !== item.userId);
        return item.userId === user.id ? next : [...next, item];
      });
    });
    socket.on('presence:remove', (userId: string) => {
      setPresence((current) => current.filter((item) => item.userId !== userId));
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
      const distance = Math.hypot(
        item.position[0] - localMovement.position[0],
        item.position[2] - localMovement.position[2],
      );
      if (distance < 5.2 && (!best || distance < best.distance)) best = { item, distance };
    }
    return best;
  }, [presence, localMovement]);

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
      const messagesResult = await api<{ messages: Message[] }>(`/api/conversations/${result.conversationId}/messages`);
      setMessages(messagesResult.messages);
      await refreshData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not open the conversation.', true);
    }
  }

  async function openExistingConversation(conversation: Conversation) {
    setActiveConversation(conversation);
    try {
      const result = await api<{ messages: Message[] }>(`/api/conversations/${conversation.id}/messages`);
      setMessages(result.messages);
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
        {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onSuccess={handleAuthSuccess} />}
        {profileEditorOpen && user && (
          <ProfileEditor user={user} busy={busy} onClose={user.onboardingComplete ? () => setProfileEditorOpen(false) : undefined} onSave={saveProfile} />
        )}
        {toast && <div className={`toast ${toast.error ? 'error' : ''}`}>{toast.message}</div>}
      </>
    );
  }

  const currentDistrict = localMovement?.district || user.district;
  const selectedConnectionStatus = selectedProfile
    ? people.find((person) => person.id === selectedProfile.id)?.connectionStatus
    : undefined;

  return (
    <main className="world-shell">
      <div className="world-canvas">
        <WorldCanvas
          user={user}
          presence={presence}
          selectedId={selectedProfile?.id}
          teleport={teleport}
          mobileVector={mobileVector}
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
          <button className={`hud-btn ${panel === 'people' ? 'active' : ''}`} onClick={() => setPanel(panel === 'people' ? null : 'people')}>
            <Users size={19} /><span>People</span>{pendingConnections > 0 && <span className="badge">{pendingConnections}</span>}
          </button>
          <button className={`hud-btn ${panel === 'jobs' ? 'active' : ''}`} onClick={() => setPanel(panel === 'jobs' ? null : 'jobs')}>
            <BriefcaseBusiness size={19} /><span>Jobs</span>
          </button>
          <button className={`hud-btn ${panel === 'messages' ? 'active' : ''}`} onClick={() => setPanel(panel === 'messages' ? null : 'messages')}>
            <MessageCircle size={19} /><span>Messages</span>{unreadMessages > 0 && <span className="badge">{unreadMessages}</span>}
          </button>
          <button className={`hud-btn ${panel === 'referrals' ? 'active' : ''}`} onClick={() => setPanel(panel === 'referrals' ? null : 'referrals')}>
            <Sparkles size={19} /><span>Referrals</span>
          </button>
          <button className={`hud-btn ${panel === 'notifications' ? 'active' : ''}`} onClick={() => setPanel(panel === 'notifications' ? null : 'notifications')}>
            <Bell size={19} /><span>Alerts</span>{unreadNotifications > 0 && <span className="badge">{unreadNotifications}</span>}
          </button>
          <button className="hud-btn" onClick={() => setProfileEditorOpen(true)} aria-label="Edit profile"><UserRound size={19} /></button>
          <button className="hud-btn" onClick={logout} aria-label="Sign out"><LogOut size={19} /></button>
        </nav>
      </header>

      {nearest && panel !== 'profile' && (
        <div className="hud-card nearby-toast">
          <MapPin size={20} color="#facc15" />
          <p><strong>{nearest.item.profile.name}</strong> is nearby · {nearest.item.profile.role} at {nearest.item.profile.company}</p>
          <button className="btn btn-primary btn-small" onClick={() => selectProfile(nearest.item.profile)}>View profile</button>
        </div>
      )}

      <Minimap presence={presence} localMovement={localMovement} currentDistrict={currentDistrict} />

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

      {panel && (
        <aside className="hud-card side-panel">
          <div className="panel-header">
            <div><h2>{panelCopy[panel].title}</h2><p>{panelCopy[panel].subtitle}</p></div>
            <button className="icon-btn" onClick={() => { setPanel(null); setSelectedProfile(null); }} aria-label="Close panel"><X size={20} /></button>
          </div>
          <div className="panel-body">
            {panel === 'people' && (
              <PeoplePanel
                people={people} connections={connections} onlineIds={onlineIds}
                onSelect={selectProfile} onConnect={connect} onMessage={openConversation}
                onReferral={(profile) => setReferralTarget({ profile })}
                onRespondConnection={respondConnection} onTravel={travel}
              />
            )}
            {panel === 'profile' && selectedProfile && (
              <ProfilePanel
                profile={selectedProfile} connectionStatus={selectedConnectionStatus}
                onConnect={connect} onMessage={openConversation}
                onReferral={(profile) => setReferralTarget({ profile })}
                onBlock={blockProfile} onReport={reportProfile} onTravel={travel}
              />
            )}
            {panel === 'jobs' && <JobsPanel jobs={jobs} onCreate={createJob} onReferralForJob={referralForJob} />}
            {panel === 'messages' && (
              <MessagesPanel
                conversations={conversations} activeConversation={activeConversation} messages={messages}
                currentUserId={user.id} onOpen={openExistingConversation}
                onBack={() => { setActiveConversation(null); setMessages([]); }} onSend={sendMessage}
              />
            )}
            {panel === 'referrals' && <ReferralsPanel referrals={referrals} onUpdate={updateReferral} />}
            {panel === 'notifications' && <NotificationsPanel notifications={notifications} onMarkRead={markNotificationsRead} />}
          </div>
        </aside>
      )}

      {profileEditorOpen && (
        <ProfileEditor user={user} busy={busy} onClose={() => setProfileEditorOpen(false)} onSave={saveProfile} />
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
