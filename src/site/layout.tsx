import './highlight.ts';
import React from 'react';
import { renderCodeBlockHtml } from '@omnitron-dev/lumen-ast';
import { PrismProvider, PrismThemeScript } from '@omnitron-dev/prism/core';
import { Link } from '@omnitron-dev/prism/ui';
import { Breadcrumbs } from '@omnitron-dev/prism/components/breadcrumbs';
import { SectionIndex, sectionEntries } from './sidebar.tsx';
import { ArticleFeed } from '@omnitron-dev/lumen-ui/blocks';
import { blogPosts } from './blog.ts';
import { DocLayout, DocSectionNav, DocPagination, staticPageLinkProps } from '@omnitron-dev/lumen-ui/layout';
import type { LumenPageLayoutProps, LumenSidebarItem } from '@omnitron-dev/lumen';
import { PortalIslandHost } from '@omnitron-dev/lumen-ui/runtime';
import { verumTheme } from './theme.ts';
import { VerumBrand } from './brand.tsx';
import { alternateRoutes, corpusIndex } from './translations.ts';
import { documentNavigation } from './document-navigation.ts';
import { injectConformancePanel, parseConformanceFrontmatter } from './conformance-panel.tsx';
import { SearchTrigger } from './search-trigger.tsx';
import { Home, VERUM_CLI_EXAMPLES, scriptExample, verumSourceExample } from './home.tsx';
import { ThemeSelectorPlaceholder } from './theme-selector.tsx';
import { LocaleSelector } from './locale-selector.tsx';
import { MainNavigation, MobileNavigation, StaticLocaleNavigation, SECTIONS_BY_LOCALE } from './navigation.tsx';
import {
  DOCUMENT_STRINGS,
  pageHref,
  LOCALE_INFO,
  SUPPORTED_LOCALES,
  localeFromRoute,
  localizeRoute,
  resolveLocale,
  stripLocalePrefix,
  type SiteLocale,
} from './i18n.ts';

interface FooterGroup {
  id: string;
  title: string;
  links: readonly { label: string; href: string }[];
}

const FOOTER_LABELS_BY_LOCALE: Record<
  SiteLocale,
  {
    groups: [string, string, string, string];
    learn: [string, string, string, string, string];
    language: [string, string, string, string, string];
    platform: [string, string, string, string, string];
    tools: [string, string, string, string, string, string];
  }
