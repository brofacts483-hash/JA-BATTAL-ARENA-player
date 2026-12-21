import { useMemo, useState } from 'react';
import { Calendar, KeyRound, Trophy } from 'lucide-react';
import {
  formatCurrency,
  getTournamentFormatLabel,
  isLoneWolfTournament,
  STATUS_LABELS,
  STATUS_TEXT_COLORS,
} from '../lib/constants';
import type { MatchResult, Registration, Tournament } from '../lib/types';

interface MyMatchesViewProps {
  isAuthenticated: boolean;
  tournaments: Tournament[];
  registrations: Registration[];
  results: MatchResult[];
  currency: string;
  onSelectTournament: (t: Tournament) => void;
  onRequireAuth: () => void;
  onBrowseTournaments: () => void;
}

type MatchTab = 'upcoming' | 'live' | 'completed';

export function MyMatchesView({
  isAuthenticated,
  tournaments,
  registrations,
  results,
  currency,
  onSelectTournament,
  onRequireAuth,
  onBrowseTournaments,
}: MyMatchesViewProps) {
  const [tab, setTab] = useState<MatchTab>('upcoming');

  const tournamentMap = useMemo(() => {
    const map = new Map<string, Tournament>();
    tournaments.forEach((t) => map.set(t.id, t));
    return map;
  }, [tournaments]);

  const resultMap = useMemo(() => {
    const map = new Map<string, MatchResult>();
    results.forEach((r) => map.set(r.tournamentId, r));
    return map;
  }, [results]);

  const rows = useMemo(() => {
    return registrations
      .filter((r) => r.status !== 'cancelled')
      .map((reg) => ({ reg, tournament: tournamentMap.get(reg.tournamentId), result: resultMap.get(reg.tournamentId) }))
      .filter(({ tournament }) => {
        if (!tournament) return tab === 'completed';
        if (tab === 'live') return tournament.status === 'live';
        if (tab === 'completed') return tournament.status === 'completed' || tournament.status === 'cancelled';
        return tournament.status === 'upcoming' || tournament.status === 'registration_open' || tournament.status === 'registration_closed';
      });
  }, [registrations, tournamentMap, resultMap, tab]);

  if (!isAuthenticated) {
    return (
      <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-10 text-center space-y-4">
        <Calendar className="w-10 h-10 text-violet-400 mx-auto" />
        <div className="max-w-md mx-auto space-y-1.5">
          <h1 className="font-display text-3xl font-bold text-white">Your Matches</h1>
          <p className="text-sm text-zinc-400">
            Sign in to view joined tournaments, unlock Room ID &amp; Password credentials, and track verified results.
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

  return (
    <div className="space-y-6 pb-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">My Matches</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Open a confirmed match to access live room credentials and tournament details.
        </p>
      </div>

      {/* Segmented Tabs */}
      <div className="grid grid-cols-3 w-full sm:inline-flex sm:w-auto items-center gap-1 p-1 rounded-xl bg-[#111118] border border-white/[0.08]">
        {(['upcoming', 'live', 'completed'] as MatchTab[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`min-h-[40px] px-3 sm:px-5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
              tab === k ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {k}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-8 sm:p-10 text-center space-y-4">
          <Trophy className="w-8 h-8 text-zinc-600 mx-auto" />
          <p className="text-sm text-zinc-400">No {tab} matches found for your account.</p>
          <button
            type="button"
            onClick={onBrowseTournaments}
            className="min-h-[44px] px-5 rounded-xl bg-white/[0.08] hover:bg-white/[0.12] text-white text-sm font-medium cursor-pointer"
          >
            Browse Tournaments
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {rows.map(({ reg, tournament, result }) => (
            <div
              key={reg.id}
              className="rounded-2xl bg-[#111118] border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={tournament ? STATUS_TEXT_COLORS[tournament.status] : 'text-zinc-400'}>
                    {tournament ? STATUS_LABELS[tournament.status] : 'Archived'}
                  </span>
                  <span className="text-zinc-400">
                    {tournament
                      ? getTournamentFormatLabel(tournament)
                      : reg.mode === '1v1' || isLoneWolfTournament(result)
                        ? '1v1 · Lone Wolf'
                        : reg.mode}
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold text-white">{reg.tournamentTitle}</h2>
                <p className="text-xs text-zinc-400">
                  {tournament ? `${tournament.matchDate} at ${tournament.matchTime}` : 'Completed entry'}
                  {reg.teamName ? ` · Team: ${reg.teamName}` : ''}
                </p>
              </div>

              {result && (
                <div className="grid grid-cols-3 gap-3 py-3 border-y border-white/[0.06] text-xs">
                  <div>
                    <p className="text-zinc-500">Position</p>
                    <p className="font-mono-num text-sm font-bold text-white mt-0.5">#{result.position || '—'}</p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Kills</p>
                    <p className="font-mono-num text-sm font-bold text-white mt-0.5">{result.kills}</p>
                  </div>
                  <div>
                    <p className="text-zinc-500">{result.published ? 'Winnings' : 'Status'}</p>
                    <p className={`font-mono-num text-sm font-bold mt-0.5 ${result.published ? 'text-amber-400' : 'text-zinc-300'}`}>
                      {result.published ? formatCurrency(result.winningAmount, currency) : 'Pending review'}
                    </p>
                  </div>
                </div>
              )}

              {tournament && (
                <button
                  type="button"
                  onClick={() => onSelectTournament(tournament)}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  Open Room &amp; Result Details
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
