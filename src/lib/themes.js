// Centralized color-theme registry for FamPocket.
// Each theme maps to CSS variable overrides defined in src/index.css
// (selected via the `data-theme` attribute on <html>). Dark mode is handled
// separately by next-themes (`class="dark"`), and every theme defines both a
// light and a dark variant so the two systems never conflict.
//
// To add a new theme later: append an entry here + add its CSS variable
// block in src/index.css. Nothing else needs to change.

export const DEFAULT_THEME = 'default';

export const THEMES = [
  {
    id: 'default',
    name: 'Default',
    description: 'Ink and lilac',
    swatch: {
      light: { bg: '#f6f6fb', card: '#ffffff', primary: '#6044cc', accent: '#fdeadd', muted: '#efece7', chart2: '#2c9c90', foreground: '#14161a' },
      dark: { bg: '#10111d', card: '#1a1b2b', primary: '#b9a7ff', accent: '#2a1e15', muted: '#1a1b1f', chart2: '#2c9c90', foreground: '#f5f6f7' },
    },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Calm blue / teal',
    swatch: {
      light: { bg: '#f6fafd', card: '#ffffff', primary: '#1187c5', accent: '#dcf0fa', muted: '#e4eef4', chart2: '#2c9c90', foreground: '#0f1720' },
      dark: { bg: '#070b0f', card: '#0d1418', primary: '#3bb8ee', accent: '#12242e', muted: '#16222a', chart2: '#2c9c90', foreground: '#eaf2f7' },
    },
  },
  {
    id: 'forest',
    name: 'Forest',
    description: 'Green & natural',
    swatch: {
      light: { bg: '#f6faf7', card: '#ffffff', primary: '#20804f', accent: '#ddf0e5', muted: '#e7efe9', chart2: '#5c8a3a', foreground: '#101714' },
      dark: { bg: '#070c09', card: '#0d1510', primary: '#3fc98d', accent: '#12241b', muted: '#16241c', chart2: '#5c8a3a', foreground: '#eaf3ed' },
    },
  },
  {
    id: 'purple',
    name: 'Purple',
    description: 'Modern violet',
    swatch: {
      light: { bg: '#f9f7fc', card: '#ffffff', primary: '#6d31d0', accent: '#efe7fb', muted: '#ede8f4', chart2: '#a855d4', foreground: '#14101c' },
      dark: { bg: '#0a0710', card: '#120e1b', primary: '#b78bfa', accent: '#221734', muted: '#1e1828', chart2: '#a855d4', foreground: '#f1edf9' },
    },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Warm orange / red',
    swatch: {
      light: { bg: '#fdf8f5', card: '#ffffff', primary: '#e35a13', accent: '#fce6da', muted: '#f4e9e2', chart2: '#f59e0b', foreground: '#1a100a' },
      dark: { bg: '#0c0705', card: '#150e0a', primary: '#fa7433', accent: '#2b1a10', muted: '#251810', chart2: '#f59e0b', foreground: '#f9efe9' },
    },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    description: 'Cool premium blue',
    swatch: {
      light: { bg: '#f7f8fc', card: '#ffffff', primary: '#3d5bd9', accent: '#e2e7fb', muted: '#e8eaf2', chart2: '#7c8cf8', foreground: '#0d1020' },
      dark: { bg: '#06070c', card: '#0c0e17', primary: '#8296fa', accent: '#1a2038', muted: '#171b2a', chart2: '#7c8cf8', foreground: '#eef0fa' },
    },
  },
];

const VALID_IDS = new Set(THEMES.map((t) => t.id));

export function isValidTheme(id) {
  return VALID_IDS.has(id);
}

// Read the locally cached theme (used for FOUC-free first paint).
export function getStoredTheme() {
  try {
    const t = localStorage.getItem('fampocket-theme');
    return isValidTheme(t) ? t : null;
  } catch {
    return null;
  }
}

// Apply a theme to the document root. `default` clears the attribute so the
// base tokens in :root / .dark apply unchanged.
export function applyTheme(id) {
  const root = document.documentElement;
  if (id && id !== DEFAULT_THEME && isValidTheme(id)) {
    root.setAttribute('data-theme', id);
  } else {
    root.removeAttribute('data-theme');
  }
}

export function persistThemeLocal(id) {
  try {
    if (id && id !== DEFAULT_THEME) {
      localStorage.setItem('fampocket-theme', id);
    } else {
      localStorage.removeItem('fampocket-theme');
    }
  } catch {
    /* ignore */
  }
}