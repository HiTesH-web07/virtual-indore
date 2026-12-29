import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowRight, BriefcaseBusiness, Building2, Check, Coffee, Landmark, Loader2, MapPin,
  MessageCircle, Network, ShieldCheck, Sparkles, TowerControl, UserRound, Users, X,
} from 'lucide-react';
import type { AvatarConfig, CurrentUser, DistrictId, Intent } from '../../shared/types';
import { districtLabels, intentLabels } from '../../shared/types';
import { api } from '../lib/api';

export function BrandMark() {
  return <div className="brand-mark">VI</div>;
}

export function Landing({ user, busy, onDemo, onAuth, onEnter, onEdit }: {
  user: CurrentUser | null;
  busy: boolean;
  onDemo: () => void;
  onAuth: () => void;
  onEnter: () => void;
  onEdit: () => void;
}) {
  return (
    <main className="landing">
      <nav className="landing-nav">
        <div className="brand"><BrandMark /><div>Virtual Indore<small>Professional networking world</small></div></div>
        <div className="nav-actions">
          {user ? (
            <>
              <button className="btn btn-ghost" onClick={onEdit}><UserRound size={18} /> {user.name}</button>
              <button className="btn btn-primary" onClick={onEnter}>Enter city <ArrowRight size={18} /></button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost" onClick={onAuth}>Sign in</button>
              <button className="btn btn-primary" onClick={onDemo} disabled={busy}>
                {busy ? <Loader2 className="spin" size={18} /> : <Sparkles size={18} />} Try live demo
              </button>
            </>
          )}
        </div>
      </nav>

      <section className="hero">
        <div>
          <span className="eyebrow"><MapPin size={16} /> Indore, Madhya Pradesh · Now in virtual form</span>
          <h1>Meet the city. <span>Build your network.</span></h1>
          <p className="hero-copy">
            Walk through Rajwada, Vijay Nagar, New Palasia and Apollo Tower as your professional avatar.
            Discover people by intent, start real conversations, explore opportunities and request referrals with context—not cold spam.
          </p>
          <div className="hero-actions">
            {user ? (
              <button className="btn btn-primary" onClick={onEnter}>Enter Virtual Indore <ArrowRight size={19} /></button>
            ) : (
              <>
                <button className="btn btn-primary" onClick={onDemo} disabled={busy}>
                  {busy ? <Loader2 className="spin" size={19} /> : <Sparkles size={19} />} Explore as guest
                </button>
                <button className="btn btn-secondary" onClick={onAuth}>Create your profile</button>
              </>
            )}
          </div>
          <div className="hero-proof">
            <span><Users size={16} /> Realtime avatars</span>
            <span><Network size={16} /> Intent-based discovery</span>
            <span><BriefcaseBusiness size={16} /> Jobs & referrals</span>
            <span><MessageCircle size={16} /> Professional messaging</span>
          </div>
        </div>

        <div className="city-card" aria-label="Stylized illustration of Virtual Indore">
          <div className="sun" />
          <div className="building-illustration" />
          <div className="rajwada-illustration" />
          <div className="tower-illustration" />
          <div className="city-floating-chip chip-one"><span className="live-dot" /> Aarav · Open to referrals</div>
          <div className="city-floating-chip chip-two">Meera · Product Designer</div>
          <div className="city-floating-chip chip-three">Kabir · Hiring founders’ team</div>
          <div className="city-card-overlay">
            <div>
              <strong>Rajwada Plaza is open</strong>
              <p>Spawn in the heart of the city, meet demo professionals, then travel to the corporate and startup districts.</p>
            </div>
            <span className="live-pill"><span className="live-dot" /> Live world</span>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="section-heading">
          <h2>One city, four professional neighbourhoods</h2>
          <p>Each district has a purpose, so networking feels natural instead of random. Fast-travel when you know where you want to go, or walk and discover who is around.</p>
        </div>
        <div className="district-grid">
          <article className="district-card"><Landmark size={30} /><h3>Rajwada Plaza</h3><p>The social heart of Virtual Indore. Community meetups, first conversations and the city’s most recognizable landmark.</p></article>
          <article className="district-card"><Building2 size={30} /><h3>Vijay Nagar</h3><p>The corporate district for company discovery, referral hours, hiring conversations and professional mentoring.</p></article>
          <article className="district-card"><Coffee size={30} /><h3>New Palasia</h3><p>Startup streets and café energy for founders, freelancers, designers and people looking for collaborators.</p></article>
          <article className="district-card"><TowerControl size={30} /><h3>Apollo Tower</h3><p>A professional lounge and navigation landmark for focused conversations, events and opportunity boards.</p></article>
        </div>
      </section>

      <footer className="landing-footer">
        <span>Virtual Indore · A portfolio product built for professional connection.</span>
        <span>Demo professionals are clearly labelled inside the world.</span>
        <span>Map layout data © OpenStreetMap contributors (ODbL).</span>
      </footer>
    </main>
  );
}

