import { useEffect, useMemo, useRef, useState } from 'react';

export const STAGE_WIDTH = 1672;
export const STAGE_VIEWPORT_HEIGHT = 941;
export const STAGE_FULL_HEIGHT = 1580;
const DESKTOP_VIDEO_HEIGHT = 717;
const STAR_COUNT = 420;

function readViewportMetrics() {
  if (typeof window === 'undefined') {
    return { vw: STAGE_WIDTH, vh: STAGE_VIEWPORT_HEIGHT, isMobile: false, scale: 1 };
  }
  const vw = window.innerWidth || STAGE_WIDTH;
  const vh = window.innerHeight || STAGE_VIEWPORT_HEIGHT;
  const isMobile = vw < 900 || vh > vw;
  const scale = isMobile ? 1 : Math.min(vw / STAGE_WIDTH, vh / STAGE_VIEWPORT_HEIGHT);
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
      Math.random() * 1.2 + 0.3,
      Math.random() * 0.7 + 0.2,
    ]);
  }
  return seeds;
}

function drawStarsCanvas(canvas, seeds, vw, vh, dpr) {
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

function drawPlanetRimCanvas(canvas, vw, vh, dpr, isMobile, scale) {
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

export function useRoyalStageLayout() {
  const [viewport, setViewport] = useState(readViewportMetrics);
  const [reducedMotion, setReducedMotion] = useState(readReducedMotion);
  const [go, setGo] = useState(false);

  useEffect(() => {
    const onResize = () => setViewport(readViewportMetrics());
    window.addEventListener('resize', onResize);

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const onMotionChange = (e) => setReducedMotion(Boolean(e?.matches));
    mediaQuery?.addEventListener?.('change', onMotionChange);

    const frameId =
      typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(() => setGo(true))
        : setTimeout(() => setGo(true), 0);

    return () => {
      window.removeEventListener('resize', onResize);
      mediaQuery?.removeEventListener?.('change', onMotionChange);
      if (typeof window.cancelAnimationFrame === 'function' && typeof frameId === 'number') {
        window.cancelAnimationFrame(frameId);
      } else {
        clearTimeout(frameId);
      }
    };
  }, []);

  return { ...viewport, reducedMotion, go };
}

export function SpaceBackground({ vw, vh, isMobile, scale, reducedMotion }) {
  const starsRef = useRef(null);
  const rimRef = useRef(null);
  const videoRef = useRef(null);
  const seeds = useMemo(() => createStarSeeds(), []);

  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const showVideo = !isMobile && !reducedMotion && !videoFailed;

  useEffect(() => {
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    drawStarsCanvas(starsRef.current, seeds, vw, vh, dpr);
    drawPlanetRimCanvas(rimRef.current, vw, vh, dpr, isMobile, scale);
  }, [seeds, vw, vh, isMobile, scale]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return undefined;

    const syncPlayState = () => {
      if (showVideo && document.visibilityState !== 'hidden') {
        if (vid.paused && typeof vid.play === 'function') {
          Promise.resolve(vid.play()).catch(() => {});
        }
      } else {
        vid.pause?.();
      }
    };

    syncPlayState();
    document.addEventListener('visibilitychange', syncPlayState);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayState);
      vid.pause?.();
    };
  }, [showVideo, vw, vh, scale]);

  return (
    <div className="rv-bg-layer" aria-hidden="true">
      <canvas ref={starsRef} className="rv-canvas-stars" data-testid="royal-stars-canvas" />
      <canvas
        ref={rimRef}
        className="rv-canvas-rim"
        data-testid="royal-rim-canvas"
        style={{ opacity: showVideo && videoPlaying ? 0.15 : 1 }}
      />
      {showVideo ? (
        <video
          ref={videoRef}
          className="rv-video"
          data-testid="royal-bg-video"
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
            width: `${STAGE_WIDTH * scale}px`,
            height: `${DESKTOP_VIDEO_HEIGHT * scale}px`,
            opacity: videoPlaying ? 1 : 0,
          }}
        />
      ) : null}
    </div>
  );
}
