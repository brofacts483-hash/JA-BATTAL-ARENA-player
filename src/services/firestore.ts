import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, isFirestoreOfflineError, OperationType, storage } from '../lib/firebase';
import { normalizeTransactionId, validateFreeFireUid, VALIDATION_LIMITS } from '../lib/constants';
import type {
  Announcement,
  AppSettings,
  Banner,
  DepositRequest,
  LeaderboardEntry,
  LeaderboardPeriod,
  MatchResult,
  NotificationItem,
  PaymentMethod,
  Registration,
  RoomCredentials,
  SupportTicket,
  Team,
  Teammate,
  Tournament,
  UserProfile,
  Wallet,
  WalletTransaction,
  WithdrawalRequest,
} from '../lib/types';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function ensurePlayerProfileAndWallet(
  user: User,
  extra?: { fullName?: string; username?: string; phoneNumber?: string; freeFireUid?: string },
): Promise<UserProfile | null> {
  const userRef = doc(db, 'users', user.uid);
  const walletRef = doc(db, 'wallets', user.uid);
  let currentOp: OperationType = OperationType.GET;
  let currentPath = `users/${user.uid}`;
  const cleanExtraFfUid = (extra?.freeFireUid || '').trim().slice(0, VALIDATION_LIMITS.ffUidMax);
  try {
    const snap = await getDoc(userRef);
    let profile: UserProfile;
    if (!snap.exists()) {
      const display = (extra?.fullName || user.displayName || user.email?.split('@')[0] || 'Player').slice(0, VALIDATION_LIMITS.fullNameMax);
      const rawUser = (extra?.username || user.email?.split('@')[0] || `player_${user.uid.slice(0, 6)}`).replace(/[^a-zA-Z0-9_.\-]/g, '').slice(0, VALIDATION_LIMITS.usernameMax);
      const username = rawUser.length >= 2 ? rawUser : `player_${user.uid.slice(0, 5)}`;
      const payload = {
        uid: user.uid,
        fullName: display,
        username,
        email: (user.email || '').slice(0, 160),
        phoneNumber: (extra?.phoneNumber || user.phoneNumber || '').slice(0, VALIDATION_LIMITS.phoneMax),
        freeFireUid: cleanExtraFfUid,
        freeFireIgn: display.slice(0, VALIDATION_LIMITS.ffIgnMax),
        photoUrl: (user.photoURL || '').slice(0, 500),
        role: 'player' as const,
        accountStatus: 'active' as const,
        walletBalance: 0,
        totalMatches: 0,
        totalWins: 0,
        totalEarnings: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      currentOp = OperationType.WRITE;
      currentPath = `users/${user.uid}`;
      await setDoc(userRef, payload);
      currentOp = OperationType.GET;
      const fresh = await getDoc(userRef);
      profile = fresh.data() as UserProfile;
    } else {
      profile = snap.data() as UserProfile;
      // Handle race where onAuthStateChanged created the doc before signup finished supplying freeFireUid
      if (cleanExtraFfUid && !profile.freeFireUid?.trim()) {
        currentOp = OperationType.UPDATE;
        currentPath = `users/${user.uid}`;
        await updateDoc(userRef, {
          freeFireUid: cleanExtraFfUid,
          updatedAt: serverTimestamp(),
        });
        profile = { ...profile, freeFireUid: cleanExtraFfUid };
      }
    }

    currentOp = OperationType.GET;
    currentPath = `wallets/${user.uid}`;
    const walletSnap = await getDoc(walletRef);
    if (!walletSnap.exists()) {
      currentOp = OperationType.WRITE;
      await setDoc(walletRef, {
        userId: user.uid,
        availableBalance: 0,
        totalDeposited: 0,
        totalWithdrawn: 0,
        totalWinnings: 0,
        totalSpent: 0,
        currency: 'PKR',
        updatedAt: serverTimestamp(),
      });
    }
    return profile;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Skipping profile init while Firestore is temporarily offline; will retry on reconnect.');
      return null;
    }
    handleFirestoreError(error, currentOp, currentPath);
  }
}

