import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  ShieldAlert,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  getNormalizedPositionRewards,
  getOrdinal,
  getTournamentCover,
  getTournamentFormatLabel,
  getTournamentMapLabel,
  getTournamentModeLabel,
  isLoneWolfTournament,
  sanitizeFreeFireUid,
  STATUS_LABELS,
  STATUS_TEXT_COLORS,
  validateFreeFireUid,
} from '../lib/constants';
import { parseFriendlyError } from '../lib/firebase';
import {
  cancelFreeRegistration,
  joinTournament,
  subscribeRoomCredentials,
} from '../services/firestore';
import type {
  Registration,
  RoomCredentials,
  Team,
  Teammate,
  Tournament,
  TournamentType,
  UserProfile,
} from '../lib/types';
import { useToast } from './Toast';

interface TournamentDetailModalProps {
  tournament: Tournament;
  profile: UserProfile | null;
  walletBalance: number;
  registration?: Registration;
  savedTeams: Team[];
  currency: string;
  onClose: () => void;
  onRequireAuth: () => void;
  onGoToWallet: () => void;
  onJoinedPaid: () => void;
}

const TOURNAMENT_TYPE_LABELS: Record<TournamentType, string> = {
  standard: 'Standard',
  survivor: 'Survivor',
  kill_rush: 'Kill Rush',
};

