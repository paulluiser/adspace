import { useEffect, useRef, useState } from 'react';
import type { Media } from '../lib/types';

/**
 * Renders one piece of content. Sizes use container-query units, so the same
 * slide works in a 160px thumbnail and on a 4K screen. The parent must be a `.stage`.
 */
export function Slide({ media, live = false, onEnded }: { media: Media | undefined; live?: boolean; onEnded?: () => void }) {
  if (!media) return <div className="slide slide-missing">Content removed</div>;
  switch (media.kind) {
    case 'text':
      return <TextSlide media={media} />;
    case 'clock':
      return <ClockSlide />;
    case 'image':
      return <ImageSlide media={media} />;
    case 'video':
      return <VideoSlide media={media} live={live} onEnded={onEnded} />;
    case 'web':
      return <WebSlide media={media} live={live} />;
  }
}

function TextSlide({ media }: { media: Media }) {
  const t = media.text!;
  if (t.layout === 'list') {
    const rows = t.body.split('\n').filter(Boolean).map((line) => line.split(/\s+[—-]\s+/));
    return (
      <div className={`slide slide-text slide-list theme-${t.theme}`}>
        <div className="slide-eyebrow">{t.eyebrow}</div>
        <div className="slide-headline">{t.headline}</div>
        <ul className="slide-rows">
          {rows.map(([name, price], i) => (
            <li key={i}>
              <span>{name}</span>
              {price && <span className="slide-price">{price}</span>}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className={`slide slide-text slide-hero theme-${t.theme}`}>
      <div className="slide-eyebrow">{t.eyebrow}</div>
      <div className="slide-headline">{t.headline}</div>
      {t.body && <div className="slide-body">{t.body}</div>}
    </div>
  );
}

function ClockSlide() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="slide slide-clock">
      <div className="clock-time">{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div>
      <div className="clock-date">{now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</div>
    </div>
  );
}

function ImageSlide({ media }: { media: Media }) {
  const src = media.url;
  // The whole image is always visible; a blurred copy fills any space a different aspect ratio leaves.
  return (
    <div className="slide slide-media slide-image">
      {src && <img className="slide-fill" src={src} alt="" aria-hidden="true" loading="lazy" />}
      {src && <img className="slide-fit" src={src} alt={media.name} loading="lazy" />}
    </div>
  );
}

function VideoSlide({ media, live, onEnded }: { media: Media; live: boolean; onEnded?: () => void }) {
  const src = media.url;
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (live && ref.current) ref.current.play().catch(() => {});
  }, [live, src]);
  return (
    <div className="slide slide-media">
      {src && <video ref={ref} src={src} muted playsInline preload="metadata" autoPlay={live} onEnded={onEnded} />}
    </div>
  );
}

function WebSlide({ media, live }: { media: Media; live: boolean }) {
  if (!live)
    return (
      <div className="slide slide-web-thumb">
        <div className="web-host">{safeHost(media.url)}</div>
        <div className="web-label">Web page</div>
      </div>
    );
  return (
    <div className="slide slide-media">
      <iframe src={media.url} title={media.name} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />
    </div>
  );
}

function safeHost(url?: string) {
  try {
    return new URL(url ?? '').host;
  } catch {
    return url ?? '';
  }
}
