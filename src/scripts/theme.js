import { animate } from 'motion';

const THEME_KEY = 'inventory-pro-theme-v1';

const preferences = ['light', 'dark', 'system'];
const icons = {
  light: 'M12 3v2m0 14v2m9-9h-2M5 12H3m15.36 6.36-1.42-1.42M7.06 7.06 5.64 5.64m12.72 0-1.42 1.42M7.06 16.94l-1.42 1.42M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  dark: 'M20.7 13.5A8.5 8.5 0 0 1 10.5 3.3a8.7 8.7 0 1 0 10.2 10.2Z',
  system: 'M4 5h16v11H4zM9 20h6m-3-4v4',
};

function storedPreference() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (preferences.includes(saved)) return saved;
    const legacy = localStorage.getItem('dark-mode');
    return legacy === null ? 'system' : legacy === 'false' ? 'light' : 'dark';
  } catch { return 'system'; }
}

function resolvedTheme(preference) {
  return preference === 'system'
    ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : preference;
}

function applyTheme(preference) {
  const resolved = resolvedTheme(preference);
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themePreference = preference;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#101027' : '#f7f7fc');
  const button = document.getElementById('themeToggle');
  const next = preferences[(preferences.indexOf(preference) + 1) % preferences.length];
  const label = `Appearance: ${preference}. Activate to use ${next} theme.`;
  button?.setAttribute('aria-label', label);
  button?.setAttribute('title', label);
  const path = document.querySelector('#themeIcon path');
  if (path) path.setAttribute('d', icons[preference]);
}

export function setTheme(preference, persist = true) {
  const next = preferences.includes(preference) ? preference : 'system';
  if (persist) {
    try { localStorage.setItem(THEME_KEY, next); } catch { /* Apply for this session if storage is unavailable. */ }
  }
  const update = () => applyTheme(next);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (persist && !reduce && document.startViewTransition) document.startViewTransition(update);
  else update();

  if (persist && !reduce) {
    const icon = document.getElementById('themeIcon');
    if (icon) animate(icon, { rotate: [-14, 0], opacity: [0.55, 1] }, { duration: 0.22, ease: 'easeOut' });
  }
}

export function initThemeControl() {
  const preference = storedPreference();
  setTheme(preference, false);
  document.getElementById('themeToggle')?.addEventListener('click', () => {
    const current = document.documentElement.dataset.themePreference || 'system';
    setTheme(preferences[(preferences.indexOf(current) + 1) % preferences.length]);
  });
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
      const current = document.documentElement.dataset.themePreference || 'system';
      if (current === 'system') applyTheme(current);
    });
  }
}
