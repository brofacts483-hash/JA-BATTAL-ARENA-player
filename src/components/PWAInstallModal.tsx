import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { assetUrl } from '../lib/constants';

interface PWAInstallModalProps {
  open: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onCancel: () => void;
}

export function PWAInstallModal({
  open,
  isInstallable,
  isIOS,
  onInstall,
  onCancel,
}: PWAInstallModalProps) {
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (!open) return null;

  const handleInstallClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        const result = await onInstall();
        if (result === 'accepted' || result === 'dismissed') {
          onCancel();
        }
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
      onClick={onCancel}
    >
      <div
        className="w-full sm:max-w-sm rounded-2xl bg-[#111118] border border-amber-400/25 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative p-5 sm:p-6 space-y-5">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel install prompt"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3.5 pr-8">
            <img
              src={assetUrl('/pwa-192x192.png')}
              alt="JA BATTLE App Icon"
              className="w-14 h-14 rounded-2xl object-cover border border-amber-400/40 shadow-lg shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                JA BATTLE App
              </p>
              <h2
                id="pwa-install-title"
                className="font-display text-2xl font-bold text-white leading-tight"
              >
                Install on Your Device
              </h2>
            </div>
          </div>

          {!showGuide ? (
            <p className="text-sm text-zinc-300 leading-relaxed">
              Install JA BATTLE on your home screen for faster tournament access, full-screen play, and instant match updates.
            </p>
          ) : isIOS ? (
            <div className="rounded-xl bg-[#0C0C12] border border-white/[0.08] p-3.5 space-y-2 text-xs text-zinc-300 leading-relaxed">
              <p className="font-semibold text-amber-300 flex items-center gap-1.5">
                <Share className="w-3.5 h-3.5" />
                Install on iPhone / iPad
              </p>
              <p>
                1. Tap the <strong className="text-white">Share</strong> button in Safari.
              </p>
              <p>
                2. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-[#0C0C12] border border-white/[0.08] p-3.5 space-y-2 text-xs text-zinc-300 leading-relaxed">
              <p className="font-semibold text-amber-300 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" />
                How to Install
              </p>
              <p>
                1. Open your browser menu (<strong className="text-white">⋮</strong> or address bar icon).
              </p>
              <p>
                2. Tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[46px] px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            {!showGuide ? (
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstallClick()}
                className="min-h-[46px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                {installing ? 'Installing...' : 'Install'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[46px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Got It
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
