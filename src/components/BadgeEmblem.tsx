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
      <span
        aria-hidden="true"
        className={`badge-shine-mask ${isV ? 'badge-shine-mask-v' : 'badge-shine-mask-pro'}`}
      >
        <span className={`badge-shine-sweep ${!isV ? 'badge-shine-sweep-pro' : ''}`} />
      </span>
    </span>
  );
}
