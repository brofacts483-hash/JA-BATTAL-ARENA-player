import type { PositionReward, Tournament, TournamentMap, TournamentMode, TournamentStatus } from './types';

export const ADMIN_BOOTSTRAP_EMAIL = 'brofacts483@gmail.com';

export function assetUrl(path: string): string {
  const clean = path.replace(/^\/+/, '');
  const base = import.meta.env.BASE_URL || './';
  return base.endsWith('/') ? `${base}${clean}` : `${base}/${clean}`;
}

export const ASSETS = {
  heroArena: assetUrl('/src/assets/images/hero_arena_banner_1797165010845.jpg'),
  bermuda: assetUrl('/src/assets/images/tournament_bermuda_1797165013022.jpg'),
  purgatory: assetUrl('/src/assets/images/tournament_purgatory_1797165011087.jpg'),
  kalahari: assetUrl('/src/assets/images/tournament_kalahari_1797165010704.jpg'),
  squadClash: assetUrl('/src/assets/images/promo_squad_clash_1797165010777.jpg'),
  emblem: assetUrl('/assets/aistudio/JA_Battle_Arena_Emblem_addd0dc1.png'),
  vBadge: assetUrl('/assets/v_rank_badge.png'),
  proBadge: assetUrl('/assets/pro_badge.png'),
} as const;

export const MAIN_HERO_BANNER = assetUrl('/assets/aistudio/JA_Battle_Arena_Tournament_Banner_f2d1425f.png');

export const LONE_WOLF_BANNER = assetUrl('/assets/aistudio/Free_Fire_Lone_Wolf_Tournament_Poster_42949e54.png');

export const FROZEN_BATTLEFRONT_BANNER = assetUrl('/assets/aistudio/Frozen_Fire_Battlefront_c160920a.png');

export const WINTER_SHOWDOWN_BANNER = assetUrl('/assets/aistudio/JA_Battle_Arena__Frozen_Fire_Showdown_cf64cd05.png');
export const NEON_WINTER_BANNER = assetUrl('/assets/aistudio/Neon_Winter_Battle_Arena_26a802b1.png');
export const WINTER_ROYALE_BANNER = assetUrl('/assets/aistudio/Winter_Battle_Royale_Showdown_b8bc8269.png');
export const WINTER_TROPHY_BANNER = assetUrl('/assets/aistudio/Winter_Clash_Tournament_Trophy_f5bf2e94.png');

export const TOURNAMENT_BANNERS = [
  WINTER_SHOWDOWN_BANNER,
  NEON_WINTER_BANNER,
  WINTER_ROYALE_BANNER,
  WINTER_TROPHY_BANNER,
  FROZEN_BATTLEFRONT_BANNER,
  assetUrl('/assets/aistudio/JA_Battle_Arena_Tournament_Poster__2__9afc133a.png'),
  assetUrl('/assets/aistudio/JA_Battle_Arena_Tournament_Poster_b4b9cd7a.png'),
  assetUrl('/assets/aistudio/JA_Battle_Arena_Tournament_c6782173.png'),
  assetUrl('/assets/aistudio/JA_Battle_Arena_Tournament_Poster__5__42a59176.png'),
  assetUrl('/assets/aistudio/JA_Battle_Arena_Tournament_Poster__4__3ea26e31.png'),
  assetUrl('/assets/aistudio/Neon_Battle_Arena_Tournament_9aa90b79.png'),
  assetUrl('/assets/aistudio/JA_Battle_Arena_Tournament__3__8d1b0262.png'),
  assetUrl('/assets/aistudio/JA_Battle_Arena_Tournament_Poster__3__e6192260.png'),
  assetUrl('/assets/aistudio/JA_Battle_Arena_Tournament__1__cebd75f5.png'),
] as const;

const LEGACY_PLACEHOLDER_IMAGES = new Set<string>([
  ASSETS.heroArena,
  ASSETS.bermuda,
  ASSETS.purgatory,
  ASSETS.kalahari,
  ASSETS.squadClash,
]);

