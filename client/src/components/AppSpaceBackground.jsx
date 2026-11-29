import { useEffect, useMemo, useRef, useState } from 'react';

const STAGE_WIDTH = 1672;
const STAGE_HEIGHT = 941;
const DESKTOP_VIDEO_HEIGHT = 717;
const STAR_COUNT = 380;

function readViewport() {
  if (typeof window === 'undefined') {
    return { vw: STAGE_WIDTH, vh: STAGE_HEIGHT, isMobile: false, scale: 1 };
  }
  const vw = window.innerWidth || STAGE_WIDTH;
  const vh = window.innerHeight || STAGE_HEIGHT;
  const isMobile = vw < 900 || vh > vw;
  const scale = isMobile ? 1 : Math.min(vw / STAGE_WIDTH, vh / STAGE_HEIGHT);
  return { vw, vh, isMobile, scale };
}

function readReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
}

function createStarSeeds() {
  const seeds = [];
  for (let i = 0; i < STAR_COUNT; i += 1) {
    seeds.push([
      Math.random(),
      Math.random(),
      Math.random() * 1.15 + 0.3,
      Math.random() * 0.65 + 0.18,
    ]);
  }
  return seeds;
}

function paintStars(canvas, seeds, vw, vh, dpr) {
  if (!canvas) return;
  canvas.width = vw * dpr;
  canvas.height = vh * dpr;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  seeds.forEach((p) => {
    ctx.fillStyle = `rgba(255,255,255,${p[3]})`;
    ctx.beginPath();
    ctx.arc(p[0] * vw, p[1] * vh, p[2] * 0.7, 0, 6.283);
    ctx.fill();
  });
}

function paintPlanetRim(canvas, vw, vh, dpr, isMobile, scale) {
  if (!canvas) return;
  canvas.width = vw * dpr;
  canvas.height = vh * dpr;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);

  const radius = isMobile ? vw * 1.3 : vw * 0.62;
  const cx = vw / 2;
  const topY = isMobile ? 60 : 110 * scale;
  const cy = topY + radius;
  const grad = ctx.createRadialGradient(
    cx,
    cy,
    radius - 4,
    cx,
    cy,
    radius + (isMobile ? 200 : 320 * scale + 120),
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.012, 'rgba(235,205,255,.95)');
  grad.addColorStop(0.03, 'rgba(176,80,255,.9)');
  grad.addColorStop(0.09, 'rgba(147,18,255,.45)');
  grad.addColorStop(0.3, 'rgba(110,10,200,.14)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, vw, vh);
  ctx.clip();
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 2, 0, 6.283);
  ctx.fill();
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, vw, vh);
  ctx.restore();
}

function syncVideoPlayback(videoEl, shouldRun) {
  if (!videoEl) return;
  if (shouldRun && document.visibilityState !== 'hidden') {
    if (videoEl.paused && typeof videoEl.play === 'function') {
      Promise.resolve(videoEl.play()).catch(() => {});
    }
  } else {
    videoEl.pause?.();
  }
}

export function AppSpaceBackground({ dimmed = false, enabled = true }) {
  const starsRef = useRef(null);
  const rimRef = useRef(null);
  const videoRef = useRef(null);
  const seeds = useMemo(() => createStarSeeds(), []);

  const [viewport, setViewport] = useState(readViewport);
  const [reducedMotion, setReducedMotion] = useState(readReducedMotion);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const showVideo = enabled && !viewport.isMobile && !reducedMotion && !videoFailed;

  useEffect(() => {
    const onResize = () => setViewport(readViewport());
    window.addEventListener('resize', onResize);

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const onMotion = (e) => setReducedMotion(Boolean(e?.matches));
    mq?.addEventListener?.('change', onMotion);

    return () => {
      window.removeEventListener('resize', onResize);
      mq?.removeEventListener?.('change', onMotion);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    paintStars(starsRef.current, seeds, viewport.vw, viewport.vh, dpr);
    paintPlanetRim(
      rimRef.current,
      viewport.vw,
      viewport.vh,
      dpr,
      viewport.isMobile,
      viewport.scale,
    );
  }, [enabled, seeds, viewport]);

  useEffect(() => {
    const vid = videoRef.current;
    syncVideoPlayback(vid, showVideo);

    const onVisibilityChange = () => {
      syncVideoPlayback(vid, showVideo);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      vid?.pause?.();
    };
  }, [showVideo, viewport]);

  if (!enabled) return null;

  const layerOpacity = dimmed ? 0.35 : 1;
  const videoOpacity = showVideo && videoPlaying ? layerOpacity : 0;
  const rimOpacity = showVideo && videoPlaying ? 0.15 * layerOpacity : layerOpacity;

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-app-bg"
      data-testid="app-space-background"
      data-dimmed={dimmed ? 'true' : 'false'}
      aria-hidden="true"
    >
      <canvas
        ref={starsRef}
        className="fixed inset-0 h-full w-full pointer-events-none transition-opacity duration-500"
        style={{ opacity: layerOpacity }}
        data-testid="app-stars-canvas"
      />
      <canvas
        ref={rimRef}
        className="fixed inset-0 h-full w-full pointer-events-none"
        style={{ opacity: rimOpacity, transition: 'opacity 0.8s ease' }}
        data-testid="app-rim-canvas"
      />
      {showVideo ? (
        <video
          ref={videoRef}
          className="fixed left-1/2 top-0 -translate-x-1/2 object-cover pointer-events-none"
          data-testid="app-bg-video"
          src="/assets/royal-violet-bg.mp4"
          muted
          loop
          playsInline
          preload="auto"
          onPlaying={() => setVideoPlaying(true)}
          onError={() => {
            setVideoFailed(true);
            setVideoPlaying(false);
          }}
          style={{
            mixBlendMode: 'screen',
            width: `${STAGE_WIDTH * viewport.scale}px`,
            height: `${DESKTOP_VIDEO_HEIGHT * viewport.scale}px`,
            opacity: videoOpacity,
            transition: 'opacity 0.8s ease',
          }}
        />
      ) : null}
      {dimmed ? (
        <div
          className="fixed inset-0 pointer-events-none"
          data-testid="app-bg-scrim"
          style={{ background: 'var(--bg-dim-scrim)' }}
        />
      ) : null}
    </div>
  );
}
