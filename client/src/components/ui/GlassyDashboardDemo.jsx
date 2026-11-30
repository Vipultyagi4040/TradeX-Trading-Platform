import { useEffect, useState } from 'react';
import GlassyDashboard from '@/components/ui/glassy-dashboard';

const DEFAULT_SETTINGS = { workspaceName: 'ATLAS', panelFrost: 12 };

function useWorkspaceTheme() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    const preferred =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    const update = () => {
      if (html.classList.contains('dark') || html.dataset.theme === 'dark') {
        setDark(true);
      } else if (html.classList.contains('light') || html.dataset.theme === 'light') {
        setDark(false);
      } else {
        setDark(Boolean(preferred?.matches));
      }
    };

    const changes = new MutationObserver(update);
    changes.observe(html, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    preferred?.addEventListener?.('change', update);
    update();

    return () => {
      changes.disconnect();
      preferred?.removeEventListener?.('change', update);
    };
  }, []);

  return dark;
}

/**
 * Theme-synced preview wrapper for GlassyDashboard observing TradeX document theme attributes.
 */
export function GlassyDashboardDemo({ workspaceName, panelFrost } = {}) {
  const resolved = {
    workspaceName: workspaceName ?? DEFAULT_SETTINGS.workspaceName,
    panelFrost: panelFrost ?? DEFAULT_SETTINGS.panelFrost,
  };
  const dark = useWorkspaceTheme();

  return (
    <GlassyDashboard
      workspaceName={resolved.workspaceName}
      panelFrost={resolved.panelFrost}
      initialTheme={dark ? 'dark' : 'light'}
    />
  );
}

export default GlassyDashboardDemo;