export function TournamentDetailModal({
  tournament,
  profile,
  walletBalance,
  registration,
  savedTeams,
  currency,
  onClose,
  onRequireAuth,
  onGoToWallet,
  onJoinedPaid,
}: TournamentDetailModalProps) {
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [roomCreds, setRoomCreds] = useState<RoomCredentials | null>(null);
  const [roomLockReason, setRoomLockReason] = useState<'locked' | 'not_ready' | null>(null);
  const [copiedField, setCopiedField] = useState<'id' | 'pass' | null>(null);

  const isLoneWolf = isLoneWolfTournament(tournament);
  const modeLabel = getTournamentModeLabel(tournament);
  const mapLabel = getTournamentMapLabel(tournament);
  const formatLabel = getTournamentFormatLabel(tournament);
  const filledSlots = Math.max(0, tournament.totalSlots - tournament.availableSlots);
  const slotProgressPct =
    tournament.totalSlots > 0 ? Math.min(100, (filledSlots / tournament.totalSlots) * 100) : 0;

  // Single-player Free Fire IGN & UID (required for 1v1 / Lone Wolf)
  const [playerIgn, setPlayerIgn] = useState(profile?.freeFireIgn || '');
  const [playerFfUid, setPlayerFfUid] = useState(profile?.freeFireUid || '');

  useEffect(() => {
    if (profile?.freeFireIgn) {
      setPlayerIgn((prev) => prev || profile.freeFireIgn || '');
    }
    if (profile?.freeFireUid) {
      setPlayerFfUid((prev) => prev || profile.freeFireUid || '');
    }
  }, [profile?.freeFireIgn, profile?.freeFireUid]);

  // Team fields strictly for Duo / Squad (1v1 / Lone Wolf is single-player)
  const requiredTeammates = isLoneWolf
    ? 0
    : tournament.mode === 'Squad'
      ? 3
      : tournament.mode === 'Duo'
        ? 1
        : 0;
  const [teamName, setTeamName] = useState('');
  const [teammates, setTeammates] = useState<Teammate[]>(() =>
    Array.from({ length: requiredTeammates }, () => ({ name: '', freeFireIgn: '', freeFireUid: '' })),
  );

  // Survivor / Position rewards (read-only)
  const positionRewards = getNormalizedPositionRewards(tournament.positionRewards);

  const isConfirmed = registration?.status === 'confirmed';

  useEffect(() => {
    if (!isConfirmed || !profile) {
      setRoomCreds(null);
      setRoomLockReason(null);
      return;
    }
    const unsub = subscribeRoomCredentials(tournament.id, (creds, reason) => {
      setRoomCreds(creds);
      setRoomLockReason(reason);
    });
    return unsub;
  }, [isConfirmed, profile, tournament.id]);

  const copyText = async (value: string, field: 'id' | 'pass') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      showToast(field === 'id' ? 'Room ID copied.' : 'Room Password copied.', 'success');
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      showToast('Copy failed. Please select and copy manually.', 'error');
    }
  };

  const applySavedTeam = (team: Team) => {
    setTeamName(team.name);
    const next = Array.from({ length: requiredTeammates }, (_, idx) => {
      const m = team.members[idx];
      return m ? { ...m } : { name: '', freeFireIgn: '', freeFireUid: '' };
    });
    setTeammates(next);
  };

  const hasInsufficientBalance = Boolean(
    profile && tournament.entryFee > 0 && walletBalance < tournament.entryFee,
  );

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onRequireAuth();
      return;
    }
    if (hasInsufficientBalance) {
      showToast(
        `Insufficient wallet balance. Deposit at least ${formatCurrency(tournament.entryFee - walletBalance, currency)} more to join.`,
        'error',
      );
      return;
    }
    if (isLoneWolf || requiredTeammates === 0) {
      if (isLoneWolf && playerIgn.trim().length < 2) {
        showToast('Please enter your Free Fire IGN to join this 1v1 match.', 'error');
        return;
      }
      if (isLoneWolf || playerFfUid.trim()) {
        const uidErr = validateFreeFireUid(playerFfUid);
        if (uidErr) {
          showToast(uidErr, 'error');
          return;
        }
      }
    }
    if (requiredTeammates > 0 && teamName.trim().length < 2) {
      showToast('Please enter your team name.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const resolvedFfUid = (playerFfUid.trim() || profile.freeFireUid?.trim() || '').slice(0, 20);
      await joinTournament(
        tournament,
        profile,
        requiredTeammates > 0
          ? {
              teamName: teamName.trim(),
              teammates: teammates.filter((m) => m.freeFireIgn.trim() || m.freeFireUid.trim()),
              playerFfUid: resolvedFfUid || undefined,
            }
          : {
              playerIgn: playerIgn.trim() || undefined,
              playerFfUid: resolvedFfUid || undefined,
            },
      );
      if (tournament.entryFee > 0) {
        onJoinedPaid();
      }
      showToast('Registration confirmed! You are locked into the lobby.', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!registration) return;
    setSubmitting(true);
    try {
      await cancelFreeRegistration(registration);
      showToast('Registration cancelled and slot released.', 'info');
      onClose();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tournament-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92dvh] bg-[#111118] border border-white/10 rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center bg-[#111118]">
          <div className="w-10 h-1 rounded-full bg-zinc-700" />
        </div>

        {/* Cover Header */}
        <div className="relative h-44 sm:h-52 shrink-0 overflow-hidden bg-[#171722]">
          <img
            src={getTournamentCover(tournament.imageUrl, mapLabel, tournament.id)}
            alt={`${tournament.title} — ${formatLabel}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111118] via-[#111118]/45 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-3 right-3 w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="absolute inset-x-5 bottom-4">
            <p className={`text-xs font-semibold ${STATUS_TEXT_COLORS[tournament.status]}`}>
              {STATUS_LABELS[tournament.status]} · {formatLabel}
            </p>
            <h2 id="tournament-modal-title" className="font-display text-3xl font-bold text-white tracking-tight">
              {tournament.title}
            </h2>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto flex-1 p-5 space-y-6">
          {/* Core Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-white/[0.08]">
            <div>
              <p className="text-[11px] text-zinc-500">Prize Pool</p>
              <p className="font-mono-num text-base font-bold text-amber-400 mt-0.5">
                {formatCurrency(tournament.prizePool, currency)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">Entry Fee</p>
              <p className="font-mono-num text-base font-semibold text-violet-300 mt-0.5">
                {tournament.entryFee === 0 ? 'Free' : formatCurrency(tournament.entryFee, currency)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">Per Kill</p>
              <p className="font-mono-num text-base font-semibold text-zinc-100 mt-0.5">
                {formatCurrency(tournament.perKillReward, currency)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">Slots Filled</p>
              <p className="font-mono-num text-base font-semibold text-zinc-100 mt-0.5">
                {filledSlots}/{tournament.totalSlots}
              </p>
            </div>
          </div>

          {/* Slot Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>
                <strong className="font-mono-num text-zinc-200">
                  {filledSlots}/{tournament.totalSlots}
                </strong>{' '}
                slots filled ({formatLabel})
              </span>
              <span className="font-mono-num">
                {tournament.availableSlots > 0 ? `${tournament.availableSlots} left` : 'Full'}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  slotProgressPct >= 90 ? 'bg-amber-400' : 'bg-violet-500'
                }`}
                style={{ width: `${slotProgressPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <span>
              Schedule: <strong className="text-zinc-200">{tournament.matchDate} at {tournament.matchTime}</strong>
            </span>
            <span>
              {tournament.tournamentType && tournament.tournamentType !== 'standard' && (
                <>
                  <strong className="text-amber-300">{TOURNAMENT_TYPE_LABELS[tournament.tournamentType]}</strong>
                  <span className="mx-1.5 text-zinc-600">·</span>
                </>
              )}
              Organizer: <strong className="text-zinc-200">{tournament.organizerName}</strong>
            </span>
          </div>

          {/* Survivor / Placement Position Rewards (1st–9th, Read-Only) */}
          {positionRewards.length > 0 && (
            <div className="rounded-xl bg-[#0C0C12] border border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>
                  {tournament.tournamentType === 'survivor'
                    ? 'Survivor Position Rewards'
                    : 'Position Holder Rewards'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {positionRewards.map((item) => {
                  const rankTone =
                    item.position === 1
                      ? 'text-amber-300'
                      : item.position === 2
                        ? 'text-zinc-100'
                        : item.position === 3
                          ? 'text-amber-500'
                          : 'text-zinc-400';
                  const cardTone =
                    item.position === 1
                      ? 'bg-amber-500/[0.08] border-amber-500/25'
                      : 'bg-[#161622] border-white/[0.06]';
                  return (
                    <div
                      key={item.position}
                      className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-1.5 ${cardTone}`}
                    >
                      <span className={`text-xs font-semibold ${rankTone}`}>
                        {item.label || getOrdinal(item.position)}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-white truncate">
                        {formatCurrency(item.reward, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Protected Room Credentials Vault */}
          <div className="rounded-xl bg-[#0C0C12] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              {isConfirmed && roomCreds ? (
                <KeyRound className="w-4 h-4 text-amber-400" />
              ) : (
                <Lock className="w-4 h-4 text-zinc-500" />
              )}
              <span>Room Credentials · {formatLabel}</span>
            </div>

            {!isConfirmed ? (
              <p className="text-xs text-zinc-400 leading-relaxed">
                Room ID and Password are encrypted behind registration rules and revealed only to confirmed participants after the admin release time.
              </p>
            ) : roomCreds ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#161622] px-3.5 py-2.5 border border-white/[0.06]">
                    <div>
                      <p className="text-[11px] text-zinc-500">Room ID</p>
                      <p className="font-mono-num text-base font-bold text-amber-300">{roomCreds.roomId}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(roomCreds.roomId, 'id')}
                      className="min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-zinc-200 cursor-pointer"
                      aria-label="Copy Room ID"
                    >
                      {copiedField === 'id' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#161622] px-3.5 py-2.5 border border-white/[0.06]">
                    <div>
                      <p className="text-[11px] text-zinc-500">Password</p>
                      <p className="font-mono-num text-base font-bold text-white">{roomCreds.roomPassword}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(roomCreds.roomPassword, 'pass')}
                      className="min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-zinc-200 cursor-pointer"
                      aria-label="Copy Room Password"
                    >
                      {copiedField === 'pass' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                {roomCreds.note && (
                  <p className="text-xs text-zinc-400">{roomCreds.note}</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-zinc-400 leading-relaxed">
                {roomLockReason === 'not_ready'
                  ? 'You are confirmed. The admin has not published the custom room ID and password yet.'
                  : 'Your slot is confirmed. Room ID and Password will appear here automatically at the scheduled release time.'}
              </p>
            )}
          </div>

          {/* Rules */}
          {tournament.rules && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-white">Tournament Rules</h3>
              <p className="text-sm text-zinc-400 leading-relaxed whitespace-pre-line">{tournament.rules}</p>
            </div>
          )}

          {/* Registration Form OR Confirmed Actions */}
          {isConfirmed ? (
            <div className="space-y-4 pt-2 border-t border-white/[0.08]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm text-emerald-300 font-medium">
                  <Trophy className="w-4 h-4" />
                  <span>Confirmed entry for {registration.playerIgn || profile?.username}</span>
                </div>
                {tournament.entryFee === 0 && (tournament.status === 'registration_open' || tournament.status === 'upcoming') && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCancel}
                    className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Cancel Entry
                  </button>
                )}
              </div>
            </div>
          ) : tournament.status === 'registration_open' && tournament.availableSlots > 0 ? (
            <form onSubmit={handleJoin} className="space-y-4 pt-2 border-t border-white/[0.08]">
              {tournament.entryFee > 0 && profile && (
                <div
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-xs leading-relaxed ${
                    hasInsufficientBalance
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                      : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        hasInsufficientBalance ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    />
                    <span>
                      {hasInsufficientBalance
                        ? `Insufficient balance (${formatCurrency(walletBalance, currency)}). Add funds to enter this ${formatCurrency(tournament.entryFee, currency)} match.`
                        : `Wallet balance: ${formatCurrency(walletBalance, currency)}. Joining deducts ${formatCurrency(tournament.entryFee, currency)} atomically and records a ledger receipt.`}
                    </span>
                  </div>
                  {hasInsufficientBalance && (
                    <button
                      type="button"
                      onClick={onGoToWallet}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Deposit
                    </button>
                  )}
                </div>
              )}

              {requiredTeammates === 0 && profile && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      {isLoneWolf ? '1v1 Lone Wolf Player Entry' : 'Solo Player Entry'}
                    </h3>
                    <span className="text-[11px] text-amber-300 font-medium">Single player</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required={isLoneWolf}
                      maxLength={40}
                      value={playerIgn}
                      onChange={(e) => setPlayerIgn(e.target.value)}
                      placeholder="Your Free Fire IGN"
                      className="h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      required={isLoneWolf}
                      maxLength={15}
                      value={playerFfUid}
                      onChange={(e) => setPlayerFfUid(sanitizeFreeFireUid(e.target.value))}
                      placeholder="Your Free Fire UID"
                      className="h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white font-mono-num placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {requiredTeammates > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Users className="w-4 h-4 text-violet-400" />
                      {tournament.mode} Roster
                    </h3>
                    {savedTeams.filter((t) => t.mode === tournament.mode).length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto">
                        {savedTeams
                          .filter((t) => t.mode === tournament.mode)
                          .slice(0, 2)
                          .map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => applySavedTeam(t)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-xs text-zinc-200 whitespace-nowrap cursor-pointer"
                            >
                              Use {t.name}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                  {profile?.freeFireUid && (
                    <p className="text-[11px] text-zinc-400">
                      Captain Free Fire UID:{' '}
                      <span className="text-amber-300 font-mono-num">{profile.freeFireUid}</span>
                    </p>
                  )}

                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Team Name (e.g. Night Wolves)"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white placeholder:text-zinc-500"
                  />

                  <div className="space-y-2">
                    {teammates.map((member, idx) => (
                      <div key={idx} className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          maxLength={40}
                          value={member.freeFireIgn}
                          onChange={(e) => {
                            const next = [...teammates];
                            next[idx] = { ...next[idx], freeFireIgn: e.target.value, name: e.target.value };
                            setTeammates(next);
                          }}
                          placeholder={`Teammate ${idx + 2} IGN`}
                          className="h-10 px-3 rounded-lg bg-[#0C0C12] border border-white/10 text-xs text-white placeholder:text-zinc-500"
                        />
                        <input
                          type="text"
                          maxLength={20}
                          value={member.freeFireUid}
                          onChange={(e) => {
                            const next = [...teammates];
                            next[idx] = { ...next[idx], freeFireUid: e.target.value };
                            setTeammates(next);
                          }}
                          placeholder={`Teammate ${idx + 2} FF UID`}
                          className="h-10 px-3 rounded-lg bg-[#0C0C12] border border-white/10 text-xs text-white font-mono-num placeholder:text-zinc-500"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || hasInsufficientBalance}
                className="w-full min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? 'Confirming entry...'
                  : !profile
                    ? 'Sign in to Join Tournament'
                    : tournament.entryFee === 0
                      ? 'Confirm Free Entry'
                      : hasInsufficientBalance
                        ? `Need ${formatCurrency(tournament.entryFee, currency)} in Wallet`
                        : `Join & Pay ${formatCurrency(tournament.entryFee, currency)}`}
              </button>
            </form>
          ) : (
            <div className="pt-2 border-t border-white/[0.08] text-center text-sm text-zinc-400">
              Registration is currently {STATUS_LABELS[tournament.status].toLowerCase()}.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
