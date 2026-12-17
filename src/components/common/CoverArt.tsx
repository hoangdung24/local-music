import { useEffect, useState } from 'react';
import { Disc3 } from 'lucide-react';
import { resolveCoverUrl } from '../../lib/audioCache.ts';

interface CoverArtProps {
  coverKey: string | null;
  size?: number;
  className?: string;
  priority?: boolean;
  alt?: string;
  rounded?: 'none' | 'control' | 'card';
  fluid?: boolean;
}

const ROUNDED_CLASS: Record<NonNullable<CoverArtProps['rounded']>, string> = {
  none: 'rounded-none',
  control: 'rounded-[3px]',
  card: 'rounded-[10px]',
};

export function CoverArt({
  coverKey,
  size = 44,
  className = '',
  priority = false,
  alt = '',
  rounded = 'none',
  fluid = false,
}: CoverArtProps) {
  const [url, setUrl] = useState<string | null>(null);
  const radiusClass = ROUNDED_CLASS[rounded];
  const sizeClass = fluid ? 'w-full aspect-square h-auto' : 'shrink-0';
  const inlineStyle = fluid ? undefined : { width: size, height: size };

  useEffect(() => {
    let active = true;
    if (!coverKey) {
      setUrl(null);
      return;
    }
    void resolveCoverUrl(coverKey).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [coverKey]);

  if (url) {
    return (
      <img
        src={url}
        alt={alt}
        width={size}
        height={size}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        className={`${sizeClass} ${radiusClass} object-cover bg-surface-mist border border-border ${className}`}
        style={inlineStyle}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} ${radiusClass} inline-flex items-center justify-center bg-surface-mist border border-border text-muted-foreground ${className}`}
      style={inlineStyle}
    >
      <Disc3 size={Math.max(18, Math.round(size * 0.45))} strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}
