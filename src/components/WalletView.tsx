import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  History,
  Loader2,
  Wallet as WalletIcon,
} from 'lucide-react';
import { formatCurrency, normalizeTransactionId } from '../lib/constants';
import { parseFriendlyError } from '../lib/firebase';
import {
  checkTransactionIdAvailability,
  createDepositRequest,
  createWithdrawalRequest,
} from '../services/firestore';
import type {
  DepositRequest,
  PaymentMethod,
  UserProfile,
  Wallet,
  WalletTransaction,
  WithdrawalRequest,
} from '../lib/types';
import { useToast } from './Toast';

interface WalletViewProps {
  profile: UserProfile | null;
  wallet: Wallet | null;
  paymentMethods: PaymentMethod[];
  transactions: WalletTransaction[];
  deposits: DepositRequest[];
  withdrawals: WithdrawalRequest[];
  currency: string;
  minDeposit: number;
  minWithdrawal: number;
  onRefresh: () => void;
  onRequireAuth: () => void;
}

type WalletTab = 'history' | 'deposit' | 'withdraw';

export function WalletView({
  profile,
  wallet,
  paymentMethods,
  transactions,
  deposits,
  withdrawals,
  currency,
  minDeposit,
  minWithdrawal,
  onRefresh,
  onRequireAuth,
}: WalletViewProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<WalletTab>('history');
  const [submitting, setSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Deposit form
  const depositMethods = paymentMethods.filter((m) => m.type === 'deposit' || m.type === 'both');
  const withdrawMethods = paymentMethods.filter((m) => m.type === 'withdrawal' || m.type === 'both');
  const [depMethodId, setDepMethodId] = useState('');
  const [depAmount, setDepAmount] = useState('');
  const [depTxId, setDepTxId] = useState('');
  const [depSender, setDepSender] = useState('');
  const [trxStatus, setTrxStatus] = useState<'idle' | 'checking' | 'available' | 'duplicate'>('idle');

  // Withdrawal form
  const [wdMethodId, setWdMethodId] = useState('');
  const [wdAmount, setWdAmount] = useState('');
  const [wdAccountTitle, setWdAccountTitle] = useState('');
  const [wdAccountNumber, setWdAccountNumber] = useState('');

  // Live automatic duplicate TRX ID detection (instant local check + debounced Firestore lookup)
  useEffect(() => {
    if (!profile) {
      setTrxStatus('idle');
      return;
    }
    const trxKey = normalizeTransactionId(depTxId);
    if (trxKey.length < 4) {
      setTrxStatus('idle');
      return;
    }

    const existsLocally = deposits.some(
      (d) => (d.trxKey || normalizeTransactionId(d.transactionId)) === trxKey,
    );
    if (existsLocally) {
      setTrxStatus('duplicate');
      return;
    }

    let cancelled = false;
    setTrxStatus('checking');
    const timer = window.setTimeout(() => {
      void checkTransactionIdAvailability(depTxId).then((result) => {
        if (cancelled) return;
        if (result === 'duplicate') {
          setTrxStatus('duplicate');
        } else if (result === 'available') {
          setTrxStatus('available');
        } else {
          setTrxStatus('idle');
        }
      });
    }, 550);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [depTxId, deposits, profile]);

  const activeBalance = wallet?.availableBalance ?? profile?.walletBalance ?? 0;
  const selectedDepMethod = depositMethods.find((m) => m.id === depMethodId) ?? depositMethods[0];
  const selectedWdMethod = withdrawMethods.find((m) => m.id === wdMethodId) ?? withdrawMethods[0];

  if (!profile) {
    return (
      <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-10 text-center space-y-4">
        <WalletIcon className="w-10 h-10 text-amber-400 mx-auto" />
        <div className="max-w-md mx-auto space-y-1.5">
          <h1 className="font-display text-3xl font-bold text-white">Player Wallet</h1>
          <p className="text-sm text-zinc-400">
            Sign in to submit deposit proofs, request withdrawals, and review your immutable transaction ledger.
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

  const copyAccount = async (val: string, id: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(id);
      showToast('Account number copied.', 'success');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      showToast('Unable to copy automatically.', 'error');
    }
  };

  const handleDepositSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDepMethod) {
      showToast('No active payment method configured by admin yet.', 'error');
      return;
    }
    const amt = Number(depAmount);
    const effectiveMin = Math.max(1, minDeposit);
    if (!Number.isFinite(amt) || amt < effectiveMin) {
      showToast(`Minimum deposit is ${formatCurrency(effectiveMin, currency)}.`, 'error');
      return;
    }
    if (amt > 1000000) {
      showToast(`Maximum single deposit is ${formatCurrency(1000000, currency)}.`, 'error');
      return;
    }
    if (depTxId.trim().length < 4 || normalizeTransactionId(depTxId).length < 4) {
      showToast('Enter a valid Transaction ID with at least 4 letters or numbers.', 'error');
      return;
    }
    if (trxStatus === 'duplicate') {
      showToast('Duplicate TRX ID detected. Each Transaction ID can only be used once.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await createDepositRequest({
        userId: profile.uid,
        userName:
          profile.fullName?.trim() ||
          profile.username?.trim() ||
          profile.email?.split('@')[0] ||
          'Player',
        methodId: selectedDepMethod.id,
        methodName: selectedDepMethod.name?.trim() || 'Payment Method',
        amount: amt,
        transactionId: depTxId.trim(),
        senderAccount: depSender.trim(),
      });
      setDepAmount('');
      setDepTxId('');
      setDepSender('');
      setTrxStatus('idle');
      showToast('Deposit request submitted for admin approval.', 'success');
      onRefresh();
    } catch (err) {
      const msg = parseFriendlyError(err);
      if (msg.toLowerCase().includes('already been used') || msg.toLowerCase().includes('duplicate')) {
        setTrxStatus('duplicate');
      }
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedWdMethod) {
      showToast('No active withdrawal method configured by admin yet.', 'error');
      return;
    }
    const amt = Number(wdAmount);
    const effectiveMinWd = Math.max(1, minWithdrawal);
    if (!Number.isFinite(amt) || amt < effectiveMinWd) {
      showToast(`Minimum withdrawal is ${formatCurrency(effectiveMinWd, currency)}.`, 'error');
      return;
    }
    if (amt > 1000000) {
      showToast(`Maximum single withdrawal is ${formatCurrency(1000000, currency)}.`, 'error');
      return;
    }
    if (amt > activeBalance) {
      showToast('Withdrawal amount exceeds your available balance.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await createWithdrawalRequest({
        userId: profile.uid,
        userName:
          profile.fullName?.trim() ||
          profile.username?.trim() ||
          profile.email?.split('@')[0] ||
          'Player',
        methodId: selectedWdMethod.id,
        methodName: selectedWdMethod.name?.trim() || 'Withdrawal Method',
        amount: amt,
        accountTitle: wdAccountTitle,
        accountNumber: wdAccountNumber,
      });
      setWdAmount('');
      setWdAccountTitle('');
      setWdAccountNumber('');
      showToast(
        `${formatCurrency(amt, currency)} debited from your wallet and sent to Admin Panel for payout.`,
        'success',
      );
      onRefresh();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-6">
      {/* Balance Header */}
      <section className="rounded-2xl bg-gradient-to-br from-[#19142A] via-[#111118] to-[#1A1610] border border-amber-500/20 p-4 sm:p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-zinc-400">Available Wallet Balance</p>
          <p className="font-mono-num text-3xl sm:text-5xl font-bold text-amber-400 tracking-tight break-words">
            {formatCurrency(activeBalance, currency)}
          </p>
          <p className="text-xs text-zinc-500">
            All balance credits and deductions are verified server-side via atomic ledger transactions.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 lg:gap-6 border-t lg:border-t-0 lg:border-l border-white/10 pt-4 lg:pt-0 lg:pl-8">
          <div>
            <p className="text-[11px] text-zinc-500">Deposited</p>
            <p className="font-mono-num text-sm font-semibold text-white mt-0.5">
              {formatCurrency(wallet?.totalDeposited ?? 0, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Winnings</p>
            <p className="font-mono-num text-sm font-semibold text-emerald-400 mt-0.5">
              {formatCurrency(wallet?.totalWinnings ?? 0, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Withdrawn</p>
            <p className="font-mono-num text-sm font-semibold text-zinc-200 mt-0.5">
              {formatCurrency(wallet?.totalWithdrawn ?? 0, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Entry Fees</p>
            <p className="font-mono-num text-sm font-semibold text-violet-300 mt-0.5">
              {formatCurrency(wallet?.totalSpent ?? 0, currency)}
            </p>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="grid grid-cols-3 w-full sm:inline-flex sm:w-auto items-center gap-1 p-1 rounded-xl bg-[#111118] border border-white/[0.08]">
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`min-h-[42px] px-2.5 sm:px-4 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'history' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <History className="w-3.5 h-3.5 shrink-0" />
          History
        </button>
        <button
          type="button"
          onClick={() => setTab('deposit')}
          className={`min-h-[42px] px-2.5 sm:px-4 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'deposit' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
          Deposit
        </button>
        <button
          type="button"
          onClick={() => setTab('withdraw')}
          className={`min-h-[42px] px-2.5 sm:px-4 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'withdraw' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
          Withdraw
        </button>
      </div>

      {/* History Tab */}
      {tab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl bg-[#111118] border border-white/[0.08] p-5 space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">Transaction Ledger</h2>
            {transactions.length === 0 ? (
              <p className="text-sm text-zinc-500 py-8 text-center">No wallet transactions recorded yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {transactions.map((tx) => {
                  const isCredit = tx.type === 'deposit' || tx.type === 'winning' || tx.type === 'refund';
                  return (
                    <div key={tx.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{tx.description}</p>
                        <p className="text-xs text-zinc-500 capitalize">
                          {tx.type.replace('_', ' ')} · {tx.status}
                        </p>
                      </div>
                      <span
                        className={`font-mono-num text-sm font-bold shrink-0 ${
                          isCredit ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatCurrency(Math.abs(tx.amount), currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-[#111118] border border-white/[0.08] p-5 space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">Pending &amp; Past Requests</h2>
            {deposits.length === 0 && withdrawals.length === 0 ? (
              <p className="text-sm text-zinc-500 py-8 text-center">No deposit or withdrawal requests yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {deposits.slice(0, 8).map((d) => (
                  <div key={d.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">Deposit · {d.methodName}</p>
                      <p className="text-zinc-500 font-mono-num truncate">TRX: {d.transactionId}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-num text-sm font-bold text-white">{formatCurrency(d.amount, currency)}</p>
                      <p
                        className={`capitalize font-medium ${
                          d.status === 'approved'
                            ? 'text-emerald-400'
                            : d.status === 'rejected'
                              ? 'text-rose-400'
                              : 'text-amber-400'
                        }`}
                      >
                        {d.status}
                      </p>
                    </div>
                  </div>
                ))}
                {withdrawals.slice(0, 8).map((w) => (
                  <div key={w.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">Withdrawal · {w.methodName}</p>
                      <p className="text-zinc-500 truncate">{w.accountNumber}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-num text-sm font-bold text-white">{formatCurrency(w.amount, currency)}</p>
                      <p
                        className={`capitalize font-medium ${
                          w.status === 'approved'
                            ? 'text-emerald-400'
                            : w.status === 'rejected'
                              ? 'text-rose-400'
                              : 'text-amber-400'
                        }`}
                      >
                        {w.status}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Deposit Tab */}
      {tab === 'deposit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="font-display text-2xl font-bold text-white">Admin Payment Accounts</h2>
            {depositMethods.length === 0 ? (
              <div className="rounded-2xl bg-[#111118] border border-white/[0.08] p-6 text-sm text-zinc-400">
                No payment methods are configured yet. Add them from the JA BATTLE Admin Panel.
              </div>
            ) : (
              depositMethods.map((method) => {
                const active = selectedDepMethod?.id === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setDepMethodId(method.id)}
                    className={`w-full text-left rounded-2xl p-4 border transition-colors cursor-pointer space-y-2 ${
                      active
                        ? 'bg-[#161326] border-violet-500/60'
                        : 'bg-[#111118] border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{method.name}</span>
                      <span className="text-xs text-zinc-500 font-mono-num">
                        Min {formatCurrency(method.minAmount, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 bg-[#0B0B11] rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-zinc-500">{method.accountTitle}</p>
                        <p className="font-mono-num text-sm font-semibold text-amber-300 truncate">{method.accountNumber}</p>
                      </div>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          copyAccount(method.accountNumber, method.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.stopPropagation();
                            copyAccount(method.accountNumber, method.id);
                          }
                        }}
                        className="w-9 h-9 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] flex items-center justify-center text-zinc-200 shrink-0"
                      >
                        {copiedId === method.id ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      </span>
                    </div>
                    {method.instructions && <p className="text-xs text-zinc-400 leading-relaxed">{method.instructions}</p>}
                  </button>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleDepositSubmit}
            className="lg:col-span-7 rounded-2xl bg-[#111118] border border-white/[0.08] p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-2xl font-bold text-white">Submit Deposit Proof</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-300">Amount ({currency})</label>
                <input
                  type="number"
                  min={Math.max(1, minDeposit)}
                  max={1000000}
                  step="any"
                  required
                  value={depAmount}
                  onChange={(e) => setDepAmount(e.target.value)}
                  placeholder={`Min ${Math.max(1, minDeposit)}`}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white font-mono-num"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-300">Transaction ID (TRX)</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    minLength={4}
                    maxLength={80}
                    value={depTxId}
                    onChange={(e) => setDepTxId(e.target.value)}
                    placeholder="Enter TRX ID"
                    aria-invalid={trxStatus === 'duplicate'}
                    className={`w-full h-11 pl-3.5 pr-10 rounded-xl bg-[#0C0C12] border text-sm text-white font-mono-num focus:outline-none transition-colors ${
                      trxStatus === 'duplicate'
                        ? 'border-rose-500/80 focus:border-rose-500'
                        : trxStatus === 'available'
                          ? 'border-emerald-500/60 focus:border-emerald-500'
                          : 'border-white/10 focus:border-violet-500'
                    }`}
                  />
                  <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
                    {trxStatus === 'checking' && (
                      <Loader2 className="w-4 h-4 text-zinc-400 animate-spin" />
                    )}
                    {trxStatus === 'available' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    )}
                    {trxStatus === 'duplicate' && (
                      <AlertCircle className="w-4 h-4 text-rose-400" />
                    )}
                  </div>
                </div>
                <p
                  className={`text-[11px] ${
                    trxStatus === 'duplicate'
                      ? 'text-rose-400 font-medium'
                      : trxStatus === 'available'
                        ? 'text-emerald-400'
                        : 'text-zinc-500'
                  }`}
                >
                  {trxStatus === 'duplicate'
                    ? 'Duplicate TRX ID detected — this Transaction ID has already been used.'
                    : trxStatus === 'available'
                      ? 'Transaction ID is available for submission.'
                      : trxStatus === 'checking'
                        ? 'Checking Transaction ID...'
                        : 'Each TRX ID can only be used once. Duplicates are rejected.'}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-300">Sender Account / Mobile (Optional)</label>
              <input
                type="text"
                maxLength={80}
                value={depSender}
                onChange={(e) => setDepSender(e.target.value)}
                placeholder="03XX-XXXXXXX"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={
                submitting ||
                !selectedDepMethod ||
                trxStatus === 'duplicate' ||
                trxStatus === 'checking'
              }
              className="w-full min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? 'Submitting...'
                : trxStatus === 'duplicate'
                  ? 'Duplicate TRX ID Blocked'
                  : trxStatus === 'checking'
                    ? 'Checking TRX ID...'
                    : 'Create Deposit Request'}
            </button>
          </form>
        </div>
      )}

      {/* Withdraw Tab */}
      {tab === 'withdraw' && (
        <form
          onSubmit={handleWithdrawSubmit}
          className="max-w-xl rounded-2xl bg-[#111118] border border-white/[0.08] p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Request Withdrawal</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Minimum payout: {formatCurrency(Math.max(1, minWithdrawal), currency)} · Available: {formatCurrency(activeBalance, currency)}
            </p>
            <p className="text-xs text-amber-300/90 mt-1.5">
              The requested amount is debited from your wallet immediately while pending payout. If rejected by an admin, it is refunded to your balance.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-zinc-300">Withdrawal Method</label>
            <select
              value={selectedWdMethod?.id ?? ''}
              onChange={(e) => setWdMethodId(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white"
            >
              {withdrawMethods.length === 0 && <option value="">No withdrawal methods configured</option>}
              {withdrawMethods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-zinc-300">Amount ({currency})</label>
            <input
              type="number"
              required
              min={Math.max(1, minWithdrawal)}
              max={1000000}
              step="any"
              value={wdAmount}
              onChange={(e) => setWdAmount(e.target.value)}
              placeholder={`Min ${Math.max(1, minWithdrawal)}`}
              className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white font-mono-num"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-300">Account Holder Name</label>
              <input
                type="text"
                required
                maxLength={100}
                value={wdAccountTitle}
                onChange={(e) => setWdAccountTitle(e.target.value)}
                placeholder="Full account title"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-300">Account Number / Wallet ID</label>
              <input
                type="text"
                required
                maxLength={80}
                value={wdAccountNumber}
                onChange={(e) => setWdAccountNumber(e.target.value)}
                placeholder="03XX-XXXXXXX"
                className="w-full h-11 px-3.5 rounded-xl bg-[#0C0C12] border border-white/10 text-sm text-white font-mono-num"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedWdMethod || activeBalance < minWithdrawal}
            className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit Withdrawal Request'}
          </button>
        </form>
      )}
    </div>
  );
}
