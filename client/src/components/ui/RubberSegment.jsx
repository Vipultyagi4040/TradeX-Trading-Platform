import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import './RubberSegment.css';

const EASE_OUT = [0.23, 1, 0.32, 1];
const SPRING_UI = { type: 'spring', duration: 0.3, bounce: 0 };
const SPRING_MOMENTUM = { type: 'spring', duration: 0.4, bounce: 0.2 };
const SPRING_RELAX = { type: 'spring', duration: 0.16, bounce: 0 };
const DILATE = 0.19;
const HANDOFF = 0.15;
const FLICK = 110;
const MAX_VELOCITY = 2000;
const DEADZONE = 4;
const SLOP = 10;
const RUBBER = 0.55;
const SIZES = {
  sm: { height: 28, font: 12, pad: 10, min: 36 },
  md: { height: 36, font: 13, pad: 14, min: 44 },
  lg: { height: 44, font: 14, pad: 18, min: 48 },
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const rubber = (over, dim) => (over * dim * RUBBER) / (dim + RUBBER * Math.abs(over));

function project(v, glide) {
  const d = 1 - 0.1 * Math.pow(0.05, glide / 100);
  return ((v / 1000) * d) / (1 - d);
}

function velocityOf(hist, now) {
  const recent = hist.filter(([time]) => now - time <= 100);
  if (recent.length < 2) return 0;
  const [t0, x0] = recent[0];
  const [t1, x1] = recent[recent.length - 1];
  return t1 - t0 >= 8 ? ((x1 - x0) / (t1 - t0)) * 1000 : 0;
}

function nearestSlot(slots, x) {
  let best = 0;
  for (let i = 1; i < slots.length; i += 1) {
    const curMid = (slots[i].l + slots[i].r) / 2;
    const bestMid = (slots[best].l + slots[best].r) / 2;
    if (Math.abs(curMid - x) < Math.abs(bestMid - x)) {
      best = i;
    }
  }
  return best;
}

function normalizeItems(items) {
  return items.map((item) => (typeof item === 'string' ? { value: item, label: item } : item));
}

function resolveArrowIndex(key, index, last) {
  if (key === 'ArrowRight' || key === 'ArrowDown') return Math.min(last, index + 1);
  if (key === 'ArrowLeft' || key === 'ArrowUp') return Math.max(0, index - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  return null;
}

function measureSlotBounds(trackEl, itemEls, count, inset) {
  const rect = trackEl.getBoundingClientRect();
  const measured = Array.from({ length: count }, (_, idx) => {
    const el = itemEls[idx];
    if (!el) return { l: 0, r: 0 };
    const r = el.getBoundingClientRect();
    return { l: r.left - rect.left - inset, r: r.right - rect.left - inset };
  });
  return { rect, measured, innerWidth: Math.max(0, rect.width - inset * 2) };
}

function computeDragEdges({ l, maxL, width, thumbWidth, reduce }) {
  if (reduce) {
    const c = clamp(l, 0, maxL);
    return { nextL: c, nextR: c + thumbWidth };
  }
  if (l < 0) return { nextL: 0, nextR: thumbWidth - rubber(-l, thumbWidth) };
  if (l > maxL) return { nextL: maxL + rubber(l - maxL, thumbWidth), nextR: width };
  return { nextL: l, nextR: l + thumbWidth };
}

function resolveCssVars({
  trackColor,
  thumbColor,
  textColor,
  activeTextColor,
  size,
  radius,
  inset,
}) {
  const preset = SIZES[size] || SIZES.md;
  const thumbRadius = Math.max(0, radius - inset);
  return {
    thumbRadius,
    style: {
      '--rs-track': trackColor,
      '--rs-thumb': thumbColor,
      '--rs-ink': textColor,
      '--rs-ink-active': activeTextColor,
      '--rs-radius': `${radius}px`,
      '--rs-inset': `${inset}px`,
      '--rs-thumb-radius': `${thumbRadius}px`,
      '--rs-h': `${preset.height}px`,
      '--rs-font': `${preset.font}px`,
      '--rs-pad': `${preset.pad}px`,
      '--rs-min': `${preset.min}px`,
    },
  };
}

function trySetPointerCapture(target, pointerId) {
  if (typeof target?.setPointerCapture !== 'function') return;
  try {
    target.setPointerCapture(pointerId);
  } catch {
    // Ignore pointer capture errors when pointer is synthetic (e.g. jsdom tests)
  }
}

function runLandAnimation({ edgeL, edgeR, genRef, b, v, flick, withSquash, squash, scaleTime }) {
  const g = ++genRef.current;
  const dir = Math.sign((b.l + b.r) / 2 - (edgeL.get() + edgeR.get()) / 2) || 1;
  const [lead, leadTo, trail, trailTo] =
    dir > 0 ? [edgeR, b.r, edgeL, b.l] : [edgeL, b.l, edgeR, b.r];
  const velocityFor = (mv) => clamp(v === null ? mv.getVelocity() : v, -MAX_VELOCITY, MAX_VELOCITY);

  animate(lead, leadTo, {
    ...(flick ? SPRING_MOMENTUM : SPRING_UI),
    duration: scaleTime(flick ? 0.4 : 0.3),
    velocity: velocityFor(lead),
  });

  const trailVelocity = velocityFor(trail);
  if (!withSquash || squash <= 0) {
    animate(trail, trailTo, { ...SPRING_UI, duration: scaleTime(0.3), velocity: trailVelocity });
    return;
  }

  animate(trail, trailTo + dir * squash, {
    ...SPRING_UI,
    duration: scaleTime(0.3),
    velocity: trailVelocity,
  }).then(() => {
    if (genRef.current === g) {
      animate(trail, trailTo, { ...SPRING_RELAX, duration: scaleTime(0.16) });
    }
  });
}

function runTravelAnimation({
  slotsRef,
  handoffRef,
  genRef,
  edgeL,
  edgeR,
  reduce,
  stretch,
  scaleTime,
  land,
  from,
  to,
}) {
  const a = slotsRef.current[from];
  const b = slotsRef.current[to];
  if (!a || !b) return;
  clearTimeout(handoffRef.current);
  genRef.current += 1;
  if (reduce) {
    edgeL.jump(b.l);
    edgeR.jump(b.r);
    return;
  }
  const u = stretch / 100;
  const tween = { duration: scaleTime(DILATE), ease: EASE_OUT };
  animate(edgeL, b.l + (Math.min(a.l, b.l) - b.l) * u, tween);
  animate(edgeR, b.r + (Math.max(a.r, b.r) - b.r) * u, tween);
  handoffRef.current = setTimeout(() => land(to, null, false, true), scaleTime(HANDOFF) * 1000);
}

function useSegmentMeasurement({
  trackRef,
  itemRefs,
  slotsRef,
  boxRef,
  committedRef,
  itemCountRef,
  edgeL,
  edgeR,
  innerW,
  handoffRef,
  genRef,
  listKey,
  size,
  inset,
  equalSlots,
}) {
  const jumpTo = useCallback(
    (i) => {
      const s = slotsRef.current[i];
      if (!s) return;
      clearTimeout(handoffRef.current);
      genRef.current += 1;
      edgeL.jump(s.l);
      edgeR.jump(s.r);
    },
    [edgeL, edgeR, genRef, handoffRef, slotsRef],
  );

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const { rect, measured, innerWidth } = measureSlotBounds(
      track,
      itemRefs.current,
      itemCountRef.current,
      inset,
    );
    boxRef.current = rect;
    slotsRef.current = measured;
    innerW.set(innerWidth);
    jumpTo(committedRef.current);
  }, [boxRef, committedRef, innerW, inset, itemCountRef, itemRefs, jumpTo, slotsRef, trackRef]);

  useLayoutEffect(() => {
    measure();
    let observer;
    if (typeof ResizeObserver !== 'undefined' && trackRef.current) {
      observer = new ResizeObserver(measure);
      observer.observe(trackRef.current);
    }
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(measure);
    }
    return () => observer?.disconnect();
  }, [listKey, size, inset, equalSlots, measure, trackRef]);

  return jumpTo;
}

