import * as admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

admin.initializeApp();

const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || 'ai-studio-89a66bda-14ce-421f-9bd6-90a886b3926e';
const db = getFirestore(DATABASE_ID);
const BOOTSTRAP_ADMIN_EMAIL = 'brofacts483@gmail.com';

async function assertAdmin(auth?: { uid: string; token: Record<string, unknown> }): Promise<string> {
  if (!auth?.uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  const emailVerified = auth.token.email_verified === true;
  const email = typeof auth.token.email === 'string' ? auth.token.email.toLowerCase() : '';
  if (emailVerified && email === BOOTSTRAP_ADMIN_EMAIL) {
    return auth.uid;
  }
  const adminDoc = await db.collection('adminUsers').doc(auth.uid).get();
  if (!adminDoc.exists || !emailVerified) {
    throw new HttpsError('permission-denied', 'Verified administrator privileges required.');
  }
  return auth.uid;
}

async function sendUserNotification(params: {
  userId: string;
  title: string;
  message: string;
  type: string;
  tournamentId?: string;
}): Promise<void> {
  const notifRef = db.collection('notifications').doc();
  await notifRef.set({
    id: notifRef.id,
    userId: params.userId,
    title: params.title.slice(0, 120),
    message: params.message.slice(0, 500),
    type: params.type,
    ...(params.tournamentId ? { tournamentId: params.tournamentId } : {}),
    isRead: false,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  // Push via FCM if user has a registered device token
  const userSnap = await db.collection('users').doc(params.userId).get();
  const fcmToken = userSnap.data()?.fcmToken;
  if (typeof fcmToken === 'string' && fcmToken.length > 10) {
    await admin.messaging().send({
      token: fcmToken,
      notification: { title: params.title, body: params.message },
      data: { type: params.type, tournamentId: params.tournamentId || '' },
    }).catch((err) => console.warn('FCM send skipped:', err.message));
  }
}

/**
 * Atomic Paid Tournament Registration (called by Player App)
 * Deducts entryFee server-side, writes immutable transaction ledger,
 * creates deterministic registration, and decrements availableSlots.
 */
export const joinPaidTournament = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid || request.auth?.token.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'Verified sign-in required.');
  }

  const tournamentId = String(request.data?.tournamentId || '').trim();
  const teamName = request.data?.teamName ? String(request.data.teamName).slice(0, 60) : undefined;
  const teammates = Array.isArray(request.data?.teammates) ? request.data.teammates.slice(0, 4) : [];

  if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(tournamentId)) {
    throw new HttpsError('invalid-argument', 'Invalid tournament ID.');
  }

  const regId = `${tournamentId}_${uid}`;
  const regRef = db.collection('registrations').doc(regId);
  const tourRef = db.collection('tournaments').doc(tournamentId);
  const walletRef = db.collection('wallets').doc(uid);
  const userRef = db.collection('users').doc(uid);

  await db.runTransaction(async (tx) => {
    const [regSnap, tourSnap, walletSnap, userSnap] = await Promise.all([
      tx.get(regRef),
      tx.get(tourRef),
      tx.get(walletRef),
      tx.get(userRef),
    ]);

    if (regSnap.exists) throw new HttpsError('already-exists', 'Already registered for this tournament.');
    if (!tourSnap.exists) throw new HttpsError('not-found', 'Tournament not found.');
    if (!userSnap.exists) throw new HttpsError('failed-precondition', 'Player profile missing.');

    const tour = tourSnap.data()!;
    const entryFee = Number(tour.entryFee || 0);
    if (tour.status !== 'registration_open') throw new HttpsError('failed-precondition', 'Registration is closed.');
    if (Number(tour.availableSlots || 0) <= 0) throw new HttpsError('resource-exhausted', 'Tournament is full.');

    const currentBalance = Number(walletSnap.data()?.availableBalance || 0);
    if (currentBalance < entryFee) {
      throw new HttpsError('failed-precondition', 'Insufficient wallet balance.');
    }

    const newBalance = currentBalance - entryFee;
    const now = admin.firestore.FieldValue.serverTimestamp();

    tx.set(walletRef, {
      userId: uid,
      availableBalance: newBalance,
      totalSpent: admin.firestore.FieldValue.increment(entryFee),
      updatedAt: now,
    }, { merge: true });

    tx.update(userRef, {
      walletBalance: newBalance,
      totalMatches: admin.firestore.FieldValue.increment(1),
      updatedAt: now,
    });

    const txRef = db.collection('transactions').doc();
    tx.set(txRef, {
      id: txRef.id,
      userId: uid,
      type: 'entry_fee',
      amount: entryFee,
      balanceBefore: currentBalance,
      balanceAfter: newBalance,
      status: 'completed',
      referenceId: regId,
      description: `Entry fee for ${tour.title}`,
      createdAt: now,
    });

    tx.set(regRef, {
      id: regId,
      tournamentId,
      userId: uid,
      tournamentTitle: tour.title,
      playerIgn: userSnap.data()?.freeFireIgn || userSnap.data()?.username || '',
      playerFfUid: userSnap.data()?.freeFireUid || '',
      mode: tour.mode,
      ...(teamName ? { teamName } : {}),
      ...(teammates.length ? { teammates } : {}),
      entryFee,
      paymentStatus: entryFee === 0 ? 'free' : 'paid',
      status: 'confirmed',
      registeredAt: now,
      updatedAt: now,
    });

    tx.update(tourRef, {
      availableSlots: admin.firestore.FieldValue.increment(-1),
      updatedAt: now,
    });
  });

  await sendUserNotification({
    userId: uid,
    title: 'Tournament Joined',
    message: 'Your registration is confirmed. Room credentials will unlock at the scheduled release time.',
    type: 'tournament_joined',
    tournamentId,
  });

  return { ok: true, registrationId: regId, databaseId: DATABASE_ID };
});

