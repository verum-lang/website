import React, { useState } from 'react';
import { Button, IconButton, List, ListItemButton, ListItemText } from '@omnitron-dev/prism/ui';
import { MenuIcon, CloseIcon } from '@omnitron-dev/prism/icons';
import { Drawer } from '@omnitron-dev/prism/components';
import { DocSidebar, type DocSidebarItem } from '@omnitron-dev/prism/components/doc-layout';
import { LOCALE_INFO, SITE_STRINGS, SUPPORTED_LOCALES, localeSwitchHref, stripLocalePrefix, type SiteLocale } from './i18n.ts';

export interface NavSection {
  id: string;
  label: string;
  href: string;
}

export const SECTIONS_BY_LOCALE: Record<SiteLocale, readonly NavSection[]> = {
  en: [
    { id: 'docs', label: 'Docs', href: '/docs/intro' },
    { id: 'language', label: 'Language', href: '/docs/language/overview' },
    { id: 'stdlib', label: 'Stdlib', href: '/docs/stdlib/overview' },
    { id: 'architecture', label: 'Architecture', href: '/docs/architecture/overview' },
    { id: 'studio', label: 'Studio', href: '/studio' },
    { id: 'reference', label: 'Reference', href: '/docs/reference/grammar-ebnf' },
    { id: 'blog', label: 'Blog', href: '/blog' },
  ],
  ru: [
    { id: 'ru-docs', label: 'Документация', href: '/ru/docs/intro' },
    { id: 'ru-language', label: 'Язык', href: '/ru/docs/language/overview' },
    { id: 'ru-stdlib', label: 'Библиотека', href: '/ru/docs/stdlib/overview' },
    { id: 'ru-architecture', label: 'Архитектура', href: '/ru/docs/architecture/overview' },
    { id: 'ru-studio', label: 'Studio', href: '/ru/studio' },
    { id: 'ru-reference', label: 'Справочник', href: '/ru/docs/reference/grammar-ebnf' },
    { id: 'ru-blog', label: 'Блог', href: '/ru/blog' },
  ],
  uk: [
    { id: 'uk-docs', label: 'Документація', href: '/uk/docs/intro' },
    { id: 'uk-language', label: 'Мова', href: '/uk/docs/language/overview' },
    { id: 'uk-stdlib', label: 'Бібліотека', href: '/uk/docs/stdlib/overview' },
    { id: 'uk-architecture', label: 'Архітектура', href: '/uk/docs/architecture/overview' },
    { id: 'uk-studio', label: 'Studio', href: '/uk/studio' },
    { id: 'uk-reference', label: 'Довідник', href: '/uk/docs/reference/grammar-ebnf' },
    { id: 'uk-blog', label: 'Блог', href: '/uk/blog' },
  ],
  es: [
    { id: 'es-docs', label: 'Documentación', href: '/es/docs/intro' },
    { id: 'es-language', label: 'Lenguaje', href: '/es/docs/language/overview' },
    { id: 'es-stdlib', label: 'Biblioteca', href: '/es/docs/stdlib/overview' },
    { id: 'es-architecture', label: 'Arquitectura', href: '/es/docs/architecture/overview' },
    { id: 'es-studio', label: 'Studio', href: '/es/studio' },
    { id: 'es-reference', label: 'Referencia', href: '/es/docs/reference/grammar-ebnf' },
    { id: 'es-blog', label: 'Blog', href: '/es/blog' },
  ],
  fr: [
    { id: 'fr-docs', label: 'Documentation', href: '/fr/docs/intro' },
    { id: 'fr-language', label: 'Langage', href: '/fr/docs/language/overview' },
    { id: 'fr-stdlib', label: 'Bibliothèque', href: '/fr/docs/stdlib/overview' },
    { id: 'fr-architecture', label: 'Architecture', href: '/fr/docs/architecture/overview' },
    { id: 'fr-studio', label: 'Studio', href: '/fr/studio' },
    { id: 'fr-reference', label: 'Référence', href: '/fr/docs/reference/grammar-ebnf' },
    { id: 'fr-blog', label: 'Blog', href: '/fr/blog' },
  ],
  de: [
    { id: 'de-docs', label: 'Dokumentation', href: '/de/docs/intro' },
    { id: 'de-language', label: 'Sprache', href: '/de/docs/language/overview' },
    { id: 'de-stdlib', label: 'Standardbib.', href: '/de/docs/stdlib/overview' },
    { id: 'de-architecture', label: 'Architektur', href: '/de/docs/architecture/overview' },
    { id: 'de-studio', label: 'Studio', href: '/de/studio' },
    { id: 'de-reference', label: 'Referenz', href: '/de/docs/reference/grammar-ebnf' },
    { id: 'de-blog', label: 'Blog', href: '/de/blog' },
  ],
  ja: [
    { id: 'ja-docs', label: 'ドキュメント', href: '/ja/docs/intro' },
    { id: 'ja-language', label: '言語仕様', href: '/ja/docs/language/overview' },
    { id: 'ja-stdlib', label: '標準ライブラリ', href: '/ja/docs/stdlib/overview' },
    { id: 'ja-architecture', label: 'アーキテクチャ', href: '/ja/docs/architecture/overview' },
    { id: 'ja-studio', label: 'Studio', href: '/ja/studio' },
    { id: 'ja-reference', label: 'リファレンス', href: '/ja/docs/reference/grammar-ebnf' },
    { id: 'ja-blog', label: 'ブログ', href: '/ja/blog' },
  ],
  zh: [
    { id: 'zh-docs', label: '文档', href: '/zh/docs/intro' },
    { id: 'zh-language', label: '语言', href: '/zh/docs/language/overview' },
    { id: 'zh-stdlib', label: '标准库', href: '/zh/docs/stdlib/overview' },
    { id: 'zh-architecture', label: '架构', href: '/zh/docs/architecture/overview' },
    { id: 'zh-studio', label: 'Studio', href: '/zh/studio' },
    { id: 'zh-reference', label: '参考', href: '/zh/docs/reference/grammar-ebnf' },
    { id: 'zh-blog', label: '博客', href: '/zh/blog' },
  ],
};