function useSegmentPointerHandlers({
  disabled,
  draggable,
  reduce,
  inset,
  glide,
  itemCount,
  trackRef,
  itemRefs,
  slotsRef,
  boxRef,
  committedRef,
  handoffRef,
  dragRef,
  suppressClickRef,
  genRef,
  edgeL,
  edgeR,
  innerW,
  commit,
  jumpTo,
  land,
  travel,
}) {
  const localX = (e) => e.clientX - (boxRef.current ? boxRef.current.left : 0) - inset;

  const releaseDrag = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (trackRef.current) delete trackRef.current.dataset.held;
    const el = d ? itemRefs.current[d.slot] : null;
    if (el) delete el.dataset.pressed;
  };

  const handlePointerDown = (e, i) => {
    if (disabled || dragRef.current || e.button !== 0) return;
    boxRef.current = trackRef.current?.getBoundingClientRect() || null;
    trySetPointerCapture(e.currentTarget, e.pointerId);
    const x = localX(e);
    const onThumb = draggable && x >= edgeL.get() && x <= edgeR.get();
    dragRef.current = {
      id: e.pointerId,
      x0: x,
      slot: i,
      onThumb,
      live: false,
      offset: 0,
      w: 0,
      hist: [[e.timeStamp, x]],
    };
    if (onThumb) {
      clearTimeout(handoffRef.current);
      genRef.current += 1;
      edgeL.stop();
      edgeR.stop();
    } else if (!reduce) {
      e.currentTarget.dataset.pressed = '';
    }
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id || !d.onThumb) return;
    const x = localX(e);
    d.hist.push([e.timeStamp, x]);
    if (d.hist.length > 8) d.hist.shift();
    if (!d.live) {
      if (Math.abs(x - d.x0) < DEADZONE) return;
      d.live = true;
      d.offset = x - edgeL.get();
      d.w = edgeR.get() - edgeL.get();
      if (trackRef.current) trackRef.current.dataset.held = '';
    }
    const width = innerW.get();
    const { nextL, nextR } = computeDragEdges({
      l: x - d.offset,
      maxL: width - d.w,
      width,
      thumbWidth: d.w,
      reduce,
    });
    edgeL.set(nextL);
    edgeR.set(nextR);
  };

  const handlePointerUp = (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id) return;
    releaseDrag();
    suppressClickRef.current = true;
    setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    if (!d.live) {
      if (Math.abs(localX(e) - d.x0) <= SLOP && d.slot !== committedRef.current) {
        const from = committedRef.current;
        commit(d.slot);
        travel(from, d.slot);
      }
      return;
    }
    const v = velocityOf(d.hist, e.timeStamp);
    const flick = Math.abs(v) > FLICK;
    let to = nearestSlot(slotsRef.current, (edgeL.get() + edgeR.get()) / 2 + project(v, glide));
    if (flick && to === committedRef.current) to = clamp(to + Math.sign(v), 0, itemCount - 1);
    commit(to);
    if (reduce) jumpTo(to);
    else land(to, v, flick, flick);
  };

  const handlePointerCancel = (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id) return;
    releaseDrag();
    if (!d.live) return;
    if (reduce) jumpTo(committedRef.current);
    else land(committedRef.current, null, false, false);
  };

  return { handlePointerDown, handlePointerMove, handlePointerUp, handlePointerCancel };
}

