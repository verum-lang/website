import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, relative, join } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, process.env.LUMEN_OUT_DIR || 'build');
const TRANSLATED_LOCALES = ['ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh'];
const LOCALE_PREFIX_RE = new RegExp(`^\\/(?:${TRANSLATED_LOCALES.join('|')})(?:\\/|$)`);
const pages = new Map();
const failures = [];
let collisions = 0;

function scan(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const subdirs = new Set(entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name));
  for (const item of entries) {
    const file = join(dir, item.name);
    if (item.isDirectory()) scan(file);
    else if (item.name.endsWith('.html')) {
      const stem = item.name.slice(0, -5);
      if (subdirs.has(stem) && !existsSync(join(dir, stem, 'index.html'))) {
        collisions++;
        failures.push(
          `GitHub Pages directory collision: ${relative(output, file)} collides with directory ${relative(output, join(dir, stem))}/ (missing index.html)`,
        );
      }
      const html = readFileSync(file, 'utf8');
      let route = '/' + relative(output, file).replace(/\\/g, '/').replace(/\.html$/, '').replace(/\/index$/, '');
      if (route === '/index') route = '/';
      const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1];
      if (!description?.trim()) failures.push(`${route}: missing page description`);
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
      const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
      if (duplicates.length) failures.push(`${route}: duplicate ids ${[...new Set(duplicates)].join(', ')}`);
      pages.set(route, { html, ids: new Set(ids) });
    }
  }
}

scan(output);

const enRequiredRoutes = [
  '/',
  '/studio',
  '/blog',
  '/blog/verum-examined',
  '/blog/architecture-as-types',
  '/blog/ai-agents-tests-and-proofs',
  '/search',
  '/404',
  '/docs/intro',
  '/docs/language/overview',
  '/docs/stdlib/overview',
  '/docs/architecture/overview',
  '/docs/tooling/studio',
  '/docs/tooling/native-proof-replay',
  '/docs/reference/grammar-ebnf',
  '/docs/reference/cli-commands',
];
const requiredRoutes = [
  ...enRequiredRoutes,
  ...TRANSLATED_LOCALES.flatMap((loc) => enRequiredRoutes.map((route) => (route === '/' ? `/${loc}` : `/${loc}${route}`))),
];
for (const route of requiredRoutes) {
  if (!pages.has(route)) failures.push(`Missing required route: ${route}`);
}

// Verify GitHub Pages deployment invariants across all 7 locales
const requiredFiles = [
  'CNAME',
  '.nojekyll',
  '404.html',
  'index.html',
  'blog/index.html',
  ...TRANSLATED_LOCALES.flatMap((loc) => [`${loc}/index.html`, `${loc}/blog/index.html`]),
];
for (const requiredFile of requiredFiles) {
  if (!existsSync(join(output, requiredFile))) {
    failures.push(`Missing GitHub Pages artifact file: ${requiredFile}`);
  }
}

// Enforce exact 1-to-1 route parity between EN and every translated locale.
const enRoutes = [...pages.keys()].filter((route) => !LOCALE_PREFIX_RE.test(route));
const localeCounts = { en: enRoutes.length };
for (const loc of TRANSLATED_LOCALES) {
  const locRoutes = new Set([...pages.keys()].filter((route) => route === `/${loc}` || route.startsWith(`/${loc}/`)));
  localeCounts[loc] = locRoutes.size;
  for (const route of enRoutes) {
    const expected = route === '/' ? `/${loc}` : `/${loc}${route}`;
    if (!locRoutes.has(expected)) {
      failures.push(`Missing ${loc.toUpperCase()} counterpart route for ${route}: expected ${expected}`);
    }
  }
  for (const route of locRoutes) {
    const expectedEn = route === `/${loc}` ? '/' : route.slice(loc.length + 1);
    if (!pages.has(expectedEn)) {
      failures.push(`Orphan ${loc.toUpperCase()} route without English counterpart: ${route} (expected ${expectedEn})`);
    }
  }
}

const studioNames = ['workspace', 'proof', 'diagnostics', 'architecture', 'commands'];
const requiredStudioAssets = [
  ...studioNames.flatMap((name) => [`img/studio/${name}-dark.png`, `img/studio/${name}-light.png`]),
  ...studioNames.flatMap((name) => [`img/studio/ru/${name}-dark.png`, `img/studio/ru/${name}-light.png`]),
];

for (const asset of requiredStudioAssets) {
  if (!existsSync(join(output, asset))) {
    failures.push(`Missing Studio theme screenshot in build output: /${asset}`);
  }
}

let links = 0;
for (const [route, { html }] of pages) {
  for (const [, attr, raw] of html.matchAll(/\b(href|src)="([^"]+)"/g)) {
    if (!raw || raw.startsWith('//') || /^(?:mailto|tel|data):/.test(raw)) continue;
    const url = new URL(raw.replaceAll('&amp;', '&'), `https://verum-lang.org${route}`);
    if (url.origin !== 'https://verum-lang.org') continue;
    links++;
    const path = decodeURIComponent(url.pathname).replace(/\.html$/, '').replace(/\/$/, '') || '/';
    const target = pages.get(path);
    if (target) {
      if (url.hash && !target.ids.has(decodeURIComponent(url.hash.slice(1)))) {
        failures.push(`${route}: broken anchor ${raw}`);
      }
    } else if (!existsSync(join(output, decodeURIComponent(url.pathname).replace(/\/$/, '')))) {
      failures.push(`${route}: missing ${attr} ${raw}`);
    }
  }
}

const summary = Object.entries(localeCounts)
  .map(([loc, count]) => `${count} ${loc.toUpperCase()}`)
  .join(' / ');
console.log(
  `${pages.size} generated pages (${summary}); ${collisions} Pages dir collisions; ${links} local links/assets checked; ${requiredStudioAssets.length} Studio theme captures verified`,
);
for (const failure of failures) console.error(failure);
if (failures.length) process.exitCode = 1;
