import React from 'react';
import { Button } from '@omnitron-dev/prism/ui';
import { Menu, useMenu } from '@omnitron-dev/prism/components';
import { ChevronDownIcon } from '@omnitron-dev/prism/icons';
import { LOCALE_INFO, SITE_STRINGS, SUPPORTED_LOCALES, type SiteLocale } from './i18n.ts';

export interface LocaleSelectorProps {
  locale: SiteLocale;
  hrefs: Record<SiteLocale, string>;
  disabled?: boolean;
}

export function LocaleSelector({ locale, hrefs, disabled = false }: LocaleSelectorProps) {
  const { open, handleOpen, menuProps } = useMenu();
  const strings = SITE_STRINGS[locale];
  const currentCode = LOCALE_INFO[locale].shortLabel;

  const navigate = (href: string) => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash || '';
    window.location.assign(href + hash);
  };

  return (
    <>
      <Button
        type="button"
        variant="outlined"
        color="inherit"
        size="small"
        disabled={disabled}
        aria-label={`${strings.localeAria}: ${currentCode}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={handleOpen}
        endIcon={<ChevronDownIcon fontSize="small" />}
        sx={{
          minWidth: 0,
          px: 1.1,
          py: 0.35,
          minHeight: 30,
          fontFamily: 'var(--verum-font-mono)',
          fontSize: '0.75rem',
          borderColor: 'var(--verum-border)',
          color: 'var(--verum-text-muted)',
        }}
      >
        {currentCode}
      </Button>
      <Menu
        {...menuProps}
        minWidth={190}
        items={SUPPORTED_LOCALES.map((loc) => {
          const info = LOCALE_INFO[loc];
          return {
            key: loc,
            label: `${info.nativeName} (${info.shortLabel})${locale === loc ? ` · ${strings.themeCurrent}` : ''}`,
            onClick: () => navigate(hrefs[loc] ?? '/'),
          };
        })}
      />
    </>
  );
}
