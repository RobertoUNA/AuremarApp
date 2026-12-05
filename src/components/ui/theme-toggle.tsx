'use client';

import { useEffect, useState } from 'react';

type UiTheme = 'light' | 'dark';

export function ThemeToggle() {
  const [theme, setTheme] = useState<UiTheme>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const active = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    setTheme(active);
    setMounted(true);
  }, []);

  function toggleTheme() {
    const next: UiTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (next === 'dark') {
      document.documentElement.dataset.theme = 'dark';
    } else {
      delete document.documentElement.dataset.theme;
    }
    try {
      localStorage.setItem('ui-theme', next);
    } catch {
      // ignore storage errors
    }
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      className="btn-island btn-island-soft w-full justify-between px-3.5 py-2 text-xs"
    >
      <span className="flex items-center gap-2">
        {mounted && theme === 'dark' ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          </svg>
        )}
        <span>{mounted && theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}</span>
      </span>
      <span className="tabular-nums text-[11px] text-muted">
        {mounted && theme === 'dark' ? 'Oscuro' : 'Claro'}
      </span>
    </button>
  );
}