export function AuthModal({ onClose, onSuccess, initialMode = 'register', resetToken = '' }: {
  onClose: () => void;
  onSuccess: (user: CurrentUser) => void;
  initialMode?: 'login' | 'register' | 'forgot' | 'reset';
  resetToken?: string;
}) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset'>(initialMode);
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'forgot') {
        const result = await api<{ message: string; devResetToken?: string }>('/api/auth/password-reset/request', {
          method: 'POST', body: JSON.stringify({ email }),
        });
        setNotice(result.devResetToken ? `${result.message} Dev reset token: ${result.devResetToken}` : result.message);
        return;
      }
      if (mode === 'reset') {
        await api('/api/auth/password-reset', {
          method: 'POST', body: JSON.stringify({ token: resetToken, password }),
        });
        setNotice('Password updated. Sign in with your new password.');
        setMode('login');
        setPassword('');
        return;
      }
      const result = await api<{ user: CurrentUser; devVerificationToken?: string }>(`/api/auth/${mode}`, {
        method: 'POST',
        body: JSON.stringify(mode === 'register' ? { name, email, password } : { email, password }),
      });
      if (result.devVerificationToken) {
        await api('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ token: result.devVerificationToken }) }).catch(() => undefined);
      }
      onSuccess(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not continue.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal">
        <div className="modal-header">
          <div>
            <h2>{mode === 'register' ? 'Create your professional identity' : mode === 'forgot' ? 'Reset your password' : mode === 'reset' ? 'Choose a new password' : 'Welcome back to Indore'}</h2>
            <p>{mode === 'register' ? 'Start with the basics. You will customize your profile and avatar next.' : mode === 'forgot' ? 'We will email you a secure reset link.' : mode === 'reset' ? 'Use at least 8 characters.' : 'Sign in to return to your network, messages and referrals.'}</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        {error && <div className="error-box">{error}</div>}
        {notice && <div className="success-box">{notice}</div>}
        <form onSubmit={submit}>
          <div className="form-grid">
            {mode === 'register' && (
              <div className="field full"><label htmlFor="name">Full name</label><input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" placeholder="Your name" /></div>
            )}
            {mode !== 'reset' && <div className="field full"><label htmlFor="email">Email</label><input id="email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="you@example.com" /></div>}
            {mode !== 'forgot' && <div className="field full">
              <label htmlFor="password">Password</label>
              <input id="password" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === 'register' || mode === 'reset' ? 8 : 1} autoComplete={mode === 'register' || mode === 'reset' ? 'new-password' : 'current-password'} placeholder={mode === 'register' || mode === 'reset' ? 'At least 8 characters' : 'Your password'} />
            </div>}
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" disabled={busy}>{busy ? <Loader2 className="spin" size={18} /> : <Check size={18} />} {mode === 'register' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : mode === 'reset' ? 'Update password' : 'Sign in'}</button>
          </div>
        </form>
        <p className="auth-switch">
          {mode === 'register' ? 'Already have an account? ' : mode === 'login' ? 'New to Virtual Indore? ' : 'Remembered it? '}
          <button onClick={() => { setMode(mode === 'register' ? 'login' : mode === 'login' ? 'register' : 'login'); setError(''); }}>
            {mode === 'register' ? 'Sign in' : mode === 'login' ? 'Create one' : 'Sign in'}
          </button>
          {mode === 'login' && <> · <button onClick={() => { setMode('forgot'); setError(''); }}>Forgot password?</button></>}
        </p>
      </div>
    </div>
  );
}

