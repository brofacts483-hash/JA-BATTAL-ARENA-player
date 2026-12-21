import { useState } from 'react';
import { Crosshair, Users } from 'lucide-react';
import {
  formatCurrency,
  getTournamentCover,
  getTournamentMapLabel,
  getTournamentModeLabel,
  isLoneWolfTournament,
  STATUS_LABELS,
  STATUS_TEXT_COLORS,
} from '../lib/constants';
import type { Tournament } from '../lib/types';

interface TournamentCardProps {
  tournament: Tournament;
  currency: string;
  isJoined?: boolean;
  onSelect: (tournament: Tournament) => void;
}

export function TournamentCard({
  tournament,
  currency,
  isJoined = false,
  onSelect,
}: TournamentCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const isLoneWolf = isLoneWolfTournament(tournament);
  const modeLabel = getTournamentModeLabel(tournament);
  const mapLabel = getTournamentMapLabel(tournament);
  const cover = getTournamentCover(tournament.imageUrl, mapLabel, tournament.id);
  const filled = Math.max(0, tournament.totalSlots - tournament.availableSlots);
  const progressPct = tournament.totalSlots > 0 ? Math.min(100, (filled / tournament.totalSlots) * 100) : 0;

  return (
    <article
      onClick={() => onSelect(tournament)}
      className="group flex flex-col rounded-2xl overflow-hidden bg-[#111118] border border-white/[0.08] hover:border-violet-500/40 transition-colors cursor-pointer"
    >
      {/* Cover media with measured contrast scrim */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-br from-violet-950/60 via-[#151521] to-amber-950/30">
        {!imgFailed ? (
          <img
            src={cover}
            alt={`${tournament.title} — ${modeLabel} · ${mapLabel}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Crosshair className="w-10 h-10 text-violet-400/50" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#111118] via-[#111118]/35 to-transparent" />

        {/* Unboxed bottom overlay title & status */}
        <div className="absolute inset-x-3.5 sm:inset-x-4 bottom-2.5 sm:bottom-3 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-[11px] sm:text-xs font-semibold ${STATUS_TEXT_COLORS[tournament.status]}`}>
              {isJoined ? 'Joined · ' : ''}
              {STATUS_LABELS[tournament.status]}
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight truncate">
              {tournament.title}
            </h3>
          </div>
        </div>
      </div>

      {/* Body content */}
      <div className="flex flex-col flex-1 p-3.5 sm:p-4 space-y-3 sm:space-y-4">
        {/* Clean zero-pill metadata line */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
          {tournament.tournamentType === 'survivor' && (
            <>
              <span className="text-amber-300 font-semibold">Survivor</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className={isLoneWolf ? 'text-amber-300 font-semibold' : 'text-zinc-200 font-medium'}>
            {modeLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span className={isLoneWolf ? 'text-amber-200/90 font-medium' : undefined}>{mapLabel}</span>
          <span aria-hidden="true">·</span>
          <span>
            {tournament.matchDate}, {tournament.matchTime}
          </span>
        </div>

        {/* Metrics row */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 py-2.5 sm:py-3 border-y border-white/[0.06]">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] text-zinc-500">Prize Pool</p>
            <p className="font-mono-num text-xs sm:text-sm font-bold text-amber-400 mt-0.5 truncate">
              {formatCurrency(tournament.prizePool, currency)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] text-zinc-500">Per Kill</p>
            <p className="font-mono-num text-xs sm:text-sm font-semibold text-zinc-100 mt-0.5 truncate">
              {formatCurrency(tournament.perKillReward, currency)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] text-zinc-500">Entry Fee</p>
            <p className="font-mono-num text-xs sm:text-sm font-semibold text-violet-300 mt-0.5 truncate">
              {tournament.entryFee === 0 ? 'Free' : formatCurrency(tournament.entryFee, currency)}
            </p>
          </div>
        </div>

        {/* Slot availability bar */}
        <div className="space-y-2 mt-auto">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-zinc-500" />
              <span className="font-mono-num text-zinc-200">
                {filled}/{tournament.totalSlots}
              </span>{' '}
              joined
            </span>
            <span className="font-mono-num">
              {tournament.availableSlots > 0 ? `${tournament.availableSlots} left` : 'Full'}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                progressPct >= 90 ? 'bg-amber-400' : 'bg-violet-500'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Action */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(tournament);
          }}
          className={`w-full min-h-[44px] rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isJoined
              ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30'
              : tournament.status === 'registration_open' && tournament.availableSlots > 0
                ? 'bg-violet-600 hover:bg-violet-500 text-white'
                : 'bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200'
          }`}
        >
          {isJoined
            ? 'View Room & Match'
            : tournament.status === 'registration_open' && tournament.availableSlots > 0
              ? 'Join Tournament'
              : 'View Details'}
        </button>
      </div>
    </article>
  );
}
