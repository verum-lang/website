import { createTypography, typography, rgba, type PrismThemeOverrides } from '@omnitron-dev/prism/theme';
import type { Theme } from '@omnitron-dev/prism/ui';

/**
 * Verum industrial visual contract.
 * Calibrated alongside Verum Studio's palette and Prism's dual-scheme token system.
 */
export const verumTokens = {
  font: {
    display: 'Manrope, "Golos Text", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    sans: '"Golos Text", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    mono: '"JetBrains Mono", ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace',
  },
  radius: 10,
  color: {
    light: {
      background: '#F6F8FB',
      surface: '#FFFFFF',
      raised: '#E8EEF5',
      text: '#131B22',
      muted: '#4C5D6A',
      disabled: '#6E7F8C',
      border: '#CFD9E1',
      borderStrong: '#AEBECD',
      controlBorder: '#697C8B',
      accent: '#096381',
      accentSoft: '#E2F1F8',
      accentSecondary: '#5C43AA',
      onAccent: '#FFFFFF',
      success: '#256B3E',
      successBg: '#EBF5EE',
      warning: '#8C5A08',
      warningBg: '#FAF3E3',
      error: '#B23240',
      errorBg: '#FBECEF',
      info: '#1E5A94',
      infoBg: '#EBF3FA',
    },
    dark: {
      background: '#090E15',
      surface: '#101822',
      raised: '#172331',
      text: '#E4ECF2',
      muted: '#A1B2C4',
      disabled: '#6D7F8C',
      border: '#253344',
      borderStrong: '#3A4D62',
      controlBorder: '#617E95',
      accent: '#65D8E9',
      accentSoft: '#122C3B',
      accentSecondary: '#BBABFF',
      onAccent: '#071B20',
      success: '#79C992',
      successBg: '#17291E',
      warning: '#E2B85E',
      warningBg: '#2B2415',
      error: '#F08A92',
      errorBg: '#32191E',
      info: '#78B8F0',
      infoBg: '#162535',
    },
  },
} as const;

export type VerumColorMode = keyof typeof verumTokens.color;

export function verumCssVariables(mode: VerumColorMode): Record<string, string> {
  const c = verumTokens.color[mode];
  return {
    '--verum-bg': c.background,
    '--verum-surface': c.surface,
    '--verum-surface-raised': c.raised,
    '--verum-text': c.text,
    '--verum-text-muted': c.muted,
    '--verum-border': c.border,
    '--verum-border-strong': c.borderStrong,
    '--verum-control-border': c.controlBorder,
    '--verum-accent': c.accent,
    '--verum-accent-soft': c.accentSoft,
    '--verum-accent-secondary': c.accentSecondary,
    '--verum-accent-blue': mode === 'dark' ? '#86B6FF' : '#2859AB',
    '--verum-on-accent': c.onAccent,
    '--verum-success': c.success,
    '--verum-success-bg': c.successBg,
    '--verum-warning': c.warning,
    '--verum-warning-bg': c.warningBg,
    '--verum-error': c.error,
    '--verum-error-bg': c.errorBg,
    '--verum-info': c.info,
    '--verum-info-bg': c.infoBg,
    '--verum-font-display': verumTokens.font.display,
    '--verum-font-sans': verumTokens.font.sans,
    '--verum-font-mono': verumTokens.font.mono,
    '--verum-radius': `${verumTokens.radius}px`,
    '--verum-focus-ring': `2px solid ${c.accent}`,
    // Align shared Prism/Lumen semantic variables with Verum's palette.
    '--omni-bg': c.background,
    '--omni-surface': c.surface,
    '--omni-surface-raised': c.raised,
    '--omni-text': c.text,
    '--omni-text-muted': c.muted,
    '--omni-border': c.border,
    '--omni-control-border': c.controlBorder,
    '--omni-accent': c.accent,
    '--omni-on-accent': c.onAccent,
    '--omni-success': c.success,
    '--omni-warning': c.warning,
    '--omni-error': c.error,
    '--omni-info': c.info,
    '--omni-font-sans': verumTokens.font.sans,
    '--omni-font-mono': verumTokens.font.mono,
    '--omni-radius': `${verumTokens.radius}px`,
    '--omni-focus-ring': `2px solid ${c.accent}`,
  };
}

type SchemeAwareTheme = Theme & {
  getColorSchemeSelector?: (scheme: 'light' | 'dark') => string;
  defaultColorScheme?: 'light' | 'dark';
};

function schemeRule(theme: SchemeAwareTheme, mode: VerumColorMode, vars: Record<string, string>): Record<string, unknown> {
  const selector = theme.getColorSchemeSelector?.(mode)?.replace(/ &$/, '');
  if (!selector || selector === '&') return {};
  return selector.startsWith('@media') ? { [selector]: { ':root': vars } } : { [selector]: vars };
}