function useRubberSegment({
  list,
  index,
  value,
  onChange,
  size,
  radius,
  inset,
  equalSlots,
  stretch,
  squash,
  speed,
  glide,
  draggable,
  disabled,
  thumbRadius,
  edgeL,
  edgeR,
  innerW,
}) {
  const reduce = useReducedMotion();
  const trackRef = useRef(null);
  const itemRefs = useRef([]);
  const itemCountRef = useRef(list.length);
  itemCountRef.current = list.length;
  const slotsRef = useRef([]);
  const boxRef = useRef(null);
  const committedRef = useRef(index);
  const handoffRef = useRef(0);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const genRef = useRef(0);

  const listKey = list.map((item) => item.value).join('|');
  const jumpTo = useSegmentMeasurement({
    trackRef,
    itemRefs,
    slotsRef,
    boxRef,
    committedRef,
    itemCountRef,
    edgeL,
    edgeR,
    innerW,
    handoffRef,
    genRef,
    listKey,
    size,
    inset,
    equalSlots,
  });

  useEffect(() => {
    if (!dragRef.current && committedRef.current !== index) {
      committedRef.current = index;
      jumpTo(index);
    }
  }, [index, listKey, jumpTo]);

  useEffect(
    () => () => {
      clearTimeout(handoffRef.current);
      edgeL.stop();
      edgeR.stop();
    },
    [edgeL, edgeR],
  );

  const scaleTime = (seconds) => seconds / speed;
  const commit = (i) => {
    committedRef.current = i;
    if (i === index) return;
    onChange(list[i].value, i);
  };

  const land = (to, v, flick, withSquash) => {
    const b = slotsRef.current[to];
    if (b) runLandAnimation({ edgeL, edgeR, genRef, b, v, flick, withSquash, squash, scaleTime });
  };

  const travel = (from, to) =>
    runTravelAnimation({
      slotsRef,
      handoffRef,
      genRef,
      edgeL,
      edgeR,
      reduce,
      stretch,
      scaleTime,
      land,
      from,
      to,
    });

  const pointerHandlers = useSegmentPointerHandlers({
    disabled,
    draggable,
    reduce,
    inset,
    glide,
    itemCount: list.length,
    trackRef,
    itemRefs,
    slotsRef,
    boxRef,
    committedRef,
    handoffRef,
    dragRef,
    suppressClickRef,
    genRef,
    edgeL,
    edgeR,
    innerW,
    commit,
    jumpTo,
    land,
    travel,
  });

  const handleSlotClick = (i) => {
    if (disabled || suppressClickRef.current || i === committedRef.current) return;
    const from = committedRef.current;
    commit(i);
    travel(from, i);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    const next = resolveArrowIndex(e.key, index, list.length - 1);
    if (next === null || next === index) return;
    e.preventDefault();
    commit(next);
    jumpTo(next);
    itemRefs.current[next]?.focus();
  };

  void value;
  void radius;
  void thumbRadius;

  return { trackRef, itemRefs, pointerHandlers, handleSlotClick, handleKeyDown };
}

