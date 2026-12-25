import React, { useContext, useEffect, useState } from 'react';
import { preventCurrentPageNavigation, staticPageLinkProps } from '@omnitron-dev/lumen-ui/layout';
import { useMediaQuery } from '@omnitron-dev/prism/core';
import { Button, IconButton, List, ListItemButton, ListItemText } from '@omnitron-dev/prism/ui';
import { MenuIcon, CloseIcon } from '@omnitron-dev/prism/icons';
import { Drawer } from '@omnitron-dev/prism/components';
import { DocSidebar, type DocSidebarItem } from '@omnitron-dev/prism/components/doc-layout';
import { SearchControls } from './search-trigger.tsx';
import { LOCALE_INFO, SITE_STRINGS, SUPPORTED_LOCALES, localeSwitchHref, pageHref, stripLocalePrefix, type SiteLocale } from './i18n.ts';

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
  'pt-br': [
    { id: 'pt-br-docs', label: 'Docs', href: '/pt-br/docs/intro' },
    { id: 'pt-br-language', label: 'Linguagem', href: '/pt-br/docs/language/overview' },
    { id: 'pt-br-stdlib', label: 'Biblioteca', href: '/pt-br/docs/stdlib/overview' },
    { id: 'pt-br-architecture', label: 'Arquitetura', href: '/pt-br/docs/architecture/overview' },
    { id: 'pt-br-studio', label: 'Studio', href: '/pt-br/studio' },
    { id: 'pt-br-reference', label: 'Referência', href: '/pt-br/docs/reference/grammar-ebnf' },
    { id: 'pt-br-blog', label: 'Blog', href: '/pt-br/blog' },
  ],
  ko: [
    { id: 'ko-docs', label: '문서', href: '/ko/docs/intro' },
    { id: 'ko-language', label: '언어', href: '/ko/docs/language/overview' },
    { id: 'ko-stdlib', label: '표준 라이브러리', href: '/ko/docs/stdlib/overview' },
    { id: 'ko-architecture', label: '아키텍처', href: '/ko/docs/architecture/overview' },
    { id: 'ko-studio', label: 'Studio', href: '/ko/studio' },
    { id: 'ko-reference', label: '레퍼런스', href: '/ko/docs/reference/grammar-ebnf' },
    { id: 'ko-blog', label: '블로그', href: '/ko/blog' },
  ],
  'zh-tw': [
    { id: 'zh-tw-docs', label: '文件', href: '/zh-tw/docs/intro' },
    { id: 'zh-tw-language', label: '語言', href: '/zh-tw/docs/language/overview' },
    { id: 'zh-tw-stdlib', label: '標準函式庫', href: '/zh-tw/docs/stdlib/overview' },
    { id: 'zh-tw-architecture', label: '架構', href: '/zh-tw/docs/architecture/overview' },
    { id: 'zh-tw-studio', label: 'Studio', href: '/zh-tw/studio' },
    { id: 'zh-tw-reference', label: '參考', href: '/zh-tw/docs/reference/grammar-ebnf' },
    { id: 'zh-tw-blog', label: '部落格', href: '/zh-tw/blog' },
  ],
  pl: [
    { id: 'pl-docs', label: 'Dokumentacja', href: '/pl/docs/intro' },
    { id: 'pl-language', label: 'Język', href: '/pl/docs/language/overview' },
    { id: 'pl-stdlib', label: 'Biblioteka', href: '/pl/docs/stdlib/overview' },
    { id: 'pl-architecture', label: 'Architektura', href: '/pl/docs/architecture/overview' },
    { id: 'pl-studio', label: 'Studio', href: '/pl/studio' },
    { id: 'pl-reference', label: 'Specyfikacja', href: '/pl/docs/reference/grammar-ebnf' },
    { id: 'pl-blog', label: 'Blog', href: '/pl/blog' },
  ],
  it: [
    { id: 'it-docs', label: 'Docs', href: '/it/docs/intro' },
    { id: 'it-language', label: 'Linguaggio', href: '/it/docs/language/overview' },
    { id: 'it-stdlib', label: 'Libreria', href: '/it/docs/stdlib/overview' },
    { id: 'it-architecture', label: 'Architettura', href: '/it/docs/architecture/overview' },
    { id: 'it-studio', label: 'Studio', href: '/it/studio' },
    { id: 'it-reference', label: 'Riferimento', href: '/it/docs/reference/grammar-ebnf' },
    { id: 'it-blog', label: 'Blog', href: '/it/blog' },
  ],
  tr: [
    { id: 'tr-docs', label: 'Belgeler', href: '/tr/docs/intro' },
    { id: 'tr-language', label: 'Dil', href: '/tr/docs/language/overview' },
    { id: 'tr-stdlib', label: 'Kütüphane', href: '/tr/docs/stdlib/overview' },
    { id: 'tr-architecture', label: 'Mimari', href: '/tr/docs/architecture/overview' },
    { id: 'tr-studio', label: 'Studio', href: '/tr/studio' },
    { id: 'tr-reference', label: 'Başvuru', href: '/tr/docs/reference/grammar-ebnf' },
    { id: 'tr-blog', label: 'Blog', href: '/tr/blog' },
  ],
  vi: [
    { id: 'vi-docs', label: 'Tài liệu', href: '/vi/docs/intro' },
    { id: 'vi-language', label: 'Ngôn ngữ', href: '/vi/docs/language/overview' },
    { id: 'vi-stdlib', label: 'Thư viện', href: '/vi/docs/stdlib/overview' },
    { id: 'vi-architecture', label: 'Kiến trúc', href: '/vi/docs/architecture/overview' },
    { id: 'vi-studio', label: 'Studio', href: '/vi/studio' },
    { id: 'vi-reference', label: 'Tham chiếu', href: '/vi/docs/reference/grammar-ebnf' },
    { id: 'vi-blog', label: 'Blog', href: '/vi/blog' },
  ],
  id: [
    { id: 'id-docs', label: 'Dokumentasi', href: '/id/docs/intro' },
    { id: 'id-language', label: 'Bahasa', href: '/id/docs/language/overview' },
    { id: 'id-stdlib', label: 'Pustaka', href: '/id/docs/stdlib/overview' },
    { id: 'id-architecture', label: 'Arsitektur', href: '/id/docs/architecture/overview' },
    { id: 'id-studio', label: 'Studio', href: '/id/studio' },
    { id: 'id-reference', label: 'Referensi', href: '/id/docs/reference/grammar-ebnf' },
    { id: 'id-blog', label: 'Blog', href: '/id/blog' },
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
  const baseId = id.replace(/^(?:pt-br|zh-tw|ru|uk|es|fr|de|ja|zh|ko|pl|it|tr|vi|id)-/, '');
  if (baseId === 'blog' && basePath.startsWith('/blog/')) return 'location' as const;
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
          component="a"
          {...staticPageLinkProps(pageHref(href), currentLocation(href, id, location), {
            trailingSlash: 'ignore',
            fallback: 'label',
          })}
          variant="text"
          color="inherit"
          size="small"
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
          {...staticPageLinkProps(hrefs[loc], locale === loc ? 'page' : undefined, { fallback: 'label' })}
          lang={loc}
          hrefLang={locale === loc ? undefined : LOCALE_INFO[loc].hrefLang}
        >
          {LOCALE_INFO[loc].nativeName}
        </a>
      ))}
    </nav>
  );
}

