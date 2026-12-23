import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Crosshair,
  Home,
  Swords,
  Trophy,
  User as UserIcon,
  Wallet as WalletIcon,
} from 'lucide-react';
import { ASSETS, formatCurrency, hasPlayerProBadge, hasPlayerVBadge } from './lib/constants';
import { BadgeEmblem } from './components/BadgeEmblem';
import { usePWAInstall } from './hooks/usePWAInstall';
import { auth, parseFriendlyError, testConnection } from './lib/firebase';
import {
  ensurePlayerProfileAndWallet,
  fetchAnnouncements,
  fetchAppSettings,
  fetchBanners,
  fetchDepositRequests,
  fetchLeaderboard,
  fetchPaymentMethods,
  fetchPlayerResults,
  fetchPlayerTeams,
  fetchPlayerTransactions,
  fetchSupportTickets,
  fetchWithdrawalRequests,
  markNotificationRead,
  subscribeNotifications,
  subscribeRegistrations,
  subscribeTournaments,
  subscribeUserProfile,
  subscribeWallet,
} from './services/firestore';
import type {
  Announcement,
  AppSettings,
  AppTab,
  Banner,
  DepositRequest,
  LeaderboardEntry,
  MatchResult,
  NotificationItem,
  PaymentMethod,
  Registration,
  SupportTicket,
  Team,
  Tournament,
  UserProfile,
  Wallet,
  WalletTransaction,
  WithdrawalRequest,
} from './lib/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider, useToast } from './components/Toast';
import { AuthView } from './components/AuthView';
import { HomeView } from './components/HomeView';
import { TournamentsView } from './components/TournamentsView';
import { MyMatchesView } from './components/MyMatchesView';
import { WalletView } from './components/WalletView';
import { LeaderboardView } from './components/LeaderboardView';
import { ProfileView } from './components/ProfileView';
import { TournamentDetailModal } from './components/TournamentDetailModal';
import { BannedAccountView } from './components/BannedAccountView';
import { FreeFireUidModal } from './components/FreeFireUidModal';
import { NotificationPopupModal } from './components/NotificationPopupModal';
import { PWAInstallModal } from './components/PWAInstallModal';
import { OfflineIndicator } from './components/OfflineIndicator';

const INSTALL_DISMISSED_SESSION_KEY = 'ja_battle_install_dismissed';

const SEEN_NOTIFS_KEY_PREFIX = 'ja_battle_seen_notifs_';

const TAB_SEO: Record<AppTab, { title: string; description: string }> = {
  home: {
    title: 'JA BATTLE — Free Fire Esports Tournament Arena',
    description:
      'Join 1v1 Lone Wolf, Solo, Duo, and Squad Free Fire tournaments on JA BATTLE. Get live Room IDs, secure wallet payouts, badges, and verified leaderboards.',
  },
  tournaments: {
    title: 'Tournaments — JA BATTLE Free Fire Arena',
    description:
      'Browse live, open, and upcoming 1v1 Lone Wolf, Solo, Duo, and Squad Free Fire custom room tournaments with prize pools and slot counts on JA BATTLE.',
  },
  matches: {
    title: 'My Matches — JA BATTLE Free Fire Arena',
    description:
      'View your registered JA BATTLE matches, unlock scheduled Room ID and Password credentials, and track verified standings.',
  },
  wallet: {
    title: 'Player Wallet — JA BATTLE Free Fire Arena',
    description:
      'Manage your JA BATTLE balance, submit deposits with duplicate TRX protection, request withdrawals, and view your transaction ledger.',
  },
  leaderboard: {
    title: 'Leaderboard — JA BATTLE Free Fire Arena',
    description:
      'See daily, weekly, monthly, and overall top Free Fire players ranked strictly from verified JA BATTLE tournament results.',
  },
  profile: {
    title: 'Player Profile — JA BATTLE Free Fire Arena',
    description:
      'Link your Free Fire UID and IGN, view your V Badge and Pro Badge awards, manage Duo/Squad rosters, and contact support.',
  },
};

