import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowLeft, Ban, Bell, BriefcaseBusiness, Building2, Check, ExternalLink, Flag, GraduationCap,
  CalendarDays, Hand, Link2, Loader2, MapPin, MessageCircle, Plus, Search, Send, ShieldCheck, Sparkles, UserCheck, UserPlus, X,
} from 'lucide-react';
import type {
  Connection, Conversation, DistrictId, Intent, Job, Message, NotificationItem, PublicProfile, Referral, ReferralHour,
} from '../../shared/types';
import { districtLabels, intentLabels, referralTransitions } from '../../shared/types';
import { initials, timeAgo } from '../lib/api';

export type DirectoryPerson = PublicProfile & { connectionStatus: string };

function PersonActions({ profile, connectionStatus, onConnect, onMessage, onReferral, onWave, canWave }: {
  profile: PublicProfile;
  connectionStatus?: string;
  canWave?: boolean;
  onWave?: (profile: PublicProfile) => void;
  onConnect: (profile: PublicProfile) => void;
  onMessage: (profile: PublicProfile) => void;
  onReferral: (profile: PublicProfile) => void;
}) {
  return (
    <div className="card-actions">
      {canWave && onWave && <button className="btn btn-primary btn-small" onClick={() => onWave(profile)}><Hand size={16} /> Wave</button>}
      {connectionStatus === 'accepted' ? (
        <button className="btn btn-success btn-small" disabled><UserCheck size={16} /> Connected</button>
      ) : connectionStatus === 'pending' ? (
        <button className="btn btn-secondary btn-small" disabled>Request pending</button>
      ) : (
        <button className="btn btn-primary btn-small" onClick={() => onConnect(profile)}><UserPlus size={16} /> Connect</button>
      )}
      <button className="btn btn-secondary btn-small" onClick={() => onMessage(profile)}><MessageCircle size={16} /> Message</button>
      <button className="btn btn-secondary btn-small" onClick={() => onReferral(profile)}><Sparkles size={16} /> Referral</button>
    </div>
  );
}