> = {
  en: {
    groups: ['Learn', 'Language & Stdlib', 'Verification & Architecture', 'Tools & Reference'],
    learn: ['Introduction', 'Installation', 'Language tour', 'Tutorials', 'Cookbook'],
    language: ['Syntax & types', 'Refinement types', 'Memory & CBGR', 'Context system', 'Standard library'],
    platform: ['Verification overview', 'Architecture as types', 'Compilation pipeline', 'No-libc AOT', 'Trusted kernel'],
    tools: ['Verum Studio', 'Studio manual', 'CLI reference', 'Grammar (EBNF)', 'Blog & essays', 'Source on GitHub ↗'],
  },
  ru: {
    groups: ['Обучение', 'Язык и библиотека', 'Верификация и архитектура', 'Инструменты и справочник'],
    learn: ['Введение', 'Установка', 'Тур по языку', 'Руководства', 'Книга рецептов'],
    language: ['Синтаксис и типы', 'Типы-уточнения', 'Память и CBGR', 'Система контекстов', 'Стандартная библиотека'],
    platform: ['Обзор верификации', 'Архитектура как типы', 'Конвейер компиляции', 'AOT без libc', 'Доверенное ядро'],
    tools: ['Verum Studio', 'Руководство Studio', 'Справочник CLI', 'Грамматика (EBNF)', 'Блог и эссе', 'Исходники на GitHub ↗'],
  },
  uk: {
    groups: ['Навчання', 'Мова і бібліотека', 'Верифікація та архітектура', 'Інструменти і довідник'],
    learn: ['Вступ', 'Установлення', 'Тур мовою', 'Посібники', 'Книга рецептів'],
    language: ['Синтаксис і типи', 'Типи-уточнення', 'Пам’ять і CBGR', 'Система контекстів', 'Стандартна бібліотека'],
    platform: ['Огляд верифікації', 'Архітектура як типи', 'Конвеєр компіляції', 'AOT без libc', 'Довірене ядро'],
    tools: ['Verum Studio', 'Посібник Studio', 'Довідник CLI', 'Граматика (EBNF)', 'Блог та есе', 'Вихідний код на GitHub ↗'],
  },
  es: {
    groups: ['Aprender', 'Lenguaje y biblioteca', 'Verificación y arquitectura', 'Herramientas y referencia'],
    learn: ['Introducción', 'Instalación', 'Recorrido del lenguaje', 'Tutoriales', 'Recetario'],
    language: ['Sintaxis y tipos', 'Tipos de refinamiento', 'Memoria y CBGR', 'Sistema de contextos', 'Biblioteca estándar'],
    platform: ['Resumen de verificación', 'Arquitectura como tipos', 'Pipeline de compilación', 'AOT sin libc', 'Núcleo confiable'],
    tools: ['Verum Studio', 'Manual de Studio', 'Referencia CLI', 'Gramática (EBNF)', 'Blog y ensayos', 'Código en GitHub ↗'],
  },
  fr: {
    groups: ['Apprendre', 'Langage et bibliothèque', 'Vérification et architecture', 'Outils et référence'],
    learn: ['Introduction', 'Installation', 'Tour du langage', 'Tutoriels', 'Recettes'],
    language: ['Syntaxe et types', 'Types de raffinement', 'Mémoire et CBGR', 'Système de contextes', 'Bibliothèque standard'],
    platform: ['Aperçu vérification', 'Architecture comme types', 'Pipeline de compilation', 'AOT sans libc', 'Noyau de confiance'],
    tools: ['Verum Studio', 'Manuel Studio', 'Référence CLI', 'Grammaire (EBNF)', 'Blog et essais', 'Code sur GitHub ↗'],
  },
  de: {
    groups: ['Lernen', 'Sprache & Bibliothek', 'Verifikation & Architektur', 'Werkzeuge & Referenz'],
    learn: ['Einführung', 'Installation', 'Sprachtour', 'Tutorials', 'Kochbuch'],
    language: ['Syntax & Typen', 'Verfeinerungstypen', 'Speicher & CBGR', 'Kontextsystem', 'Standardbibliothek'],
    platform: ['Verifikationsübersicht', 'Architektur als Typen', 'Kompilierungspipeline', 'Zero-libc AOT', 'Vertrauenswürdiger Kernel'],
    tools: ['Verum Studio', 'Studio-Handbuch', 'CLI-Referenz', 'Grammatik (EBNF)', 'Blog & Essays', 'Quellcode auf GitHub ↗'],
  },
  ja: {
    groups: ['学ぶ', '言語と標準ライブラリ', '検証とアーキテクチャ', 'ツールとリファレンス'],
    learn: ['はじめに', 'インストール', '言語ツアー', 'チュートリアル', 'クックブック'],
    language: ['構文と型', '篩型', 'メモリと CBGR', 'コンテキストシステム', '標準ライブラリ'],
    platform: ['検証の概要', '型としてのアーキテクチャ', 'コンパイルパイプライン', 'Zero-libc AOT', '信頼カーネル'],
    tools: ['Verum Studio', 'Studio マニュアル', 'CLI リファレンス', '文法 (EBNF)', 'ブログ・論考', 'GitHub ソース ↗'],
  },
  zh: {
    groups: ['学习指南', '语言与标准库', '验证与架构', '工具与参考'],
    learn: ['简介', '安装指南', '语言导览', '分步教程', '实用手册'],
    language: ['语法与类型', '精化类型', '内存与 CBGR', '上下文系统', '标准库'],
    platform: ['验证概览', '架构即类型', '编译流水线', '无 libc AOT', '可信证明内核'],
    tools: ['Verum Studio', 'Studio 使用手册', 'CLI 参考', '语法规范 (EBNF)', '博客与文章', 'GitHub 源码 ↗'],
  },
};

function buildFooterGroups(locale: SiteLocale): readonly FooterGroup[] {
  const labels = FOOTER_LABELS_BY_LOCALE[locale];
  const l = (route: string) => localizeRoute(route, locale);
  return [
    {
      id: 'learn',
      title: labels.groups[0],
      links: [
        { label: labels.learn[0], href: l('/docs/intro') },
        { label: labels.learn[1], href: l('/docs/getting-started/installation') },
        { label: labels.learn[2], href: l('/docs/getting-started/tour') },
        { label: labels.learn[3], href: l('/docs/tutorials') },
        { label: labels.learn[4], href: l('/docs/cookbook') },
      ],
    },
    {
      id: 'language',
      title: labels.groups[1],
      links: [
        { label: labels.language[0], href: l('/docs/language/types') },
        { label: labels.language[1], href: l('/docs/language/refinement-types') },
        { label: labels.language[2], href: l('/docs/language/memory-model') },
        { label: labels.language[3], href: l('/docs/language/context-system') },
        { label: labels.language[4], href: l('/docs/stdlib/overview') },
      ],
    },
    {
      id: 'platform',
      title: labels.groups[2],
      links: [
        { label: labels.platform[0], href: l('/docs/category/verification') },
        { label: labels.platform[1], href: l('/docs/architecture-types') },
        { label: labels.platform[2], href: l('/docs/architecture/compilation-pipeline') },
        { label: labels.platform[3], href: l('/docs/architecture/no-libc-architecture') },
        { label: labels.platform[4], href: l('/docs/architecture/trusted-kernel') },
      ],
    },
    {
      id: 'tools',
      title: labels.groups[3],
      links: [
        { label: labels.tools[0], href: l('/studio') },
        { label: labels.tools[1], href: l('/docs/tooling/studio') },
        { label: labels.tools[2], href: l('/docs/reference/cli-commands') },
        { label: labels.tools[3], href: l('/docs/reference/grammar-ebnf') },
        { label: labels.tools[4], href: l('/blog') },
        { label: labels.tools[5], href: 'https://github.com/verum-lang/verum' },
      ],
    },
  ];
}

