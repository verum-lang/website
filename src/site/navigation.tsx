import React, { useContext, useEffect, useState } from 'react';
import { preventCurrentPageNavigation, staticPageLinkProps } from '@omnitron-dev/lumen-ui/layout';
import { useMediaQuery } from '@omnitron-dev/prism/core';
import { Button, IconButton, List, ListItemButton, ListItemText } from '@omnitron-dev/prism/ui';
import { MenuIcon, CloseIcon } from '@omnitron-dev/prism/icons';
import { Drawer } from '@omnitron-dev/prism/components';
import { DocSidebar, type DocSidebarItem } from '@omnitron-dev/prism/components/doc-layout';
import { SearchControls } from './search-trigger.tsx';
import { LOCALE_INFO, SITE_STRINGS, SUPPORTED_LOCALES, localePageHref, localeSwitchHref, localizeRoute, pageHref, stripLocalePrefix, type SiteLocale } from './i18n.ts';

// Keep routes and sidebar identifiers independent of translations.
const destinations = [
  ['docs', '/docs/intro'],
  ['language', '/docs/language/overview'],
  ['stdlib', '/docs/stdlib/overview'],
  ['architecture', '/docs/architecture/overview'],
  ['studio', '/studio'],
  ['reference', '/docs/reference/grammar-ebnf'],
  ['blog', '/blog'],
] as const;

type SectionKey = typeof destinations[number][0];
const labels: Record<SiteLocale, Record<SectionKey, string>> = {
  en: {
    docs: 'Docs',
    language: 'Language',
    stdlib: 'Stdlib',
    architecture: 'Architecture',
    studio: 'Studio',
    reference: 'Reference',
    blog: 'Blog',
  },
  ru: {
    docs: 'Документация',
    language: 'Язык',
    stdlib: 'Библиотека',
    architecture: 'Архитектура',
    studio: 'Студия',
    reference: 'Справочник',
    blog: 'Блог',
  },
  uk: {
    docs: 'Документація',
    language: 'Мова',
    stdlib: 'Бібліотека',
    architecture: 'Архітектура',
    studio: 'Студія',
    reference: 'Довідник',
    blog: 'Блог',
  },
  es: {
    docs: 'Documentación',
    language: 'Lenguaje',
    stdlib: 'Biblioteca',
    architecture: 'Arquitectura',
    studio: 'Estudio',
    reference: 'Referencia',
    blog: 'Blog',
  },
  fr: {
    docs: 'Documentation',
    language: 'Langage',
    stdlib: 'Bibliothèque',
    architecture: 'Architecture',
    studio: 'Studio',
    reference: 'Référence',
    blog: 'Blog',
  },
  de: {
    docs: 'Dokumentation',
    language: 'Sprache',
    stdlib: 'Standardbib.',
    architecture: 'Architektur',
    studio: 'Studio',
    reference: 'Referenz',
    blog: 'Blog',
  },
  ja: {
    docs: 'ドキュメント',
    language: '言語仕様',
    stdlib: '標準ライブラリ',
    architecture: 'アーキテクチャ',
    studio: 'スタジオ',
    reference: 'リファレンス',
    blog: 'ブログ',
  },
  zh: {
    docs: '文档',
    language: '语言',
    stdlib: '标准库',
    architecture: '架构',
    studio: '工作台',
    reference: '参考',
    blog: '博客',
  },
  'pt-br': {
    docs: 'Documentação',
    language: 'Linguagem',
    stdlib: 'Biblioteca',
    architecture: 'Arquitetura',
    studio: 'Estúdio',
    reference: 'Referência',
    blog: 'Blog',
  },
  ko: {
    docs: '문서',
    language: '언어',
    stdlib: '표준 라이브러리',
    architecture: '아키텍처',
    studio: '스튜디오',
    reference: '레퍼런스',
    blog: '블로그',
  },
  'zh-tw': {
    docs: '文件',
    language: '語言',
    stdlib: '標準函式庫',
    architecture: '架構',
    studio: '工作台',
    reference: '參考',
    blog: '部落格',
  },
  pl: {
    docs: 'Dokumentacja',
    language: 'Język',
    stdlib: 'Biblioteka',
    architecture: 'Architektura',
    studio: 'Studio',
    reference: 'Specyfikacja',
    blog: 'Blog',
  },
  it: {
    docs: 'Documentazione',
    language: 'Linguaggio',
    stdlib: 'Libreria',
    architecture: 'Architettura',
    studio: 'Studio',
    reference: 'Riferimento',
    blog: 'Blog',
  },
  tr: {
    docs: 'Belgeler',
    language: 'Dil',
    stdlib: 'Kütüphane',
    architecture: 'Mimari',
    studio: 'Stüdyo',
    reference: 'Başvuru',
    blog: 'Blog',
  },
  vi: {
    docs: 'Tài liệu',
    language: 'Ngôn ngữ',
    stdlib: 'Thư viện',
    architecture: 'Kiến trúc',
    studio: 'Studio',
    reference: 'Tham chiếu',
    blog: 'Blog',
  },
  id: {
    docs: 'Dokumentasi',
    language: 'Bahasa',
    stdlib: 'Pustaka',
    architecture: 'Arsitektur',
    studio: 'Studio',
    reference: 'Referensi',
    blog: 'Blog',
  },
};

