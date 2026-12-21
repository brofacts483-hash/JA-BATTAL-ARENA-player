import { Timestamp } from 'firebase/firestore';

export type TournamentMode = '1v1' | 'Solo' | 'Duo' | 'Squad';
export type TournamentMap = 'Bermuda' | 'Purgatory' | 'Kalahari' | 'Alpine' | 'NeXTerra' | 'Lone Wolf';
export type TournamentStatus =
  | 'draft'
  | 'upcoming'
  | 'registration_open'
  | 'registration_closed'
  | 'live'
  | 'completed'
  | 'cancelled';

export interface UserProfile {
  uid: string;
  fullName: string;
  username: string;
  email: string;
  phoneNumber?: string;
  freeFireUid?: string;
  freeFireIgn?: string;
  photoUrl?: string;
  fcmToken?: string;
  role: 'player' | 'admin';
  accountStatus: 'active' | 'suspended' | 'banned';
  banReason?: string;
  bannedAt?: Timestamp;
  badges?: string[];
  walletBalance: number;
  totalMatches: number;
  totalWins: number;
  totalEarnings: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type TournamentType = 'standard' | 'survivor' | 'kill_rush';

export interface PositionReward {
  position: number;
  reward: number;
  label?: string;
}

export interface Tournament {
  id: string;
  title: string;
  imageUrl?: string;
  mode: TournamentMode;
  map: TournamentMap;
  matchDate: string;
  matchTime: string;
  matchTimestamp?: Timestamp;
  entryFee: number;
  prizePool: number;
  totalSlots: number;
  availableSlots: number;
  perKillReward: number;
  status: TournamentStatus;
  tournamentType?: TournamentType;
  positionRewards?: PositionReward[] | Record<string, number>;
  rules?: string;
  organizerName: string;
  roomReleaseAt?: Timestamp;
  roomReleased?: boolean;
  cancelDeadlineMinutes?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RoomCredentials {
  tournamentId: string;
  roomId: string;
  roomPassword: string;
  releaseAt: Timestamp;
  note?: string;
  updatedAt: Timestamp;
}

export interface Teammate {
  name: string;
  freeFireUid: string;
  freeFireIgn: string;
}

export interface Registration {
  id: string;
  tournamentId: string;
  userId: string;
  tournamentTitle: string;
  playerIgn?: string;
  playerFfUid?: string;
  mode: TournamentMode;
  teamId?: string;
  teamName?: string;
  teammates?: Teammate[];
  entryFee: number;
  paymentStatus: 'free' | 'paid' | 'refunded';
  status: 'confirmed' | 'cancelled' | 'completed';
  registeredAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Team {
  id: string;
  captainId: string;
  name: string;
  mode: 'Duo' | 'Squad';
  members: Teammate[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MatchResult {
  id: string;
  tournamentId: string;
  tournamentTitle?: string;
  matchId?: string;
  userId: string;
  playerName: string;
  freeFireIgn?: string;
  mode?: TournamentMode;
  map?: TournamentMap;
  position: number;
  kills: number;
  killReward?: number;
  placementReward?: number;
  winningAmount: number;
  outcome: 'pending' | 'winner' | 'runner_up' | 'eliminated' | 'disqualified';
  screenshotUrl?: string;
  published: boolean;
  verified: boolean;
  submittedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Wallet {
  userId: string;
  availableBalance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  totalWinnings: number;
  totalSpent: number;
  currency: string;
  lastTournamentId?: string;
  lastWithdrawalId?: string;
  updatedAt: Timestamp;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: 'deposit' | 'withdrawal' | 'entry_fee' | 'winning' | 'refund';
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  status: 'completed' | 'pending' | 'reversed';
  referenceId?: string;
  description: string;
  createdAt: Timestamp;
}

export interface DepositRequest {
  id: string;
  userId: string;
  userName: string;
  methodId: string;
  methodName: string;
  amount: number;
  transactionId: string;
  trxKey?: string;
  senderAccount?: string;
  screenshotUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface WithdrawalRequest {
  id: string;
  userId: string;
  userName: string;
  methodId: string;
  methodName: string;
  amount: number;
  accountTitle: string;
  accountNumber: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  tournamentId?: string;
  isRead: boolean;
  createdAt: Timestamp;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'high' | 'urgent';
  pinned: boolean;
  active: boolean;
  createdAt: Timestamp;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaLabel?: string;
  targetTournamentId?: string;
  order: number;
  active: boolean;
  createdAt: Timestamp;
}

export interface PaymentMethod {
  id: string;
  name: string;
  type: 'deposit' | 'withdrawal' | 'both';
  accountTitle: string;
  accountNumber: string;
  instructions?: string;
  minAmount: number;
  maxAmount: number;
  active: boolean;
  order: number;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  subject: string;
  category: 'tournament' | 'wallet' | 'room' | 'account' | 'other';
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminReply?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface AppSettings {
  appName: string;
  currencySymbol: string;
  whatsappSupportUrl?: string;
  supportEmail?: string;
  rulesText?: string;
  faqItems?: FaqItem[];
  minDeposit: number;
  minWithdrawal: number;
  cancellationWindowMinutes?: number;
  allowResultScreenshots: boolean;
  updatedAt: Timestamp;
}

export type LeaderboardPeriod = 'daily' | 'weekly' | 'monthly' | 'overall';

export interface LeaderboardEntry {
  id: string;
  userId: string;
  playerName: string;
  freeFireIgn: string;
  photoUrl?: string;
  period: LeaderboardPeriod;
  totalWins: number;
  totalKills: number;
  totalEarnings: number;
  matchesPlayed: number;
  mode?: TournamentMode;
  map?: TournamentMap;
  updatedAt: Timestamp;
}

export type AppTab = 'home' | 'tournaments' | 'matches' | 'wallet' | 'leaderboard' | 'profile';