export function PeoplePanel({ people, connections, onlineIds, total, hasMore, onSearch, onLoadMore, onSelect, onConnect, onMessage, onReferral, onRespondConnection, onTravel }: {
  people: DirectoryPerson[];
  connections: Connection[];
  onlineIds: Set<string>;
  total: number;
  hasMore: boolean;
  onSearch: (query: string, intent: string, district: string) => void;
  onLoadMore: () => void;
  onSelect: (profile: PublicProfile) => void;
  onConnect: (profile: PublicProfile) => void;
  onMessage: (profile: PublicProfile) => void;
  onReferral: (profile: PublicProfile) => void;
  onRespondConnection: (id: string, status: 'accepted' | 'declined') => void;
  onTravel: (district: DistrictId) => void;
}) {
  const [query, setQuery] = useState('');
  const [intent, setIntent] = useState('');
  const [district, setDistrict] = useState('');
  const incoming = connections.filter((item) => item.direction === 'incoming' && item.status === 'pending');
  useEffect(() => {
    const timer = window.setTimeout(() => onSearch(query, intent, district), 250);
    return () => window.clearTimeout(timer);
  }, [query, intent, district, onSearch]);
  const filtered = people;

  return (
    <div>
      {incoming.length > 0 && (
        <>
          <h3 style={{ margin: '2px 0 12px' }}>Connection requests</h3>
          {incoming.map((connection) => (
            <article className="person-card" key={connection.id}>
              <div className="person-head">
                <div className="avatar-initials">{initials(connection.profile.name)}</div>
                <div><h3>{connection.profile.name}</h3><p>{connection.profile.headline || connection.profile.role}</p></div>
              </div>
              {connection.note && <p>{connection.note}</p>}
              <div className="card-actions">
                <button className="btn btn-primary btn-small" onClick={() => onRespondConnection(connection.id, 'accepted')}><Check size={16} /> Accept</button>
                <button className="btn btn-secondary btn-small" onClick={() => onRespondConnection(connection.id, 'declined')}><X size={16} /> Decline</button>
              </div>
            </article>
          ))}
        </>
      )}

      <div className="search-box">
        <Search size={18} />
        <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, company or skill" />
      </div>
      <div className="filter-row">
        <select className="select" value={intent} onChange={(e) => setIntent(e.target.value)}>
          <option value="">All intents</option>
          {Object.entries(intentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select className="select" value={district} onChange={(e) => setDistrict(e.target.value)}>
          <option value="">All districts</option>
          {Object.entries(districtLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state"><Search size={34} /><h3>No professionals found</h3><p>Try a different skill, company or district.</p></div>
      ) : filtered.map((person) => (
        <article className="person-card" key={person.id}>
          <div className="person-head">
            <div className="avatar-initials" style={{ background: `linear-gradient(145deg, ${person.avatar.outfitColor}, ${person.avatar.accentColor})` }}>{initials(person.name)}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3>{person.name} {person.isDemo && <span className="tag gold">Demo professional</span>} {!person.isDemo && person.verifiedCompany && <span className="tag green"><ShieldCheck size={13} /> Verified {person.verifiedCompany}</span>}</h3>
              <p>{person.headline || `${person.role} at ${person.company}`}</p>
              <div className="tag-row">
                <span className={`tag ${onlineIds.has(person.id) ? 'green' : ''}`}>{onlineIds.has(person.id) ? '● In city now' : 'Offline'}</span>
                <span className="tag">{intentLabels[person.intent as Intent]}</span>
                <button className="tag" onClick={() => onTravel(person.district)} style={{ cursor: 'pointer' }}>{districtLabels[person.district]}</button>
              </div>
            </div>
          </div>
          <div className="tag-row">{person.skills.slice(0, 5).map((skill) => <span className="tag" key={skill}>{skill}</span>)}</div>
          <div className="card-actions">
            <button className="btn btn-secondary btn-small" onClick={() => onSelect(person)}>View profile</button>
          </div>
          <PersonActions profile={person} connectionStatus={person.connectionStatus} onConnect={onConnect} onMessage={onMessage} onReferral={onReferral} />
        </article>
      ))}
      <p style={{ color: '#94a3b8', fontSize: 13 }}>Showing {people.length} of {total} professionals</p>
      {hasMore && <button className="btn btn-secondary" style={{ width: '100%' }} onClick={onLoadMore}>Load more people</button>}
    </div>
  );
}

export function ProfilePanel({ profile, connectionStatus, canWave, onWave, onConnect, onMessage, onReferral, onBlock, onReport, onTravel }: {
  profile: PublicProfile;
  connectionStatus?: string;
  canWave?: boolean;
  onWave?: (profile: PublicProfile) => void;
  onConnect: (profile: PublicProfile) => void;
  onMessage: (profile: PublicProfile) => void;
  onReferral: (profile: PublicProfile) => void;
  onBlock: (profile: PublicProfile) => void;
  onReport: (profile: PublicProfile) => void;
  onTravel: (district: DistrictId) => void;
}) {
  return (
    <div>
      <section className="profile-hero">
        <div className="avatar-initials" style={{ background: `linear-gradient(145deg, ${profile.avatar.outfitColor}, ${profile.avatar.accentColor})` }}>{initials(profile.name)}</div>
        <h3>{profile.name}</h3>
        <p>{profile.headline || `${profile.role} at ${profile.company}`}</p>
        <div className="tag-row">
          {profile.isDemo && <span className="tag gold">Demo professional</span>}
          {!profile.isDemo && profile.verifiedCompany && <span className="tag green"><ShieldCheck size={13} /> Verified employee · {profile.verifiedCompany}</span>}
          <span className="tag green">{intentLabels[profile.intent]}</span>
          <span className="tag">{districtLabels[profile.district]}</span>
        </div>
      </section>
      {profile.bio && <p style={{ color: '#dbeafe', lineHeight: 1.65 }}>{profile.bio}</p>}
      <div className="detail-list">
        <div><BriefcaseBusiness size={20} /><p><span>Role & company</span>{profile.role || 'Professional'}{profile.company ? ` · ${profile.company}` : ''}</p></div>
        <div><MapPin size={20} /><p><span>Location</span>{profile.location}</p></div>
        {profile.education && <div><GraduationCap size={20} /><p><span>Education</span>{profile.education}</p></div>}
        {profile.experience && <div><Sparkles size={20} /><p><span>Experience</span>{profile.experience}</p></div>}
      </div>
      {!!profile.skills.length && <><h3>Skills</h3><div className="tag-row">{profile.skills.map((skill) => <span className="tag" key={skill}>{skill}</span>)}</div></>}
      {!!profile.interests.length && <><h3>Interests</h3><div className="tag-row">{profile.interests.map((interest) => <span className="tag gold" key={interest}>{interest}</span>)}</div></>}
      <div className="link-row">
        {profile.linkedinUrl && <a className="btn btn-secondary btn-small" href={profile.linkedinUrl} target="_blank" rel="noreferrer"><Link2 size={15} /> LinkedIn</a>}
        {profile.githubUrl && <a className="btn btn-secondary btn-small" href={profile.githubUrl} target="_blank" rel="noreferrer"><Link2 size={15} /> GitHub</a>}
        {profile.portfolioUrl && <a className="btn btn-secondary btn-small" href={profile.portfolioUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Portfolio</a>}
        <button className="btn btn-secondary btn-small" onClick={() => onTravel(profile.district)}><MapPin size={15} /> Go to district</button>
      </div>
      <PersonActions profile={profile} connectionStatus={connectionStatus} onConnect={onConnect} onMessage={onMessage} onReferral={onReferral} onWave={onWave} canWave={canWave} />
      {!profile.isDemo && (
        <div className="card-actions">
          <button className="btn btn-ghost btn-small" onClick={() => onReport(profile)}><Flag size={15} /> Report</button>
          <button className="btn btn-danger btn-small" onClick={() => onBlock(profile)}><Ban size={15} /> Block</button>
        </div>
      )}
    </div>
  );
}

export function JobsPanel({ jobs, canPost, onCreate, onReferralForJob }: {
  jobs: Job[];
  canPost: boolean;
  onCreate: (payload: Record<string, unknown>) => Promise<void>;
  onReferralForJob: (job: Job) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    title: '', company: '', location: 'Indore, Madhya Pradesh', district: 'vijay-nagar' as DistrictId,
    type: 'Full-time', experience: '0–2 years', skills: '', description: '', applyUrl: '',
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      await onCreate({ ...form, skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean) });
      setShowForm(false);
      setForm({ ...form, title: '', company: '', skills: '', description: '', applyUrl: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post the job.');
    } finally { setBusy(false); }
  }

  return (
    <div>
      {canPost ? (
        <button className="btn btn-primary" style={{ width: '100%', marginBottom: 14 }} onClick={() => setShowForm(!showForm)}>
          <Plus size={18} /> {showForm ? 'Close job form' : 'Share an opportunity'}
        </button>
      ) : (
        <div className="empty-state" style={{ marginBottom: 14 }}><BriefcaseBusiness size={28} /><h3>Guests can browse jobs</h3><p>Create an account to post an opportunity.</p></div>
      )}
      {showForm && (
        <form className="job-card" onSubmit={submit}>
          {error && <div className="error-box">{error}</div>}
          <div className="form-grid">
            <div className="field"><label>Job title</label><input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="field"><label>Company</label><input className="input" required value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} /></div>
            <div className="field"><label>Location</label><input className="input" required value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
            <div className="field"><label>District</label><select className="select" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value as DistrictId })}>{Object.entries(districtLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            <div className="field"><label>Type</label><select className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option>Full-time</option><option>Internship</option><option>Contract</option><option>Part-time</option></select></div>
            <div className="field"><label>Experience</label><input className="input" required value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value })} /></div>
            <div className="field full"><label>Skills</label><input className="input" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="React, Node.js, SQL" /></div>
            <div className="field full"><label>Description</label><textarea className="textarea" required minLength={30} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="field full"><label>Application URL</label><input className="input" value={form.applyUrl} onChange={(e) => setForm({ ...form, applyUrl: e.target.value })} placeholder="https://..." /></div>
          </div>
          <div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? <Loader2 className="spin" size={17} /> : <Send size={17} />} Post job</button></div>
        </form>
      )}
      {jobs.length === 0 ? (
        <div className="empty-state"><BriefcaseBusiness size={34} /><h3>No open roles yet</h3><p>Share the first opportunity with the city.</p></div>
      ) : jobs.map((job) => (
        <article className="job-card" key={job.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <h3>{job.title}</h3>
            {job.isDemo && <span className="tag gold">Demo professional</span>}
          </div>
          <p><Building2 size={15} style={{ verticalAlign: -2 }} /> {job.company} · {job.location}</p>
          <div className="tag-row">
            <span className="tag green">{job.type}</span><span className="tag">{job.experience}</span><span className="tag">{districtLabels[job.district]}</span>
          </div>
          <p>{job.description}</p>
          <div className="tag-row">{job.skills.map((skill) => <span className="tag" key={skill}>{skill}</span>)}</div>
          <p style={{ fontSize: 13 }}>Shared by {job.postedByName} · {timeAgo(job.createdAt)}</p>
          <div className="card-actions">
            {job.applyUrl && <a className="btn btn-primary btn-small" href={job.applyUrl} target="_blank" rel="noreferrer">Apply <ExternalLink size={15} /></a>}
            <button className="btn btn-secondary btn-small" onClick={() => onReferralForJob(job)}><Sparkles size={15} /> Request referral</button>
          </div>
        </article>
      ))}
    </div>
  );
}

