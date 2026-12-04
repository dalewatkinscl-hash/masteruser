import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const LEGACY_STORAGE_KEY = 'cl_employee_portal_theme';
const STORAGE_KEY = 'cl_employee_portal_theme_v2';
const SHARED_COOKIE_NAME = 'cl_theme';
const DEFAULT_THEME = 'light';
const ThemeContext = createContext(null);

/** Themes available in the selector (Country Lion Light, Dark, and Kawaii). */
export const PORTAL_THEME_OPTIONS = [
  { key: 'light', label: 'Light', group: 'Core' },
  { key: 'dark', label: 'Dark', group: 'Core' },
  { key: 'kawaii', label: 'Kawaii ✨', group: 'Playful' },
];

const THEMES = new Set(PORTAL_THEME_OPTIONS.map((t) => t.key));

/** Map retired daisyUI / custom themes cleanly into the 3-theme system. */
const THEME_ALIASES = {
  corporate: 'light',
  nord: 'light',
  autumn: 'light',
  cupcake: 'light',
  business: 'dark',
  night: 'dark',
  forest: 'dark',
  sunset: 'dark',
  aqua: 'dark',
  aurora: 'dark',
};

const LIGHT_THEMES = new Set(['light', 'kawaii']);
const KAWAII_THEMES = new Set(['kawaii']);

export function normalizePortalTheme(value) {
  const raw = String(value || '').trim().toLowerCase();
  const theme = THEME_ALIASES[raw] || raw;
  return THEMES.has(theme) ? theme : '';
}

function readThemeCookie() {
  if (typeof document === 'undefined') return '';
  try {
    const match = document.cookie.match(/(?:^|;\s*)cl_theme=([^;]+)/);
    return match ? normalizePortalTheme(decodeURIComponent(match[1])) : '';
  } catch {
    return '';
  }
}

function writeThemeCookie(theme) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const normalized = normalizePortalTheme(theme) || DEFAULT_THEME;
  const base = `${SHARED_COOKIE_NAME}=${encodeURIComponent(normalized)}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
  try {
    if (window.location.hostname.endsWith('countrylion.co.uk')) {
      document.cookie = `${base}; Domain=.countrylion.co.uk`;
    }
    document.cookie = base;
  } catch {
    // ignore
  }
}

function writeStoredTheme(theme) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // ignore
  }
  writeThemeCookie(theme);
}

function getInitialTheme() {
  if (typeof window === 'undefined') return DEFAULT_THEME;
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    const cookieTheme = readThemeCookie();
    if (cookieTheme) return cookieTheme;
    const stored = normalizePortalTheme(window.localStorage.getItem(STORAGE_KEY));
    if (stored) return stored;
  } catch {
    // ignore
  }
  return DEFAULT_THEME;
}

function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  const next = normalizePortalTheme(theme) || DEFAULT_THEME;
  document.documentElement.setAttribute('data-theme', next);
  document.documentElement.classList.toggle('dark', !LIGHT_THEMES.has(next));
  document.documentElement.style.colorScheme = LIGHT_THEMES.has(next) ? 'light' : 'dark';
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);
  const [assignedTheme, setAssignedThemeState] = useState('');
  const [themeEnforced, setThemeEnforcedState] = useState(false);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const syncFromCookie = () => {
      if (themeEnforced && assignedTheme) return;
      const cookieTheme = readThemeCookie();
      if (!cookieTheme) return;
      setThemeState((prev) => (prev === cookieTheme ? prev : cookieTheme));
      try {
        window.localStorage.setItem(STORAGE_KEY, cookieTheme);
      } catch {
        // ignore
      }
    };
    window.addEventListener('focus', syncFromCookie);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncFromCookie();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', syncFromCookie);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [themeEnforced, assignedTheme]);

  const setTheme = useCallback((next) => {
    const normalized = normalizePortalTheme(next) || DEFAULT_THEME;
    setThemeState(normalized);
    writeStoredTheme(normalized);
  }, []);

  const setAssignedTheme = useCallback((nextTheme, enforce = false) => {
    const normalized = normalizePortalTheme(nextTheme);
    const locked = enforce === true;

    setAssignedThemeState(normalized);
    setThemeEnforcedState(locked);

    if (normalized) {
      setThemeState(normalized);
      writeStoredTheme(normalized);
    } else if (locked) {
      setThemeState(DEFAULT_THEME);
      writeStoredTheme(DEFAULT_THEME);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = (themeEnforced && assignedTheme)
        ? assignedTheme
        : (LIGHT_THEMES.has(prev) ? 'dark' : 'light');
      writeStoredTheme(next);
      return next;
    });
  }, [assignedTheme, themeEnforced]);

  const value = useMemo(
    () => ({
      theme,
      assignedTheme,
      themeEnforced,
      isLight: LIGHT_THEMES.has(theme),
      isDark: !LIGHT_THEMES.has(theme),
      isKawaii: KAWAII_THEMES.has(theme),
      isAssigned: Boolean(assignedTheme),
      isAssignedThemeLocked: Boolean(assignedTheme) && themeEnforced,
      setTheme,
      setAssignedTheme,
      toggleTheme,
      themes: PORTAL_THEME_OPTIONS,
    }),
    [theme, assignedTheme, themeEnforced, setTheme, setAssignedTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
