import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { fampocket } from '@/api/famPocketClient';
import { useAuth } from '@/lib/AuthContext';
import {
  THEMES, DEFAULT_THEME, getStoredTheme, applyTheme, persistThemeLocal, isValidTheme,
} from '@/lib/themes';

const ThemeContext = createContext(null);

// Applies the selected color theme across the whole app and persists it to
// the authenticated user's profile (per-user, not per-family). The value is
// also cached in localStorage so the theme can be applied before the auth
// state resolves (and survive logout/login).
export function AppThemeProvider({ children }) {
  const { user, authChecked, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [theme, setThemeState] = useState(() => getStoredTheme() || DEFAULT_THEME);

  // Keep the DOM attribute in sync with the in-memory selection.
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Once auth resolves, adopt the theme saved on the user's profile (source of
  // truth across devices). If the profile has no theme yet, fall back to default.
  useEffect(() => {
    if (!authChecked || !isAuthenticated || !user) return;
    const serverTheme = isValidTheme(user.theme) ? user.theme : DEFAULT_THEME;
    if (serverTheme !== theme) {
      setThemeState(serverTheme);
      persistThemeLocal(serverTheme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authChecked, isAuthenticated, user?.id, user?.theme]);

  const setTheme = useCallback(
    async (id) => {
      if (!isValidTheme(id)) return;
      setThemeState(id);
      applyTheme(id);
      persistThemeLocal(id);
      try {
        await fampocket.auth.updateMe({ theme: id });
      } catch (e) {
        // Profile save is best-effort; the local + DOM application still works.
      }
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
    },
    [queryClient]
  );

  return (
    <ThemeContext.Provider value={{ theme, setTheme, themes: THEMES, defaultTheme: DEFAULT_THEME }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useAppTheme must be used within an AppThemeProvider');
  return ctx;
}