import { useState, type FormEvent } from 'react';
import { Hash, ShieldCheck } from 'lucide-react';
import { sanitizeFreeFireUid, validateFreeFireUid } from '../lib/constants';
import { parseFriendlyError } from '../lib/firebase';
import { updatePlayerFreeFireUid } from '../services/firestore';
import { useToast } from './Toast';

interface FreeFireUidModalProps {
  uid: string;
  onSaved: (freeFireUid: string) => void;
  onSkip: () => void;
}

export function FreeFireUidModal({ uid, onSaved, onSkip }: FreeFireUidModalProps) {
  const { showToast } = useToast();
  const [freeFireUid, setFreeFireUid] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = freeFireUid.trim();
    const validationErr = validateFreeFireUid(trimmed);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setError('');
    setSaving(true);
    try {
      const saved = await updatePlayerFreeFireUid(uid, trimmed);
      showToast('Free Fire UID saved to your profile.', 'success');
      onSaved(saved);
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6 animate-[fadeIn_160ms_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ff-uid-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#111118] border border-amber-400/25 shadow-2xl p-5 sm:p-6 space-y-5 animate-[scaleIn_180ms_cubic-bezier(0.16,1,0.3,1)] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
          </div>
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              Complete Your Profile
            </p>
            <h2
              id="ff-uid-modal-title"
              className="font-display text-2xl font-bold text-white leading-tight"
            >
              Enter Your Free Fire UID
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              We use your Free Fire UID to auto-fill tournament entries and verify your match results.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="prompt-ff-uid" className="text-xs font-medium text-zinc-300">
              Enter Free Fire UID <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Hash className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="prompt-ff-uid"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                autoFocus
                required
                maxLength={15}
                value={freeFireUid}
                onChange={(e) => {
                  const cleaned = sanitizeFreeFireUid(e.target.value);
                  setFreeFireUid(cleaned);
                  if (error) setError('');
                }}
                placeholder="e.g. 1234567890"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'prompt-ff-uid-error' : 'prompt-ff-uid-hint'}
                className={`w-full h-12 pl-10 pr-4 rounded-xl bg-[#0C0C12] border text-sm text-white font-mono-num placeholder:text-zinc-500 focus:outline-none ${
                  error
                    ? 'border-rose-500/70 focus:border-rose-400'
                    : 'border-white/10 focus:border-violet-500'
                }`}
              />
            </div>
            {error ? (
              <p id="prompt-ff-uid-error" className="text-xs text-rose-400 leading-snug">
                {error}
              </p>
            ) : (
              <p id="prompt-ff-uid-hint" className="text-[11px] text-zinc-500">
                Numbers only, 6–15 digits.
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Free Fire UID'}
            </button>
            <button
              type="button"
              onClick={onSkip}
              disabled={saving}
              className="min-h-[46px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 text-sm font-medium transition-colors cursor-pointer"
            >
              Later
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
