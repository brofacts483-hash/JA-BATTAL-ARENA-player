import { useState, type FormEvent } from 'react';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import {
  Award,
  BadgeCheck,
  Bell,
  Crosshair,
  Crown,
  Flame,
  HelpCircle,
  KeyRound,
  LifeBuoy,
  LogOut,
  MessageCircle,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  User as UserIcon,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ASSETS,
  formatCurrency,
  hasPlayerProBadge,
  hasPlayerVBadge,
  isProBadge,
  isSafeUrl,
  isVBadge,
  normalizePlayerBadges,
} from '../lib/constants';
import { BadgeEmblem } from './BadgeEmblem';
import { auth, parseFriendlyError } from '../lib/firebase';
import {
  createSupportTicket,
  markNotificationRead,
  removeTeam,
  saveTeam,
  updatePlayerProfile,
} from '../services/firestore';
import type {
  AppSettings,
  NotificationItem,
  SupportTicket,
  Team,
  Teammate,
  UserProfile,
} from '../lib/types';
import { useToast } from './Toast';

interface ProfileViewProps {
  profile: UserProfile | null;
  settings: AppSettings | null;
  teams: Team[];
  tickets: SupportTicket[];
  notifications: NotificationItem[];
  currency: string;
  onRequireAuth: () => void;
  onRefresh: () => void;
}

type ProfileTab = 'account' | 'teams' | 'notifications' | 'support';