/**
 * Admin Action: Approve Deposit Request & Credit Wallet Atomically
 */
export const approveDeposit = onCall(async (request) => {
  const adminUid = await assertAdmin(request.auth);
  const depositId = String(request.data?.depositId || '').trim();
  const adminNote = String(request.data?.adminNote || '').slice(0, 300);

  const depRef = db.collection('depositRequests').doc(depositId);
  let targetUserId = '';
  let creditedAmount = 0;

  await db.runTransaction(async (tx) => {
    const depSnap = await tx.get(depRef);
    if (!depSnap.exists) throw new HttpsError('not-found', 'Deposit request not found.');
    const dep = depSnap.data()!;
    if (dep.status !== 'pending') throw new HttpsError('failed-precondition', 'Deposit request already processed.');

    targetUserId = String(dep.userId);
    creditedAmount = Number(dep.amount || 0);
    if (creditedAmount <= 0) throw new HttpsError('invalid-argument', 'Invalid deposit amount.');

    const walletRef = db.collection('wallets').doc(targetUserId);
    const userRef = db.collection('users').doc(targetUserId);
    const walletSnap = await tx.get(walletRef);
    const before = Number(walletSnap.data()?.availableBalance || 0);
    const after = before + creditedAmount;
    const now = admin.firestore.FieldValue.serverTimestamp();

    tx.update(depRef, { status: 'approved', adminNote, updatedAt: now });
    tx.set(walletRef, {
      userId: targetUserId,
      availableBalance: after,
      totalDeposited: admin.firestore.FieldValue.increment(creditedAmount),
      updatedAt: now,
    }, { merge: true });
    tx.update(userRef, { walletBalance: after, updatedAt: now });

    const txRef = db.collection('transactions').doc();
    tx.set(txRef, {
      id: txRef.id,
      userId: targetUserId,
      type: 'deposit',
      amount: creditedAmount,
      balanceBefore: before,
      balanceAfter: after,
      status: 'completed',
      referenceId: depositId,
      description: `Deposit approved (${dep.methodName} · TRX ${dep.transactionId})`,
      createdAt: now,
    });

    const logRef = db.collection('auditLogs').doc();
    tx.set(logRef, {
      id: logRef.id,
      actorUid: adminUid,
      action: 'approve_deposit',
      targetPath: `depositRequests/${depositId}`,
      createdAt: now,
    });
  });

  await sendUserNotification({
    userId: targetUserId,
    title: 'Deposit Approved',
    message: `Your deposit of ${creditedAmount} has been credited to your wallet.`,
    type: 'deposit_approved',
  });

  return { ok: true };
});

/**
 * Admin Action: Approve Withdrawal Request & Deduct Wallet Atomically
 */
export const approveWithdrawal = onCall(async (request) => {
  const adminUid = await assertAdmin(request.auth);
  const withdrawalId = String(request.data?.withdrawalId || '').trim();
  const adminNote = String(request.data?.adminNote || '').slice(0, 300);

  const wdRef = db.collection('withdrawalRequests').doc(withdrawalId);
  let targetUserId = '';
  let amount = 0;

  await db.runTransaction(async (tx) => {
    const wdSnap = await tx.get(wdRef);
    if (!wdSnap.exists) throw new HttpsError('not-found', 'Withdrawal request not found.');
    const wd = wdSnap.data()!;
    if (wd.status !== 'pending') throw new HttpsError('failed-precondition', 'Request already processed.');

    targetUserId = String(wd.userId);
    amount = Number(wd.amount || 0);

    const walletRef = db.collection('wallets').doc(targetUserId);
    const userRef = db.collection('users').doc(targetUserId);
    const walletSnap = await tx.get(walletRef);
    const before = Number(walletSnap.data()?.availableBalance || 0);
    if (before < amount) throw new HttpsError('failed-precondition', 'Insufficient player balance.');

    const after = before - amount;
    const now = admin.firestore.FieldValue.serverTimestamp();

    tx.update(wdRef, { status: 'approved', adminNote, updatedAt: now });
    tx.update(walletRef, {
      availableBalance: after,
      totalWithdrawn: admin.firestore.FieldValue.increment(amount),
      updatedAt: now,
    });
    tx.update(userRef, { walletBalance: after, updatedAt: now });

    const txRef = db.collection('transactions').doc();
    tx.set(txRef, {
      id: txRef.id,
      userId: targetUserId,
      type: 'withdrawal',
      amount,
      balanceBefore: before,
      balanceAfter: after,
      status: 'completed',
      referenceId: withdrawalId,
      description: `Withdrawal sent via ${wd.methodName}`,
      createdAt: now,
    });

    const logRef = db.collection('auditLogs').doc();
    tx.set(logRef, {
      id: logRef.id,
      actorUid: adminUid,
      action: 'approve_withdrawal',
      targetPath: `withdrawalRequests/${withdrawalId}`,
      createdAt: now,
    });
  });

  await sendUserNotification({
    userId: targetUserId,
    title: 'Withdrawal Approved',
    message: `Your withdrawal of ${amount} has been processed.`,
    type: 'withdrawal_approved',
  });

  return { ok: true };
});
