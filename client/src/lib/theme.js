export const THEME_STORAGE_KEY = 'tradex:theme';
export const THEME_CHANGE_EVENT = 'tradex:theme-change';

function isValidTheme(value) {
  return value === 'dark' || value === 'light';
}

export function getStoredTheme() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return isValidTheme(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function getSystemTheme() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  if (window.matchMedia('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'dark';
}

export function resolveInitialTheme(userPreferredTheme) {
  const stored = getStoredTheme();
  if (stored) return stored;

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  }

  return isValidTheme(userPreferredTheme) ? userPreferredTheme : 'dark';
}

export function getCurrentDomTheme() {
  if (typeof document === 'undefined') return 'dark';
  const root = document.documentElement;
  if (root.getAttribute('data-theme') === 'light' || root.classList.contains('light')) {
    return 'light';
  }
  return 'dark';
}

export function applyThemeToDom(theme) {
  const normalized = theme === 'light' ? 'light' : 'dark';
  if (typeof document === 'undefined') return normalized;

  const root = document.documentElement;
  root.setAttribute('data-theme', normalized);
  root.classList.toggle('light', normalized === 'light');
  root.classList.toggle('dark', normalized === 'dark');
  root.style.colorScheme = normalized;
  return normalized;
}

export function saveThemePreference(theme) {
  const normalized = applyThemeToDom(theme);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: { theme: normalized } }));
  }
  return normalized;
}

export function initThemeOnStartup() {
  return applyThemeToDom(resolveInitialTheme());
}

export function subscribeToSystemThemeChange(onChange) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mql = window.matchMedia('(prefers-color-scheme: light)');
  const handler = (event) => {
    if (getStoredTheme() !== null) return;
    const next = event.matches ? 'light' : 'dark';
    applyThemeToDom(next);
    onChange?.(next);
  };
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }
  if (typeof mql.addListener === 'function') {
    mql.addListener(handler);
    return () => mql.removeListener(handler);
  }
  return () => {};
}

export function parseCssColorToRgb(color) {
  if (!color || typeof color !== 'string') return null;
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return [
      parseInt(trimmed.slice(1, 3), 16),
      parseInt(trimmed.slice(3, 5), 16),
      parseInt(trimmed.slice(5, 7), 16),
    ];
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return [
      parseInt(trimmed[1] + trimmed[1], 16),
      parseInt(trimmed[2] + trimmed[2], 16),
      parseInt(trimmed[3] + trimmed[3], 16),
    ];
  }
  const rgbMatch = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  return null;
}

export function withAlpha(color, alpha) {
  const rgb = parseCssColorToRgb(color);
  if (!rgb) return color;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

export function mixCssColors(colorA, colorB, ratio = 0.5) {
  const rgbA = parseCssColorToRgb(colorA);
  const rgbB = parseCssColorToRgb(colorB);
  if (!rgbA || !rgbB) return colorA || colorB || '';
  const r = Math.round(rgbA[0] * (1 - ratio) + rgbB[0] * ratio);
  const g = Math.round(rgbA[1] * (1 - ratio) + rgbB[1] * ratio);
  const b = Math.round(rgbA[2] * (1 - ratio) + rgbB[2] * ratio);
  return `rgb(${r}, ${g}, ${b})`;
}

export function readCssThemeVariables() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {};
  }
  const styles = window.getComputedStyle(document.documentElement);
  const get = (name) => styles.getPropertyValue(name).trim();
  return {
    bg: get('--bg'),
    card: get('--card'),
    border: get('--border'),
    text: get('--text'),
    textMuted: get('--text-muted'),
    accent: get('--accent'),
    profit: get('--profit'),
    loss: get('--loss'),
    cardHover: get('--card-hover'),
  };
}