function SegmentRadioButton({
  item,
  active,
  disabled,
  buttonRef,
  onClick,
  onPointerDown,
  onKeyDown,
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={active}
      tabIndex={active ? 0 : -1}
      disabled={disabled}
      className="rubber-segment__item"
      onClick={onClick}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
    >
      {item.icon}
      {item.label}
    </button>
  );
}

function RubberThumbOverlay({ list, clipPath }) {
  return (
    <motion.div className="rubber-segment__thumb" aria-hidden="true" style={{ clipPath }}>
      {list.map((item) => (
        <span key={item.value} className="rubber-segment__item rubber-segment__copy">
          {item.icon}
          {item.label}
        </span>
      ))}
    </motion.div>
  );
}

const DEFAULT_SEGMENT_PROPS = {
  trackColor: 'var(--glass-bg-subtle)',
  thumbColor: 'var(--accent)',
  textColor: 'var(--text)',
  activeTextColor: 'var(--on-solid)',
  size: 'md',
  radius: 10,
  inset: 3,
  equalSlots: true,
  stretch: 100,
  squash: 3,
  speed: 1,
  glide: 75,
  draggable: true,
  disabled: false,
  className: '',
  'aria-label': 'Segmented control',
};

function resolveSegmentConfig(rawProps) {
  const merged = { ...DEFAULT_SEGMENT_PROPS, ...rawProps };
  return { ...merged, list: normalizeItems(merged.items) };
}

function buildTrackAttributes(cfg, style) {
  return {
    role: 'radiogroup',
    'aria-label': cfg['aria-label'],
    'aria-disabled': cfg.disabled || undefined,
    'data-equal': cfg.equalSlots ? '' : undefined,
    'data-draggable': cfg.draggable && !cfg.disabled ? '' : undefined,
    className: cfg.className ? `rubber-segment ${cfg.className}` : 'rubber-segment',
    style,
  };
}

/**
 * Tactile rubber-stretching segmented control adapted from React Bits.
 * Supports controlled and uncontrolled state, pointer dragging/flicking, keyboard navigation,
 * reduced motion, and CSS variable theming across dark and light modes.
 */
export function RubberSegment(rawProps) {
  const cfg = resolveSegmentConfig(rawProps);
  const { list, value, defaultValue, onChange } = cfg;
  const [inner, setInner] = useState(defaultValue ?? list[0]?.value);
  const current = value !== undefined ? value : inner;
  const index = Math.max(
    0,
    list.findIndex((item) => item.value === current),
  );

  const edgeL = useMotionValue(0);
  const edgeR = useMotionValue(0);
  const innerW = useMotionValue(0);
  const { thumbRadius, style } = resolveCssVars(cfg);

  const clipPath = useTransform(
    () =>
      `inset(0 ${Math.max(0, innerW.get() - edgeR.get())}px 0 ${Math.max(0, edgeL.get())}px round ${thumbRadius}px)`,
  );

  const handleCommit = (nextVal, nextIdx) => {
    if (value === undefined) setInner(nextVal);
    onChange?.(nextVal, nextIdx);
  };

  const { trackRef, itemRefs, pointerHandlers, handleSlotClick, handleKeyDown } = useRubberSegment({
    ...cfg,
    index,
    onChange: handleCommit,
    thumbRadius,
    edgeL,
    edgeR,
    innerW,
  });

  return (
    <div
      ref={trackRef}
      {...buildTrackAttributes(cfg, style)}
      onPointerMove={pointerHandlers.handlePointerMove}
      onPointerUp={pointerHandlers.handlePointerUp}
      onPointerCancel={pointerHandlers.handlePointerCancel}
      onLostPointerCapture={pointerHandlers.handlePointerCancel}
    >
      {list.map((item, i) => (
        <SegmentRadioButton
          key={item.value}
          item={item}
          active={i === index}
          disabled={cfg.disabled}
          buttonRef={(el) => {
            itemRefs.current[i] = el;
          }}
          onClick={() => handleSlotClick(i)}
          onPointerDown={(e) => pointerHandlers.handlePointerDown(e, i)}
          onKeyDown={handleKeyDown}
        />
      ))}
      <RubberThumbOverlay list={list} clipPath={clipPath} />
    </div>
  );
}

export default RubberSegment;
