import './highlight.ts';
import React from 'react';
import { renderCodeBlockHtml } from '@omnitron-dev/lumen-ast';
import { PrismProvider, PrismThemeScript } from '@omnitron-dev/prism/core';
import { Link } from '@omnitron-dev/prism/ui';
import { Breadcrumbs } from '@omnitron-dev/prism/components/breadcrumbs';
import { DocSidebar } from '@omnitron-dev/prism/components/doc-layout';
import { DocLayout, DocSectionNav, DocPagination } from '@omnitron-dev/lumen-ui';
import type { LumenPageLayoutProps, LumenSidebarItem } from '@omnitron-dev/lumen';
import { PortalIslandHost } from '@omnitron-dev/lumen-ui/runtime';
import { verumTheme } from './theme.ts';
import { VerumBrand } from './brand.tsx';
import { documentNavigation } from './document-navigation.ts';
import { injectConformancePanel, parseConformanceFrontmatter } from './conformance-panel.tsx';
import { SearchTrigger } from './search-trigger.tsx';
import { Home, verumSourceExample, verumCliExampleEn, verumCliExampleRu } from './home.tsx';
import { ThemeSelectorPlaceholder } from './theme-selector.tsx';
import { LocaleSelector } from './locale-selector.tsx';
import { MainNavigation, MobileNavigation, SectionNavigation, SECTIONS_BY_LOCALE } from './navigation.tsx';
import { SITE_STRINGS, localizeRoute, resolveLocale, type SiteLocale } from './i18n.ts';

interface FooterGroup {
  id: string;
  title: string;
  links: readonly { label: string; href: string }[];
}

const FOOTER_GROUPS_BY_LOCALE: Record<SiteLocale, readonly FooterGroup[]> = {
  en: [
    {
      id: 'learn',
      title: 'Learn',
      links: [
        { label: 'Introduction', href: '/docs/intro' },
        { label: 'Installation', href: '/docs/getting-started/installation' },
        { label: 'Language tour', href: '/docs/getting-started/tour' },
        { label: 'Tutorials', href: '/docs/tutorials' },
        { label: 'Cookbook', href: '/docs/cookbook' },
      ],
    },
    {
      id: 'language',
      title: 'Language & Stdlib',
      links: [
        { label: 'Syntax & types', href: '/docs/language/types' },
        { label: 'Refinement types', href: '/docs/language/refinement-types' },
        { label: 'Memory & CBGR', href: '/docs/language/memory-model' },
        { label: 'Context system', href: '/docs/language/context-system' },
        { label: 'Standard library', href: '/docs/stdlib/overview' },
      ],
    },
    {
      id: 'platform',
      title: 'Verification & Architecture',
      links: [
        { label: 'Verification overview', href: '/docs/category/verification' },
        { label: 'Architecture as types', href: '/docs/architecture-types' },
        { label: 'Compilation pipeline', href: '/docs/architecture/compilation-pipeline' },
        { label: 'No-libc AOT', href: '/docs/architecture/no-libc-architecture' },
        { label: 'Trusted kernel', href: '/docs/architecture/trusted-kernel' },
      ],
    },
    {
      id: 'tools',
      title: 'Tools & Reference',
      links: [
        { label: 'Verum Studio', href: '/studio' },
        { label: 'Studio manual', href: '/docs/tooling/studio' },
        { label: 'CLI reference', href: '/docs/reference/cli-commands' },
        { label: 'Grammar (EBNF)', href: '/docs/reference/grammar-ebnf' },
        { label: 'Blog & essays', href: '/blog' },
        { label: 'Source on GitHub ↗', href: 'https://github.com/verum-lang/verum' },
      ],
    },
  ],
  ru: [
    {
      id: 'learn',
      title: 'Обучение',
      links: [
        { label: 'Введение', href: '/ru/docs/intro' },
        { label: 'Установка', href: '/ru/docs/getting-started/installation' },
        { label: 'Тур по языку', href: '/ru/docs/getting-started/tour' },
        { label: 'Руководства', href: '/ru/docs/tutorials' },
        { label: 'Книга рецептов', href: '/ru/docs/cookbook' },
      ],
    },
    {
      id: 'language',
      title: 'Язык и библиотека',
      links: [
        { label: 'Синтаксис и типы', href: '/ru/docs/language/types' },
        { label: 'Типы-уточнения', href: '/ru/docs/language/refinement-types' },
        { label: 'Память и CBGR', href: '/ru/docs/language/memory-model' },
        { label: 'Система контекстов', href: '/ru/docs/language/context-system' },
        { label: 'Стандартная библиотека', href: '/ru/docs/stdlib/overview' },
      ],
    },
    {
      id: 'platform',
      title: 'Верификация и архитектура',
      links: [
        { label: 'Обзор верификации', href: '/ru/docs/category/verification' },
        { label: 'Архитектура как типы', href: '/ru/docs/architecture-types' },
        { label: 'Конвейер компиляции', href: '/ru/docs/architecture/compilation-pipeline' },
        { label: 'AOT без libc', href: '/ru/docs/architecture/no-libc-architecture' },
        { label: 'Доверенное ядро', href: '/ru/docs/architecture/trusted-kernel' },
      ],
    },
    {
      id: 'tools',
      title: 'Инструменты и справочник',
      links: [
        { label: 'Verum Studio', href: '/ru/studio' },
        { label: 'Руководство Studio', href: '/ru/docs/tooling/studio' },
        { label: 'Справочник CLI', href: '/ru/docs/reference/cli-commands' },
        { label: 'Грамматика (EBNF)', href: '/ru/docs/reference/grammar-ebnf' },
        { label: 'Блог и эссе', href: '/ru/blog' },
        { label: 'Исходники на GitHub ↗', href: 'https://github.com/verum-lang/verum' },
      ],
    },
  ],
};

