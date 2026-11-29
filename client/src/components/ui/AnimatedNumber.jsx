import { useEffect, useRef, useState } from 'react';

function isMotionDisabled() {
  if (typeof globalThis.process !== 'undefined' && globalThis.process.env?.NODE_ENV === 'test') {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
  }
  return false;
}

/**
 * Counts up smoothly toward `value` while passing formatted output through `format`.
 * Skips animation automatically in tests or when `prefers-reduced-motion: reduce` is enabled.
 */
export function AnimatedNumber({ value, format, duration = 550, className = '' }) {
  const numeric = Number(value);
  const canAnimate = Number.isFinite(numeric) && !isMotionDisabled();
  const [displayNum, setDisplayNum] = useState(numeric);
  const prevRef = useRef(canAnimate ? 0 : numeric);

  useEffect(() => {
    if (!canAnimate) {
      setDisplayNum(numeric);
      prevRef.current = numeric;
      return undefined;
    }

    const from = Number.isFinite(prevRef.current) ? prevRef.current : 0;
    const to = numeric;
    if (from === to) {
      setDisplayNum(to);
      return undefined;
    }

    let rafId = 0;
    const start = performance.now();

    function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (to - from) * eased;
      setDisplayNum(next);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        prevRef.current = to;
      }
    }

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      prevRef.current = to;
    };
  }, [numeric, canAnimate, duration]);

  const formatted = format
    ? format(Number.isFinite(displayNum) && canAnimate ? displayNum.toFixed(2) : value)
    : String(value ?? '—');

  return <span className={className}>{formatted}</span>;
}
