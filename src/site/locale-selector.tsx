import React from 'react';
import { Button } from '@omnitron-dev/prism/ui';
import { Menu, useMenu } from '@omnitron-dev/prism/components';
import { ChevronDownIcon } from '@omnitron-dev/prism/icons';
import { SITE_STRINGS, type SiteLocale } from './i18n.ts';

export interface LocaleSelectorProps {
  locale: SiteLocale;
  enHref: string;
  ruHref: string;
  disabled?: boolean;
}

export function LocaleSelector({ locale, enHref, ruHref, disabled = false }: LocaleSelectorProps) {
  const { open, handleOpen, menuProps } = useMenu();
  const strings = SITE_STRINGS[locale];
  const currentCode = locale.toUpperCase();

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
        minWidth={170}
        items={[
          {
            key: 'en',
            label: `English (EN)${locale === 'en' ? ` · ${strings.themeCurrent}` : ''}`,
            onClick: () => navigate(enHref),
          },
          {
            key: 'ru',
            label: `Русский (RU)${locale === 'ru' ? ` · ${strings.themeCurrent}` : ''}`,
            onClick: () => navigate(ruHref),
          },
        ]}
      />
    </>
  );
}