function useNavigationDrawer(locale: SiteLocale, query: string) {
  const compact = useMediaQuery(query, { noSsr: true });
  const search = useContext(SearchControls);
  const [open, setOpen] = useState(false);
  const onClose = () => setOpen(false);

  // The portal outlives its mobile trigger. Let Prism finish dismissing it
  // and restore focus to the sticky header if the trigger is no longer visible.
  useEffect(() => {
    if (!compact) setOpen(false);
  }, [compact]);

  // A closed drawer cannot restore focus a second time if a resize later
  // hides its trigger. Leave normal Tab navigation and new dialogs alone.
  function onTriggerBlur(event: React.FocusEvent<HTMLButtonElement>) {
    if (event.relatedTarget || window.matchMedia(query).matches) return;
    const trigger = event.currentTarget;
    requestAnimationFrame(() => {
      const fallback = search?.headerButton.current;
      if (document.activeElement === document.body && document.hasFocus() &&
          trigger.isConnected && !trigger.getClientRects().length && fallback?.getClientRects().length &&
          !fallback.closest('[inert], [aria-hidden="true"]')) {
        fallback.focus({ preventScroll: true });
      }
    });
  }

  return {
    triggerProps: { 'aria-expanded': open, onClick: () => setOpen(true), onBlur: onTriggerBlur },
    drawerProps: {
      open,
      onClose,
      fallbackFocusRef: search?.headerButton,
      showCloseButton: false,
      headerActions: (
        <IconButton type="button" edge="end" aria-label={SITE_STRINGS[locale].closeNav} onClick={onClose}>
          <CloseIcon />
        </IconButton>
      ),
    },
  };
}

export function MobileNavigation({ disabled = false, localeHrefs, ...location }: NavigationLocation & { disabled?: boolean }) {
  const locale = location.locale ?? 'en';
  const { triggerProps, drawerProps } = useNavigationDrawer(locale, '(max-width: 1120px)');
  const items = SECTIONS_BY_LOCALE[locale];
  const strings = SITE_STRINGS[locale];
  return (
    <>
      <IconButton
        type="button"
        aria-label={strings.openNav}
        aria-haspopup="dialog"
        disabled={disabled}
        {...triggerProps}
      >
        <MenuIcon />
      </IconButton>
      <Drawer
        {...drawerProps}
        title={strings.mobileNavTitle}
        width="min(320px, 100vw)"
        PaperProps={{ role: 'dialog', 'aria-label': strings.mobileNavTitle, 'aria-modal': true }}
      >
        <nav aria-label={strings.mobileNavTitle}>
          <List disablePadding>
            {items.map(({ id, label, href }) => {
              const current = currentLocation(href, id, location);
              return (
                <ListItemButton
                  key={id}
                  component="a"
                  href={pageHref(href)}
                  selected={Boolean(current)}
                  aria-current={current}
                  onClick={event => {
                    if (preventCurrentPageNavigation(event, { trailingSlash: 'ignore' })) drawerProps.onClose();
                  }}
                >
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
  const { triggerProps, drawerProps } = useNavigationDrawer(locale, '(max-width: 960px)');
  const strings = SITE_STRINGS[locale];
  return (
    <>
      <Button
        type="button"
        variant="text"
        startIcon={<MenuIcon />}
        aria-haspopup="dialog"
        disabled={disabled}
        {...triggerProps}
      >
        {strings.inThisSection}
      </Button>
      <Drawer
        {...drawerProps}
        title={title}
        anchor="left"
        width="min(360px, 100vw)"
        PaperProps={{ role: 'dialog', 'aria-label': strings.docSectionsAria, 'aria-modal': true }}
      >
        <nav aria-label={strings.mobileDocNavAria}>
          <DocSidebar items={items} activeId={activeId} onCurrentPageClick={drawerProps.onClose} />
        </nav>
      </Drawer>
    </>
  );
}
