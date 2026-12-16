import { useEffect, useState } from 'react';
import { Disc3 } from 'lucide-react';
import { resolveCoverUrl } from '../../lib/audioCache.ts';

interface CoverArtProps {
  coverKey: string | null;
  size?: number;
  className?: string;
  priority?: boolean;
  alt?: string;
}

export function CoverArt({
  coverKey,
  size = 44,
  className = '',
  priority = false,
  alt = '',
}: CoverArtProps) {
  const [url, setUrl] = useState<string | null>(null);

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
        className={`shrink-0 rounded-lg object-cover bg-muted border border-border/60 ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`shrink-0 inline-flex items-center justify-center rounded-lg bg-primary/70 border border-border/70 text-muted-foreground ${className}`}
      style={{ width: size, height: size }}
    >
      <Disc3 size={Math.max(18, Math.round(size * 0.45))} strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}
