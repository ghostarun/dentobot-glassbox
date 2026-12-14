export type DentoThemeId =
  | 'braun-titanium'
  | 'ivory-atelier'
  | 'kyoto-sage'
  | 'blueprint-studio'
  | 'obsidian-cyan';

export interface DentoThemeProfile {
  id: DentoThemeId;
  name: string;
  vibe: string;
  mode: 'dark' | 'light';
  swatches: [string, string, string];
}

export const DENTO_THEMES: readonly DentoThemeProfile[] = [
  {
    id: 'braun-titanium',
    name: 'Braun Atelier',
    vibe: 'Matte titanium · signal orange · zero neon',
    mode: 'dark',
    swatches: ['#141413', '#E85D2A', '#52A675']
  },
  {
    id: 'ivory-atelier',
    name: 'Surgical Ivory',
    vibe: 'Warm paper · vermilion · editorial light',
    mode: 'light',
    swatches: ['#F6F4EF', '#C84B31', '#1F6F54']
  },
  {
    id: 'kyoto-sage',
    name: 'Clinical Sage',
    vibe: 'Deep pine · eucalyptus · warm sand',
    mode: 'dark',
    swatches: ['#0D1512', '#52B788', '#D4A373']
  },
  {
    id: 'blueprint-studio',
    name: 'Blueprint Vellum',
    vibe: 'Drafting paper · Prussian ink · cobalt',
    mode: 'light',
    swatches: ['#F3F6FA', '#1D4ED8', '#0F766E']
  },
  {
    id: 'obsidian-cyan',
    name: 'Obsidian Classic',
    vibe: 'Original dark navy · cyan glass',
    mode: 'dark',
    swatches: ['#050810', '#38BDF8', '#34D399']
  }
];

const STORAGE_KEY = 'dentobot_glassbox_theme_v1';

export function getSavedDentoTheme(): DentoThemeId {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as DentoThemeId | null;
    if (raw && DENTO_THEMES.some((t) => t.id === raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'braun-titanium';
}

export function applyDentoTheme(id: DentoThemeId): void {
  const profile = DENTO_THEMES.find((t) => t.id === id) ?? DENTO_THEMES[0];
  document.documentElement.dataset.theme = profile.id;
  document.documentElement.dataset.themeMode = profile.mode;
  try {
    window.localStorage.setItem(STORAGE_KEY, profile.id);
  } catch {
    // ignore storage errors
  }
}
