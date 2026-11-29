import { createContext, useContext } from 'react';

const TabsContext = createContext(null);

export function Tabs({ value, onChange, children, className = '' }) {
  return (
    <TabsContext.Provider value={{ activeValue: value, onChange }}>
      <div className={`w-full ${className}`}>{children}</div>
    </TabsContext.Provider>
  );
}

export function TabList({ children, className = '', variant = 'pills' }) {
  const baseClasses =
    variant === 'pills'
      ? 'liquid-glass-subtle flex items-center gap-1 rounded-full p-1'
      : 'flex items-center gap-4 border-b border-border-subtle';

  return (
    <div role="tablist" className={`${baseClasses} ${className}`}>
      {children}
    </div>
  );
}

export function Tab({ value, children, className = '', variant = 'pills', icon: Icon, badge }) {
  const context = useContext(TabsContext);
  if (!context) throw new Error('Tab must be used within a Tabs component');

  const { activeValue, onChange } = context;
  const isSelected = activeValue === value;

  const styleClasses =
    variant === 'pills'
      ? isSelected
        ? 'border border-brand-border bg-sim-surface text-content-primary font-semibold shadow-violet'
        : 'border border-transparent text-content-secondary hover:text-content-primary hover:bg-[var(--glass-bg-hover)] font-medium'
      : isSelected
        ? 'border-b-2 border-brand text-brand font-semibold -mb-px'
        : 'border-b-2 border-transparent text-content-secondary hover:text-content-primary font-medium';

  return (
    <button
      role="tab"
      type="button"
      aria-selected={isSelected}
      onClick={() => onChange(value)}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-3.5 py-1.5 text-xs transition-all select-none ${styleClasses} ${className}`}
    >
      {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
      <span>{children}</span>
      {badge ? (
        <span
          className={`rounded px-1.5 py-0.2 text-[10px] font-semibold ${
            isSelected ? 'bg-brand-surface text-brand' : 'bg-app-subtle text-content-muted'
          }`}
        >
          {badge}
        </span>
      ) : null}
    </button>
  );
}

export function TabPanel({ value, children, className = '' }) {
  const context = useContext(TabsContext);
  if (!context) throw new Error('TabPanel must be used within a Tabs component');

  if (context.activeValue !== value) return null;

  return (
    <div role="tabpanel" tabIndex={0} className={`mt-3 focus:outline-none ${className}`}>
      {children}
    </div>
  );
}
