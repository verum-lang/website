import './highlight.ts';
import React from 'react';
import { renderCodeBlockHtml } from '@omnitron-dev/lumen-ast';
import { PrismProvider, PrismThemeScript } from '@omnitron-dev/prism/core/ltr';
import { Breadcrumbs } from '@omnitron-dev/prism/components/breadcrumbs';
import { SectionIndex, sectionSize } from './sidebar.tsx';
import { ArticleFeed, type ArticleFeedLabels } from '@omnitron-dev/lumen-ui/blocks';
import { blogPosts } from './blog.ts';
import { DocLayout, DocSectionNav, DocPagination, staticPageLinkProps } from '@omnitron-dev/lumen-ui/layout';
import type { LumenPageLayoutProps, LumenSidebarItem } from '@omnitron-dev/lumen';
import { PortalIslandHost } from '@omnitron-dev/lumen-ui/runtime';
import { verumTheme } from './theme.ts';
import { VerumBrand } from './brand.tsx';
import { alternateRoutes, corpusIndex } from './translations.ts';
import { documentNavigation } from './document-navigation.ts';
import { reserveCodeSpace } from './code-layout.ts';
import { injectConformancePanel, parseConformanceFrontmatter } from './conformance-panel.tsx';
import { SearchTrigger } from './search-trigger.tsx';
import { Home, VERUM_CLI_EXAMPLES, scriptExample, verumSourceExample } from './home.tsx';
import { ThemeSelectorPlaceholder } from './theme-selector.tsx';
import { LocaleSelector } from './locale-selector.tsx';
import { MainNavigation, MobileNavigation, StaticLocaleNavigation, navigationSections } from './navigation.tsx';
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
    tools: ['Verum Studio', 'Руководство по Студии', 'Справочник CLI', 'Грамматика (EBNF)', 'Блог и эссе', 'Исходники на GitHub ↗'],
  },
  uk: {
    groups: ['Навчання', 'Мова і бібліотека', 'Верифікація та архітектура', 'Інструменти і довідник'],
    learn: ['Вступ', 'Установлення', 'Тур мовою', 'Посібники', 'Книга рецептів'],
    language: ['Синтаксис і типи', 'Типи-уточнення', 'Пам’ять і CBGR', 'Система контекстів', 'Стандартна бібліотека'],
    platform: ['Огляд верифікації', 'Архітектура як типи', 'Конвеєр компіляції', 'AOT без libc', 'Довірене ядро'],
    tools: ['Verum Studio', 'Посібник зі Студії', 'Довідник CLI', 'Граматика (EBNF)', 'Блог та есе', 'Вихідний код на GitHub ↗'],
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
  'pt-br': {
    groups: ['Aprender', 'Linguagem e biblioteca', 'Verificação e arquitetura', 'Ferramentas e referência'],
    learn: ['Introdução', 'Instalação', 'Tour pela linguagem', 'Tutoriais', 'Livro de receitas'],
    language: ['Sintaxe e tipos', 'Tipos de refinamento', 'Memória e CBGR', 'Sistema de contextos', 'Biblioteca padrão'],
    platform: ['Visão geral da verificação', 'Arquitetura como tipos', 'Pipeline de compilação', 'AOT sem libc', 'Núcleo confiável'],
    tools: ['Verum Studio', 'Manual do Studio', 'Referência CLI', 'Gramática (EBNF)', 'Blog e ensaios', 'Código no GitHub ↗'],
  },
  ko: {
    groups: ['학습', '언어와 표준 라이브러리', '검증과 아키텍처', '도구와 레퍼런스'],
    learn: ['소개', '설치', '언어 둘러보기', '튜토리얼', '쿡북'],
    language: ['문법과 타입', '정제 타입', '메모리와 CBGR', '컨텍스트 시스템', '표준 라이브러리'],
    platform: ['검증 개요', '타입으로서의 아키텍처', '컴파일 파이프라인', 'No-libc AOT', '신뢰 커널'],
    tools: ['Verum Studio', 'Studio 매뉴얼', 'CLI 레퍼런스', '문법 (EBNF)', '블로그와 에세이', 'GitHub 소스 ↗'],
  },
  'zh-tw': {
    groups: ['學習指南', '語言與標準函式庫', '驗證與架構', '工具與參考'],
    learn: ['簡介', '安裝', '語言導覽', '教學課程', '實戰手冊'],
    language: ['語法與型別', '精化型別', '記憶體與 CBGR', '上下文系統', '標準函式庫'],
    platform: ['驗證概覽', '架構即型別', '編譯管線', '無 libc AOT', '可信核心'],
    tools: ['Verum Studio', 'Studio 手冊', 'CLI 參考', '語法規範 (EBNF)', '部落格與文章', 'GitHub 原始碼 ↗'],
  },
  pl: {
    groups: ['Nauka', 'Język i biblioteka', 'Weryfikacja i architektura', 'Narzędzia i dokumentacja'],
    learn: ['Wprowadzenie', 'Instalacja', 'Przewodnik po języku', 'Samouczki', 'Zbiór przepisów'],
    language: ['Składnia i typy', 'Typy rafinowane', 'Pamięć i CBGR', 'System kontekstów', 'Biblioteka standardowa'],
    platform: ['Przegląd weryfikacji', 'Architektura jako typy', 'Potok kompilacji', 'AOT bez libc', 'Zaufane jądro'],
    tools: ['Verum Studio', 'Podręcznik Studio', 'Dokumentacja CLI', 'Gramatyka (EBNF)', 'Blog i eseje', 'Kod na GitHubie ↗'],
  },
  it: {
    groups: ['Impara', 'Linguaggio e libreria', 'Verifica e architettura', 'Strumenti e riferimento'],
    learn: ['Introduzione', 'Installazione', 'Tour del linguaggio', 'Tutorial', 'Ricettario'],
    language: ['Sintassi e tipi', 'Tipi di raffinamento', 'Memoria e CBGR', 'Sistema di contesti', 'Libreria standard'],
    platform: ['Panoramica verifica', 'Architettura come tipi', 'Pipeline di compilazione', 'AOT senza libc', 'Kernel fidato'],
    tools: ['Verum Studio', 'Manuale Studio', 'Riferimento CLI', 'Grammatica (EBNF)', 'Blog e saggi', 'Codice su GitHub ↗'],
  },
  tr: {
    groups: ['Öğren', 'Dil ve standart kütüphane', 'Doğrulama ve mimari', 'Araçlar ve başvuru'],
    learn: ['Giriş', 'Kurulum', 'Dil turu', 'Eğitimler', 'Tarif kitabı'],
    language: ['Sözdizimi ve tipler', 'İnceltme tipleri', 'Bellek ve CBGR', 'Bağlam sistemi', 'Standart kütüphane'],
    platform: ['Doğrulama özeti', 'Tipler olarak mimari', 'Derleme hattı', 'libc’siz AOT', 'Güvenilir çekirdek'],
    tools: ['Verum Studio', 'Studio kılavuzu', 'CLI başvurusu', 'Dilbilgisi (EBNF)', 'Blog ve makaleler', 'GitHub’da kaynak kod ↗'],
  },
  vi: {
    groups: ['Học tập', 'Ngôn ngữ & thư viện', 'Kiểm chứng & kiến trúc', 'Công cụ & tham chiếu'],
    learn: ['Giới thiệu', 'Cài đặt', 'Khám phá ngôn ngữ', 'Hướng dẫn', 'Sổ tay mẫu'],
    language: ['Cú pháp & kiểu dữ liệu', 'Kiểu tinh chỉnh', 'Bộ nhớ & CBGR', 'Hệ thống ngữ cảnh', 'Thư viện chuẩn'],
    platform: ['Tổng quan kiểm chứng', 'Kiến trúc dưới dạng kiểu', 'Quy trình biên dịch', 'AOT không libc', 'Nhân tin cậy'],
    tools: ['Verum Studio', 'Sổ tay Studio', 'Tham chiếu CLI', 'Ngữ pháp (EBNF)', 'Blog & bài viết', 'Mã nguồn trên GitHub ↗'],
  },
  id: {
    groups: ['Belajar', 'Bahasa & Pustaka', 'Verifikasi & Arsitektur', 'Alat & Referensi'],
    learn: ['Pengantar', 'Instalasi', 'Tur bahasa', 'Tutorial', 'Resep kode'],
    language: ['Sintaks & tipe', 'Tipe penyempurnaan', 'Memori & CBGR', 'Sistem konteks', 'Pustaka standar'],
    platform: ['Ringkasan verifikasi', 'Arsitektur sebagai tipe', 'Alur kompilasi', 'AOT tanpa libc', 'Kernel tepercaya'],
    tools: ['Verum Studio', 'Panduan Studio', 'Referensi CLI', 'Tata bahasa (EBNF)', 'Blog & esai', 'Kode di GitHub ↗'],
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

const ARTICLE_FEED_LABELS: Partial<Record<SiteLocale, Partial<ArticleFeedLabels>>> = {
  'pt-br': { feed: 'Artigos', featured: 'Artigo mais recente', authors: 'Autores', tags: 'Tags' },
  ko: { feed: '아티클', featured: '최신 글', authors: '작성자', tags: '태그' },
  'zh-tw': { feed: '文章', featured: '最新文章', authors: '作者', tags: '標籤' },
  pl: { feed: 'Artykuły', featured: 'Najnowszy artykuł', authors: 'Autorzy', tags: 'Tagi' },
  it: { feed: 'Articoli', featured: 'Ultimo articolo', authors: 'Autori', tags: 'Tag' },
  tr: { feed: 'Makaleler', featured: 'En son makale', authors: 'Yazarlar', tags: 'Etiketler' },
  vi: { feed: 'Bài viết', featured: 'Bài viết mới nhất', authors: 'Tác giả', tags: 'Thẻ' },
  id: { feed: 'Artikel', featured: 'Artikel terbaru', authors: 'Penulis', tags: 'Tag' },
};

const LOCALE_SIDEBAR_PREFIX_RE = /^(?:pt-br|zh-tw|ru|uk|es|fr|de|ja|zh|ko|pl|it|tr|vi|id)-/;

// Only the body face belongs on the critical path. JSX links are hoisted
// into the head by React, so emit the other two hints as static markup.
// Keep the URLs literal and same-origin. Never interpolate document data.
const secondaryFontHints = {
  __html: [
    '<link rel="preload" as="font" type="font/woff2" href="/fonts/manrope.woff2" crossorigin="anonymous">',
    '<link rel="preload" as="font" type="font/woff2" href="/fonts/JetBrainsMono-Regular.woff2" crossorigin="anonymous">',
  ].join(''),
};

export function SiteLayout({ children, document: doc, documents, config }: LumenPageLayoutProps) {
  if (!doc.routePath) throw new Error(`Page document has no public route: ${doc.id}`);
  const locale = resolveLocale(doc.locale ?? localeFromRoute(doc.routePath));
  const strings = DOCUMENT_STRINGS[locale];
  const sections = navigationSections(locale);
  const footerGroups = buildFooterGroups(locale);

  const { byId, byRoute } = corpusIndex(documents);
  const hrefs = alternateRoutes(doc, documents);
  // Both interactive menus reconstruct their URLs from this one logical path.
  // Check every target against the validated corpus, including localized roots and 404.html.
  for (const loc of SUPPORTED_LOCALES) {
    if (hrefs[loc] !== localizeRoute(doc.routePath, loc)) throw new Error('Inconsistent alternate for ' + doc.path);
    hrefs[loc] = pageHref(hrefs[loc]);
  }

  const contains = (items: LumenSidebarItem[]): boolean =>
    items.some((item) =>
      item.type === 'doc'
        ? item.id === doc.id
        : item.type === 'category' && (item.href === doc.routePath || contains(item.items)),
    );

  // Match only sidebars belonging to the active locale.
  const group = Object.entries(config.sidebars).find(([name, items]) => {
    const sidebarLocale = name.match(LOCALE_SIDEBAR_PREFIX_RE)?.[0].slice(0, -1) ?? 'en';
    return sidebarLocale === locale && contains(items);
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
    .map(({ id, title, depth }) => ({ id, title, level: depth }));
  const section = sections.find((entry) => entry.id === group?.[0]);
  const overviewHeadings = headings.filter((heading) => heading.level === 2);
  const navigationTitle = section?.label ?? strings.documentationLabel;
  const { navigation, pagination, parents } = documentNavigation(items, byId, byRoute, doc.id, navigationTitle, locale);
  const sidebarProps = { activePath: doc.routePath, title: navigationTitle, locale };
  const location = {
    currentPath: doc.routePath,
    sectionId: section?.id ?? null,
    locale,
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
  const contentWithConformance = injectConformancePanel(reserveCodeSpace(children), conformance, locale);

  const pageExports = (
    <div className="page-exports">
      <a href={`${doc.routePath}.md`} target="_blank" rel="noopener noreferrer">
        {strings.readAsMarkdown}
      </a>
      <a href="/llms.txt" target="_blank" rel="noopener noreferrer">
        {strings.agentIndex}
      </a>
    </div>
  );

  const standalone = !homeProps && !isBlog && items.length === 0;
  const docLayoutClass =
    [standalone ? 'document-standalone' : '', isStudioPage ? 'studio-page' : ''].filter(Boolean).join(' ') ||
    undefined;

  const siteUrl = config.url?.replace(/\/$/, '') ?? 'https://verum-lang.org';

  // The image path changes with its bytes. Social clients can keep a
  // preview image cached even after refreshing the document itself.
  const card = siteUrl + '/img/social-card.bce44de7585c884c.png';
  const cardAlt = ({
    en: 'Verum logo. A platform for verifiable systems.',
    ru: 'Логотип Verum. Платформа для верифицируемых систем.',
    uk: 'Логотип Verum. Платформа для систем, які можна верифікувати.',
    es: 'Logotipo de Verum. Una plataforma para sistemas verificables.',
    fr: 'Logo de Verum. Une plateforme pour les systèmes vérifiables.',
    de: 'Verum-Logo. Eine Plattform für verifizierbare Systeme.',
    ja: 'Verum のロゴ。検証可能なシステムのためのプラットフォーム。',
    zh: 'Verum 标志。面向可验证系统的平台。',
    'pt-br': 'Logotipo do Verum. Uma plataforma para sistemas verificáveis.',
    ko: 'Verum 로고. 검증 가능한 시스템을 위한 플랫폼.',
    'zh-tw': 'Verum 標誌。面向可驗證系統的平台。',
    pl: 'Logo Verum. Platforma dla systemów weryfikowalnych.',
    it: 'Logo di Verum. Una piattaforma per sistemi verificabili.',
    tr: 'Verum logosu. Doğrulanabilir sistemler için bir platform.',
    vi: 'Biểu trưng Verum. Nền tảng dành cho các hệ thống có thể kiểm chứng.',
    id: 'Logo Verum. Platform untuk sistem yang dapat diverifikasi.',
  } satisfies Record<SiteLocale, string>)[locale];

  const alternateUrl = (path: string) => siteUrl + path;
  const homeLink = staticPageLinkProps(pageHref(homeHref), isHome ? 'page' : undefined, {
    trailingSlash: 'ignore',
    fallback: 'label',
  });

  return (
    <PrismProvider modeStorageKey="verum-theme" defaultMode="dark" themeOverrides={verumTheme}>
      {/* Release the first paint at the article opening, even for streamed long pages. */}
      <link rel="expect" href="#content-start" blocking="render" />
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
      <PrismThemeScript modeStorageKey="verum-theme" defaultMode="dark" />
      <div className="verum-site" data-locale={locale} data-standalone={standalone || undefined}>
        <div hidden dangerouslySetInnerHTML={secondaryFontHints} />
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
            <a
              className="header-github"
              href="https://github.com/verum-lang/verum"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub ↗
            </a>
            <PortalIslandHost
              islandId="site-locale"
              component="LocaleSelector"
              hydrate="load"
              props={{ locale, currentPath: doc.routePath }}
            >
              <LocaleSelector locale={locale} currentPath={doc.routePath} disabled />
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
            <span id="content-start" hidden />
            {children}
            <ArticleFeed
              items={blogPosts(documents, locale)}
              locale={locale}
              labels={ARTICLE_FEED_LABELS[locale]}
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
                      props={{ ...sidebarProps, size: sectionSize(navigation) }}
                    >
                      {null}
                    </PortalIslandHost>
                    <SectionIndex {...sidebarProps} items={navigation} />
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
                        props={{ size: headings.length }}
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
                <span id="content-start" hidden />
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
              <a className="footer-name" {...homeLink}>
                <VerumBrand size={22} />
              </a>
              <p>{strings.footerTagline}</p>
              <a className="footer-architecture" href={localizeRoute('/docs/architecture/overview', locale)}>
                {strings.footerArchLink}
              </a>
            </div>
            <nav className="footer-navigation" aria-label={strings.footerNavAria}>
              {footerGroups.map((groupItem) => (
                <section className="footer-group" key={groupItem.id} aria-labelledby={`footer-${groupItem.id}`}>
                  <h2 id={`footer-${groupItem.id}`}>{groupItem.title}</h2>
                  <ul>
                    {groupItem.links.map((linkItem) => (
                      <li key={linkItem.href}>
                        <a
                          href={linkItem.href}
                          {...(linkItem.href.startsWith('https://')
                            ? { target: '_blank', rel: 'noopener noreferrer' }
                            : {})}
                        >
                          {linkItem.label}
                        </a>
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
              <a href={studioHref}>{strings.colophonStudio}</a>
              <a href={localizeRoute('/search', locale)}>{strings.colophonSearch}</a>
              <a href="/llms.txt" target="_blank" rel="noopener noreferrer">
                {strings.colophonAgent}
              </a>
            </div>
          </div>
        </footer>
        <div id="lumen-interactive-root" />
      </div>
    </PrismProvider>
  );
}
