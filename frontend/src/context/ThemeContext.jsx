import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'cl_employee_portal_theme';
const ThemeContext = createContext(null);

/** Themes available in the selector (Country Lion Dark, Light, and Kawaii). */
export const PORTAL_THEME_OPTIONS = [
  { key: 'dark', label: 'Dark', group: 'Core' },
  { key: 'light', label: 'Light', group: 'Core' },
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

function getInitialTheme() {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = normalizePortalTheme(window.localStorage.getItem(STORAGE_KEY));
    if (stored) return stored;
  } catch {
    // ignore
  }
  return 'dark';
}

function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  const next = normalizePortalTheme(theme) || 'dark';
  document.documentElement.setAttribute('data-theme', next);
  document.documentElement.style.colorScheme = LIGHT_THEMES.has(next) ? 'light' : 'dark';
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);
  const [assignedTheme, setAssignedThemeState] = useState('');
  const [themeEnforced, setThemeEnforcedState] = useState(false);

  useEffect(() => {
    applyTheme(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const setTheme = useCallback((next) => {
    const normalized = normalizePortalTheme(next) || 'dark';
    setThemeState(normalized);
  }, []);

  const setAssignedTheme = useCallback((nextTheme, enforce = false) => {
    const normalized = normalizePortalTheme(nextTheme);
    const locked = enforce === true;

    setAssignedThemeState(normalized);
    setThemeEnforcedState(locked);

    if (normalized) {
      setThemeState(normalized);
    } else if (locked) {
      setThemeState('dark');
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      if (themeEnforced && assignedTheme) return assignedTheme;
      if (LIGHT_THEMES.has(prev)) return 'dark';
      return 'light';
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