export type NavigationLocation = {
  currentPath: string;
  sectionId: string | null;
  locale: SiteLocale;
  localeHrefs?: Record<SiteLocale, string>;
};

function normalizeNavPath(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

function currentLocation(href: string, id: string, { currentPath, sectionId }: NavigationLocation) {
  const path = normalizeNavPath(currentPath);
  const target = normalizeNavPath(href);
  if (target === path) return 'page' as const;
  const basePath = stripLocalePrefix(path);
  const baseId = id.replace(/^(?:ru|uk|es|fr|de|ja|zh)-/, '');
  if (baseId === 'blog' && basePath.startsWith('/blog')) return 'location' as const;
  if (baseId === 'studio' && (basePath === '/studio' || basePath === '/docs/tooling/studio')) {
    return 'location' as const;
  }
  if (id === sectionId) return 'location' as const;
  return undefined;
}

export function MainNavigation(location: NavigationLocation) {
  const locale = location.locale ?? 'en';
  const items = SECTIONS_BY_LOCALE[locale];
  const strings = SITE_STRINGS[locale];
  return (
    <nav aria-label={strings.mainNavAria} className="main-navigation">
      {items.map(({ id, label, href }) => (
        <Button
          key={id}
          href={href}
          variant="text"
          color="inherit"
          size="small"
          aria-current={currentLocation(href, id, location)}
        >
          {label}
        </Button>
      ))}
    </nav>
  );
}

export function StaticLocaleNavigation({
  locale,
  hrefs,
}: {
  locale: SiteLocale;
  hrefs: Record<SiteLocale, string>;
}) {
  return (
    <nav className="static-locales" aria-label={SITE_STRINGS[locale].localeAria}>
      {SUPPORTED_LOCALES.map((loc) => (
        <a
          key={loc}
          href={hrefs[loc]}
          lang={loc}
          hrefLang={LOCALE_INFO[loc].hrefLang}
          aria-current={locale === loc ? 'page' : undefined}
        >
          {LOCALE_INFO[loc].nativeName}
        </a>
      ))}
    </nav>
  );
}

function drawerControls(locale: SiteLocale, onClose: () => void) {
  return {
    onClose,
    showCloseButton: false,
    headerActions: (
      <IconButton type="button" edge="end" aria-label={SITE_STRINGS[locale].closeNav} onClick={onClose}>
        <CloseIcon />
      </IconButton>
    ),
  };
}

export function MobileNavigation({ disabled = false, localeHrefs, ...location }: NavigationLocation & { disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const locale = location.locale ?? 'en';
  const items = SECTIONS_BY_LOCALE[locale];
  const strings = SITE_STRINGS[locale];
  return (
    <>
      <IconButton
        type="button"
        aria-label={strings.openNav}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <MenuIcon />
      </IconButton>
      <Drawer
        open={open}
        {...drawerControls(locale, () => setOpen(false))}
        title={strings.mobileNavTitle}
        width="min(320px, 100vw)"
        PaperProps={{ role: 'dialog', 'aria-label': strings.mobileNavTitle, 'aria-modal': true }}
      >
        <nav aria-label={strings.mobileNavTitle}>
          <List disablePadding>
            {items.map(({ id, label, href }) => {
              const current = currentLocation(href, id, location);
              return (
                <ListItemButton key={id} component="a" href={href} selected={Boolean(current)} aria-current={current}>
                  <ListItemText primary={label} />
                </ListItemButton>
              );
            })}
            <ListItemButton
              component="a"
              href="https://github.com/verum-lang/verum"
              target="_blank"
              rel="noopener noreferrer"
            >
              <ListItemText primary="GitHub ↗" />
            </ListItemButton>
            {localeHrefs &&
              SUPPORTED_LOCALES.filter((loc) => loc !== locale).map((loc) => {
                const info = LOCALE_INFO[loc];
                return (
                  <ListItemButton
                    key={loc}
                    component="a"
                    lang={loc}
                    hrefLang={info.hrefLang}
                    href={localeSwitchHref(localeHrefs[loc])}
                  >
                    <ListItemText primary={`${info.nativeName} (${info.shortLabel})`} />
                  </ListItemButton>
                );
              })}
          </List>
        </nav>
      </Drawer>
    </>
  );
}

export function SectionNavigation({
  items,
  activeId,
  title,
  locale = 'en',
  disabled = false,
}: {
  items: DocSidebarItem[];
  activeId: string;
  title: string;
  locale?: SiteLocale;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const strings = SITE_STRINGS[locale];
  return (
    <>
      <Button
        type="button"
        variant="text"
        startIcon={<MenuIcon />}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {strings.inThisSection}
      </Button>
      <Drawer
        open={open}
        {...drawerControls(locale, () => setOpen(false))}
        title={title}
        anchor="left"
        width="min(360px, 100vw)"
        PaperProps={{ role: 'dialog', 'aria-label': strings.docSectionsAria, 'aria-modal': true }}
      >
        <nav aria-label={strings.mobileDocNavAria}>
          <DocSidebar items={items} activeId={activeId} />
        </nav>
      </Drawer>
    </>
  );
}
