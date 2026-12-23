import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, Eye, EyeOff, Hash, Lock, Mail, User } from 'lucide-react';
import { auth, parseFriendlyError } from '../lib/firebase';
import {
  ASSETS,
  MAIN_HERO_BANNER,
  sanitizeFreeFireUid,
  validateFreeFireUid,
} from '../lib/constants';
import { ensurePlayerProfileAndWallet } from '../services/firestore';
import type { UserProfile } from '../lib/types';
import { useToast } from './Toast';

type AuthMode = 'login' | 'register' | 'reset';

interface AuthViewProps {
  onSuccess: () => void;
  onProfileReady?: (profile: UserProfile) => void;
  onCancel?: () => void;
}

export function AuthView({ onSuccess, onProfileReady, onCancel }: AuthViewProps) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [freeFireUid, setFreeFireUid] = useState('');
  const [freeFireUidError, setFreeFireUidError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setFreeFireUidError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        showToast('Welcome back to JA BATTLE.', 'success');
        onSuccess();
      } else if (mode === 'register') {
        if (fullName.trim().length < 2) {
          setError('Please enter your full name.');
          setLoading(false);
          return;
        }
        const trimmedFfUid = freeFireUid.trim();
        const uidErr = validateFreeFireUid(trimmedFfUid);
        if (uidErr) {
          setFreeFireUidError(uidErr);
          setLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: fullName.trim() });
        const createdProfile = await ensurePlayerProfileAndWallet(cred.user, {
          fullName: fullName.trim(),
          freeFireUid: trimmedFfUid,
        });
        if (createdProfile && onProfileReady) {
          onProfileReady(createdProfile);
        }
        showToast('Account created! Welcome to JA BATTLE.', 'success');
        onSuccess();
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        showToast('Password reset email sent. Check your inbox.', 'success');
        setMode('login');
      }
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#09090D] flex flex-col lg:flex-row">
      {/* Visual Side Panel (Desktop) */}
      <div className="relative hidden lg:flex lg:w-1/2 overflow-hidden bg-[#0D0D14]">
        <img
          src={MAIN_HERO_BANNER}
          alt="JA BATTLE esports arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/55 to-violet-950/30" />
        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div className="flex items-center gap-3">
            <img
              src={ASSETS.emblem}
              alt="JA BATTLE emblem"
              referrerPolicy="no-referrer"
              className="w-14 h-9 rounded-lg object-cover border border-amber-400/30"
            />
            <span className="font-display text-2xl font-bold tracking-wide text-white">JA BATTLE</span>
          </div>
          <div className="max-w-lg space-y-4">
            <h1 className="font-display text-5xl font-bold text-white leading-[1.02] tracking-tight">
              Compete in Free Fire Tournaments Built for Serious Squads.
            </h1>
            <p className="text-zinc-300 text-base leading-relaxed">
              Live room credentials released on schedule, transparent match result verification, and an auditable player wallet.
            </p>
            <div className="flex items-center gap-6 pt-3 text-sm text-zinc-300">
              <span>1v1 · Solo · Duo · Squad</span>
              <span aria-hidden="true" className="text-zinc-600">/</span>
              <span>Protected Room IDs</span>
              <span aria-hidden="true" className="text-zinc-600">/</span>
              <span>Verified Payouts</span>
            </div>
          </div>
        </div>
      </div>

      {/* Form Column */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white transition-colors min-h-[44px] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Arena
            </button>
          )}

          <div className="flex items-center gap-3 lg:hidden">
            <img
              src={ASSETS.emblem}
              alt="JA BATTLE emblem"
              referrerPolicy="no-referrer"
              className="w-14 h-9 rounded-lg object-cover border border-amber-400/30"
            />
            <span className="font-display text-2xl font-bold tracking-wide text-white">JA BATTLE</span>
          </div>

          <div className="space-y-1.5">
            <h2 className="font-display text-3xl font-bold text-white tracking-tight">
              {mode === 'login' ? 'Player Sign In' : mode === 'register' ? 'Create Player Account' : 'Reset Password'}
            </h2>
            <p className="text-sm text-zinc-400">
              {mode === 'login'
                ? 'Access your joined lobbies, live room IDs, and wallet.'
                : mode === 'register'
                  ? 'Register your Free Fire profile to enter upcoming tournaments.'
                  : 'Enter your registered email to receive a reset link.'}
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 leading-snug">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="text-xs font-medium text-zinc-300">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      maxLength={100}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Muhammad Ali"
                      className="w-full h-12 pl-10 pr-4 rounded-xl bg-[#111118] border border-white/10 focus:border-violet-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-ff-uid" className="text-xs font-medium text-zinc-300">
                    Enter Free Fire UID <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Hash className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-ff-uid"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      required
                      maxLength={15}
                      value={freeFireUid}
                      onChange={(e) => {
                        const cleaned = sanitizeFreeFireUid(e.target.value);
                        setFreeFireUid(cleaned);
                        if (freeFireUidError) setFreeFireUidError('');
                      }}
                      placeholder="e.g. 1234567890"
                      aria-invalid={Boolean(freeFireUidError)}
                      aria-describedby={freeFireUidError ? 'auth-ff-uid-error' : 'auth-ff-uid-hint'}
                      className={`w-full h-12 pl-10 pr-4 rounded-xl bg-[#111118] border focus:outline-none text-sm text-white font-mono-num placeholder:text-zinc-500 ${
                        freeFireUidError
                          ? 'border-rose-500/70 focus:border-rose-400'
                          : 'border-white/10 focus:border-violet-500'
                      }`}
                    />
                  </div>
                  {freeFireUidError ? (
                    <p id="auth-ff-uid-error" className="text-xs text-rose-400 leading-snug">
                      {freeFireUidError}
                    </p>
                  ) : (
                    <p id="auth-ff-uid-hint" className="text-[11px] text-zinc-500">
                      Digits only (6–15 digits) from your Free Fire profile.
                    </p>
                  )}
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="text-xs font-medium text-zinc-300">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@example.com"
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-[#111118] border border-white/10 focus:border-violet-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="auth-password" className="text-xs font-medium text-zinc-300">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setMode('reset');
                      }}
                      className="text-xs text-violet-400 hover:text-violet-300 transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full h-12 pl-10 pr-11 rounded-xl bg-[#111118] border border-white/10 focus:border-violet-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Account'
                    : 'Send Reset Link'}
            </button>
          </form>

          <div className="text-center text-sm text-zinc-400 pt-2">
            {mode === 'login' ? (
              <>
                New to JA BATTLE?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setFreeFireUidError('');
                    setMode('register');
                  }}
                  className="text-amber-400 hover:text-amber-300 font-semibold cursor-pointer"
                >
                  Create account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setFreeFireUidError('');
                    setMode('login');
                  }}
                  className="text-amber-400 hover:text-amber-300 font-semibold cursor-pointer"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
