import './src/site/highlight.ts';
import { defineLumenConfig } from '@omnitron-dev/lumen';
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
    locales: ['en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh'],
  },
  islands: documentIslands,
  gates: [conformanceGate],
  trailingSlash: true,
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  sidebars,
  theme: { defaultMode: 'dark', layout: SiteLayout },
});
