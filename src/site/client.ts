import '@omnitron-dev/prism/components/research/styles.css';
import './site.css';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DocSectionNav, MermaidDiagram } from '@omnitron-dev/lumen-ui';
import { LumenShell } from '@omnitron-dev/lumen-ui/runtime';
import { LumenSearchDialog } from '@omnitron-dev/lumen-ui/search';
import { PrismProvider, usePrismContext } from '@omnitron-dev/prism/core';
import { DocSidebar } from '@omnitron-dev/prism/components/doc-layout';
import { verumTheme } from './theme.ts';
import { VerumBrand } from './brand.tsx';
import { documentIslands } from './islands.ts';
import { OpenSearch, SearchTrigger } from './search-trigger.tsx';
import { ThemeSelector } from './theme-selector.tsx';
import { LocaleSelector } from './locale-selector.tsx';
import { MainNavigation, MobileNavigation, SectionNavigation } from './navigation.tsx';
import { Home } from './home.tsx';
import { resolveLocale, type SiteLocale } from './i18n.ts';

function SearchPage({ locale = 'en' }: { locale?: SiteLocale }) {
  return React.createElement(SearchTrigger, { full: true, locale });
}

const islands = {
  ...documentIslands,
  Home,
  MainNavigation,
  DocSidebar,
  MobileNavigation,
  SectionNavigation,
  DocSectionNav,
  MermaidDiagram,
  SiteBrand: VerumBrand,
  ThemeSelector,
  LocaleSelector,
  SearchTrigger,
  SearchPage,
};

function Client() {
  return React.createElement(
    PrismProvider,
    { children: null, modeStorageKey: 'verum-theme', defaultMode: 'dark', themeOverrides: verumTheme },
    React.createElement(SiteClient),
  );
}

function SiteClient() {
  const { theme: prismTheme } = usePrismContext();
  const theme = prismTheme.palette.mode;
  const locale = resolveLocale(document.documentElement.lang);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const open = () => setSearchOpen(true);
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('[role="dialog"], [role="menu"], dialog, input, textarea, select, [contenteditable]')) return;
      const modifier = event.metaKey || event.ctrlKey;
      if ((!modifier && event.key === '/') || (modifier && event.key.toLowerCase() === 'k')) {
        event.preventDefault();
        open();
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);

  return React.createElement(
    OpenSearch.Provider,
    { value: () => setSearchOpen(true) },
    React.createElement(
      LumenShell,
      { theme, locale, currentPath: location.pathname, islands, disablePrismProvider: true },
      React.createElement(LumenSearchDialog, {
        open: searchOpen,
        onClose: () => setSearchOpen(false),
        maxResults: 14,
        pagefindUrl: '/pagefind/pagefind.js',
      }),
    ),
  );
}

const host = document.getElementById('lumen-interactive-root');
if (host) createRoot(host).render(React.createElement(Client));