const skinTones = ['#f1c6a5', '#d09a6b', '#b7794c', '#8f5a36', '#6f4429'];
const hairColors = ['#17120f', '#3b2314', '#6b4423', '#9a3412', '#64748b'];
const outfitColors = ['#173f5f', '#312e81', '#6d2e46', '#14532d', '#7c2d12', '#7c3aed', '#0f766e'];
const accentColors = ['#f2a541', '#facc15', '#38bdf8', '#f9a8d4', '#34d399', '#f8fafc'];

function Swatches({ label, colors, value, onChange }: { label: string; colors: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="swatches">
        {colors.map((color) => (
          <button key={color} type="button" className={`swatch ${value === color ? 'active' : ''}`} style={{ background: color }} onClick={() => onChange(color)} aria-label={`${label} ${color}`} />
        ))}
      </div>
    </div>
  );
}

export function ProfileEditor({ user, busy, onClose, onSave, onUserUpdate }: {
  user: CurrentUser;
  busy: boolean;
  onClose?: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onUserUpdate?: (user: CurrentUser) => void;
}) {
  const [form, setForm] = useState({
    name: user.name,
    headline: user.headline,
    role: user.role,
    company: user.company,
    location: user.location,
    skills: user.skills.join(', '),
    education: user.education,
    experience: user.experience,
    interests: user.interests.join(', '),
    intent: user.intent as Intent,
    bio: user.bio,
    linkedinUrl: user.linkedinUrl,
    githubUrl: user.githubUrl,
    portfolioUrl: user.portfolioUrl,
    district: user.district as DistrictId,
  });
  const [avatar, setAvatar] = useState<AvatarConfig>(user.avatar);
  const [error, setError] = useState('');
  const [verifyNotice, setVerifyNotice] = useState('');
  const [companyEmail, setCompanyEmail] = useState('');
  const [companyCode, setCompanyCode] = useState('');
  const previewStyle = useMemo(() => ({
    skin: { background: avatar.skinTone },
    hair: { background: avatar.hairColor },
    body: { background: avatar.outfitColor },
    accent: { background: avatar.accentColor },
  }), [avatar]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function requestEmailVerification() {
    setError(''); setVerifyNotice('');
    try {
      const result = await api<{ devVerificationToken?: string }>('/api/auth/verify-email/request', { method: 'POST', body: '{}' });
      if (result.devVerificationToken) {
        await api('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ token: result.devVerificationToken }) });
        onUserUpdate?.({ ...user, emailVerified: true });
        setVerifyNotice('Email verified.');
      } else setVerifyNotice('Verification email sent. Open the link in your inbox.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send verification email.'); }
  }

  async function requestCompanyCode() {
    setError(''); setVerifyNotice('');
    try {
      const result = await api<{ devCode?: string }>('/api/me/company-verification/request', {
        method: 'POST', body: JSON.stringify({ company: form.company, email: companyEmail }),
      });
      setVerifyNotice(result.devCode ? `Dev code: ${result.devCode}` : 'Code sent to your company email.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send company code.'); }
  }

  async function verifyCompanyCode() {
    setError(''); setVerifyNotice('');
    try {
      const result = await api<{ user: CurrentUser }>('/api/me/company-verification/verify', {
        method: 'POST', body: JSON.stringify({ email: companyEmail, code: companyCode }),
      });
      onUserUpdate?.(result.user);
      setVerifyNotice(`Verified employee badge active for ${result.user.verifiedCompany}.`);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not verify company email.'); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      await onSave({
        ...form,
        skills: form.skills.split(',').map((item) => item.trim()).filter(Boolean),
        interests: form.interests.split(',').map((item) => item.trim()).filter(Boolean),
        avatar,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile.');
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal modal-wide">
        <div className="modal-header">
          <div>
            <h2>{user.onboardingComplete ? 'Edit your profile & avatar' : 'Build your Virtual Indore identity'}</h2>
            <p>Your intent helps the right people approach you for the right reason. You can update everything later.</p>
          </div>
          {onClose && <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>}
        </div>
        {error && <div className="error-box">{error}</div>}
        {verifyNotice && <div className="success-box">{verifyNotice}</div>}
        <form onSubmit={submit}>
          <div className="avatar-editor">
            <div className="avatar-preview">
              <div className="mini-avatar">
                <div className="mini-body" style={previewStyle.body} />
                <div className="mini-accent" style={previewStyle.accent} />
                <div className="mini-head" style={previewStyle.skin} />
                {avatar.hairStyle !== 'bald' && <div className="mini-hair" style={previewStyle.hair} />}
              </div>
            </div>
            <div className="form-grid">
              <Swatches label="Skin tone" colors={skinTones} value={avatar.skinTone} onChange={(skinTone) => setAvatar({ ...avatar, skinTone })} />
              <Swatches label="Hair colour" colors={hairColors} value={avatar.hairColor} onChange={(hairColor) => setAvatar({ ...avatar, hairColor })} />
              <Swatches label="Outfit" colors={outfitColors} value={avatar.outfitColor} onChange={(outfitColor) => setAvatar({ ...avatar, outfitColor })} />
              <Swatches label="Accent" colors={accentColors} value={avatar.accentColor} onChange={(accentColor) => setAvatar({ ...avatar, accentColor })} />
              <div className="field"><label htmlFor="profile-hairstyle">Hairstyle</label><select id="profile-hairstyle" className="select" value={avatar.hairStyle} onChange={(e) => setAvatar({ ...avatar, hairStyle: e.target.value as AvatarConfig['hairStyle'] })}><option value="short">Short</option><option value="curly">Curly</option><option value="long">Long</option><option value="bun">Bun</option><option value="bald">Bald</option></select></div>
              <div className="field"><label htmlFor="profile-accessory">Accessory</label><select id="profile-accessory" className="select" value={avatar.accessory} onChange={(e) => setAvatar({ ...avatar, accessory: e.target.value as AvatarConfig['accessory'] })}><option value="none">None</option><option value="glasses">Glasses</option><option value="cap">Cap</option><option value="bag">Bag</option></select></div>
            </div>
          </div>

          <div className="form-grid" style={{ marginTop: 18 }}>
            <div className="field"><label htmlFor="profile-name">Full name</label><input id="profile-name" className="input" value={form.name} onChange={(e) => update('name', e.target.value)} required /></div>
            <div className="field"><label htmlFor="profile-intent">Current intent</label><select id="profile-intent" className="select" value={form.intent} onChange={(e) => update('intent', e.target.value as Intent)}>{Object.entries(intentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="field full"><label htmlFor="profile-headline">Professional headline</label><input id="profile-headline" className="input" value={form.headline} onChange={(e) => update('headline', e.target.value)} placeholder="Software Engineer · React, Node.js and AI products" /></div>
            <div className="field"><label htmlFor="profile-role">Role</label><input id="profile-role" className="input" value={form.role} onChange={(e) => update('role', e.target.value)} placeholder="Software Engineer" /></div>
            <div className="field"><label htmlFor="profile-company">Company / status</label><input id="profile-company" className="input" value={form.company} onChange={(e) => update('company', e.target.value)} placeholder="Company, startup or Open to opportunities" /></div>
            <div className="field"><label htmlFor="profile-location">Location</label><input id="profile-location" className="input" value={form.location} onChange={(e) => update('location', e.target.value)} /></div>
            <div className="field"><label htmlFor="profile-district">Home district</label><select id="profile-district" className="select" value={form.district} onChange={(e) => update('district', e.target.value as DistrictId)}>{Object.entries(districtLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="field full"><label htmlFor="profile-skills">Skills</label><input id="profile-skills" className="input" value={form.skills} onChange={(e) => update('skills', e.target.value)} placeholder="React, Node.js, TypeScript, PostgreSQL" /><small>Separate skills with commas.</small></div>
            <div className="field"><label htmlFor="profile-education">Education</label><input id="profile-education" className="input" value={form.education} onChange={(e) => update('education', e.target.value)} placeholder="B.Tech, Computer Science" /></div>
            <div className="field"><label htmlFor="profile-experience">Experience</label><input id="profile-experience" className="input" value={form.experience} onChange={(e) => update('experience', e.target.value)} placeholder="0.6 years / Early career" /></div>
            <div className="field full"><label htmlFor="profile-interests">Interests</label><input id="profile-interests" className="input" value={form.interests} onChange={(e) => update('interests', e.target.value)} placeholder="Startups, mentoring, product engineering" /></div>
            <div className="field full"><label htmlFor="profile-bio">About you</label><textarea id="profile-bio" className="textarea" value={form.bio} onChange={(e) => update('bio', e.target.value)} placeholder="What are you building, learning or looking for? What can people talk to you about?" /></div>
            <div className="field"><label htmlFor="profile-linkedin">LinkedIn URL</label><input id="profile-linkedin" className="input" value={form.linkedinUrl} onChange={(e) => update('linkedinUrl', e.target.value)} placeholder="https://linkedin.com/in/..." /></div>
            <div className="field"><label htmlFor="profile-github">GitHub URL</label><input id="profile-github" className="input" value={form.githubUrl} onChange={(e) => update('githubUrl', e.target.value)} placeholder="https://github.com/..." /></div>
            <div className="field full"><label htmlFor="profile-portfolio">Portfolio URL</label><input id="profile-portfolio" className="input" value={form.portfolioUrl} onChange={(e) => update('portfolioUrl', e.target.value)} placeholder="https://..." /></div>
          </div>
          {!user.isGuest && (
            <section className="verification-card">
              <h3><ShieldCheck size={19} /> Trust & verification</h3>
              <p>{user.emailVerified ? 'Your account email is verified.' : 'Verify your account email to strengthen your profile.'}</p>
              {!user.emailVerified && <button type="button" className="btn btn-secondary btn-small" onClick={requestEmailVerification}>Send verification email</button>}
              <p>{user.verifiedCompany ? `Verified employee badge: ${user.verifiedCompany}` : 'Verify a company email to accept referrals for that company.'}</p>
              <div className="form-grid">
                <div className="field"><label htmlFor="company-email">Company email</label><input id="company-email" className="input" type="email" value={companyEmail} onChange={(e) => setCompanyEmail(e.target.value)} placeholder="you@company.com" /></div>
                <div className="field"><label htmlFor="company-code">Six-digit code</label><input id="company-code" className="input" inputMode="numeric" maxLength={6} value={companyCode} onChange={(e) => setCompanyCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" /></div>
              </div>
              <div className="card-actions">
                <button type="button" className="btn btn-secondary btn-small" disabled={!form.company || !companyEmail} onClick={requestCompanyCode}>Send company code</button>
                <button type="button" className="btn btn-primary btn-small" disabled={companyCode.length !== 6} onClick={verifyCompanyCode}>Verify employee badge</button>
              </div>
            </section>
          )}
          <div className="form-actions">
            {onClose && <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>}
            <button className="btn btn-primary" disabled={busy}>{busy ? <Loader2 className="spin" size={18} /> : <Check size={18} />} Save and enter city</button>
          </div>
        </form>
      </div>
    </div>
  );
}
