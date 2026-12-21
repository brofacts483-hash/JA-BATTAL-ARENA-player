import { useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  Copy,
  LogOut,
  Mail,
  MessageCircle,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { ASSETS, isSafeUrl, VALIDATION_LIMITS } from '../lib/constants';
import { parseFriendlyError } from '../lib/firebase';
import { createSupportTicket } from '../services/firestore';
import type { AppSettings, UserProfile } from '../lib/types';
import { useToast } from './Toast';

interface BannedAccountViewProps {
  profile: UserProfile;
  settings: AppSettings | null;
  onSignOut: () => Promise<void>;
}

export function BannedAccountView({
  profile,
  settings,
  onSignOut,
}: BannedAccountViewProps) {
  const { showToast } = useToast();
  const isBanned = profile.accountStatus === 'banned';

  const [showAppealForm, setShowAppealForm] = useState(false);
  const [appealMessage, setAppealMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [appealSentId, setAppealSentId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const bannedDate =
    profile.bannedAt && typeof profile.bannedAt.toDate === 'function'
      ? profile.bannedAt.toDate().toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : null;

  const whatsappUrl =
    settings?.whatsappSupportUrl && isSafeUrl(settings.whatsappSupportUrl)
      ? settings.whatsappSupportUrl
      : null;

  const supportEmail = settings?.supportEmail?.trim() || null;

  const copyAccountId = async () => {
    try {
      await navigator.clipboard.writeText(profile.freeFireUid || profile.uid);
      setCopiedId(true);
      showToast(profile.freeFireUid ? 'Free Fire UID copied.' : 'Account ID copied.', 'success');
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      showToast('Copy failed. Please copy the ID manually.', 'error');
    }
  };

  const handleSubmitAppeal = async (e: FormEvent) => {
    e.preventDefault();
    const message = appealMessage.trim();
    if (message.length < VALIDATION_LIMITS.ticketMessageMin) {
      showToast(
        `Please write at least ${VALIDATION_LIMITS.ticketMessageMin} characters explaining your appeal.`,
        'error',
      );
      return;
    }
    setSubmitting(true);
    try {
      const ticketId = await createSupportTicket({
        userId: profile.uid,
        userName: profile.fullName || profile.username,
        subject: isBanned ? 'Account Ban Appeal' : 'Account Suspension Appeal',
        category: 'account',
        message,
      });
      setAppealSentId(ticketId);
      setAppealMessage('');
      setShowAppealForm(false);
      showToast('Appeal submitted to the admin team.', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOutClick = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#09090D] text-[#F4F4F6] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg space-y-6">
        {/* Brand Header */}
        <div className="flex items-center justify-center gap-2.5">
          <img
            src={ASSETS.emblem}
            alt="JA BATTLE"
            referrerPolicy="no-referrer"
            className="w-12 h-8 rounded-lg object-cover border border-amber-400/30"
          />
          <span className="font-display text-xl font-bold tracking-wide text-white">
            JA BATTLE
          </span>
        </div>

        {/* Restriction Card */}
        <div
          className={`rounded-2xl bg-[#111118] border p-6 sm:p-8 space-y-6 ${
            isBanned ? 'border-rose-500/30' : 'border-amber-500/30'
          }`}
        >
          {/* Icon & Headline */}
          <div className="text-center space-y-3">
            <div
              className={`w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center ${
                isBanned
                  ? 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                  : 'bg-amber-500/10 border-amber-500/25 text-amber-400'
              }`}
            >
              {isBanned ? <Ban className="w-7 h-7" /> : <ShieldAlert className="w-7 h-7" />}
            </div>

            <div className="space-y-1.5">
              <p
                className={`text-xs font-semibold uppercase tracking-widest ${
                  isBanned ? 'text-rose-400' : 'text-amber-400'
                }`}
              >
                {isBanned ? 'Access Restricted' : 'Temporarily Restricted'}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                {isBanned ? 'Account Banned' : 'Account Suspended'}
              </h1>
              <p className="text-sm text-zinc-400 leading-relaxed max-w-sm mx-auto">
                {isBanned
                  ? 'Your JA BATTLE account has been banned by an administrator. Tournament entry, match rooms, and wallet actions are disabled.'
                  : 'Your JA BATTLE account is temporarily suspended by an administrator. Tournament entry, match rooms, and wallet actions are paused.'}
              </p>
            </div>
          </div>

          {/* Admin Reason Block */}
          <div className="rounded-xl bg-[#0C0C12] border border-white/[0.08] p-4 space-y-1.5">
            <p className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
              {isBanned ? 'Reason for Ban' : 'Reason for Suspension'}
            </p>
            <p className="text-sm text-zinc-200 leading-relaxed">
              {profile.banReason?.trim() ||
                'Violation of JA BATTLE tournament rules or fair-play policy. Contact support if you believe this was a mistake.'}
            </p>
            {bannedDate && (
              <p className="text-xs text-zinc-500 pt-1">
                Updated on <span className="font-mono-num text-zinc-400">{bannedDate}</span>
              </p>
            )}
          </div>

          {/* Account Reference */}
          <div className="grid grid-cols-2 gap-3 text-xs border-t border-white/[0.08] pt-5">
            <div className="space-y-0.5 min-w-0">
              <p className="text-zinc-500">Player</p>
              <p className="font-semibold text-zinc-100 truncate">
                {profile.freeFireIgn || profile.username}
              </p>
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-zinc-500">Status</p>
              <p
                className={`font-semibold capitalize ${
                  isBanned ? 'text-rose-400' : 'text-amber-400'
                }`}
              >
                {profile.accountStatus}
              </p>
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-zinc-500">Email</p>
              <p className="text-zinc-300 truncate">{profile.email}</p>
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-zinc-500">{profile.freeFireUid ? 'Free Fire UID' : 'Account ID'}</p>
              <div className="flex items-center gap-1.5">
                <span className="font-mono-num text-zinc-200 truncate">
                  {profile.freeFireUid || profile.uid.slice(0, 12)}
                </span>
                <button
                  type="button"
                  onClick={copyAccountId}
                  aria-label="Copy account ID"
                  className="shrink-0 p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  {copiedId ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Appeal Confirmation */}
          {appealSentId && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 text-xs text-emerald-200 leading-relaxed">
              Your appeal has been logged for review. Reference ID:{' '}
              <span className="font-mono-num font-semibold text-white">{appealSentId}</span>.
            </div>
          )}

          {/* Inline Appeal Form */}
          {showAppealForm && (
            <form onSubmit={handleSubmitAppeal} className="space-y-3 border-t border-white/[0.08] pt-4">
              <label htmlFor="ban-appeal-message" className="block text-xs font-medium text-zinc-300">
                Explain why your account should be reviewed
              </label>
              <textarea
                id="ban-appeal-message"
                required
                rows={4}
                maxLength={VALIDATION_LIMITS.ticketMessageMax}
                value={appealMessage}
                onChange={(e) => setAppealMessage(e.target.value)}
                placeholder="Include your match ID, Free Fire UID, or any proof that helps the admin team review your case..."
                className="w-full p-3 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500 resize-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 min-h-[44px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Submitting...' : 'Submit Appeal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAppealForm(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-zinc-300 text-sm font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Primary Actions */}
          <div className="space-y-2.5 pt-1">
            {!showAppealForm && !appealSentId && (
              <button
                type="button"
                onClick={() => setShowAppealForm(true)}
                className="w-full min-h-[46px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Submit Review Appeal
              </button>
            )}

            {(whatsappUrl || supportEmail) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-400" />
                    WhatsApp Support
                  </a>
                )}
                {supportEmail && (
                  <a
                    href={`mailto:${supportEmail}?subject=${encodeURIComponent(
                      `JA BATTLE ${isBanned ? 'Ban' : 'Suspension'} Appeal - ${profile.username}`,
                    )}`}
                    className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Mail className="w-4 h-4 text-amber-400" />
                    Email Support
                  </a>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOutClick}
              className="w-full min-h-[44px] rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-zinc-300 hover:text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-zinc-500">
          This screen clears automatically as soon as an administrator restores your account.
        </p>
      </div>
    </div>
  );
}