function loadSeenNotifIds(uid: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(`${SEEN_NOTIFS_KEY_PREFIX}${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenNotifIds(uid: string, ids: Set<string>): void {
  try {
    const capped = Array.from(ids).slice(-200);
    window.localStorage.setItem(`${SEEN_NOTIFS_KEY_PREFIX}${uid}`, JSON.stringify(capped));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function JaBattleShell() {
  const { showToast } = useToast();

  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [showAuthScreen, setShowAuthScreen] = useState(false);

  // Navigation & selected tournament
  const [tab, setTab] = useState<AppTab>('home');
  const [selectedTournament, setSelectedTournament] = useState<Tournament | null>(null);

  // Public catalog data
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentsLoading, setTournamentsLoading] = useState(true);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [topWinners, setTopWinners] = useState<LeaderboardEntry[]>([]);

  // Authenticated player data
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [deposits, setDeposits] = useState<DepositRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [results, setResults] = useState<MatchResult[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  // Real-time admin notification popup queue
  const [notifPopupQueue, setNotifPopupQueue] = useState<NotificationItem[]>([]);
  const notifInitUidRef = useRef<string | null>(null);
  const knownNotifIdsRef = useRef<Set<string>>(new Set());
  const dismissedNotifIdsRef = useRef<Set<string>>(new Set());
  const initialBacklogIdsRef = useRef<string[]>([]);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [uidPromptSkippedFor, setUidPromptSkippedFor] = useState<string | null>(null);
  const [installDismissed, setInstallDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(INSTALL_DISMISSED_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });

  const handleDismissInstallModal = () => {
    setInstallDismissed(true);
    try {
      window.sessionStorage.setItem(INSTALL_DISMISSED_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const currency = settings?.currencySymbol || 'PKR';
  const walletBalance = wallet?.availableBalance ?? profile?.walletBalance ?? 0;
  const isAccountRestricted = Boolean(
    user &&
      profile &&
      (profile.accountStatus === 'banned' || profile.accountStatus === 'suspended'),
  );

  useEffect(() => {
    if (isAccountRestricted) {
      setSelectedTournament(null);
    }
  }, [isAccountRestricted]);

  // Dynamic canonical URL, OpenGraph URL, and per-tab SEO metadata
  useEffect(() => {
    const seo = TAB_SEO[tab];
    const currentUrl = `${window.location.origin}${window.location.pathname}`;
    const bannerUrl = `${window.location.origin}/assets/aistudio/JA_Battle_Arena_Tournament_Banner_f2d1425f.png`;

    document.title = seo.title;

    const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setMeta('name', 'description', seo.description);
    setMeta('property', 'og:title', seo.title);
    setMeta('property', 'og:description', seo.description);
    setMeta('property', 'og:url', currentUrl);
    setMeta('property', 'og:image', bannerUrl);
    setMeta('name', 'twitter:title', seo.title);
    setMeta('name', 'twitter:description', seo.description);
    setMeta('name', 'twitter:image', bannerUrl);

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', currentUrl);
  }, [tab]);

  // Initial connection check + Auth listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (fbUser) {
        void ensurePlayerProfileAndWallet(fbUser).catch((err) =>
          console.error('Profile init failed:', err),
        );
      }
      if (!fbUser) {
        setProfile(null);
        setWallet(null);
        setRegistrations([]);
        setNotifications([]);
        setNotifPopupQueue([]);
        notifInitUidRef.current = null;
        knownNotifIdsRef.current = new Set();
        dismissedNotifIdsRef.current = new Set();
        initialBacklogIdsRef.current = [];
        setTransactions([]);
        setDeposits([]);
        setWithdrawals([]);
        setResults([]);
        setTeams([]);
        setTickets([]);
      }
    });
    return unsub;
  }, []);

  // Load public catalog once + subscribe to live tournaments
  const loadPublicContent = useCallback(async () => {
    try {
      const [bData, aData, sData, lbData] = await Promise.all([
        fetchBanners().catch(() => [] as Banner[]),
        fetchAnnouncements().catch(() => [] as Announcement[]),
        fetchAppSettings().catch(() => null),
        fetchLeaderboard('overall').catch(() => [] as LeaderboardEntry[]),
      ]);
      setBanners(bData);
      setAnnouncements(aData);
      setSettings(sData);
      setTopWinners(lbData);
    } catch {
      // Errors surfaced gracefully via empty states
    }
  }, []);

  useEffect(() => {
    void loadPublicContent();
    const unsub = subscribeTournaments(
      (items) => {
        setTournaments(items);
        setTournamentsLoading(false);
        setSelectedTournament((prev) =>
          prev ? items.find((i) => i.id === prev.id) ?? prev : null,
        );
      },
      () => {
        setTournamentsLoading(false);
      },
    );
    return unsub;
  }, [loadPublicContent]);

  // Authenticated realtime subscriptions
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubProfile = subscribeUserProfile(uid, setProfile);
    const unsubWallet = subscribeWallet(uid, setWallet);
    const unsubRegs = subscribeRegistrations(uid, setRegistrations);
    const unsubNotifs = subscribeNotifications(uid, (items) => {
      setNotifications(items);

      if (notifInitUidRef.current !== uid) {
        notifInitUidRef.current = uid;
        const dismissed = loadSeenNotifIds(uid);
        dismissedNotifIdsRef.current = dismissed;
        knownNotifIdsRef.current = new Set(items.map((n) => n.id));

        const unread = items.filter((n) => n.isRead !== true && !dismissed.has(n.id));
        if (unread.length > 0) {
          initialBacklogIdsRef.current = unread.slice(1).map((n) => n.id);
          setNotifPopupQueue([unread[0]]);
        } else {
          initialBacklogIdsRef.current = [];
          setNotifPopupQueue([]);
        }
        return;
      }

      const incoming = items.filter((n) => !knownNotifIdsRef.current.has(n.id));
      incoming.forEach((n) => knownNotifIdsRef.current.add(n.id));
      const fresh = incoming.filter((n) => n.isRead !== true && !dismissedNotifIdsRef.current.has(n.id));
      const activeById = new Map(items.map((n) => [n.id, n]));

      setNotifPopupQueue((prev) => {
        const kept = prev
          .map((item) => activeById.get(item.id))
          .filter((item): item is NotificationItem => item !== undefined && item.isRead !== true && !dismissedNotifIdsRef.current.has(item.id));
        if (fresh.length === 0) return kept;
        const keptIds = new Set(kept.map((item) => item.id));
        const additions = fresh.filter((item) => !keptIds.has(item.id));
        // Show newly arrived admin notifications immediately at the front of the queue
        return [...additions, ...kept];
      });
    });
    return () => {
      unsubProfile();
      unsubWallet();
      unsubRegs();
      unsubNotifs();
    };
  }, [authReady, uid]);

  // One-time player fetches (wallet ledger, methods, results, teams, tickets)
  const refreshPlayerData = useCallback(async () => {
    if (!uid) return;
    const [pm, tx, dep, wd, res, tm, tk] = await Promise.all([
      fetchPaymentMethods().catch(() => [] as PaymentMethod[]),
      fetchPlayerTransactions(uid).catch(() => [] as WalletTransaction[]),
      fetchDepositRequests(uid).catch(() => [] as DepositRequest[]),
      fetchWithdrawalRequests(uid).catch(() => [] as WithdrawalRequest[]),
      fetchPlayerResults(uid).catch(() => [] as MatchResult[]),
      fetchPlayerTeams(uid).catch(() => [] as Team[]),
      fetchSupportTickets(uid).catch(() => [] as SupportTicket[]),
    ]);
    setPaymentMethods(pm);
    setTransactions(tx);
    setDeposits(dep);
    setWithdrawals(wd);
    setResults(res);
    setTeams(tm);
    setTickets(tk);
  }, [uid]);

  useEffect(() => {
    if (!authReady || !uid) return;
    void refreshPlayerData();
  }, [authReady, uid, refreshPlayerData]);

  // Retry Firestore initialization and fetches when connectivity returns
  useEffect(() => {
    const handleOnline = () => {
      void testConnection();
      void loadPublicContent();
      if (user) {
        void ensurePlayerProfileAndWallet(user).catch((err) =>
          console.error('Profile init failed:', err),
        );
        void refreshPlayerData();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [user, loadPublicContent, refreshPlayerData]);

  if (showAuthScreen) {
    return (
      <AuthView
        onSuccess={() => setShowAuthScreen(false)}
        onProfileReady={(created) => setProfile(created)}
        onCancel={() => setShowAuthScreen(false)}
      />
    );
  }

  if (isAccountRestricted && profile) {
    return (
      <BannedAccountView
        profile={profile}
        settings={settings}
        onSignOut={async () => {
          await signOut(auth);
          setTab('home');
        }}
      />
    );
  }

  const desktopNav: Array<{ id: AppTab; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'tournaments', label: 'Tournaments' },
    { id: 'matches', label: 'My Matches' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'wallet', label: 'Wallet' },
  ];

  const mobileNav: Array<{ id: AppTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'tournaments', label: 'Tournaments', icon: Crosshair },
    { id: 'matches', label: 'My Matches', icon: Swords },
    { id: 'wallet', label: 'Wallet', icon: WalletIcon },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const selectedRegistration = selectedTournament
    ? registrations.find((r) => r.tournamentId === selectedTournament.id && r.status !== 'cancelled')
    : undefined;

  const showFreeFireUidPrompt = Boolean(
    user &&
      profile &&
      !isAccountRestricted &&
      !showAuthScreen &&
      !profile.freeFireUid?.trim() &&
      uidPromptSkippedFor !== user.uid,
  );
  const showInstallModal =
    !isInstalled && !installDismissed && !showAuthScreen && !isAccountRestricted && !showFreeFireUidPrompt;
  const activePopup =
    !isAccountRestricted &&
    !showAuthScreen &&
    !showFreeFireUidPrompt &&
    !showInstallModal &&
    notifPopupQueue.length > 0
      ? notifPopupQueue[0]
      : null;
  const popupMatchingTournament = activePopup?.tournamentId
    ? tournaments.find((t) => t.id === activePopup.tournamentId) ?? null
    : null;

  const handleDismissActivePopup = () => {
    if (!activePopup || !uid) return;
    dismissedNotifIdsRef.current.add(activePopup.id);
    if (initialBacklogIdsRef.current.length > 0) {
      initialBacklogIdsRef.current.forEach((id) => dismissedNotifIdsRef.current.add(id));
      initialBacklogIdsRef.current = [];
    }
    saveSeenNotifIds(uid, dismissedNotifIdsRef.current);
    if (activePopup.userId === uid && !activePopup.isRead) {
      void markNotificationRead(activePopup.id);
    }
    setNotifPopupQueue((prev) => prev.filter((item) => item.id !== activePopup.id));
  };

  const handleDismissAllPopups = () => {
    if (!uid) return;
    notifPopupQueue.forEach((item) => {
      dismissedNotifIdsRef.current.add(item.id);
      if (item.userId === uid && !item.isRead) {
        void markNotificationRead(item.id);
      }
    });
    if (initialBacklogIdsRef.current.length > 0) {
      initialBacklogIdsRef.current.forEach((id) => dismissedNotifIdsRef.current.add(id));
      initialBacklogIdsRef.current = [];
    }
    saveSeenNotifIds(uid, dismissedNotifIdsRef.current);
    setNotifPopupQueue([]);
  };

  const handlePopupAction = (action: 'tournament' | 'wallet' | 'matches' | 'profile') => {
    const targetTournament = popupMatchingTournament;
    handleDismissActivePopup();
    if (action === 'tournament' && targetTournament) {
      setSelectedTournament(targetTournament);
    } else if (action === 'wallet') {
      setTab('wallet');
    } else if (action === 'matches') {
      setTab('matches');
    } else if (action === 'profile') {
      setTab('profile');
    }
  };

  return (
    <div className="min-h-dvh bg-[#09090D] text-[#F4F4F6] flex flex-col">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 pt-safe bg-[#09090D]/92 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-14 md:h-16 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setTab('home')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={ASSETS.emblem}
              alt="JA BATTLE"
              referrerPolicy="no-referrer"
              className="w-10 h-7 sm:w-12 sm:h-8 rounded-lg object-cover border border-amber-400/30"
            />
            <span className="font-display text-lg sm:text-xl font-bold tracking-wide text-white">JA BATTLE</span>
          </button>

          {/* Zone 2: 5 concise single-line text links (Desktop) */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {desktopNav.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                  tab === item.id
                    ? 'text-white border-violet-500'
                    : 'text-zinc-400 hover:text-white border-transparent'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Top-right Wallet Balance + Profile / Sign In */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => (user ? setTab('wallet') : setShowAuthScreen(true))}
              aria-label="Wallet balance"
              className="min-h-[36px] md:min-h-[40px] px-2.5 sm:px-3.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-[11px] sm:text-xs font-bold font-mono-num transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer"
            >
              <WalletIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
              <span className="max-w-[96px] sm:max-w-none truncate">{formatCurrency(walletBalance, currency)}</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setTab('profile')}
                className="hidden md:inline-flex min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 items-center gap-1.5 cursor-pointer"
              >
                <span>{profile?.username || 'Profile'}</span>
                {hasPlayerVBadge(profile?.badges) && (
                  <BadgeEmblem variant="v" className="w-4 h-4" alt="V Badge" title="V Badge" compact />
                )}
                {hasPlayerProBadge(profile?.badges) && (
                  <BadgeEmblem variant="pro" className="w-4 h-4" alt="Pro Badge" title="Pro Badge" compact />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthScreen(true)}
                className="min-h-[36px] md:min-h-[40px] px-3 sm:px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 pt-4 sm:pt-7 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-12">
        {tab === 'home' && (
          <HomeView
            profile={profile}
            wallet={wallet}
            tournaments={tournaments}
            registrations={registrations}
            banners={banners}
            announcements={announcements}
            topWinners={topWinners}
            currency={currency}
            loading={tournamentsLoading}
            onSelectTournament={setSelectedTournament}
            onNavigate={setTab}
            onRequireAuth={() => setShowAuthScreen(true)}
          />
        )}

        {tab === 'tournaments' && (
          <TournamentsView
            tournaments={tournaments}
            registrations={registrations}
            currency={currency}
            loading={tournamentsLoading}
            onSelectTournament={setSelectedTournament}
          />
        )}

        {tab === 'matches' && (
          <MyMatchesView
            isAuthenticated={Boolean(user)}
            tournaments={tournaments}
            registrations={registrations}
            results={results}
            currency={currency}
            onSelectTournament={setSelectedTournament}
            onRequireAuth={() => setShowAuthScreen(true)}
            onBrowseTournaments={() => setTab('tournaments')}
          />
        )}

        {tab === 'wallet' && (
          <WalletView
            profile={profile}
            wallet={wallet}
            paymentMethods={paymentMethods}
            transactions={transactions}
            deposits={deposits}
            withdrawals={withdrawals}
            currency={currency}
            minDeposit={settings?.minDeposit ?? 100}
            minWithdrawal={settings?.minWithdrawal ?? 300}
            onRefresh={() => void refreshPlayerData()}
            onRequireAuth={() => setShowAuthScreen(true)}
          />
        )}

        {tab === 'leaderboard' && <LeaderboardView currency={currency} />}

        {tab === 'profile' && (
          <ProfileView
            profile={profile}
            settings={settings}
            teams={teams}
            tickets={tickets}
            notifications={notifications}
            currency={currency}
            onRequireAuth={() => setShowAuthScreen(true)}
            onRefresh={() => void refreshPlayerData()}
          />
        )}
      </main>

      {/* Desktop Footer */}
      <footer className="hidden md:block border-t border-white/[0.06] py-6">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-zinc-500">
          <span>JA BATTLE · Free Fire Esports Tournament Platform</span>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className="hover:text-zinc-300 transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <Trophy className="w-3.5 h-3.5" />
            Rules &amp; Support
          </button>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 min-h-[60px] pt-1 pb-[max(0.45rem,env(safe-area-inset-bottom))] bg-[#0C0C12]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-5 items-center"
      >
        {mobileNav.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-amber-400' : 'text-zinc-500 active:text-zinc-200'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-amber-400"
                />
              )}
              <Icon className="w-[19px] h-[19px]" />
              <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Tournament Detail Sheet / Modal */}
      {selectedTournament && (
        <TournamentDetailModal
          tournament={selectedTournament}
          profile={profile}
          walletBalance={wallet?.availableBalance ?? profile?.walletBalance ?? 0}
          registration={selectedRegistration}
          savedTeams={teams}
          currency={currency}
          onClose={() => setSelectedTournament(null)}
          onRequireAuth={() => {
            setSelectedTournament(null);
            setShowAuthScreen(true);
          }}
          onGoToWallet={() => {
            setSelectedTournament(null);
            setTab('wallet');
          }}
          onJoinedPaid={() => void refreshPlayerData()}
        />
      )}

      {/* Real-time Admin Notification Popup */}
      {activePopup && (
        <NotificationPopupModal
          notification={activePopup}
          queueIndex={1}
          queueTotal={notifPopupQueue.length}
          hasMatchingTournament={Boolean(popupMatchingTournament)}
          onDismiss={handleDismissActivePopup}
          onDismissAll={handleDismissAllPopups}
          onAction={handlePopupAction}
        />
      )}
      {/* Prompt signed-in users without a Free Fire UID to add one */}
      {showFreeFireUidPrompt && user && (
        <FreeFireUidModal
          uid={user.uid}
          onSaved={(savedUid) => {
            setProfile((prev) => (prev ? { ...prev, freeFireUid: savedUid } : prev));
          }}
          onSkip={() => setUidPromptSkippedFor(user.uid)}
        />
      )}

      {/* App Install Popup (Install / Cancel) */}
      <PWAInstallModal
        open={showInstallModal}
        isInstallable={isInstallable}
        isIOS={isIOS}
        onInstall={install}
        onCancel={handleDismissInstallModal}
      />

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <JaBattleShell />
      </ToastProvider>
    </ErrorBoundary>
  );
}
