import { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BellRing,
  KeyRound,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import { ASSETS } from '../lib/constants';
import { BadgeEmblem } from './BadgeEmblem';
import type { NotificationItem } from '../lib/types';

interface NotificationPopupModalProps {
  notification: NotificationItem;
  queueIndex: number;
  queueTotal: number;
  hasMatchingTournament: boolean;
  onDismiss: () => void;
  onDismissAll: () => void;
  onAction: (action: 'tournament' | 'wallet' | 'matches' | 'profile') => void;
}

function getNotificationVisual(notification: NotificationItem) {
  const type = (notification.type || '').toLowerCase();
  const text = `${notification.title} ${notification.message}`.toLowerCase();
  const isBadgeNotice =
    type.includes('badge') ||
    text.includes('badge awarded') ||
    text.includes('badges awarded') ||
    ((type === 'system' || type === 'admin' || type === 'general' || !type) && text.includes('badge'));

  if (isBadgeNotice) {
    const mentionsPro = text.includes('pro badge') || text.includes('pro_badge') || text.includes('pro-badge');
    const mentionsV = text.includes('v badge') || text.includes('v_badge') || text.includes('v-badge');
    return {
      label: 'Badge Awarded',
      icon: Award,
      emblemUrl: mentionsPro ? ASSETS.proBadge : mentionsV ? ASSETS.vBadge : null,
      emblemAlt: mentionsPro ? 'Pro Badge' : 'V Badge',
      ringClass: 'border-amber-400/45 bg-amber-500/15 text-amber-300',
      barClass: 'from-amber-400 via-yellow-300 to-orange-500',
      eyebrowClass: 'text-amber-300',
      ctaClass: 'bg-amber-500 hover:bg-amber-400 text-zinc-950',
    };
  }

  if (type.includes('room') || type.includes('credential') || type.includes('password')) {
    return {
      label: 'Room Credentials',
      icon: KeyRound,
      emblemUrl: null,
      emblemAlt: '',
      ringClass: 'border-violet-400/40 bg-violet-500/15 text-violet-300',
      barClass: 'from-violet-500 via-fuchsia-500 to-amber-400',
      eyebrowClass: 'text-violet-300',
      ctaClass: 'bg-violet-600 hover:bg-violet-500 text-white',
    };
  }

  if (
    type.includes('wallet') ||
    type.includes('deposit') ||
    type.includes('withdraw') ||
    type.includes('prize') ||
    type.includes('win') ||
    type.includes('payout') ||
    type.includes('refund')
  ) {
    return {
      label: 'Wallet Update',
      icon: Wallet,
      emblemUrl: null,
      emblemAlt: '',
      ringClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
      barClass: 'from-emerald-400 via-teal-400 to-amber-400',
      eyebrowClass: 'text-emerald-300',
      ctaClass: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    };
  }

  if (
    type.includes('warn') ||
    type.includes('alert') ||
    type.includes('urgent') ||
    type.includes('reject') ||
    type.includes('ban') ||
    type.includes('suspend')
  ) {
    return {
      label: 'Important Notice',
      icon: AlertTriangle,
      emblemUrl: null,
      emblemAlt: '',
      ringClass: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
      barClass: 'from-rose-500 via-orange-500 to-amber-400',
      eyebrowClass: 'text-rose-300',
      ctaClass: 'bg-rose-600 hover:bg-rose-500 text-white',
    };
  }

  if (type.includes('tournament') || type.includes('match') || type.includes('result')) {
    return {
      label: 'Tournament Alert',
      icon: Trophy,
      emblemUrl: null,
      emblemAlt: '',
      ringClass: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
      barClass: 'from-amber-400 via-orange-400 to-violet-500',
      eyebrowClass: 'text-amber-300',
      ctaClass: 'bg-amber-500 hover:bg-amber-400 text-zinc-950',
    };
  }

  return {
    label: type === 'system' ? 'System Notice' : 'Admin Notification',
    icon: BellRing,
    emblemUrl: null,
    emblemAlt: '',
    ringClass: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
    barClass: 'from-violet-500 via-amber-400 to-rose-500',
    eyebrowClass: 'text-amber-300',
    ctaClass: 'bg-violet-600 hover:bg-violet-500 text-white',
  };
}

function formatNotificationTime(notification: NotificationItem): string {
  const millis = notification.createdAt?.toMillis?.();
  if (!millis) return 'Just now';
  const diffSec = Math.floor((Date.now() - millis) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(millis).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function NotificationPopupModal({
  notification,
  queueIndex,
  queueTotal,
  hasMatchingTournament,
  onDismiss,
  onDismissAll,
  onAction,
}: NotificationPopupModalProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onDismiss]);

  const visual = getNotificationVisual(notification);
  const Icon = visual.icon;
  const typeLower = (notification.type || '').toLowerCase();
  const fullTextLower = `${notification.title} ${notification.message}`.toLowerCase();

  let action: { id: 'tournament' | 'wallet' | 'matches' | 'profile'; label: string } | null = null;
  if (notification.tournamentId && hasMatchingTournament) {
    action = { id: 'tournament', label: 'View Tournament' };
  } else if (
    typeLower.includes('badge') ||
    fullTextLower.includes('badge awarded') ||
    fullTextLower.includes('badges awarded') ||
    ((typeLower === 'system' || typeLower === 'admin' || typeLower === 'general' || !typeLower) &&
      fullTextLower.includes('badge'))
  ) {
    action = { id: 'profile', label: 'View Profile' };
  } else if (
    typeLower.includes('wallet') ||
    typeLower.includes('deposit') ||
    typeLower.includes('withdraw') ||
    typeLower.includes('prize') ||
    typeLower.includes('win') ||
    typeLower.includes('payout') ||
    typeLower.includes('refund')
  ) {
    action = { id: 'wallet', label: 'Open Wallet' };
  } else if (typeLower.includes('room') || typeLower.includes('match')) {
    action = { id: 'matches', label: 'My Matches' };
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-notif-popup-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm animate-[fadeIn_160ms_ease-out]"
      onClick={onDismiss}
    >
      <div
        className="relative w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#111118] border border-white/[0.14] shadow-2xl shadow-black/60 overflow-hidden animate-[scaleIn_180ms_cubic-bezier(0.16,1,0.3,1)] pb-[max(0.25rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Stripe */}
        <div className={`h-1 w-full bg-gradient-to-r ${visual.barClass}`} />

        {/* Close Button */}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close notification"
          className="absolute top-3.5 right-3.5 w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Header */}
          <div className="flex items-start gap-3.5 pr-8">
            <div
              className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${visual.ringClass}`}
            >
              {visual.emblemUrl ? (
                <BadgeEmblem
                  variant={visual.emblemAlt === 'Pro Badge' ? 'pro' : 'v'}
                  alt={visual.emblemAlt}
                  className="w-8 h-8"
                />
              ) : (
                <Icon className="w-6 h-6" />
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider">
                <span className={visual.eyebrowClass}>{visual.label}</span>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-400 font-medium normal-case tracking-normal">
                  {formatNotificationTime(notification)}
                </span>
              </div>
              <h2
                id="admin-notif-popup-title"
                className="font-display text-2xl font-bold text-white leading-tight break-words"
              >
                {notification.title}
              </h2>
            </div>
          </div>

          {/* Message Body */}
          <div className="rounded-xl bg-[#0C0C12] border border-white/[0.08] p-4 max-h-56 overflow-y-auto">
            <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-line break-words">
              {notification.message}
            </p>
          </div>

          {/* Footer Meta + Actions */}
          <div className="flex flex-col gap-3 pt-1">
            {queueTotal > 1 && (
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>
                  Notification {queueIndex} of {queueTotal}
                </span>
                <button
                  type="button"
                  onClick={onDismissAll}
                  className="text-amber-400 hover:text-amber-300 font-semibold cursor-pointer"
                >
                  Dismiss all ({queueTotal})
                </button>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              {action ? (
                <>
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Got It
                  </button>
                  <button
                    type="button"
                    onClick={() => onAction(action.id)}
                    className={`flex-1 min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${visual.ctaClass}`}
                  >
                    {action.label}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onDismiss}
                  className={`w-full min-h-[44px] px-5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${visual.ctaClass}`}
                >
                  Got It
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