export async function updatePlayerProfile(
  uid: string,
  updates: {
    fullName: string;
    username: string;
    phoneNumber: string;
    freeFireUid: string;
    freeFireIgn: string;
    photoUrl?: string;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = {
      fullName: updates.fullName.trim().slice(0, VALIDATION_LIMITS.fullNameMax),
      username: updates.username.trim().slice(0, VALIDATION_LIMITS.usernameMax),
      phoneNumber: updates.phoneNumber.trim().slice(0, VALIDATION_LIMITS.phoneMax),
      freeFireUid: updates.freeFireUid.trim().slice(0, VALIDATION_LIMITS.ffUidMax),
      freeFireIgn: updates.freeFireIgn.trim().slice(0, VALIDATION_LIMITS.ffIgnMax),
      updatedAt: serverTimestamp(),
    };
    if (updates.photoUrl !== undefined) {
      clean.photoUrl = updates.photoUrl.trim().slice(0, 500);
    }
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePlayerFreeFireUid(uid: string, rawFreeFireUid: string): Promise<string> {
  const cleanUid = rawFreeFireUid.trim();
  const validationError = validateFreeFireUid(cleanUid);
  if (validationError) {
    throw new Error(validationError);
  }
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      freeFireUid: cleanUid.slice(0, VALIDATION_LIMITS.ffUidMax),
      updatedAt: serverTimestamp(),
    });
    return cleanUid;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function uploadPlayerImage(uid: string, folder: 'avatars' | 'deposits' | 'results', file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const storagePath = `${folder}/${uid}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, file, { contentType: file.type || 'image/jpeg' });
  return getDownloadURL(storageRef);
}

// ----------------------------------------------------------------------
// Public Catalog Subscriptions & Reads
// ----------------------------------------------------------------------
export function subscribeTournaments(
  onData: (items: Tournament[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'tournaments'),
    where('status', 'in', ['upcoming', 'registration_open', 'registration_closed', 'live', 'completed', 'cancelled']),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as Tournament), id: d.id }));
      items.sort((a, b) => {
        const order: Record<string, number> = {
          live: 0,
          registration_open: 1,
          upcoming: 2,
          registration_closed: 3,
          completed: 4,
          cancelled: 5,
        };
        const diff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
        if (diff !== 0) return diff;
        const tA = a.matchTimestamp?.toMillis?.() ?? 0;
        const tB = b.matchTimestamp?.toMillis?.() ?? 0;
        return tA - tB;
      });
      onData(items);
    },
    (error) => {
      onError(error);
      if (isFirestoreOfflineError(error)) {
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, 'tournaments');
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export async function fetchBanners(): Promise<Banner[]> {
  try {
    const q = query(collection(db, 'banners'), where('active', '==', true), limit(10));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as Banner), id: d.id }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'banners');
  }
}

export async function fetchAnnouncements(): Promise<Announcement[]> {
  try {
    const q = query(collection(db, 'announcements'), where('active', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as Announcement), id: d.id }))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'announcements');
  }
}

export async function fetchAppSettings(): Promise<AppSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'global'));
    return snap.exists() ? (snap.data() as AppSettings) : null;
  } catch {
    return null;
  }
}

export async function fetchPaymentMethods(): Promise<PaymentMethod[]> {
  try {
    const q = query(collection(db, 'paymentMethods'), where('active', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as PaymentMethod), id: d.id }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'paymentMethods');
  }
}

export async function fetchLeaderboard(period: LeaderboardPeriod): Promise<LeaderboardEntry[]> {
  try {
    const q = query(collection(db, 'leaderboard'), where('period', '==', period), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as LeaderboardEntry), id: d.id }))
      .sort((a, b) => b.totalEarnings - a.totalEarnings || b.totalWins - a.totalWins || b.totalKills - a.totalKills);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'leaderboard');
  }
}

// ----------------------------------------------------------------------
// Authenticated Player Subscriptions
// ----------------------------------------------------------------------
export function subscribeUserProfile(uid: string, onData: (profile: UserProfile | null) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => onData(snap.exists() ? (snap.data() as UserProfile) : null),
    (error) => console.error('User profile listener:', error),
  );
}

export function subscribeWallet(uid: string, onData: (wallet: Wallet | null) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'wallets', uid),
    (snap) => onData(snap.exists() ? (snap.data() as Wallet) : null),
    (error) => console.error('Wallet listener:', error),
  );
}

export function subscribeRegistrations(uid: string, onData: (items: Registration[]) => void): Unsubscribe {
  const q = query(collection(db, 'registrations'), where('userId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as Registration), id: d.id }))
        .sort((a, b) => (b.registeredAt?.toMillis?.() ?? 0) - (a.registeredAt?.toMillis?.() ?? 0));
      onData(items);
    },
    (error) => console.error('Registrations listener:', error),
  );
}

export function subscribeNotifications(uid: string, onData: (items: NotificationItem[]) => void): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('userId', 'in', [uid, 'all']), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const nowFallback = Date.now();
      const items = snap.docs
        .map((d) => ({ ...(d.data() as NotificationItem), id: d.id }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? nowFallback) - (a.createdAt?.toMillis?.() ?? nowFallback));
      onData(items);
    },
    (error) => console.error('Notifications listener:', error),
  );
}

export function subscribeRoomCredentials(
  tournamentId: string,
  onData: (creds: RoomCredentials | null, lockedReason: 'locked' | 'not_ready' | null) => void,
): Unsubscribe {
  const credRef = doc(db, 'tournaments', tournamentId, 'roomCredentials', 'details');
  return onSnapshot(
    credRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null, 'not_ready');
      } else {
        onData(snap.data() as RoomCredentials, null);
      }
    },
    () => {
      // Rules intentionally deny access before releaseAt or without confirmed registration
      onData(null, 'locked');
    },
  );
}

export async function fetchPlayerTransactions(uid: string): Promise<WalletTransaction[]> {
  try {
    const q = query(collection(db, 'transactions'), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as WalletTransaction), id: d.id }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'transactions');
  }
}

export async function fetchDepositRequests(uid: string): Promise<DepositRequest[]> {
  try {
    const q = query(collection(db, 'depositRequests'), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as DepositRequest), id: d.id }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'depositRequests');
  }
}

export async function fetchWithdrawalRequests(uid: string): Promise<WithdrawalRequest[]> {
  try {
    const q = query(collection(db, 'withdrawalRequests'), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as WithdrawalRequest), id: d.id }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'withdrawalRequests');
  }
}

export async function fetchPlayerResults(uid: string): Promise<MatchResult[]> {
  try {
    const q = query(collection(db, 'results'), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as MatchResult), id: d.id }))
      .sort((a, b) => (b.submittedAt?.toMillis?.() ?? 0) - (a.submittedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'results');
  }
}

export async function fetchPlayerTeams(uid: string): Promise<Team[]> {
  try {
    const q = query(collection(db, 'teams'), where('captainId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as Team), id: d.id }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'teams');
  }
}

export async function fetchSupportTickets(uid: string): Promise<SupportTicket[]> {
  try {
    const q = query(collection(db, 'supportTickets'), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as SupportTicket), id: d.id }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'supportTickets');
  }
}

// ----------------------------------------------------------------------
// Tournament Registration (Atomic Free & Paid Wallet Join / Cancel)
// ----------------------------------------------------------------------
export async function joinTournament(
  tournament: Tournament,
  profile: UserProfile,
  teamInfo?: { teamId?: string; teamName?: string; teammates?: Teammate[]; playerIgn?: string; playerFfUid?: string },
): Promise<void> {
  const activeUser = auth.currentUser;
  if (!activeUser) {
    throw new Error('Please sign in again before joining a tournament.');
  }
  const uid = activeUser.uid;
  const regId = `${tournament.id}_${uid}`;
  const txId = `entry_${regId}`;
  const regRef = doc(db, 'registrations', regId);
  const tourRef = doc(db, 'tournaments', tournament.id);
  const walletRef = doc(db, 'wallets', uid);
  const userRef = doc(db, 'users', uid);
  const txRef = doc(db, 'transactions', txId);

  try {
    await runTransaction(db, async (tx) => {
      const existingReg = await tx.get(regRef);
      if (existingReg.exists()) {
        throw new Error('You have already registered for this tournament.');
      }
      const tourSnap = await tx.get(tourRef);
      if (!tourSnap.exists()) {
        throw new Error('Tournament no longer exists.');
      }
      const tData = tourSnap.data() as Tournament;
      if (tData.status !== 'registration_open') {
        throw new Error('Registration is not open for this tournament.');
      }
      if (tData.availableSlots <= 0) {
        throw new Error('All slots for this tournament are full.');
      }

      const entryFee = Number(tData.entryFee || 0);
      const isPaid = entryFee > 0;
      let currentBalance = 0;
      let currentSpent = 0;
      let newBalance = 0;

      if (isPaid) {
        const [walletSnap, userSnap] = await Promise.all([
          tx.get(walletRef),
          tx.get(userRef),
        ]);
        if (!userSnap.exists()) {
          throw new Error('Player profile not found. Please reload and try again.');
        }
        const uData = userSnap.data() as UserProfile;
        if (uData.accountStatus && uData.accountStatus !== 'active') {
          throw new Error('Your account is currently restricted from joining tournaments.');
        }
        if (!walletSnap.exists()) {
          throw new Error(`Insufficient wallet balance. Deposit at least ${entryFee} to join.`);
        }
        const wData = walletSnap.data() as Wallet;
        currentBalance = Number(wData.availableBalance || 0);
        currentSpent = Number(wData.totalSpent || 0);
        if (currentBalance < entryFee) {
          throw new Error(`Insufficient wallet balance. You need ${entryFee} to join this tournament.`);
        }
        newBalance = currentBalance - entryFee;
      }

      const resolvedIgn = (teamInfo?.playerIgn?.trim() || profile.freeFireIgn || profile.username).slice(0, 40);
      const resolvedFfUid = (teamInfo?.playerFfUid?.trim() || profile.freeFireUid || '').slice(0, 20);

      const regDoc: Record<string, unknown> = {
        id: regId,
        tournamentId: tournament.id,
        userId: uid,
        tournamentTitle: tData.title.slice(0, 120),
        playerIgn: resolvedIgn,
        playerFfUid: resolvedFfUid,
        mode: tData.mode,
        entryFee,
        paymentStatus: isPaid ? 'paid' : 'free',
        status: 'confirmed',
        registeredAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (teamInfo?.teamId) regDoc.teamId = teamInfo.teamId.slice(0, 128);
      if (teamInfo?.teamName) regDoc.teamName = teamInfo.teamName.slice(0, 60);
      if (teamInfo?.teammates && teamInfo.teammates.length > 0) {
        regDoc.teammates = teamInfo.teammates.slice(0, 4);
      }

      tx.set(regRef, regDoc);
      tx.update(tourRef, {
        availableSlots: increment(-1),
        updatedAt: serverTimestamp(),
      });

      if (isPaid) {
        tx.update(walletRef, {
          availableBalance: newBalance,
          totalSpent: currentSpent + entryFee,
          lastTournamentId: tournament.id,
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          id: txId,
          userId: uid,
          type: 'entry_fee',
          amount: entryFee,
          balanceBefore: currentBalance,
          balanceAfter: newBalance,
          status: 'completed',
          referenceId: regId,
          description: `Entry fee: ${tData.title}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });
        tx.update(userRef, {
          walletBalance: newBalance,
          totalMatches: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already registered') ||
        error.message.includes('not open') ||
        error.message.includes('full') ||
        error.message.includes('Insufficient wallet balance') ||
        error.message.includes('no longer exists') ||
        error.message.includes('profile not found') ||
        error.message.includes('restricted') ||
        error.message.includes('sign in again'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `registrations/${regId}`);
  }
}