function canonicalDocId(doc: LumenPageLayoutProps['document']): string {
  const explicit = doc.frontmatter?.['canonicalId'];
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();
  const locale = resolveLocale(doc.locale);
  if (locale === 'ru' && doc.id.startsWith('ru/')) return doc.id.slice(3);
  return doc.id;
}

export function SiteLayout({ children, document: doc, documents, config }: LumenPageLayoutProps) {
  if (!doc.routePath) throw new Error(`Page document has no public route: ${doc.id}`);
  const locale = resolveLocale(doc.locale ?? (doc.routePath === '/ru' || doc.routePath.startsWith('/ru/') ? 'ru' : 'en'));
  const strings = SITE_STRINGS[locale];
  const sections = SECTIONS_BY_LOCALE[locale];
  const footerGroups = FOOTER_GROUPS_BY_LOCALE[locale];

  const byId = new Map(documents.map((document) => [document.id, document]));
  const byRoute = new Map(documents.map((document) => [document.routePath, document]));

  // Resolve exact EN <-> RU counterpart route using Lumen's canonicalId relation.
  const myCanonical = canonicalDocId(doc);
  let enHref = '/';
  let ruHref = '/ru';
  for (const candidate of documents) {
    if (!candidate.routePath) continue;
    if (canonicalDocId(candidate) === myCanonical) {
      const candidateLocale = resolveLocale(
        candidate.locale ?? (candidate.routePath === '/ru' || candidate.routePath.startsWith('/ru/') ? 'ru' : 'en'),
      );
      if (candidateLocale === 'en') enHref = candidate.routePath;
      else if (candidateLocale === 'ru') ruHref = candidate.routePath;
    }
  }
  if (locale === 'en') enHref = doc.routePath;
  if (locale === 'ru') ruHref = doc.routePath;
  const fallbackRu = localizeRoute(enHref, 'ru');
  if (ruHref === '/ru' && enHref !== '/' && byRoute.has(fallbackRu)) ruHref = fallbackRu;

  const contains = (items: LumenSidebarItem[]): boolean =>
    items.some((item) =>
      item.type === 'doc'
        ? item.id === doc.id
        : item.type === 'category' && (item.href === doc.routePath || contains(item.items)),
    );

  // Match only sidebars belonging to the active locale (ru-* for Russian, non-ru-* for English).
  const group = Object.entries(config.sidebars).find(
    ([name, items]) => (locale === 'ru' ? name.startsWith('ru-') : !name.startsWith('ru-')) && contains(items),
  );
  const items = group?.[1] ?? [];
  const isHome = doc.frontmatter?.layout === 'home';
  const isStudioPage = doc.routePath === '/studio' || doc.routePath === '/ru/studio';
  const homeProps = isHome
    ? {
        locale,
        sourceCode: renderCodeBlockHtml(verumSourceExample, 'verum'),
        cliCode: renderCodeBlockHtml(locale === 'ru' ? verumCliExampleRu : verumCliExampleEn, 'bash'),
      }
    : null;

  const headings = (doc.headers ?? [])
    .filter((h) => h.depth === 2 || h.depth === 3)
    .map((h) => ({ ...h, level: h.depth }));
  const section = sections.find((entry) => entry.id === group?.[0]);
  const overviewHeadings = headings.filter((heading) => heading.level === 2);
  const navigationTitle = section?.label ?? strings.documentationLabel;
  const { navigation, pagination, parents } = documentNavigation(items, byId, byRoute, doc.id, navigationTitle, locale);
  const sidebarProps = { items: navigation, activeId: doc.id, title: navigationTitle };
  const sectionNavProps = { ...sidebarProps, locale };
  const location = {
    currentPath: doc.routePath,
    sectionId: section?.id ?? null,
    locale,
    alternateHref: locale === 'en' ? ruHref : enHref,
    alternateLabel: locale === 'en' ? 'Русский (RU)' : 'English (EN)',
  };

  const homeHref = locale === 'ru' ? '/ru' : '/';
  const docsIntroHref = localizeRoute('/docs/intro', locale);
  const studioHref = localizeRoute('/studio', locale);

  const ancestors = new Map<string, string>();
  if (section) {
    if (section.id === 'studio' || section.id === 'ru-studio') {
      ancestors.set(homeHref, strings.homeLabel);
      ancestors.set(studioHref, strings.studioLabel);
    } else {
      ancestors.set(docsIntroHref, strings.documentationLabel);
      if (section.href !== docsIntroHref) ancestors.set(section.href, section.label);
    }
    for (const parent of parents) {
      if (parent.href && byRoute.has(parent.href)) ancestors.set(parent.href, parent.label);
    }
  } else {
    ancestors.set(homeHref, strings.homeLabel);
    const segments = doc.routePath.split('/').filter(Boolean);
    const startDepth = locale === 'ru' ? 2 : 1;
    for (let depth = startDepth; depth < segments.length; depth++) {
      const href = '/' + segments.slice(0, depth).join('/');
      const parent = byRoute.get(href);
      if (parent) ancestors.set(href, parent.title);
    }
  }
  ancestors.delete(doc.routePath);
  const breadcrumbLinks = [...ancestors].map(([href, name]) => ({ href, name }));

  const conformance = parseConformanceFrontmatter(doc.frontmatter as Record<string, unknown> | undefined);
  const contentWithConformance = injectConformancePanel(children, conformance, locale);

  const pageExports = (
    <div className="page-exports">
      <Link href={`${doc.routePath}.md`} target="_blank" rel="noopener noreferrer">
        {strings.readAsMarkdown}
      </Link>
      <Link href="/llms.txt" target="_blank" rel="noopener noreferrer">
        {strings.agentIndex}
      </Link>
    </div>
  );

  const docLayoutClass = [
    items.length ? '' : 'document-standalone',
    isStudioPage ? 'studio-page' : '',
  ]
    .filter(Boolean)
    .join(' ') || undefined;

  const siteUrl = config.url?.replace(/\/$/, '') ?? 'https://verum-lang.org';

  return (
    <PrismProvider modeStorageKey="verum-theme" defaultMode="dark" themeOverrides={verumTheme}>
      <link rel="icon" href="/img/favicon.ico" />
      <link rel="icon" type="image/svg+xml" href="/img/verum-micro.svg" />
      <meta property="og:image" content={`${siteUrl}/img/social-card.png`} />
      <link rel="apple-touch-icon" sizes="180x180" href="/img/apple-touch-icon.png" />
      <link rel="alternate" hrefLang="en" href={`${siteUrl}${enHref}`} />
      <link rel="alternate" hrefLang="ru" href={`${siteUrl}${ruHref}`} />
      <link rel="alternate" hrefLang="x-default" href={`${siteUrl}${enHref}`} />
      <link rel="preload" as="font" type="font/woff2" href="/fonts/golos-text.woff2" crossOrigin="anonymous" />
      <link rel="preload" as="font" type="font/woff2" href="/fonts/manrope.woff2" crossOrigin="anonymous" />
      <link rel="preload" as="font" type="font/woff2" href="/fonts/JetBrainsMono-Regular.woff2" crossOrigin="anonymous" />
      <PrismThemeScript modeStorageKey="verum-theme" defaultMode="dark" />
      <div className="verum-site" data-locale={locale}>
        <a className="skip-link" href="#main-content">
          {strings.skipToContent}
        </a>
        <header className="site-header">
          <a href={homeHref} className="brand" aria-label={strings.homeAria}>
            <PortalIslandHost islandId="site-brand" component="SiteBrand" hydrate="load" props={{ size: 28 }}>
              <VerumBrand size={28} />
            </PortalIslandHost>
          </a>
          <PortalIslandHost
            className="lumen-portal-island header-navigation"
            islandId="main-navigation"
            component="MainNavigation"
            hydrate="load"
            props={location}
          >
            <MainNavigation {...location} />
          </PortalIslandHost>
          <div className="header-actions">
            <Link
              className="header-github"
              href="https://github.com/verum-lang/verum"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub ↗
            </Link>
            <PortalIslandHost
              islandId="site-locale"
              component="LocaleSelector"
              hydrate="load"
              props={{ locale, enHref, ruHref }}
            >
              <LocaleSelector locale={locale} enHref={enHref} ruHref={ruHref} disabled />
            </PortalIslandHost>
            <PortalIslandHost islandId="site-search" component="SearchTrigger" hydrate="load" props={{ locale }}>
              <SearchTrigger locale={locale} />
            </PortalIslandHost>
            <PortalIslandHost islandId="site-theme" component="ThemeSelector" hydrate="load" props={{ locale }}>
              <ThemeSelectorPlaceholder locale={locale} />
            </PortalIslandHost>
            <div className="mobile-nav">
              <PortalIslandHost islandId="site-navigation" component="MobileNavigation" hydrate="load" props={location}>
                <MobileNavigation {...location} disabled />
              </PortalIslandHost>
            </div>
          </div>
        </header>

        <noscript>
          <style>{'.verum-site .header-actions,.mobile-document-nav > .lumen-portal-island{display:none}'}</style>
          <details className="static-navigation">
            <summary>{strings.browseSections}</summary>
            <MainNavigation {...location} />
          </details>
        </noscript>

        {homeProps ? (
          <PortalIslandHost islandId="site-home" component="Home" hydrate="load" props={homeProps}>
            <Home {...homeProps} />
          </PortalIslandHost>
        ) : (
          <>
            <Breadcrumbs
              className="document-context"
              links={[...breadcrumbLinks, { name: doc.title }]}
              slotProps={{ breadcrumbs: { 'aria-label': strings.breadcrumbAria, maxItems: breadcrumbLinks.length + 1 } }}
            />
            <DocLayout
              className={docLayoutClass}
              sidebar={
                items.length ? (
                  <nav aria-label={strings.docSectionsAria}>
                    <PortalIslandHost
                      islandId="documentation-navigation"
                      component="DocSidebar"
                      hydrate="load"
                      props={sidebarProps}
                    >
                      <DocSidebar {...sidebarProps} />
                    </PortalIslandHost>
                  </nav>
                ) : undefined
              }
              sectionNav={
                <>
                  {headings.length > 0 && (
                    <>
                      <p className="sidebar-label">{strings.onThisPage}</p>
                      <PortalIslandHost
                        islandId="page-sections"
                        component="DocSectionNav"
                        hydrate="load"
                        props={{ headings }}
                      >
                        <DocSectionNav headings={headings} />
                      </PortalIslandHost>
                    </>
                  )}
                  {pageExports}
                </>
              }
            >
              <div className="document-tools">
                {items.length > 0 && (
                  <div className="mobile-document-nav">
                    <PortalIslandHost
                      islandId="section-navigation"
                      component="SectionNavigation"
                      hydrate="load"
                      props={sectionNavProps}
                    >
                      <SectionNavigation {...sectionNavProps} disabled />
                    </PortalIslandHost>
                    <noscript>
                      <details className="static-section">
                        <summary>{strings.inThisSection}</summary>
                        <nav aria-label={strings.mobileDocNavAria}>
                          <DocSidebar {...sidebarProps} />
                        </nav>
                      </details>
                    </noscript>
                  </div>
                )}
                <details className="page-outline">
                  <summary>{headings.length ? strings.onThisPage : strings.pageOptions}</summary>
                  <div className="page-outline-body">
                    {headings.length > 0 && (
                      <DocSectionNav
                        headings={overviewHeadings.length ? overviewHeadings : headings}
                        ariaLabel={strings.pageSectionsAria}
                      />
                    )}
                    {pageExports}
                  </div>
                </details>
              </div>
              <div id="main-content" tabIndex={-1}>
                {contentWithConformance}
              </div>
              {(pagination.prev || pagination.next) && (
                <div className="page-pagination-wrap">
                  <DocPagination className="page-pagination" {...pagination} />
                </div>
              )}
            </DocLayout>
          </>
        )}

        <footer className="site-footer">
          <div className="footer-main">
            <div className="footer-about">
              <Link className="footer-name" href={homeHref}>
                <VerumBrand size={22} />
              </Link>
              <p>{strings.footerTagline}</p>
              <Link className="footer-architecture" href={localizeRoute('/docs/architecture/overview', locale)}>
                {strings.footerArchLink}
              </Link>
            </div>
            <nav className="footer-navigation" aria-label={strings.footerNavAria}>
              {footerGroups.map((groupItem) => (
                <section className="footer-group" key={groupItem.id} aria-labelledby={`footer-${groupItem.id}`}>
                  <h2 id={`footer-${groupItem.id}`}>{groupItem.title}</h2>
                  <ul>
                    {groupItem.links.map((linkItem) => (
                      <li key={linkItem.href}>
                        <Link
                          href={linkItem.href}
                          {...(linkItem.href.startsWith('https://')
                            ? { target: '_blank', rel: 'noopener noreferrer' }
                            : {})}
                        >
                          {linkItem.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </nav>
          </div>
          <div className="site-colophon">
            <span>{strings.colophonLeft}</span>
            <div className="footer-meta">
              <Link href={studioHref}>{strings.colophonStudio}</Link>
              <Link href={localizeRoute('/search', locale)}>{strings.colophonSearch}</Link>
              <Link href="/llms.txt" target="_blank" rel="noopener noreferrer">
                {strings.colophonAgent}
              </Link>
            </div>
          </div>
        </footer>
        <div id="lumen-interactive-root" />
      </div>
    </PrismProvider>
  );
}
