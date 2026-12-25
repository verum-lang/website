import '@omnitron-dev/prism/components/research/styles.css';
import './site.css';
import React, { lazy, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DocSectionNav } from '@omnitron-dev/lumen-ui/layout';
import { LumenShell } from '@omnitron-dev/lumen-ui/runtime';
import { LumenSearchDialog } from '@omnitron-dev/lumen-ui/search';
import { PrismProvider, usePrismContext } from '@omnitron-dev/prism/core';
import { SectionDrawer } from './sidebar.tsx';
import { verumTheme } from './theme.ts';
import type { documentIslands } from './islands.ts';
import { SearchControls, SearchTrigger } from './search-trigger.tsx';
import { ThemeSelector } from './theme-selector.tsx';
import { LocaleSelector } from './locale-selector.tsx';
import { MobileNavigation } from './navigation.tsx';
import { resolveLocale, type SiteLocale } from './i18n.ts';
import { SEARCH_MESSAGE_OVERRIDES } from './search-locales.ts';

function SearchPage({ locale = 'en' }: { locale?: SiteLocale }) {
  return React.createElement(SearchTrigger, { full: true, locale });
}

// The Lumen portal keeps its server-rendered children while a lazy island
// resolves. Keep the gallery and architecture model out of the initial bundle.
const lazyDocuments = {
  StudioGallery: lazy(() => import('./studio-gallery.tsx').then(m => ({ default: m.StudioGallery }))),
  StudioShot: lazy(() => import('./studio-gallery.tsx').then(m => ({ default: m.StudioShot }))),
  VerumArchitectureModel: lazy(() => import('./verum-architecture.tsx').then(m => ({ default: m.VerumArchitectureModel }))),
} satisfies { [K in keyof typeof documentIslands]: React.LazyExoticComponent<(typeof documentIslands)[K]> };

const islands = {
  ...lazyDocuments,
  SectionDrawer,
  MobileNavigation,
  DocSectionNav,
  MermaidDiagram: lazy(() => import('./mermaid-diagram.tsx').then(m => ({ default: m.MermaidDiagram }))),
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
  const headerButton = useRef<HTMLButtonElement>(null);
  const search = useMemo(() => ({ headerButton, open: () => setSearchOpen(true) }), []);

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
    SearchControls.Provider,
    { value: search },
    React.createElement(
      LumenShell,
      { theme, locale, currentPath: location.pathname, islands, disablePrismProvider: true },
      React.createElement(LumenSearchDialog, {
        open: searchOpen,
        returnFocusRef: headerButton,
        onClose: () => setSearchOpen(false),
        locale,
        messages: SEARCH_MESSAGE_OVERRIDES[locale],
        pagefindLanguage: locale,
        debounceMs: 90,
        maxResults: 14,
        pagefindUrl: '/pagefind/pagefind.js',
      }),
    ),
  );
}

const host = document.getElementById('lumen-interactive-root');
if (host) createRoot(host).render(React.createElement(Client));