interface NavSection {
  key: SectionKey;
  id: string;
  href: string;
  label: string;
}

const sections = new Map<SiteLocale, readonly NavSection[]>();

export function navigationSections(locale: SiteLocale): readonly NavSection[] {
  let items = sections.get(locale);
  if (!items) {
    items = destinations.map(([key, route]) => ({
      key,
      id: locale === 'en' ? key : locale + '-' + key,
      href: localizeRoute(route, locale),
      label: labels[locale][key],
    }));
    sections.set(locale, items);
  }
  return items;
}

export type NavigationLocation = {
  currentPath: string;
  sectionId: string | null;
  locale: SiteLocale;
};

function normalizeNavPath(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

function currentLocation({ href, id, key }: NavSection, { currentPath, sectionId }: NavigationLocation) {
  const path = normalizeNavPath(currentPath);
  const target = normalizeNavPath(href);
  if (target === path) return 'page' as const;
  const basePath = stripLocalePrefix(path);
  if (key === 'blog' && basePath.startsWith('/blog/')) return 'location' as const;
  if (key === 'studio' && (basePath === '/studio' || basePath === '/docs/tooling/studio')) {
    return 'location' as const;
  }
  if (id === sectionId) return 'location' as const;
  return undefined;
}

export function MainNavigation(location: NavigationLocation) {
  const locale = location.locale ?? 'en';
  const items = navigationSections(locale);
  const strings = SITE_STRINGS[locale];
  return (
    <nav aria-label={strings.mainNavAria} className="main-navigation">
      {items.map(item => (
        <a
          key={item.id}
          {...staticPageLinkProps(pageHref(item.href), currentLocation(item, location), {
            trailingSlash: 'ignore',
            fallback: 'label',
          })}
        >
          {item.label}
        </a>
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

export function MobileNavigation({ disabled = false, ...location }: NavigationLocation & { disabled?: boolean }) {
  const locale = location.locale ?? 'en';
  const { triggerProps, drawerProps } = useNavigationDrawer(locale, '(max-width: 1120px)');
  const items = navigationSections(locale);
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
            {items.map(item => {
              const { id, label, href } = item;
              const current = currentLocation(item, location);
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
            {SUPPORTED_LOCALES.filter((loc) => loc !== locale).map((loc) => {
              const info = LOCALE_INFO[loc];
              return (
                <ListItemButton
                  key={loc}
                  component="a"
                  lang={loc}
                  hrefLang={info.hrefLang}
                  href={localeSwitchHref(localePageHref(location.currentPath, loc))}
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
