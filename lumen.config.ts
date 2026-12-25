import './src/site/highlight.ts';
import { defineLumenConfig } from '@omnitron-dev/lumen';
import { orderArticles } from '@omnitron-dev/lumen-ui/blocks';
import { localeFromRoute, stripLocalePrefix, SUPPORTED_LOCALES, TRAILING_SLASH } from './src/site/i18n.ts';
import { blogGate, blogPosts } from './src/site/blog.ts';
import { translationGate } from './src/site/translations.ts';
import { SiteLayout } from './src/site/layout.tsx';
import { documentIslands } from './src/site/islands.ts';
import { conformanceGate } from './src/site/gates.ts';
import sidebars from './src/data/sidebars.json' with { type: 'json' };

export default defineLumenConfig({
  title: 'Verum',
  tagline: 'A systems language, execution engine, standard library, and verification toolchain designed together.',
  url: process.env.SITE_URL || 'https://verum-lang.org',
  baseUrl: process.env.SITE_BASE_URL || '/',
  srcDir: 'docs',
  pagesDir: 'pages',
  publicDir: 'static',
  outDir: process.env.LUMEN_OUT_DIR || 'build',
  clientEntry: 'src/site/client.ts',
  locales: {
    defaultLocale: 'en',
    locales: [...SUPPORTED_LOCALES],
  },
  islands: documentIslands,
  documentIndex: ({ document, documents }) => {
    const route = document.routePath;
    if (!route || stripLocalePrefix(route) !== '/blog') return undefined;
    return orderArticles(blogPosts(documents, localeFromRoute(route))).map((post) => post.documentId);
  },
  gates: [translationGate, conformanceGate, blogGate],
  trailingSlash: TRAILING_SLASH,
  externalSsrStyles: true,
  singleClientStylesheet: true,
  compactCodeLines: true,
  cacheSsrThemes: true,
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  sidebars,
  theme: { defaultMode: 'dark', layout: SiteLayout },
});