export const joinFreeTournament = joinTournament;

export async function cancelFreeRegistration(registration: Registration): Promise<void> {
  const regRef = doc(db, 'registrations', registration.id);
  const tourRef = doc(db, 'tournaments', registration.tournamentId);
  try {
    await runTransaction(db, async (tx) => {
      const regSnap = await tx.get(regRef);
      if (!regSnap.exists()) throw new Error('Registration not found.');
      const tourSnap = await tx.get(tourRef);
      if (!tourSnap.exists()) throw new Error('Tournament not found.');
      tx.update(regRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      tx.update(tourRef, {
        availableSlots: increment(1),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `registrations/${registration.id}`);
  }
}

// ----------------------------------------------------------------------
// Wallet Requests (Deposit / Withdrawal)
// ----------------------------------------------------------------------
export async function createDepositRequest(params: {
  userId: string;
  userName: string;
  methodId: string;
  methodName: string;
  amount: number;
  transactionId: string;
  senderAccount?: string;
  screenshotUrl?: string;
}): Promise<string> {
  const activeUser = auth.currentUser;
  if (!activeUser) {
    throw new Error('Please sign in again before submitting a deposit request.');
  }

  const amount = Number(params.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
    throw new Error('Deposit amount must be between 1 and 1,000,000.');
  }

  const transactionId = (params.transactionId || '').trim().slice(0, 80);
  const trxKey = normalizeTransactionId(transactionId);
  if (transactionId.length < 4 || trxKey.length < 4) {
    throw new Error('Enter a valid Transaction ID with at least 4 letters or numbers.');
  }

  const methodId = (params.methodId || '').trim().slice(0, 128);
  if (!methodId) {
    throw new Error('Please select a valid payment method.');
  }

  const userName =
    (
      params.userName ||
      activeUser.displayName ||
      activeUser.email?.split('@')[0] ||
      'Player'
    )
      .trim()
      .slice(0, 100) || 'Player';

  const methodName = (params.methodName || '').trim().slice(0, 60) || 'Payment Method';
  const senderAccount = (params.senderAccount || '').trim().slice(0, 80);
  const screenshotUrl = (params.screenshotUrl || '').trim().slice(0, 500);

  const id = makeDocId('dep');
  const payload: Record<string, unknown> = {
    id,
    userId: activeUser.uid,
    userName,
    methodId,
    methodName,
    amount,
    transactionId,
    trxKey,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (senderAccount) payload.senderAccount = senderAccount;
  if (screenshotUrl) payload.screenshotUrl = screenshotUrl;

  const trxRef = doc(db, 'usedTransactionIds', trxKey);
  const depRef = doc(db, 'depositRequests', id);

  try {
    await runTransaction(db, async (tx) => {
      let trxSnap;
      try {
        trxSnap = await tx.get(trxRef);
      } catch (readErr) {
        const msg = readErr instanceof Error ? readErr.message.toLowerCase() : String(readErr).toLowerCase();
        if (msg.includes('permission') || msg.includes('insufficient')) {
          throw new Error('This Transaction ID (TRX) has already been used. Duplicate TRX IDs are not accepted.');
        }
        throw readErr;
      }

      if (trxSnap.exists()) {
        throw new Error('This Transaction ID (TRX) has already been used. Duplicate TRX IDs are not accepted.');
      }

      tx.set(trxRef, {
        id: trxKey,
        transactionId,
        depositRequestId: id,
        userId: activeUser.uid,
        createdAt: serverTimestamp(),
      });
      tx.set(depRef, payload);
    });
    return id;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already been used')) {
      throw error;
    }
    const errMsg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (errMsg.includes('already exists')) {
      throw new Error('This Transaction ID (TRX) has already been used. Duplicate TRX IDs are not accepted.');
    }
    console.error('Deposit payload shape:', {
      idLen: id.length,
      trxKeyLen: trxKey.length,
      userIdMatchesAuth: payload.userId === activeUser.uid,
      emailVerified: activeUser.emailVerified,
      userNameLen: userName.length,
      methodIdLen: methodId.length,
      methodNameLen: methodName.length,
      amountValid: Number.isFinite(amount) && amount > 0 && amount <= 1000000,
      transactionIdLen: transactionId.length,
      senderAccountLen: senderAccount.length,
      hasScreenshotUrl: Boolean(screenshotUrl),
      keys: Object.keys(payload),
    });
    handleFirestoreError(error, OperationType.CREATE, `depositRequests/${id}`);
  }
}

export async function checkTransactionIdAvailability(
  rawTrxId: string,
): Promise<'available' | 'duplicate' | 'invalid'> {
  const activeUser = auth.currentUser;
  if (!activeUser) return 'invalid';

  const trxKey = normalizeTransactionId(rawTrxId);
  if (trxKey.length < 4) return 'invalid';

  try {
    const snap = await getDoc(doc(db, 'usedTransactionIds', trxKey));
    return snap.exists() ? 'duplicate' : 'available';
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    // Rules intentionally deny reading another user's usedTransactionIds doc, proving it is already taken
    if (msg.includes('permission') || msg.includes('insufficient')) {
      return 'duplicate';
    }
    return 'available';
  }
}

export async function createWithdrawalRequest(params: {
  userId: string;
  userName: string;
  methodId: string;
  methodName: string;
  amount: number;
  accountTitle: string;
  accountNumber: string;
}): Promise<string> {
  const activeUser = auth.currentUser;
  if (!activeUser) {
    throw new Error('Please sign in again before requesting a withdrawal.');
  }

  const amount = Number(params.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
    throw new Error('Withdrawal amount must be between 1 and 1,000,000.');
  }

  const accountTitle = (params.accountTitle || '').trim().slice(0, 100);
  if (accountTitle.length < 2) {
    throw new Error('Enter a valid account holder name (minimum 2 characters).');
  }

  const accountNumber = (params.accountNumber || '').trim().slice(0, 80);
  if (accountNumber.length < 4) {
    throw new Error('Enter a valid account number or wallet ID (minimum 4 characters).');
  }

  const methodId = (params.methodId || '').trim().slice(0, 128);
  if (!methodId) {
    throw new Error('Please select a valid withdrawal method.');
  }

  const methodName = (params.methodName || '').trim().slice(0, 60) || 'Withdrawal Method';
  const userName =
    (
      params.userName ||
      activeUser.displayName ||
      activeUser.email?.split('@')[0] ||
      'Player'
    )
      .trim()
      .slice(0, 100) || 'Player';

  const id = makeDocId('wd');
  const txId = `wd_${id}`;
  const uid = activeUser.uid;
  const wdRef = doc(db, 'withdrawalRequests', id);
  const walletRef = doc(db, 'wallets', uid);
  const userRef = doc(db, 'users', uid);
  const txRef = doc(db, 'transactions', txId);

  try {
    await runTransaction(db, async (tx) => {
      const [walletSnap, userSnap] = await Promise.all([
        tx.get(walletRef),
        tx.get(userRef),
      ]);

      if (!userSnap.exists()) {
        throw new Error('Player profile not found.');
      }
      const uData = userSnap.data() as UserProfile;
      if (uData.accountStatus !== 'active') {
        throw new Error('Withdrawals are disabled while your account is restricted.');
      }

      if (!walletSnap.exists()) {
        throw new Error('Insufficient wallet balance for this withdrawal.');
      }
      const wData = walletSnap.data() as Wallet;
      const currentBalance = Number(wData.availableBalance || 0);
      const currentWithdrawn = Number(wData.totalWithdrawn || 0);
      if (currentBalance < amount) {
        throw new Error('Withdrawal amount exceeds your available balance.');
      }

      const newBalance = currentBalance - amount;

      tx.set(wdRef, {
        id,
        userId: uid,
        userName,
        methodId,
        methodName,
        amount,
        accountTitle,
        accountNumber,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(walletRef, {
        availableBalance: newBalance,
        totalWithdrawn: currentWithdrawn + amount,
        lastWithdrawalId: id,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        id: txId,
        userId: uid,
        type: 'withdrawal',
        amount,
        balanceBefore: currentBalance,
        balanceAfter: newBalance,
        status: 'pending',
        referenceId: id,
        description: `Withdrawal request: ${methodName} (${accountNumber})`.slice(0, 240),
        createdAt: serverTimestamp(),
      });

      tx.update(userRef, {
        walletBalance: newBalance,
        updatedAt: serverTimestamp(),
      });
    });
    return id;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('exceeds your available balance') ||
        error.message.includes('Insufficient wallet balance') ||
        error.message.includes('account is restricted') ||
        error.message.includes('profile not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `withdrawalRequests/${id}`);
  }
}

// ----------------------------------------------------------------------
// Teams, Support Tickets, Notifications
// ----------------------------------------------------------------------
export async function saveTeam(captainId: string, name: string, mode: 'Duo' | 'Squad', members: Teammate[]): Promise<Team> {
  const id = makeDocId('team');
  const payload = {
    id,
    captainId,
    name: name.trim().slice(0, 60),
    mode,
    members: members.slice(0, 4),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'teams', id), payload);
    const snap = await getDoc(doc(db, 'teams', id));
    return snap.data() as Team;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `teams/${id}`);
  }
}

export async function removeTeam(teamId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'teams', teamId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teams/${teamId}`);
  }
}

export async function createSupportTicket(params: {
  userId: string;
  userName: string;
  subject: string;
  category: SupportTicket['category'];
  message: string;
}): Promise<string> {
  const id = makeDocId('tkt');
  try {
    await setDoc(doc(db, 'supportTickets', id), {
      id,
      userId: params.userId,
      userName: params.userName.slice(0, 100),
      subject: params.subject.trim().slice(0, 120),
      category: params.category,
      message: params.message.trim().slice(0, 1500),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch {
    // Broadcast notifications cannot be mutated by individual players
  }
}
