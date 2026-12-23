import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import {
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Megaphone,
  Swords,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import {
  ASSETS,
  formatCurrency,
  FROZEN_BATTLEFRONT_BANNER,
  hasPlayerProBadge,
  hasPlayerVBadge,
  isLoneWolfTournament,
  isProBadge,
  isSafeUrl,
  isVBadge,
  LONE_WOLF_BANNER,
  MAIN_HERO_BANNER,
  NEON_WINTER_BANNER,
  normalizePlayerBadges,
  TOURNAMENT_BANNERS,
  WINTER_ROYALE_BANNER,
  WINTER_SHOWDOWN_BANNER,
  WINTER_TROPHY_BANNER,
} from '../lib/constants';
import { BadgeEmblem } from './BadgeEmblem';
import type {
  Announcement,
  AppTab,
  Banner,
  LeaderboardEntry,
  Registration,
  Tournament,
  TournamentMode,
  UserProfile,
  Wallet as WalletDoc,
} from '../lib/types';
import { TournamentCard } from './TournamentCard';

interface HomeViewProps {
  profile: UserProfile | null;
  wallet: WalletDoc | null;
  tournaments: Tournament[];
  registrations: Registration[];
  banners: Banner[];
  announcements: Announcement[];
  topWinners: LeaderboardEntry[];
  currency: string;
  loading: boolean;
  onSelectTournament: (t: Tournament) => void;
  onNavigate: (tab: AppTab) => void;
  onRequireAuth: () => void;
}

interface SlideItem {
  id: string;
  imageUrl: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetTournamentId?: string;
  modeFilter?: 'All' | TournamentMode;
}

const MODE_CATEGORIES: Array<{
  id: 'All' | TournamentMode;
  label: string;
  icon: typeof Crosshair;
}> = [
  { id: 'All', label: 'All', icon: Crosshair },
  { id: '1v1', label: '1v1', icon: Swords },
  { id: 'Solo', label: 'Solo', icon: User },
  { id: 'Duo', label: 'Duo', icon: Users },
  { id: 'Squad', label: 'Squad', icon: Users },
];

export function HomeView({
  profile,
  tournaments,
  registrations,
  banners,
  announcements,
  topWinners,
  currency,
  loading,
  onSelectTournament,
  onNavigate,
  onRequireAuth,
}: HomeViewProps) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [pauseSlider, setPauseSlider] = useState(false);
  const [selectedMode, setSelectedMode] = useState<'All' | TournamentMode>('All');
  const touchStartXRef = useRef<number | null>(null);

  const openCount = tournaments.filter((t) => t.status === 'registration_open').length;
  const liveCount = tournaments.filter((t) => t.status === 'live').length;
  const upcomingCount = tournaments.filter((t) => t.status === 'upcoming').length;
  const completedCount = tournaments.filter((t) => t.status === 'completed').length;
  const joinedIds = useMemo(
    () => new Set(registrations.filter((r) => r.status === 'confirmed').map((r) => r.tournamentId)),
    [registrations],
  );

  // Build slider items from Firestore banners plus curated arena slides
  const slides = useMemo<SlideItem[]>(() => {
    const resolveImage = (raw?: string, fallback: string = MAIN_HERO_BANNER) => {
      const trimmed = raw?.trim();
      const isLegacyOrAuto =
        !trimmed ||
        trimmed === ASSETS.heroArena ||
        trimmed === ASSETS.bermuda ||
        trimmed === ASSETS.purgatory ||
        trimmed === ASSETS.kalahari ||
        trimmed === ASSETS.squadClash ||
        (TOURNAMENT_BANNERS as readonly string[]).includes(trimmed);
      return !isLegacyOrAuto && trimmed && isSafeUrl(trimmed) ? trimmed : fallback;
    };

    const fromDb: SlideItem[] = banners
      .filter((b) => b.active !== false)
      .map((b, idx) => ({
        id: b.id,
        imageUrl: resolveImage(b.imageUrl, idx === 0 ? MAIN_HERO_BANNER : TOURNAMENT_BANNERS[idx % TOURNAMENT_BANNERS.length]),
        eyebrow: 'JA BATTLE · Featured Event',
        title: b.title || 'Enter the JA BATTLE Arena',
        subtitle:
          b.subtitle ||
          'Verified custom rooms, on-time Room ID & Password release, and fast wallet payouts.',
        ctaLabel: b.ctaLabel || 'Join Now',
        targetTournamentId: b.targetTournamentId,
      }));

    const winterShowdownSlide: SlideItem = {
      id: 'default-winter-showdown',
      imageUrl: WINTER_SHOWDOWN_BANNER,
      eyebrow: 'JA BATTLE · Frozen Fire Showdown',
      title: 'Rule the Winter Throne',
      subtitle: 'Step into flagship custom rooms, dominate the arena, and claim the champion crown.',
      ctaLabel: 'Explore Matches',
      modeFilter: 'All',
    };

    const neonWinterSlide: SlideItem = {
      id: 'default-neon-winter',
      imageUrl: NEON_WINTER_BANNER,
      eyebrow: 'JA BATTLE · Season Arena',
      title: 'Neon Winter Battle Arena',
      subtitle: 'High-stakes Solo, Duo & Squad lobbies with instant slot confirmation and live Room IDs.',
      ctaLabel: 'Squad Matches',
      modeFilter: 'Squad',
    };

    const winterRoyaleSlide: SlideItem = {
      id: 'default-winter-royale',
      imageUrl: WINTER_ROYALE_BANNER,
      eyebrow: 'Winter Royale · Championship Cup',
      title: 'Battle Royale Showdown',
      subtitle: 'Assemble your roster, outlast every squad on the snowfield, and lift the trophy.',
      ctaLabel: 'View Tournaments',
      modeFilter: 'All',
    };

    const winterTrophySlide: SlideItem = {
      id: 'default-winter-trophy',
      imageUrl: WINTER_TROPHY_BANNER,
      eyebrow: 'Winter Clash · Verified Payouts',
      title: 'Winter Clash Trophy Cup',
      subtitle: 'Track every kill and booyah with verified match results and fast wallet payouts.',
      ctaLabel: 'Join Now',
      modeFilter: 'Duo',
    };

    const frozenSlide: SlideItem = {
      id: 'default-frozen-battlefront',
      imageUrl: FROZEN_BATTLEFRONT_BANNER,
      eyebrow: 'Winter Drop · Squad & Solo Lobbies',
      title: 'Frozen Fire Battlefront',
      subtitle: 'Drop into high-intensity winter battle rooms, secure your squad, and fight for top prizes.',
      ctaLabel: 'Join the Drop',
      modeFilter: 'All',
    };

    const featuredSlides: SlideItem[] = [
      winterShowdownSlide,
      neonWinterSlide,
      winterRoyaleSlide,
      winterTrophySlide,
      frozenSlide,
    ];

    const hasImage = (list: SlideItem[], url: string) => {
      const filename = url.split('/').pop() || url;
      return list.some((s) => s.imageUrl.includes(filename));
    };

    if (fromDb.length >= 2) {
      const missingFeatured = featuredSlides.filter((s) => !hasImage(fromDb, s.imageUrl));
      return [...missingFeatured, ...fromDb];
    }

    const fallbackSlides: SlideItem[] = [
      ...featuredSlides,
      {
        id: 'default-lone-wolf',
        imageUrl: LONE_WOLF_BANNER,
        eyebrow: '1v1 · Lone Wolf Showdown',
        title: 'Lone Wolf 1v1 Duels',
        subtitle: 'Head-to-head single-player duels on Lone Wolf. Prove your aim and claim the pot.',
        ctaLabel: '1v1 Matches',
        modeFilter: '1v1',
      },
    ];

    if (fromDb.length === 1) {
      const missingFallback = fallbackSlides.filter((s) => !hasImage(fromDb, s.imageUrl));
      return [...missingFallback, fromDb[0]];
    }
    return fallbackSlides;
  }, [banners]);

  useEffect(() => {
    if (activeSlide >= slides.length) {
      setActiveSlide(0);
    }
  }, [activeSlide, slides.length]);

  useEffect(() => {
    if (pauseSlider || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [pauseSlider, slides.length]);

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    setPauseSlider(true);
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    const startX = touchStartXRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    setPauseSlider(false);
    if (startX === null || endX === null || slides.length <= 1) return;
    const delta = endX - startX;
    if (Math.abs(delta) < 40) return;
    if (delta < 0) {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    } else {
      setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length);
    }
  };

  const handleSlideCta = (slide: SlideItem) => {
    if (slide.targetTournamentId) {
      const target = tournaments.find((t) => t.id === slide.targetTournamentId);
      if (target) {
        onSelectTournament(target);
        return;
      }
    }
    if (slide.modeFilter) {
      setSelectedMode(slide.modeFilter);
      const section = document.getElementById('home-tournaments');
      section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    onNavigate('tournaments');
  };

  const modeCounts = useMemo(
    () => ({
      All: tournaments.length,
      '1v1': tournaments.filter((t) => isLoneWolfTournament(t)).length,
      Solo: tournaments.filter((t) => !isLoneWolfTournament(t) && t.mode === 'Solo').length,
      Duo: tournaments.filter((t) => !isLoneWolfTournament(t) && t.mode === 'Duo').length,
      Squad: tournaments.filter((t) => !isLoneWolfTournament(t) && t.mode === 'Squad').length,
    }),
    [tournaments],
  );

  const filteredTournaments = useMemo(() => {
    if (selectedMode === 'All') return tournaments.slice(0, 9);
    if (selectedMode === '1v1') {
      return tournaments.filter((t) => isLoneWolfTournament(t)).slice(0, 9);
    }
    return tournaments.filter((t) => !isLoneWolfTournament(t) && t.mode === selectedMode).slice(0, 9);
  }, [selectedMode, tournaments]);

  const homeBadges = normalizePlayerBadges(profile?.badges);
  const homeHasVBadge = hasPlayerVBadge(homeBadges);
  const homeHasProBadge = hasPlayerProBadge(homeBadges);
  const homeHasSpecialEmblem = homeHasVBadge || homeHasProBadge;

  return (
    <div className="space-y-5 sm:space-y-8 pb-4">
      {/* 1. Interactive Arena Banner Slider */}
      <section
        className="relative rounded-2xl overflow-hidden bg-[#0B0B10] border border-white/[0.08] h-[200px] sm:h-[300px] lg:h-[340px]"
        onMouseEnter={() => setPauseSlider(true)}
        onMouseLeave={() => setPauseSlider(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        aria-label="Featured tournament slider"
      >
        <div
          className="flex h-full transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${activeSlide * 100}%)` }}
        >
          {slides.map((slide) => (
            <div key={slide.id} className="relative w-full h-full shrink-0 flex items-end">
              <img
                src={slide.imageUrl}
                alt={slide.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/55 to-black/15" />
              <div className="relative z-10 w-full p-4 sm:p-8 lg:p-10 pb-8 sm:pb-11 flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-4">
                <div className="max-w-xl space-y-1 sm:space-y-2">
                  <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-amber-400">
                    {slide.eyebrow}
                  </p>
                  <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.03] tracking-tight">
                    {slide.title}
                  </h1>
                  <p className="hidden sm:block text-sm text-zinc-300 leading-relaxed line-clamp-2 max-w-lg">
                    {slide.subtitle}
                  </p>
                </div>
                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSlideCta(slide)}
                    className="min-h-[36px] sm:min-h-[44px] px-3.5 sm:px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {slide.ctaLabel}
                    <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Slider Arrows (desktop / tablet) */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length)}
              aria-label="Previous slide"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 border border-white/10 text-white items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveSlide((prev) => (prev + 1) % slides.length)}
              aria-label="Next slide"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 border border-white/10 text-white items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Pagination Dots */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5">
              {slides.map((slide, idx) => (
                <button
                  key={`dot-${slide.id}`}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === activeSlide
                      ? 'w-6 bg-amber-400'
                      : 'w-1.5 bg-white/40 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </section>

      {/* Optional Compact Announcements */}
      {announcements.length > 0 && (
        <section className="rounded-xl bg-[#111118] border border-amber-500/20 px-4 py-3 flex items-start gap-3">
          <Megaphone className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-semibold text-white truncate">
              {announcements[0].title}
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
              {announcements[0].body}
            </p>
          </div>
        </section>
      )}

      {/* 2. Tournaments Section with Solo / Duo / Squad Categories */}
      <section id="home-tournaments" className="space-y-4 scroll-mt-20">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Tournaments
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Pick a category and join a live Free Fire room
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tournaments')}
            className="text-xs sm:text-sm font-medium text-violet-400 hover:text-violet-300 whitespace-nowrap cursor-pointer"
          >
            View all
          </button>
        </div>

        {/* Category Filter Tabs: All / 1v1 / Solo / Duo / Squad */}
        <div
          className="grid grid-cols-5 gap-1.5 sm:flex sm:items-center sm:gap-2.5"
          role="tablist"
          aria-label="Tournament mode categories"
        >
          {MODE_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = selectedMode === cat.id;
            const count = modeCounts[cat.id];
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedMode(cat.id)}
                className={`min-h-[48px] sm:min-h-[44px] sm:min-w-[110px] px-1.5 sm:px-4 rounded-xl border text-[10px] sm:text-sm font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-violet-600 border-violet-500 text-white shadow-[0_0_16px_rgba(124,58,237,0.3)]'
                    : 'bg-[#111118] border-white/[0.08] text-zinc-300 hover:border-white/20 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{cat.label}</span>
                <span
                  className={`hidden sm:inline font-mono-num text-[11px] ${
                    active ? 'text-violet-200' : 'text-zinc-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-80 rounded-2xl bg-[#111118] border border-white/[0.06] animate-pulse"
              />
            ))}
          </div>
        ) : filteredTournaments.length === 0 ? (
          <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-8 sm:p-10 text-center space-y-3">
            <img
              src={ASSETS.emblem}
              alt="JA BATTLE"
              referrerPolicy="no-referrer"
              className="w-20 h-14 rounded-xl mx-auto object-cover border border-amber-400/20"
            />
            <div className="max-w-md mx-auto space-y-1.5">
              <h3 className="font-display text-2xl font-bold text-white">
                {selectedMode === 'All'
                  ? 'No Tournaments Published Yet'
                  : `No ${selectedMode} Tournaments Right Now`}
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {selectedMode === 'All'
                  ? 'Tournaments created from the JA BATTLE Admin Panel appear here in real time.'
                  : 'Check back soon or switch to another category to find open matches.'}
              </p>
            </div>
            {selectedMode !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedMode('All')}
                className="min-h-[40px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-semibold cursor-pointer"
              >
                Show All Tournaments
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTournaments.map((t) => (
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
      </section>

      {/* Signed-in Player Summary Card (with real-time V Badge, Pro Badge & awards) */}
      {profile && (
        <section className="rounded-2xl bg-[#111118] border border-white/[0.08] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative shrink-0">
              <img
                src={profile.photoUrl && isSafeUrl(profile.photoUrl) ? profile.photoUrl : ASSETS.emblem}
                alt={profile.fullName}
                referrerPolicy="no-referrer"
                className={`w-12 h-12 rounded-xl object-cover border ${
                  homeHasSpecialEmblem
                    ? 'border-amber-400/60 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                    : 'border-white/15'
                }`}
              />
              {homeHasVBadge && (
                <BadgeEmblem
                  variant="v"
                  alt="V Badge"
                  title="Golden Crowned V Badge"
                  wrapperClassName="absolute -bottom-1.5 -right-1.5 pointer-events-none"
                  className="w-6 h-6"
                />
              )}
              {homeHasProBadge && (
                <BadgeEmblem
                  variant="pro"
                  alt="Pro Badge"
                  title="Golden Crowned PRO Badge"
                  wrapperClassName={`absolute ${
                    homeHasVBadge ? '-top-1.5 -right-1.5' : '-bottom-1.5 -right-1.5'
                  } pointer-events-none`}
                  className="w-6 h-6"
                />
              )}
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                  {profile.fullName}
                </h2>
                {homeHasVBadge && (
                  <BadgeEmblem variant="v" alt="V Badge" title="V Badge" className="w-5 h-5" />
                )}
                {homeHasProBadge && (
                  <BadgeEmblem variant="pro" alt="Pro Badge" title="Pro Badge" className="w-5 h-5" />
                )}
              </div>
              <p className="text-xs text-amber-400 font-mono-num flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1">
                  IGN: {profile.freeFireIgn || profile.username}
                  {homeHasVBadge && (
                    <BadgeEmblem variant="v" alt="V Badge" title="V Badge" className="w-3.5 h-3.5" compact />
                  )}
                  {homeHasProBadge && (
                    <BadgeEmblem variant="pro" alt="Pro Badge" title="Pro Badge" className="w-3.5 h-3.5" compact />
                  )}
                </span>
                {profile.freeFireUid && (
                  <>
                    <span className="text-zinc-600">·</span>
                    <span className="text-zinc-400">FF UID: {profile.freeFireUid}</span>
                  </>
                )}
              </p>
              {homeBadges.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {homeBadges.slice(0, 4).map((badge, idx) => {
                    const isV = isVBadge(badge);
                    const isPro = isProBadge(badge);
                    const variant = isV ? 'v' : isPro ? 'pro' : null;
                    return (
                      <span
                        key={`home-${badge}-${idx}`}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                          isV
                            ? 'badge-chip-shine v-badge-chip border-orange-400/60 bg-gradient-to-r from-orange-500/20 via-amber-500/15 to-red-500/20 text-amber-100'
                            : isPro
                              ? 'badge-chip-shine pro-badge-chip border-amber-400/55 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-orange-500/15 text-amber-100'
                              : 'border-white/15 bg-white/[0.06] text-zinc-200'
                        }`}
                      >
                        {variant ? (
                          <BadgeEmblem variant={variant} alt="" className="w-3.5 h-3.5" compact />
                        ) : (
                          <Award className="w-3 h-3 text-amber-400 shrink-0" />
                        )}
                        <span className="relative z-10">{badge}</span>
                      </span>
                    );
                  })}
                  {homeBadges.length > 4 && (
                    <span className="text-[11px] text-zinc-400 font-mono-num">
                      +{homeBadges.length - 4} more
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="min-h-[40px] px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Profile
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* Arena Overview Stats */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-4">
          <p className="text-xs text-zinc-400">Total / Open</p>
          <p className="font-mono-num text-xl font-bold text-white mt-1.5">
            {tournaments.length} <span className="text-sm font-normal text-zinc-500">/ {openCount}</span>
          </p>
        </div>
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-4">
          <p className="text-xs text-zinc-400">Live Now</p>
          <p className="font-mono-num text-xl font-bold text-rose-400 mt-1.5">{liveCount}</p>
        </div>
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-4">
          <p className="text-xs text-zinc-400">Upcoming</p>
          <p className="font-mono-num text-xl font-bold text-violet-300 mt-1.5">{upcomingCount}</p>
        </div>
        <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-4">
          <p className="text-xs text-zinc-400">Completed</p>
          <p className="font-mono-num text-xl font-bold text-emerald-400 mt-1.5">{completedCount}</p>
        </div>
      </section>

      {/* Latest Winners + Promo Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-[#111118] border border-white/[0.08] p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-white tracking-tight">Latest Winners</h2>
            <button
              type="button"
              onClick={() => onNavigate('leaderboard')}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Full Leaderboard
            </button>
          </div>
          {topWinners.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Trophy className="w-8 h-8 text-zinc-600 mx-auto" />
              <p className="text-sm text-zinc-400">
                Verified champions appear here once match results are published by the Admin Panel.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {topWinners.slice(0, 5).map((entry, idx) => (
                <div key={entry.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num text-sm font-bold text-amber-400 w-6">#{idx + 1}</span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{entry.freeFireIgn || entry.playerName}</p>
                      <p className="text-xs text-zinc-500">
                        {entry.totalWins} wins · {entry.totalKills} kills
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-amber-300 shrink-0">
                    {formatCurrency(entry.totalEarnings, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden bg-[#111118] border border-white/[0.08] min-h-[240px] flex items-end p-6">
          <img
            src={TOURNAMENT_BANNERS[1]}
            alt="Squad tournament showcase"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/55 to-transparent" />
          <div className="relative z-10 space-y-2">
            <h3 className="font-display text-2xl font-bold text-white leading-tight">Build Your Squad Roster</h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Save Duo and Squad teammates inside your profile for instant one-tap tournament entry.
            </p>
            <button
              type="button"
              onClick={() => (profile ? onNavigate('profile') : onRequireAuth())}
              className="mt-2 min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              Manage Teams
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