export const TOURNAMENT_MODES: readonly TournamentMode[] = ['1v1', 'Solo', 'Duo', 'Squad'];

export const TOURNAMENT_MAPS: readonly TournamentMap[] = [
  'Lone Wolf',
  'Bermuda',
  'Purgatory',
  'Kalahari',
  'Alpine',
  'NeXTerra',
];

export const MAP_IMAGES: Record<TournamentMap, string> = {
  Bermuda: WINTER_SHOWDOWN_BANNER,
  Purgatory: WINTER_ROYALE_BANNER,
  Kalahari: WINTER_TROPHY_BANNER,
  Alpine: NEON_WINTER_BANNER,
  NeXTerra: FROZEN_BATTLEFRONT_BANNER,
  'Lone Wolf': LONE_WOLF_BANNER,
};

export function isLoneWolfTournament(
  tournament?: Partial<Pick<Tournament, 'map' | 'mode' | 'rules'>> | null,
): boolean {
  if (!tournament) return false;
  return (
    tournament.map === 'Lone Wolf' ||
    tournament.mode === '1v1' ||
    Boolean(tournament.rules?.toLowerCase().includes('lone wolf 1v1'))
  );
}

export function getTournamentModeLabel(
  tournament?: Partial<Pick<Tournament, 'map' | 'mode' | 'rules'>> | null,
): TournamentMode {
  if (!tournament) return 'Solo';
  if (isLoneWolfTournament(tournament)) return '1v1';
  return tournament.mode ?? 'Solo';
}

export function getTournamentMapLabel(
  tournament?: Partial<Pick<Tournament, 'map' | 'mode' | 'rules'>> | null,
): TournamentMap {
  if (!tournament) return 'Bermuda';
  if (isLoneWolfTournament(tournament)) return 'Lone Wolf';
  return tournament.map ?? 'Bermuda';
}

export function getTournamentFormatLabel(
  tournament?: Partial<Pick<Tournament, 'map' | 'mode' | 'rules'>> | null,
): string {
  if (!tournament) return '';
  return `${getTournamentModeLabel(tournament)} · ${getTournamentMapLabel(tournament)}`;
}

export const VALIDATION_LIMITS = {
  fullNameMax: 100,
  usernameMin: 2,
  usernameMax: 40,
  phoneMax: 24,
  ffUidMax: 20,
  ffIgnMax: 40,
  teamNameMin: 2,
  teamNameMax: 60,
  txIdMin: 4,
  txIdMax: 80,
  accountTitleMin: 2,
  accountTitleMax: 100,
  accountNumberMin: 4,
  accountNumberMax: 80,
  ticketSubjectMin: 3,
  ticketSubjectMax: 120,
  ticketMessageMin: 10,
  ticketMessageMax: 1500,
  badgeMaxCount: 12,
  badgeMaxLen: 30,
  idRegex: /^[a-zA-Z0-9_\-]+$/,
} as const;

export const FREE_FIRE_UID_REGEX = /^\d{6,15}$/;

export function sanitizeFreeFireUid(raw: string): string {
  return (raw || '').replace(/\D/g, '').slice(0, 15);
}

export function validateFreeFireUid(raw: string): string | null {
  const clean = (raw || '').trim();
  if (!clean) {
    return 'Please enter your Free Fire UID.';
  }
  if (!/^\d+$/.test(clean)) {
    return 'Free Fire UID must contain digits only (0–9).';
  }
  if (clean.length < 6 || clean.length > 15) {
    return 'Free Fire UID must be between 6 and 15 digits.';
  }
  return null;
}

export const PRESET_PLAYER_BADGES = [
  'V Badge',
  'Pro Badge',
  'Champion',
  'Top Fragger',
  'MVP',
  'Survivor',
  'Verified Pro',
  'Kill Rush King',
  'Rising Star',
  'Squad Captain',
  'VIP',
  'Fair Play',
] as const;

