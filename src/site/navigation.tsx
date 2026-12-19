import React, { useState } from 'react';
import { Button, IconButton, List, ListItemButton, ListItemText } from '@omnitron-dev/prism/ui';
import { MenuIcon, CloseIcon } from '@omnitron-dev/prism/icons';
import { Drawer } from '@omnitron-dev/prism/components';
import { DocSidebar, type DocSidebarItem } from '@omnitron-dev/prism/components/doc-layout';
import { SITE_STRINGS, type SiteLocale } from './i18n.ts';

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
};

export type NavigationLocation = {
  currentPath: string;
  sectionId: string | null;
  locale: SiteLocale;
  alternateHref?: string;
  alternateLabel?: string;
};

function normalizeNavPath(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

function currentLocation(href: string, id: string, { currentPath, sectionId }: NavigationLocation) {
  const path = normalizeNavPath(currentPath);
  const target = normalizeNavPath(href);
  if (target === path) return 'page' as const;
  if ((id === 'blog' && path.startsWith('/blog')) || (id === 'ru-blog' && path.startsWith('/ru/blog'))) {
    return 'location' as const;
  }
  if (
    (id === 'studio' && (path === '/studio' || path === '/docs/tooling/studio')) ||
    (id === 'ru-studio' && (path === '/ru/studio' || path === '/ru/docs/tooling/studio'))
  ) {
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

export function MobileNavigation({ disabled = false, ...location }: NavigationLocation & { disabled?: boolean }) {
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
        onClose={() => setOpen(false)}
        title={strings.mobileNavTitle}
        closeIcon={<CloseIcon />}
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
            {location.alternateHref && location.alternateLabel && (
              <ListItemButton component="a" href={location.alternateHref}>
                <ListItemText primary={location.alternateLabel} />
              </ListItemButton>
            )}
            <ListItemButton
              component="a"
              href="https://github.com/verum-lang/verum"
              target="_blank"
              rel="noopener noreferrer"
            >
              <ListItemText primary="GitHub ↗" />
            </ListItemButton>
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
        onClose={() => setOpen(false)}
        title={title}
        closeIcon={<CloseIcon />}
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
