import { useEffect, useState } from 'react';
import { Award, Trophy } from 'lucide-react';
import { formatCurrency, getTournamentFormatLabel, isLoneWolfTournament } from '../lib/constants';
import { fetchLeaderboard } from '../services/firestore';
import type { LeaderboardEntry, LeaderboardPeriod } from '../lib/types';

interface LeaderboardViewProps {
  currency: string;
}

const PERIODS: Array<{ key: LeaderboardPeriod; label: string }> = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'overall', label: 'Overall' },
];

export function LeaderboardView({ currency }: LeaderboardViewProps) {
  const [period, setPeriod] = useState<LeaderboardPeriod>('overall');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchLeaderboard(period)
      .then((data) => {
        if (active) setEntries(data);
      })
      .catch(() => {
        if (active) setEntries([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period]);

  return (
    <div className="space-y-6 pb-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">Leaderboard</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Official rankings compiled strictly from admin-verified Free Fire match results.
          </p>
        </div>

        <div className="grid grid-cols-4 w-full sm:inline-flex sm:w-auto items-center gap-1 p-1 rounded-xl bg-[#111118] border border-white/[0.08]">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              className={`min-h-[40px] px-2 sm:px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                period === p.key ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-[#111118] border border-white/[0.06] animate-pulse" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-10 text-center space-y-3">
          <Trophy className="w-10 h-10 text-amber-400/40 mx-auto" />
          <h2 className="font-display text-2xl font-bold text-white">No Verified Standings Yet</h2>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            Once the Admin Panel publishes verified {period} match results, top players will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {entries.slice(0, 3).map((entry, idx) => (
              <div
                key={entry.id}
                className={`rounded-2xl p-5 border flex flex-col gap-3 ${
                  idx === 0
                    ? 'bg-gradient-to-br from-[#231B0E] to-[#111118] border-amber-400/40'
                    : 'bg-[#111118] border-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-mono-num text-2xl font-bold ${idx === 0 ? 'text-amber-400' : idx === 1 ? 'text-zinc-200' : 'text-amber-700'}`}>
                    #{idx + 1}
                  </span>
                  <Award className={`w-5 h-5 ${idx === 0 ? 'text-amber-400' : 'text-violet-400'}`} />
                </div>
                <div>
                  <p className="font-display text-2xl font-bold text-white truncate">
                    {entry.freeFireIgn || entry.playerName}
                  </p>
                  <p className="text-xs text-zinc-400 truncate">
                    {entry.playerName}
                    {(entry.mode || entry.map) && (
                      <span className={isLoneWolfTournament(entry) ? 'text-amber-300' : 'text-zinc-500'}>
                        {' · '}
                        {getTournamentFormatLabel(entry)}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.06]">
                  <span className="text-zinc-400">
                    {entry.totalWins} wins · {entry.totalKills} kills
                  </span>
                  <span className="font-mono-num font-bold text-amber-300">
                    {formatCurrency(entry.totalEarnings, currency)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Mobile Card List */}
          <div className="sm:hidden rounded-2xl bg-[#111118] border border-white/[0.08] divide-y divide-white/[0.06]">
            {entries.map((entry, idx) => (
              <div key={`m-${entry.id}`} className="p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-mono-num text-sm font-bold w-7 shrink-0 ${
                      idx === 0 ? 'text-amber-400' : idx === 1 ? 'text-zinc-200' : idx === 2 ? 'text-amber-600' : 'text-zinc-400'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {entry.freeFireIgn || entry.playerName}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {entry.totalWins} wins · {entry.totalKills} kills
                      {(entry.mode || entry.map) && (
                        <span className={isLoneWolfTournament(entry) ? 'text-amber-300' : 'text-zinc-500'}>
                          {' · '}
                          {getTournamentFormatLabel(entry)}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <span className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                  {formatCurrency(entry.totalEarnings, currency)}
                </span>
              </div>
            ))}
          </div>

          {/* Desktop / Tablet Full Table */}
          <div className="hidden sm:block rounded-2xl bg-[#111118] border border-white/[0.08] overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs text-zinc-500">
                  <th className="py-3.5 px-4 font-medium">Rank</th>
                  <th className="py-3.5 px-4 font-medium">Player</th>
                  <th className="py-3.5 px-4 font-medium">Free Fire IGN</th>
                  <th className="py-3.5 px-4 font-medium text-right">Wins</th>
                  <th className="py-3.5 px-4 font-medium text-right">Kills</th>
                  <th className="py-3.5 px-4 font-medium text-right">Earnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {entries.map((entry, idx) => (
                  <tr key={entry.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4 font-mono-num font-bold text-amber-400">#{idx + 1}</td>
                    <td className="py-3.5 px-4 font-medium text-white">
                      <span>{entry.playerName}</span>
                      {(entry.mode || entry.map) && (
                        <span
                          className={`block text-[11px] font-normal ${
                            isLoneWolfTournament(entry) ? 'text-amber-300' : 'text-zinc-500'
                          }`}
                        >
                          {getTournamentFormatLabel(entry)}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-zinc-300">{entry.freeFireIgn}</td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-zinc-200">{entry.totalWins}</td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-zinc-200">{entry.totalKills}</td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-bold text-amber-300">
                      {formatCurrency(entry.totalEarnings, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