function getBadgeVisual(label: string) {
  const key = label.trim().toLowerCase();
  if (isVBadge(label)) {
    return {
      icon: Crown,
      className:
        'badge-chip-shine v-badge-chip border-orange-400/60 bg-gradient-to-r from-orange-500/20 via-amber-500/15 to-red-500/20 text-amber-100',
    };
  }
  if (isProBadge(label)) {
    return {
      icon: Crown,
      className:
        'badge-chip-shine pro-badge-chip border-amber-400/55 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-orange-500/15 text-amber-100',
    };
  }
  if (key === 'champion') return { icon: Trophy, className: 'border-amber-400/40 bg-amber-500/15 text-amber-300' };
  if (key === 'top fragger') return { icon: Crosshair, className: 'border-rose-400/40 bg-rose-500/15 text-rose-300' };
  if (key === 'mvp') return { icon: Crown, className: 'border-yellow-400/40 bg-yellow-500/15 text-yellow-200' };
  if (key === 'survivor') return { icon: Shield, className: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300' };
  if (key === 'verified pro') return { icon: BadgeCheck, className: 'border-sky-400/40 bg-sky-500/15 text-sky-300' };
  if (key === 'kill rush king') return { icon: Flame, className: 'border-orange-400/40 bg-orange-500/15 text-orange-300' };
  if (key === 'rising star') return { icon: Sparkles, className: 'border-violet-400/40 bg-violet-500/15 text-violet-300' };
  if (key === 'squad captain') return { icon: Users, className: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-300' };
  if (key === 'vip') return { icon: Star, className: 'border-fuchsia-400/40 bg-fuchsia-500/15 text-fuchsia-300' };
  if (key === 'fair play') return { icon: ShieldCheck, className: 'border-teal-400/40 bg-teal-500/15 text-teal-300' };
  return { icon: Award, className: 'border-white/20 bg-white/[0.07] text-zinc-200' };
}

function getNotificationItemMeta(n: NotificationItem) {
  const type = (n.type || '').toLowerCase();
  const text = `${n.title} ${n.message}`.toLowerCase();
  const isBadgeNotice =
    type.includes('badge') ||
    text.includes('badge awarded') ||
    text.includes('badges awarded') ||
    ((type === 'system' || type === 'admin' || type === 'general' || !type) && text.includes('badge'));

  if (isBadgeNotice) {
    const mentionsPro = text.includes('pro badge') || text.includes('pro_badge') || text.includes('pro-badge');
    const mentionsV = text.includes('v badge') || text.includes('v_badge') || text.includes('v-badge');
    return {
      tag: 'Badge Awarded',
      emblemUrl: mentionsPro ? ASSETS.proBadge : mentionsV ? ASSETS.vBadge : null,
      emblemAlt: mentionsPro ? 'Pro Badge' : 'V Badge',
      icon: Award,
      badgeClass: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
    };
  }
  if (type.includes('room') || type.includes('credential') || type.includes('password')) {
    return { tag: 'Room', emblemUrl: null, emblemAlt: '', icon: KeyRound, badgeClass: 'border-violet-400/35 bg-violet-500/15 text-violet-300' };
  }
  if (type.includes('wallet') || type.includes('deposit') || type.includes('withdraw') || type.includes('prize') || type.includes('payout')) {
    return { tag: 'Wallet', emblemUrl: null, emblemAlt: '', icon: Wallet, badgeClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300' };
  }
  if (type.includes('tournament') || type.includes('match') || type.includes('result')) {
    return { tag: 'Tournament', emblemUrl: null, emblemAlt: '', icon: Trophy, badgeClass: 'border-amber-400/35 bg-amber-500/15 text-amber-300' };
  }
  return {
    tag: type === 'system' ? 'System' : 'Notice',
    emblemUrl: null,
    emblemAlt: '',
    icon: Bell,
    badgeClass: 'border-white/15 bg-white/[0.06] text-zinc-300',
  };
}

function formatNotifTimestamp(n: NotificationItem): string {
  const ms = n.createdAt?.toMillis?.();
  if (!ms) return 'Just now';
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ProfileView({
  profile,
  settings,
  teams,
  tickets,
  notifications,
  currency,
  onRequireAuth,
  onRefresh,
}: ProfileViewProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<ProfileTab>('account');
  const [saving, setSaving] = useState(false);

  // Edit Profile form
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [phoneNumber, setPhoneNumber] = useState(profile?.phoneNumber ?? '');
  const [freeFireUid, setFreeFireUid] = useState(profile?.freeFireUid ?? '');
  const [freeFireIgn, setFreeFireIgn] = useState(profile?.freeFireIgn ?? '');

  // Team builder form
  const [teamName, setTeamName] = useState('');
  const [teamMode, setTeamMode] = useState<'Duo' | 'Squad'>('Squad');
  const [memberInput, setMemberInput] = useState<Teammate[]>([
    { name: '', freeFireIgn: '', freeFireUid: '' },
    { name: '', freeFireIgn: '', freeFireUid: '' },
    { name: '', freeFireIgn: '', freeFireUid: '' },
  ]);

  // Support ticket form
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('tournament');
  const [message, setMessage] = useState('');

  if (!profile) {
    return (
      <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-10 text-center space-y-4">
        <UserIcon className="w-10 h-10 text-violet-400 mx-auto" />
        <div className="max-w-md mx-auto space-y-1.5">
          <h1 className="font-display text-3xl font-bold text-white">Player Profile</h1>
          <p className="text-sm text-zinc-400">
            Sign in to link your Free Fire UID, manage Squad rosters, read notifications, and contact support.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[44px] px-6 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updatePlayerProfile(profile.uid, {
        fullName: fullName || profile.fullName,
        username: username || profile.username,
        phoneNumber,
        freeFireUid,
        freeFireIgn,
      });
      showToast('Profile updated.', 'success');
      onRefresh();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTeam = async (e: FormEvent) => {
    e.preventDefault();
    if (teamName.trim().length < 2) {
      showToast('Enter a valid team name.', 'error');
      return;
    }
    setSaving(true);
    try {
      const members = memberInput
        .slice(0, teamMode === 'Duo' ? 1 : 3)
        .filter((m) => m.freeFireIgn.trim() || m.freeFireUid.trim())
        .map((m) => ({ name: m.freeFireIgn.trim(), freeFireIgn: m.freeFireIgn.trim(), freeFireUid: m.freeFireUid.trim() }));
      await saveTeam(profile.uid, teamName, teamMode, members);
      setTeamName('');
      setMemberInput([
        { name: '', freeFireIgn: '', freeFireUid: '' },
        { name: '', freeFireIgn: '', freeFireUid: '' },
        { name: '', freeFireIgn: '', freeFireUid: '' },
      ]);
      showToast('Team roster saved.', 'success');
      onRefresh();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTicketSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 10) {
      showToast('Please describe your issue in at least 10 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createSupportTicket({
        userId: profile.uid,
        userName: profile.fullName,
        subject,
        category,
        message,
      });
      setSubject('');
      setMessage('');
      showToast('Support ticket submitted.', 'success');
      onRefresh();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    try {
      await sendPasswordResetEmail(auth, profile.email);
      showToast('Password reset link sent to your email.', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    showToast('Signed out of JA BATTLE.', 'info');
  };

  const playerBadges = normalizePlayerBadges(profile.badges);
  const hasVBadge = hasPlayerVBadge(playerBadges);
  const hasProBadge = hasPlayerProBadge(playerBadges);
  const hasSpecialEmblem = hasVBadge || hasProBadge;
  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6 pb-6">
      {/* Header Summary */}
      <section className="rounded-2xl bg-[#111118] border border-white/[0.08] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-5">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <div className="relative shrink-0">
            <img
              src={profile.photoUrl && isSafeUrl(profile.photoUrl) ? profile.photoUrl : ASSETS.emblem}
              alt={profile.fullName}
              referrerPolicy="no-referrer"
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border ${
                hasSpecialEmblem ? 'border-amber-400/60 shadow-[0_0_16px_rgba(245,158,11,0.25)]' : 'border-amber-400/30'
              }`}
            />
            {hasVBadge && (
              <BadgeEmblem
                variant="v"
                alt="V Badge"
                title="Golden Crowned V Badge"
                wrapperClassName="absolute -bottom-1.5 -right-1.5 pointer-events-none"
                className="w-6 h-6 sm:w-7 sm:h-7"
              />
            )}
            {hasProBadge && (
              <BadgeEmblem
                variant="pro"
                alt="Pro Badge"
                title="Golden Crowned PRO Badge"
                wrapperClassName={`absolute ${
                  hasVBadge ? '-top-1.5 -right-1.5' : '-bottom-1.5 -right-1.5'
                } pointer-events-none`}
                className="w-6 h-6 sm:w-7 sm:h-7"
              />
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white truncate">{profile.fullName}</h1>
              {hasVBadge && (
                <BadgeEmblem variant="v" alt="V Badge" title="V Badge" className="w-6 h-6" />
              )}
              {hasProBadge && (
                <BadgeEmblem variant="pro" alt="Pro Badge" title="Pro Badge" className="w-6 h-6" />
              )}
            </div>
            <p className="text-xs text-zinc-400 truncate">
              @{profile.username} · {profile.email}
            </p>
            <p className="text-xs text-amber-400 font-mono-num flex flex-wrap items-center gap-1.5">
              <span>FF UID: {profile.freeFireUid || 'Not linked'}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                IGN: {profile.freeFireIgn || 'Not set'}
                {hasVBadge && (
                  <BadgeEmblem variant="v" alt="V Badge" title="V Badge" className="w-4 h-4" compact />
                )}
                {hasProBadge && (
                  <BadgeEmblem variant="pro" alt="Pro Badge" title="Pro Badge" className="w-4 h-4" compact />
                )}
              </span>
            </p>
            {playerBadges.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                {playerBadges.map((badge, idx) => {
                  const visual = getBadgeVisual(badge);
                  const BadgeIcon = visual.icon;
                  const variant = isVBadge(badge)
                    ? 'v'
                    : isProBadge(badge)
                      ? 'pro'
                      : null;
                  return (
                    <span
                      key={`${badge}-${idx}`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold tracking-tight ${visual.className}`}
                    >
                      {variant ? (
                        <BadgeEmblem variant={variant} alt="" className="w-3.5 h-3.5" compact />
                      ) : (
                        <BadgeIcon className="w-3 h-3 shrink-0" />
                      )}
                      <span className="relative z-10">{badge}</span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[42px] px-4 rounded-xl bg-white/[0.06] hover:bg-rose-500/15 text-zinc-200 hover:text-rose-300 text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </section>

      {/* Player Stats Strip */}
      <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-3 sm:p-4 min-w-0">
          <p className="text-[11px] sm:text-xs text-zinc-400">Matches</p>
          <p className="font-mono-num text-lg sm:text-2xl font-bold text-white mt-0.5 sm:mt-1">{profile.totalMatches}</p>
        </div>
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-3 sm:p-4 min-w-0">
          <p className="text-[11px] sm:text-xs text-zinc-400">Wins</p>
          <p className="font-mono-num text-lg sm:text-2xl font-bold text-violet-300 mt-0.5 sm:mt-1">{profile.totalWins}</p>
        </div>
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-3 sm:p-4 min-w-0">
          <p className="text-[11px] sm:text-xs text-zinc-400 truncate">Earnings</p>
          <p className="font-mono-num text-base sm:text-2xl font-bold text-amber-400 mt-0.5 sm:mt-1 truncate">
            {formatCurrency(profile.totalEarnings, currency)}
          </p>
        </div>
      </section>

      {/* Sub Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#111118] border border-white/[0.08] overflow-x-auto no-scrollbar">
        {[
          { id: 'account', label: 'Edit Profile', icon: UserIcon },
          { id: 'teams', label: 'My Teams', icon: Users },
          { id: 'notifications', label: 'Notifications', icon: Bell, count: unreadNotificationsCount },
          { id: 'support', label: 'Support & Rules', icon: LifeBuoy },
        ].map((item) => {
          const Icon = item.icon;
          const badgeCount = 'count' in item ? (item.count ?? 0) : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as ProfileTab)}
              className={`min-h-[42px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === item.id ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
              {badgeCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[10px] font-bold font-mono-num leading-none">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Account Settings */}
      {tab === 'account' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-8 rounded-2xl bg-[#111118] border border-white/[0.08] p-6 space-y-4"
          >
            <h2 className="font-display text-2xl font-bold text-white">Gaming Profile</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-300">Full Name</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-300">Username</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-300">Free Fire UID</label>
                <input
                  type="text"
                  maxLength={20}
                  value={freeFireUid}
                  onChange={(e) => setFreeFireUid(e.target.value)}
                  placeholder="e.g. 1234567890"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white font-mono-num"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-300">Free Fire In-Game Name</label>
                <input
                  type="text"
                  maxLength={40}
                  value={freeFireIgn}
                  onChange={(e) => setFreeFireIgn(e.target.value)}
                  placeholder="Exact IGN"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs text-zinc-300">Phone Number</label>
                <input
                  type="tel"
                  maxLength={24}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+92 3XX XXXXXXX"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white font-mono-num"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[46px] px-6 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>

          <div className="lg:col-span-4 space-y-4 h-fit">
            <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-white font-semibold text-sm">
                  <Award className="w-4 h-4 text-amber-400" />
                  Badges &amp; Achievements
                </div>
                {playerBadges.length > 0 && (
                  <span className="text-xs font-mono-num text-amber-300">{playerBadges.length}</span>
                )}
              </div>
              {playerBadges.length === 0 ? (
                <p className="text-xs text-zinc-500 leading-relaxed">
                  No badges yet. Admin-awarded badges including the V Badge and Pro Badge appear here in real time.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {playerBadges.map((badge, idx) => {
                    const visual = getBadgeVisual(badge);
                    const BadgeIcon = visual.icon;
                    const variant = isVBadge(badge)
                      ? 'v'
                      : isProBadge(badge)
                        ? 'pro'
                        : null;
                    return (
                      <span
                        key={`card-${badge}-${idx}`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${visual.className}`}
                      >
                        {variant ? (
                          <BadgeEmblem variant={variant} alt={badge} className="w-5 h-5" />
                        ) : (
                          <BadgeIcon className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="relative z-10">{badge}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-6 space-y-4">
              <div className="flex items-center gap-2 text-white font-semibold text-sm">
                <Shield className="w-4 h-4 text-amber-400" />
                Account Security
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Account status:{' '}
                <strong
                  className={`capitalize ${
                    profile.accountStatus === 'banned'
                      ? 'text-rose-400'
                      : profile.accountStatus === 'suspended'
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                  }`}
                >
                  {profile.accountStatus}
                </strong>
                . Wallet balance and role privileges are strictly read-only from the player app.
              </p>
              <button
                type="button"
                onClick={handlePasswordReset}
                className="w-full min-h-[44px] rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-white text-xs font-semibold cursor-pointer"
              >
                Send Password Reset Email
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Teams */}
      {tab === 'teams' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-3">
            <h2 className="font-display text-2xl font-bold text-white">Saved Rosters</h2>
            {teams.length === 0 ? (
              <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-8 text-sm text-zinc-400 text-center">
                No teams saved yet. Create a Duo or Squad roster to speed up tournament registration.
              </div>
            ) : (
              teams.map((t) => (
                <div key={t.id} className="rounded-2xl bg-[#111118] border border-white/[0.08] p-4 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-white">{t.name}</h3>
                    <p className="text-xs text-violet-300">{t.mode} Roster</p>
                    <div className="text-xs text-zinc-400 space-y-0.5 pt-1">
                      {t.members.map((m, i) => (
                        <p key={i}>
                          {m.freeFireIgn || m.name} {m.freeFireUid ? `(${m.freeFireUid})` : ''}
                        </p>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeTeam(t.id);
                      showToast('Team removed.', 'info');
                      onRefresh();
                    }}
                    aria-label="Delete team"
                    className="w-10 h-10 rounded-lg bg-white/[0.06] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSaveTeam} className="lg:col-span-6 rounded-2xl bg-[#111118] border border-white/[0.08] p-6 space-y-4 h-fit">
            <h2 className="font-display text-2xl font-bold text-white">Create Team</h2>
            <div className="grid grid-cols-3 gap-3">
              <input
                type="text"
                required
                maxLength={60}
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Team Name"
                className="col-span-2 h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white"
              />
              <select
                value={teamMode}
                onChange={(e) => setTeamMode(e.target.value as 'Duo' | 'Squad')}
                className="h-11 px-3 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white"
              >
                <option value="Duo">Duo</option>
                <option value="Squad">Squad</option>
              </select>
            </div>
            {Array.from({ length: teamMode === 'Duo' ? 1 : 3 }).map((_, idx) => (
              <div key={idx} className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={memberInput[idx].freeFireIgn}
                  onChange={(e) => {
                    const next = [...memberInput];
                    next[idx] = { ...next[idx], freeFireIgn: e.target.value, name: e.target.value };
                    setMemberInput(next);
                  }}
                  placeholder={`Player ${idx + 2} IGN`}
                  className="h-10 px-3 rounded-lg bg-[#0C0C12] border border-white/10 text-xs text-white"
                />
                <input
                  type="text"
                  maxLength={20}
                  value={memberInput[idx].freeFireUid}
                  onChange={(e) => {
                    const next = [...memberInput];
                    next[idx] = { ...next[idx], freeFireUid: e.target.value };
                    setMemberInput(next);
                  }}
                  placeholder={`Player ${idx + 2} FF UID`}
                  className="h-10 px-3 rounded-lg bg-[#0C0C12] border border-white/10 text-xs text-white font-mono-num"
                />
              </div>
            ))}
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[46px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold cursor-pointer"
            >
              Save Roster
            </button>
          </form>
        </div>
      )}

      {/* Notifications */}
      {tab === 'notifications' && (
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold text-white">Notifications</h2>
            {unreadNotificationsCount > 0 && (
              <span className="text-xs font-semibold text-amber-400 font-mono-num">
                {unreadNotificationsCount} unread
              </span>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-zinc-500 py-8 text-center">You have no notifications yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {notifications.map((n) => {
                const meta = getNotificationItemMeta(n);
                const NotifIcon = meta.icon;
                return (
                  <div
                    key={n.id}
                    onClick={() => {
                      if (n.userId === profile.uid && !n.isRead) {
                        void markNotificationRead(n.id);
                      }
                    }}
                    className="py-3.5 flex items-start justify-between gap-4 cursor-pointer hover:bg-white/[0.02] rounded-xl px-2 -mx-2 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.badgeClass}`}
                      >
                        {meta.emblemUrl ? (
                          <BadgeEmblem
                            variant={meta.emblemAlt === 'Pro Badge' ? 'pro' : 'v'}
                            alt={meta.emblemAlt}
                            className="w-5 h-5"
                          />
                        ) : (
                          <NotifIcon className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wider ${meta.badgeClass}`}>
                            {meta.tag}
                          </span>
                          <span className="text-[11px] text-zinc-500">{formatNotifTimestamp(n)}</span>
                        </div>
                        <p className={`text-sm font-semibold ${n.isRead ? 'text-zinc-300' : 'text-white'}`}>
                          {n.title}
                        </p>
                        <p className="text-xs text-zinc-400 leading-relaxed whitespace-pre-line break-words">
                          {n.message}
                        </p>
                      </div>
                    </div>
                    {!n.isRead && <span className="text-[11px] font-semibold text-amber-400 shrink-0">New</span>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Support & Rules */}
      {tab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-5">
            {settings?.whatsappSupportUrl && isSafeUrl(settings.whatsappSupportUrl) && (
              <a
                href={settings.whatsappSupportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 hover:bg-emerald-500/15 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <MessageCircle className="w-5 h-5 text-emerald-400" />
                  <div>
                    <p className="text-sm font-semibold text-white">WhatsApp Support</p>
                    <p className="text-xs text-zinc-400">Chat directly with tournament moderators</p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-300">Open</span>
              </a>
            )}

            <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-5 space-y-3">
              <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-amber-400" />
                FAQ &amp; Rules
              </h2>
              {settings?.rulesText && (
                <p className="text-xs text-zinc-400 whitespace-pre-line leading-relaxed pb-3 border-b border-white/[0.06]">
                  {settings.rulesText}
                </p>
              )}
              {(settings?.faqItems ?? []).length === 0 ? (
                <p className="text-xs text-zinc-500">Rules and FAQs are configured in the Admin Panel under App Settings.</p>
              ) : (
                <div className="space-y-3">
                  {settings?.faqItems?.map((faq, idx) => (
                    <div key={idx} className="space-y-1">
                      <p className="text-sm font-semibold text-white">{faq.question}</p>
                      <p className="text-xs text-zinc-400 leading-relaxed">{faq.answer}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <form onSubmit={handleTicketSubmit} className="rounded-2xl bg-[#111118] border border-white/[0.08] p-6 space-y-4">
              <h2 className="font-display text-2xl font-bold text-white">Open Support Ticket</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject"
                  className="sm:col-span-2 h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                  className="h-11 px-3 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white"
                >
                  <option value="tournament">Tournament</option>
                  <option value="wallet">Wallet</option>
                  <option value="room">Room ID</option>
                  <option value="account">Account</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <textarea
                required
                minLength={10}
                maxLength={1500}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your issue with match title or TRX ID..."
                className="w-full p-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white resize-none"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[46px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                Submit Ticket
              </button>
            </form>

            {tickets.length > 0 && (
              <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">Your Tickets</h3>
                <div className="divide-y divide-white/[0.06]">
                  {tickets.map((t) => (
                    <div key={t.id} className="py-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">{t.subject}</span>
                        <span className="capitalize text-amber-400">{t.status.replace('_', ' ')}</span>
                      </div>
                      <p className="text-zinc-400">{t.message}</p>
                      {t.adminReply && (
                        <p className="text-emerald-300 pt-1">Admin reply: {t.adminReply}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