const LOCALE_SIDEBAR_PREFIX_RE = /^(?:ru|uk|es|fr|de|ja|zh)-/;

export function SiteLayout({ children, document: doc, documents, config }: LumenPageLayoutProps) {
  if (!doc.routePath) throw new Error(`Page document has no public route: ${doc.id}`);
  const locale = resolveLocale(doc.locale ?? localeFromRoute(doc.routePath));
  const strings = DOCUMENT_STRINGS[locale];
  const sections = SECTIONS_BY_LOCALE[locale];
  const footerGroups = buildFooterGroups(locale);

  const { byId, byRoute } = corpusIndex(documents);
  const hrefs = alternateRoutes(doc, documents);
  for (const loc of SUPPORTED_LOCALES) hrefs[loc] = pageHref(hrefs[loc]);

  const contains = (items: LumenSidebarItem[]): boolean =>
    items.some((item) =>
      item.type === 'doc'
        ? item.id === doc.id
        : item.type === 'category' && (item.href === doc.routePath || contains(item.items)),
    );

  // Match only sidebars belonging to the active locale.
  const group = Object.entries(config.sidebars).find(([name, items]) => {
    const matchesLocale =
      locale === 'en' ? !LOCALE_SIDEBAR_PREFIX_RE.test(name) : name.startsWith(`${locale}-`);
    return matchesLocale && contains(items);
  });
  const items = group?.[1] ?? [];
  const isHome = doc.frontmatter?.layout === 'home';
  const isBlog = stripLocalePrefix(doc.routePath) === '/blog';
  const isStudioPage = stripLocalePrefix(doc.routePath) === '/studio';
  const homeProps = isHome
    ? {
        locale,
        scriptCode: renderCodeBlockHtml(scriptExample, 'verum'),
        sourceCode: renderCodeBlockHtml(verumSourceExample, 'verum'),
        cliCode: renderCodeBlockHtml(VERUM_CLI_EXAMPLES[locale], 'bash'),
      }
    : null;

  const headings = (doc.headers ?? [])
    .filter((h) => h.depth === 2 || h.depth === 3)
    .map((h) => ({ ...h, level: h.depth }));
  const section = sections.find((entry) => entry.id === group?.[0]);
  const overviewHeadings = headings.filter((heading) => heading.level === 2);
  const navigationTitle = section?.label ?? strings.documentationLabel;
  const { navigation, pagination, parents } = documentNavigation(items, byId, byRoute, doc.id, navigationTitle, locale);
  const sidebarProps = { entries: sectionEntries(navigation), activePath: doc.routePath, title: navigationTitle, locale };
  const location = {
    currentPath: doc.routePath,
    sectionId: section?.id ?? null,
    locale,
    localeHrefs: hrefs,
  };

  const homeHref = locale === 'en' ? '/' : `/${locale}`;
  const docsIntroHref = localizeRoute('/docs/intro', locale);
  const studioHref = localizeRoute('/studio', locale);

  const ancestors = new Map<string, string>();
  if (section) {
    const baseSectionId = section.id.replace(LOCALE_SIDEBAR_PREFIX_RE, '');
    if (baseSectionId === 'studio') {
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
    const startDepth = locale === 'en' ? 1 : 2;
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

  const docLayoutClass =
    [items.length ? '' : 'document-standalone', isStudioPage ? 'studio-page' : ''].filter(Boolean).join(' ') ||
    undefined;

  const siteUrl = config.url?.replace(/\/$/, '') ?? 'https://verum-lang.org';

  // The image path changes with its bytes. Social clients can keep a
  // preview image cached even after refreshing the document itself.
  const card = siteUrl + '/img/social-card.bce44de7585c884c.png';
  const cardAlt = {
    en: 'Verum logo. A platform for verifiable systems.',
    ru: 'Логотип Verum. Платформа для верифицируемых систем.',
    uk: 'Логотип Verum. Платформа для систем, які можна верифікувати.',
    es: 'Logotipo de Verum. Una plataforma para sistemas verificables.',
    fr: 'Logo de Verum. Une plateforme pour les systèmes vérifiables.',
    de: 'Verum-Logo. Eine Plattform für verifizierbare Systeme.',
    ja: 'Verum のロゴ。検証可能なシステムのためのプラットフォーム。',
    zh: 'Verum 标志。面向可验证系统的平台。',
  }[locale];

  const alternateUrl = (path: string) => siteUrl + path;
  const homeLink = staticPageLinkProps(pageHref(homeHref), isHome ? 'page' : undefined, {
    trailingSlash: 'ignore',
    fallback: 'label',
  });

  return (
    <PrismProvider modeStorageKey="verum-theme" defaultMode="dark" themeOverrides={verumTheme}>
      <link rel="icon" href="/favicon.ico" />
      <link rel="icon" type="image/png" sizes="32x32" href="/img/favicon.cce4bc5b59a3afdc.png" />
      <link rel="icon" type="image/svg+xml" sizes="any" href="/img/verum-micro.svg" />
      <link rel="apple-touch-icon" sizes="180x180" href="/img/apple-touch-icon.73013a87b49f9b63.png" />
      <meta property="og:site_name" content="Verum" />
      <meta property="og:url" content={alternateUrl(hrefs[locale])} />
      <meta property="og:image" content={card} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={cardAlt} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:image" content={card} />
      <meta name="twitter:image:alt" content={cardAlt} />
      {SUPPORTED_LOCALES.map((loc) => (
        <link key={loc} rel="alternate" hrefLang={LOCALE_INFO[loc].hrefLang} href={alternateUrl(hrefs[loc])} />
      ))}
      <link rel="alternate" hrefLang="x-default" href={alternateUrl(hrefs.en)} />
      <link rel="preload" as="font" type="font/woff2" href="/fonts/golos-text.woff2" crossOrigin="anonymous" />
      <link rel="preload" as="font" type="font/woff2" href="/fonts/manrope.woff2" crossOrigin="anonymous" />
      <link rel="preload" as="font" type="font/woff2" href="/fonts/JetBrainsMono-Regular.woff2" crossOrigin="anonymous" />
      <PrismThemeScript modeStorageKey="verum-theme" defaultMode="dark" />
      <div className="verum-site" data-locale={locale}>
        <a className="skip-link" href="#main-content">
          {strings.skipToContent}
        </a>
        <header className="site-header">
          <a {...homeLink} className="brand" aria-label={strings.homeAria}>
            <VerumBrand size={28} />
          </a>
          <div className="header-navigation">
            <MainNavigation {...location} />
          </div>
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
              props={{ locale, hrefs }}
            >
              <LocaleSelector locale={locale} hrefs={hrefs} disabled />
            </PortalIslandHost>
            <PortalIslandHost islandId="site-search" component="SearchTrigger" hydrate="load" props={{ locale }}>
              <SearchTrigger locale={locale} />
            </PortalIslandHost>
            <PortalIslandHost islandId="site-theme" component="ThemeSelector" hydrate="load" props={{ locale }}>
              <ThemeSelectorPlaceholder locale={locale} />
            </PortalIslandHost>
            <div className="mobile-nav">
              <PortalIslandHost islandId="site-navigation" component="MobileNavigation" hydrate="visible" props={location}>
                <MobileNavigation {...location} disabled />
              </PortalIslandHost>
            </div>
          </div>
        </header>

        <noscript>
          <style>{'.verum-site .header-actions{display:none}'}</style>
          <StaticLocaleNavigation locale={locale} hrefs={hrefs} />
          <details className="static-navigation">
            <summary>{strings.browseSections}</summary>
            <MainNavigation {...location} />
          </details>
        </noscript>

        {homeProps ? (
          <Home {...homeProps} />
        ) : isBlog ? (
          <main id="main-content" className="blog-index" tabIndex={-1}>
            {children}
            <ArticleFeed
              items={blogPosts(documents, locale)}
              locale={locale}
              featured="latest"
            />
            {pageExports}
          </main>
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
                  <>
                    <PortalIslandHost
                      className="section-drawer"
                      islandId="documentation-navigation"
                      component="SectionDrawer"
                      hydrate="load"
                      props={sidebarProps}
                    >
                      {null}
                    </PortalIslandHost>
                    <SectionIndex {...sidebarProps} />
                  </>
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
                        hydrate="visible"
                        props={{ headings, ariaLabel: strings.pageSectionsAria }}
                      >
                        <DocSectionNav headings={headings} ariaLabel={strings.pageSectionsAria} />
                      </PortalIslandHost>
                    </>
                  )}
                  {pageExports}
                </>
              }
            >
              <div className="document-tools">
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
              <Link component="a" className="footer-name" {...homeLink}>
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
