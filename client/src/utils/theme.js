export const VALID_THEMES = ['system', 'light', 'dark'];

/**
 * Resolves `'system' | 'light' | 'dark'` to `'light' | 'dark'` using prefers-color-scheme.
 * @param {string} [preference]
 * @returns {'light' | 'dark'}
 */
export function resolveEffectiveTheme(preference = 'system') {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

/**
 * Applies the selected theme preference to `document.documentElement`.
 * Never touches JWT/session storage.
 * @param {string} [preference]
 * @returns {'light' | 'dark'}
 */
export function applyThemePreference(preference = 'system') {
  const effective = resolveEffectiveTheme(preference);
  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement;
    root.dataset.themePreference = VALID_THEMES.includes(preference) ? preference : 'system';
    root.dataset.theme = effective;
    root.classList.toggle('dark', effective === 'dark');
    root.style.colorScheme = effective;
  }
  return effective;
}
