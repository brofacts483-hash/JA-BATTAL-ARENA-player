import { useId } from 'react';
import { ASSETS } from '../lib/constants';

export type BadgeEmblemVariant = 'v' | 'pro';

interface BadgeEmblemProps {
  variant: BadgeEmblemVariant;
  className?: string;
  wrapperClassName?: string;
  alt?: string;
  title?: string;
  compact?: boolean;
}

export function BadgeEmblem({
  variant,
  className = 'w-5 h-5',
  wrapperClassName = '',
  alt,
  title,
}: BadgeEmblemProps) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const maskId = `badge-mask-${safeId}`;
  const gradId = `badge-grad-${safeId}`;

  const isV = variant === 'v';
  const src = isV ? ASSETS.vBadge : ASSETS.proBadge;
  const resolvedAlt = alt ?? (isV ? 'V Badge' : 'Pro Badge');

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${wrapperClassName}`}
      title={title}
    >
      <img
        src={src}
        alt={resolvedAlt}
        className={`relative z-10 object-contain select-none ${
          isV ? 'v-badge-img-glow' : 'pro-badge-img-glow'
        } ${className}`}
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 z-20 w-full h-full pointer-events-none overflow-hidden"
      >
        <defs>
          <mask id={maskId} className="badge-shine-mask-alpha">
            <image
              href={src}
              x="0"
              y="0"
              width="100"
              height="100"
              preserveAspectRatio="xMidYMid meet"
            />
          </mask>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
            <stop offset="35%" stopColor="rgba(255,255,255,0)" />
            <stop offset="50%" stopColor="rgba(255,251,220,0.85)" />
            <stop offset="65%" stopColor="rgba(255,255,255,0)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>
        <g mask={`url(#${maskId})`}>
          <rect
            x="-20"
            y="-20"
            width="140"
            height="140"
            fill={`url(#${gradId})`}
            className={`badge-shine-sweep ${!isV ? 'badge-shine-sweep-pro' : ''}`}
          />
        </g>
      </svg>
    </span>
  );
}
