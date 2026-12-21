import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import {
  getTournamentMapLabel,
  getTournamentModeLabel,
  isLoneWolfTournament,
  TOURNAMENT_MAPS,
} from '../lib/constants';
import type { Registration, Tournament, TournamentMap, TournamentMode, TournamentStatus } from '../lib/types';
import { TournamentCard } from './TournamentCard';

interface TournamentsViewProps {
  tournaments: Tournament[];
  registrations: Registration[];
  currency: string;
  loading: boolean;
  onSelectTournament: (t: Tournament) => void;
}

const MODES: Array<'All' | TournamentMode> = ['All', '1v1', 'Solo', 'Duo', 'Squad'];
const MAPS: Array<'All' | TournamentMap> = ['All', ...TOURNAMENT_MAPS];
const STATUSES: Array<{ key: 'all' | TournamentStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'registration_open', label: 'Open' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'live', label: 'Live' },
  { key: 'completed', label: 'Completed' },
];

export function TournamentsView({
  tournaments,
  registrations,
  currency,
  loading,
  onSelectTournament,
}: TournamentsViewProps) {
  const [mode, setMode] = useState<'All' | TournamentMode>('All');
  const [selectedMap, setSelectedMap] = useState<'All' | TournamentMap>('All');
  const [status, setStatus] = useState<'all' | TournamentStatus>('all');
  const [search, setSearch] = useState('');

  const joinedIds = useMemo(
    () => new Set(registrations.filter((r) => r.status === 'confirmed').map((r) => r.tournamentId)),
    [registrations],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tournaments.filter((t) => {
      const tMode = getTournamentModeLabel(t);
      const tMap = getTournamentMapLabel(t);
      if (mode === '1v1') {
        if (!isLoneWolfTournament(t)) return false;
      } else if (mode !== 'All') {
        if (isLoneWolfTournament(t) || t.mode !== mode) return false;
      }
      if (selectedMap !== 'All' && tMap !== selectedMap) return false;
      if (status !== 'all' && t.status !== status) return false;
      if (q && !`${t.title} ${tMap} ${tMode} ${t.map} ${t.mode}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tournaments, mode, selectedMap, status, search]);

  return (
    <div className="space-y-6 pb-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">Tournaments</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Browse 1v1 Lone Wolf, Solo, Duo, and Squad Free Fire lobbies with live slot counts.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search map or title..."
            className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#111118] border border-white/10 focus:border-violet-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
          />
        </div>
      </div>

      {/* Mode & Status Filter Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="grid grid-cols-5 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-[#111118] border border-white/[0.08]">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`min-h-[40px] px-1.5 sm:px-4 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === m ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 md:pb-0">
          <SlidersHorizontal className="w-4 h-4 text-zinc-500 shrink-0 mr-1" />
          {STATUSES.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setStatus(s.key)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                status === s.key
                  ? 'bg-white/12 text-amber-300 border border-amber-400/30'
                  : 'text-zinc-400 hover:text-white bg-transparent border border-transparent'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Map Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <span className="text-[11px] font-medium text-zinc-500 shrink-0 mr-1">Map:</span>
        {MAPS.map((mapItem) => (
          <button
            key={mapItem}
            type="button"
            onClick={() => setSelectedMap(mapItem)}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
              selectedMap === mapItem
                ? 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                : 'bg-[#111118] text-zinc-400 hover:text-white border-white/[0.06]'
            }`}
          >
            {mapItem === 'All' ? 'All Maps' : mapItem}
          </button>
        ))}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-80 rounded-2xl bg-[#111118] border border-white/[0.06] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-10 text-center space-y-2">
          <h3 className="font-display text-2xl font-bold text-white">No Matching Tournaments</h3>
          <p className="text-sm text-zinc-400">Try adjusting your mode or status filter to see available matches.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((t) => (
            <TournamentCard
              key={t.id}
              tournament={t}
              currency={currency}
              isJoined={joinedIds.has(t.id)}
              onSelect={onSelectTournament}
            />
          ))}
        </div>
      )}
    </div>
  );
}
