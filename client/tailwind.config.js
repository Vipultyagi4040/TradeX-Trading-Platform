/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)'],
        display: ['var(--font-display)'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        manrope: ['Manrope', 'system-ui', 'sans-serif'],
        cabin: ['Cabin', 'system-ui', 'sans-serif'],
        'instrument-serif': ['"Instrument Serif"', 'Georgia', 'serif'],
        inter: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: 'var(--radius-card)',
        control: 'var(--radius-control)',
        pill: 'var(--radius-pill)',
      },
      transitionDuration: {
        DEFAULT: '200ms',
      },
      boxShadow: {
        DEFAULT: '0 1px 3px 0 var(--shadow-sm), 0 1px 2px -1px var(--shadow-sm)',
        sm: '0 1px 2px 0 var(--shadow-sm)',
        md: '0 4px 6px -1px var(--shadow-md), 0 2px 4px -2px var(--shadow-sm)',
        lg: '0 10px 15px -3px var(--shadow-lg), 0 4px 6px -4px var(--shadow-sm)',
        xl: '0 20px 25px -5px var(--shadow-xl), 0 8px 10px -6px var(--shadow-md)',
        '2xl': '0 25px 50px -12px var(--shadow-2xl)',
        violet: 'var(--shadow-violet)',
        'violet-strong': 'var(--shadow-violet-strong)',
      },
      colors: {
        app: {
          bg: 'var(--bg-app)',
          surface: 'var(--bg-surface)',
          'surface-glass': 'var(--bg-surface-glass)',
          elevated: 'var(--bg-elevated)',
          subtle: 'var(--bg-subtle)',
        },
        overlay: 'var(--overlay-backdrop)',
        border: {
          subtle: 'var(--border-subtle)',
          strong: 'var(--border-strong)',
        },
        content: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        gain: {
          DEFAULT: 'var(--gain-primary)',
          text: 'var(--gain-text)',
          surface: 'var(--gain-surface)',
          border: 'var(--gain-border)',
        },
        loss: {
          DEFAULT: 'var(--loss-primary)',
          text: 'var(--loss-text)',
          surface: 'var(--loss-surface)',
          border: 'var(--loss-border)',
        },
        warn: {
          DEFAULT: 'var(--warn-primary)',
          text: 'var(--warn-text)',
          surface: 'var(--warn-surface)',
          border: 'var(--warn-border)',
        },
        sim: {
          text: 'var(--sim-text)',
          surface: 'var(--sim-surface)',
          border: 'var(--sim-border)',
        },
        brand: {
          DEFAULT: 'var(--accent-brand)',
          text: 'var(--brand-text)',
          surface: 'var(--accent-surface)',
          border: 'var(--accent-border)',
        },
      },
    },
  },
  plugins: [],
};