/** Pass to PrismProvider.themeOverrides on both SSR layout and client shell. */
export const verumTheme: PrismThemeOverrides = ({ mode }) => {
  const color = verumTokens.color[mode];
  const focus = { outline: '2px solid var(--verum-accent)', outlineOffset: 3 };
  const overlay = ({ theme }: { theme: Theme }) => ({
    borderRadius: verumTokens.radius,
    border: '1px solid var(--verum-border)',
    boxShadow: '0 10px 28px rgb(0 0 0 / .12)',
    ...theme.applyStyles('dark', { boxShadow: '0 12px 32px rgb(0 0 0 / .38)' }),
  });

  return {
    palette: {
      primary: { main: color.accent, contrastText: color.onAccent },
      secondary: { main: color.accentSecondary },
      success: { main: color.success },
      warning: { main: color.warning },
      error: { main: color.error },
      info: { main: color.info },
      text: { primary: color.text, secondary: color.muted, disabled: color.disabled },
      divider: color.border,
      background: {
        default: color.background,
        paper: color.surface,
        neutral: color.raised,
        elevation1: color.surface,
        elevation2: color.raised,
        elevation3: color.raised,
        elevation4: color.raised,
        menu: color.surface,
        menuElevation1: color.raised,
        menuElevation2: color.raised,
      },
      action: {
        active: color.muted,
        hover: rgba(color.text, 0.05),
        selected: rgba(color.accent, 0.12),
        focus: rgba(color.accent, 0.18),
        disabled: color.disabled,
        disabledBackground: color.raised,
      },
    },
    shape: { borderRadius: verumTokens.radius },
    typography: {
      ...createTypography({
        fontFamily: {
          primary: verumTokens.font.sans,
          secondary: verumTokens.font.display,
          mono: verumTokens.font.mono,
        },
        fontWeights: typography.fontWeights,
      }),
      h1: { fontFamily: verumTokens.font.display, fontSize: '3rem', fontWeight: 600, lineHeight: 1.08, letterSpacing: '-0.04em' },
      h2: { fontFamily: verumTokens.font.display, fontSize: '2.15rem', fontWeight: 600, lineHeight: 1.18, letterSpacing: '-0.03em' },
      h3: { fontFamily: verumTokens.font.display, fontSize: '1.35rem', fontWeight: 600, lineHeight: 1.28, letterSpacing: '-0.02em' },
      overline: { fontFamily: verumTokens.font.mono, fontSize: '0.72rem', fontWeight: 600, lineHeight: 1.5, letterSpacing: '0.1em' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: (rawTheme: Theme) => {
          const theme = rawTheme as SchemeAwareTheme;
          return {
            ':root': verumCssVariables((theme.defaultColorScheme ?? theme.palette.mode) === 'dark' ? 'dark' : 'light'),
            ...schemeRule(theme, 'light', verumCssVariables('light')),
            ...schemeRule(theme, 'dark', verumCssVariables('dark')),
            '@media (prefers-color-scheme: light)': {
              // light-dark() must match the page surface before the theme script runs.
              ':root:not([data-prism-color-scheme])': {
                ...verumCssVariables('light'),
                colorScheme: 'light',
              },
            },
            body: {
              WebkitFontSmoothing: 'antialiased',
              backgroundColor: 'var(--verum-bg)',
              color: 'var(--verum-text)',
            },
            'code, kbd, pre, samp': { fontFamily: verumTokens.font.mono },
            'a:focus-visible, button:focus-visible, [tabindex]:focus-visible': focus,
            '::selection': { backgroundColor: 'color-mix(in srgb, var(--verum-accent) 26%, transparent)' },
          };
        },
      },
      MuiButtonBase: { styleOverrides: { root: { '&.Mui-focusVisible': focus } } },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: verumTokens.radius,
            boxShadow: 'none',
            textTransform: 'none',
            fontWeight: 600,
            '&:hover': { boxShadow: 'none' },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: { borderRadius: verumTokens.radius },
          notchedOutline: { borderColor: 'var(--verum-control-border)' },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: { backgroundImage: 'none' },
          rounded: { borderRadius: verumTokens.radius },
          outlined: { borderColor: 'var(--verum-border)' },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: { minWidth: 0, borderRadius: verumTokens.radius, boxShadow: 'none' },
        },
      },
      MuiDialog: { styleOverrides: { paper: overlay } },
      MuiMenu: { styleOverrides: { paper: overlay } },
      MuiPopover: { styleOverrides: { paper: overlay } },
      MuiAlert: { styleOverrides: { root: { borderRadius: verumTokens.radius } } },
      MuiDivider: { styleOverrides: { root: { borderColor: 'var(--verum-border)' } } },
      MuiChip: {
        styleOverrides: {
          root: { borderRadius: 7, fontFamily: verumTokens.font.sans, fontSize: '0.78rem', fontWeight: 530 },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            backgroundColor: 'var(--verum-surface-raised)',
            color: 'var(--verum-text-muted)',
            fontFamily: verumTokens.font.mono,
            fontSize: '0.72rem',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            fontWeight: 600,
          },
        },
      },
    },
  };
};