export function isVBadge(badge: string): boolean {
  const norm = (badge || '').trim().toLowerCase();
  return norm === 'v badge' || norm === 'v_badge' || norm === 'v-badge' || norm === 'v';
}

export function isProBadge(badge: string): boolean {
  const norm = (badge || '').trim().toLowerCase();
  return norm === 'pro badge' || norm === 'pro_badge' || norm === 'pro-badge' || norm === 'pro';
}

export function normalizePlayerBadges(badges?: unknown): string[] {
  if (!Array.isArray(badges)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of badges) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, VALIDATION_LIMITS.badgeMaxLen);
    if (!trimmed) continue;
    const label = isVBadge(trimmed) ? 'V Badge' : isProBadge(trimmed) ? 'Pro Badge' : trimmed;
    const dedupeKey = label.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    result.push(label);
    if (result.length >= VALIDATION_LIMITS.badgeMaxCount) break;
  }
  return result;
}

export function hasPlayerVBadge(badges?: unknown): boolean {
  return normalizePlayerBadges(badges).some((b) => isVBadge(b));
}

export function hasPlayerProBadge(badges?: unknown): boolean {
  return normalizePlayerBadges(badges).some((b) => isProBadge(b));
}

export const STATUS_LABELS: Record<TournamentStatus, string> = {
  draft: 'Draft',
  upcoming: 'Upcoming',
  registration_open: 'Registration Open',
  registration_closed: 'Registration Closed',
  live: 'Live Now',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const STATUS_TEXT_COLORS: Record<TournamentStatus, string> = {
  draft: 'text-zinc-400',
  upcoming: 'text-violet-300',
  registration_open: 'text-amber-300',
  registration_closed: 'text-zinc-400',
  live: 'text-rose-400',
  completed: 'text-emerald-400',
  cancelled: 'text-zinc-500',
};

export function formatCurrency(amount: number, symbol = 'PKR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol} ${safe.toLocaleString('en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function isSafeUrl(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('/') || url.startsWith('./')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getAutoTournamentBanner(seed: string): string {
  const input = seed || 'ja-battle';
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return TOURNAMENT_BANNERS[hash % TOURNAMENT_BANNERS.length];
}

export function getTournamentCover(
  imageUrl: string | undefined,
  map: TournamentMap,
  seed?: string,
): string {
  const trimmed = imageUrl?.trim();
  const normalized = trimmed && (trimmed.startsWith('/assets/') || trimmed.startsWith('/src/assets/'))
    ? assetUrl(trimmed)
    : trimmed;
  if (normalized && isSafeUrl(normalized) && !LEGACY_PLACEHOLDER_IMAGES.has(normalized)) {
    return normalized;
  }
  if (map === 'Lone Wolf') {
    return MAP_IMAGES['Lone Wolf'];
  }
  if (seed) {
    return getAutoTournamentBanner(seed);
  }
  return MAP_IMAGES[map] ?? TOURNAMENT_BANNERS[0];
}

export function getOrdinal(position: number): string {
  const v = Math.abs(Math.round(position));
  const s = ['th', 'st', 'nd', 'rd'];
  const mod100 = v % 100;
  return `${v}${s[(mod100 - 20) % 10] || s[mod100] || s[0]}`;
}

export function getNormalizedPositionRewards(
  raw?: PositionReward[] | Record<string, number>,
): PositionReward[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .filter((item) => item && Number.isFinite(Number(item.position)) && Number(item.position) >= 1 && Number(item.reward) >= 0)
      .map((item) => ({
        position: Math.round(Number(item.position)),
        reward: Number(item.reward),
        label: item.label,
      }))
      .sort((a, b) => a.position - b.position);
  }
  return Object.entries(raw)
    .map(([key, value]) => ({
      position: Math.round(Number(key)),
      reward: Number(value),
    }))
    .filter((item) => Number.isFinite(item.position) && item.position >= 1 && Number.isFinite(item.reward) && item.reward >= 0)
    .sort((a, b) => a.position - b.position);
}

export function normalizeTransactionId(raw: string): string {
  return (raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 80);
}