export function MessagesPanel({ conversations, activeConversation, messages, currentUserId, hasMore, onLoadOlder, onOpen, onBack, onSend }: {
  conversations: Conversation[];
  activeConversation: Conversation | null;
  messages: Message[];
  currentUserId: string;
  hasMore: boolean;
  onLoadOlder: () => void;
  onOpen: (conversation: Conversation) => void;
  onBack: () => void;
  onSend: (body: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  if (!activeConversation) {
    return conversations.length === 0 ? (
      <div className="empty-state"><MessageCircle size={34} /><h3>No conversations yet</h3><p>Connect with someone in the city, then start a professional conversation.</p></div>
    ) : (
      <div>
        {conversations.map((conversation) => (
          <button className="conversation-list-item" key={conversation.id} onClick={() => onOpen(conversation)}>
            <div className="avatar-initials">{initials(conversation.profile.name)}</div>
            <div className="grow"><strong>{conversation.profile.name}</strong><span>{conversation.lastMessage || 'Start the conversation'}</span></div>
            {conversation.unreadCount > 0 && <span className="badge" style={{ position: 'static' }}>{conversation.unreadCount}</span>}
          </button>
        ))}
      </div>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    setBusy(true);
    try {
      await onSend(draft.trim());
      setDraft('');
    } finally { setBusy(false); }
  }

  return (
    <div className="chat-view">
      <button className="btn btn-ghost btn-small chat-back" onClick={onBack}><ArrowLeft size={16} /> All conversations</button>
      <div className="person-head" style={{ marginBottom: 16 }}>
        <div className="avatar-initials">{initials(activeConversation.profile.name)}</div>
        <div><h3>{activeConversation.profile.name}</h3><p>{activeConversation.profile.headline}</p></div>
      </div>
      <div className="message-list">
        {hasMore && <button className="btn btn-secondary btn-small" onClick={onLoadOlder}>Load older messages</button>}
        {messages.length === 0 && <div className="empty-state"><MessageCircle size={30} /><h3>Say hello</h3><p>Introduce yourself and mention why you wanted to connect.</p></div>}
        {messages.map((message) => (
          <div key={message.id} className={`message-bubble ${message.senderId === currentUserId ? 'mine' : ''}`}>
            {message.body}<small>{timeAgo(message.createdAt)}</small>
          </div>
        ))}
      </div>
      <form className="chat-composer" onSubmit={submit}>
        <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a professional message..." maxLength={2000} />
        <button className="btn btn-primary" disabled={busy || !draft.trim()} aria-label="Send message">{busy ? <Loader2 className="spin" size={18} /> : <Send size={18} />}</button>
      </form>
    </div>
  );
}

export function ReferralsPanel({ referrals, onUpdate }: {
  referrals: Referral[];
  onUpdate: (id: string, status: Referral['status']) => void;
}) {
  if (referrals.length === 0) {
    return <div className="empty-state"><Sparkles size={34} /><h3>No referral requests yet</h3><p>Find an employee who is open to referrals and send a structured request with your fit and résumé link.</p></div>;
  }
  return (
    <div>
      {referrals.map((referral) => (
        <article className="referral-card" key={referral.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'start' }}>
            <div>
              <h3>{referral.jobTitle}</h3>
              <p>{referral.company} · {referral.direction === 'incoming' ? `From ${referral.profile.name}` : `To ${referral.profile.name}`}</p>
            </div>
            <span className={`status-pill ${referral.status}`}>{referral.status.replaceAll('_', ' ')}</span>
          </div>
          <p>{referral.fitNote}</p>
          <div className="card-actions">
            {referral.jobUrl && <a className="btn btn-secondary btn-small" href={referral.jobUrl} target="_blank" rel="noreferrer">Job link <ExternalLink size={14} /></a>}
            {referral.resumeUrl && <a className="btn btn-secondary btn-small" href={referral.resumeUrl} target="_blank" rel="noreferrer">Résumé <ExternalLink size={14} /></a>}
          </div>
          {referral.direction === 'incoming' && referralTransitions[referral.status].length > 0 && (
            <div className="card-actions">
              {referralTransitions[referral.status].map((status) => (
                <button
                  key={status}
                  className={`btn btn-small ${status === 'declined' ? 'btn-danger' : status === 'submitted' ? 'btn-primary' : 'btn-success'}`}
                  onClick={() => onUpdate(referral.id, status)}
                >
                  {status === 'viewed' ? 'Mark viewed' : status === 'needs_information' ? 'Need info' : status === 'accepted' ? 'Accept' : status === 'submitted' ? 'Mark submitted' : 'Decline'}
                </button>
              ))}
            </div>
          )}
          {referral.direction === 'incoming' && ['sent', 'viewed'].includes(referral.status) && (
            <p style={{ fontSize: 13 }}>Accepting requires a verified {referral.company} employee badge.</p>
          )}
          <p style={{ fontSize: 13 }}>Updated {timeAgo(referral.updatedAt)}</p>
        </article>
      ))}
    </div>
  );
}

export function NotificationsPanel({ notifications, onMarkRead }: {
  notifications: NotificationItem[];
  onMarkRead: () => void;
}) {
  return (
    <div>
      {notifications.some((item) => !item.isRead) && (
        <button className="btn btn-secondary" style={{ width: '100%', marginBottom: 14 }} onClick={onMarkRead}><Check size={17} /> Mark all as read</button>
      )}
      {notifications.length === 0 ? (
        <div className="empty-state"><Bell size={34} /><h3>All quiet for now</h3><p>Connection, message and referral updates will appear here.</p></div>
      ) : notifications.map((notification) => (
        <article className="notification-card" key={notification.id} style={{ opacity: notification.isRead ? 0.72 : 1 }}>
          <h3 style={{ margin: 0 }}>{notification.title}</h3>
          <p>{notification.body}</p>
          <p style={{ fontSize: 13 }}>{timeAgo(notification.createdAt)}</p>
        </article>
      ))}
    </div>
  );
}

export function ReferralModal({ profile, initialJob, busy, onClose, onSubmit }: {
  profile: PublicProfile;
  initialJob?: Job | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [form, setForm] = useState({
    company: initialJob?.company || profile.company,
    jobTitle: initialJob?.title || '',
    jobUrl: initialJob?.applyUrl || '',
    fitNote: '',
    resumeUrl: '',
  });
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      await onSubmit({ recipientId: profile.id, ...form });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the referral request.');
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal">
        <div className="modal-header">
          <div><h2>Request a referral</h2><p>Send {profile.name} a clear, respectful request with enough context to make a decision.</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        {error && <div className="error-box">{error}</div>}
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field"><label>Company</label><input className="input" required value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} /></div>
            <div className="field"><label>Job title</label><input className="input" required value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} /></div>
            <div className="field full"><label>Job link or ID URL</label><input className="input" value={form.jobUrl} onChange={(e) => setForm({ ...form, jobUrl: e.target.value })} placeholder="https://..." /></div>
            <div className="field full"><label>Why are you a good fit?</label><textarea className="textarea" required minLength={30} value={form.fitNote} onChange={(e) => setForm({ ...form, fitNote: e.target.value })} placeholder="Mention relevant experience, projects, skills and why this role excites you." /><small>At least 30 characters. Specific beats generic.</small></div>
            <div className="field full"><label>Résumé link</label><input className="input" value={form.resumeUrl} onChange={(e) => setForm({ ...form, resumeUrl: e.target.value })} placeholder="Google Drive, portfolio or public résumé URL" /><small>Only share a link you are comfortable giving this person.</small></div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" disabled={busy}>{busy ? <Loader2 className="spin" size={18} /> : <Send size={18} />} Send request</button>
          </div>
        </form>
      </div>
    </div>
  );
}


export function ReferralHourPanel({ event, isGuest, onRsvp, onCancel, onTravel, onSelect }: {
  event: ReferralHour | null;
  isGuest: boolean;
  onRsvp: () => void;
  onCancel: () => void;
  onTravel: (district: DistrictId) => void;
  onSelect: (profile: PublicProfile) => void;
}) {
  if (!event) return <div className="empty-state"><CalendarDays size={34} /><h3>Loading Referral Hour…</h3></div>;
  const starts = new Date(event.startsAt);
  return (
    <div>
      <article className="job-card">
        <div className="tag-row"><span className="tag green">Weekly event</span><span className="tag">{districtLabels[event.district]}</span></div>
        <h3 style={{ fontSize: 24 }}>Referral Hour</h3>
        <p>Meet verified employees and referral-ready professionals in Vijay Nagar. Bring a specific role, job link and a clear fit note.</p>
        <div className="detail-list">
          <div><CalendarDays size={20} /><p><span>When</span>{starts.toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })} IST</p></div>
          <div><MapPin size={20} /><p><span>Where</span>Vijay Nagar corporate district</p></div>
          <div><UserCheck size={20} /><p><span>RSVPs</span>{event.rsvpCount} professional{event.rsvpCount === 1 ? '' : 's'} attending</p></div>
        </div>
        <div className="card-actions">
          {event.rsvped
            ? <button className="btn btn-secondary" onClick={onCancel}>Cancel RSVP</button>
            : <button className="btn btn-primary" disabled={isGuest} onClick={onRsvp}>{isGuest ? 'Create an account to RSVP' : 'RSVP for Referral Hour'}</button>}
          <button className="btn btn-secondary" onClick={() => onTravel(event.district)}>Go to Vijay Nagar</button>
        </div>
      </article>
      <h3>Attendees</h3>
      {event.attendees.length === 0
        ? <div className="empty-state"><UserCheck size={30} /><h3>No RSVPs yet</h3><p>Be the first person to join this week.</p></div>
        : event.attendees.map((person) => (
          <article className="person-card" key={person.id}>
            <div className="person-head">
              <div className="avatar-initials">{initials(person.name)}</div>
              <div><h3>{person.name}</h3><p>{person.headline || `${person.role} at ${person.company}`}</p></div>
            </div>
            <button className="btn btn-secondary btn-small" onClick={() => onSelect(person)}>View profile</button>
          </article>
        ))}
    </div>
  );
}

export interface AdminReport {
  id: string; reporterName: string; reportedName: string; reportedId: string;
  reason: string; status: string; createdAt: string;
}
export type AdminJob = Job & { status: string };

export function AdminPanel({ reports, jobs, onReportStatus, onJobStatus }: {
  reports: AdminReport[];
  jobs: AdminJob[];
  onReportStatus: (id: string, status: string) => void;
  onJobStatus: (id: string, status: string) => void;
}) {
  return (
    <div>
      <h3 style={{ marginTop: 0 }}>Reports</h3>
      {reports.length === 0
        ? <div className="empty-state"><ShieldCheck size={30} /><h3>No reports</h3><p>The city is behaving itself.</p></div>
        : reports.map((report) => (
          <article className="referral-card" key={report.id}>
            <h3>{report.reportedName}</h3>
            <p>Reported by {report.reporterName} · {timeAgo(report.createdAt)} · <strong>{report.status}</strong></p>
            <p>{report.reason}</p>
            <div className="card-actions">
              {['reviewed', 'dismissed', 'actioned', 'open'].map((status) => (
                <button key={status} className="btn btn-secondary btn-small" disabled={report.status === status} onClick={() => onReportStatus(report.id, status)}>
                  {status}
                </button>
              ))}
            </div>
          </article>
        ))}
      <h3>Job moderation</h3>
      {jobs.map((job) => (
        <article className="job-card" key={job.id}>
          <h3>{job.title}</h3>
          <p>{job.company} · {job.location} · <strong>{job.status}</strong></p>
          <p>{job.description}</p>
          <div className="card-actions">
            {['approved', 'hidden', 'rejected'].map((status) => (
              <button key={status} className="btn btn-secondary btn-small" disabled={job.status === status} onClick={() => onJobStatus(job.id, status)}>
                {status}
              </button>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}
