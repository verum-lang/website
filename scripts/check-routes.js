import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, relative, join } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, process.env.LUMEN_OUT_DIR || 'build');
const pages = new Map();
const failures = [];

function scan(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, item.name);
    if (item.isDirectory()) scan(file);
    else if (item.name.endsWith('.html')) {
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
  ...enRequiredRoutes.map((route) => (route === '/' ? '/ru' : `/ru${route}`)),
];
for (const route of requiredRoutes) {
  if (!pages.has(route)) failures.push(`Missing required route: ${route}`);
}

// Enforce exact 1-to-1 EN <-> RU route parity across the entire site.
const enRoutes = [...pages.keys()].filter((route) => route !== '/ru' && !route.startsWith('/ru/'));
const ruRoutes = new Set([...pages.keys()].filter((route) => route === '/ru' || route.startsWith('/ru/')));
for (const route of enRoutes) {
  const expectedRu = route === '/' ? '/ru' : `/ru${route}`;
  if (!ruRoutes.has(expectedRu)) {
    failures.push(`Missing Russian counterpart route for ${route}: expected ${expectedRu}`);
  }
}
for (const route of ruRoutes) {
  const expectedEn = route === '/ru' ? '/' : route.slice(3);
  if (!pages.has(expectedEn)) {
    failures.push(`Orphan Russian route without English counterpart: ${route} (expected ${expectedEn})`);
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
    const path = decodeURIComponent(url.pathname).replace(/\/$/, '') || '/';
    const target = pages.get(path);
    if (target) {
      if (url.hash && !target.ids.has(decodeURIComponent(url.hash.slice(1)))) {
        failures.push(`${route}: broken anchor ${raw}`);
      }
    } else if (!existsSync(join(output, path))) {
      failures.push(`${route}: missing ${attr} ${raw}`);
    }
  }
}

console.log(
  `${pages.size} generated pages (${enRoutes.length} EN / ${ruRoutes.size} RU); ${links} local links/assets checked; ${requiredStudioAssets.length} Studio theme captures verified`,
);
for (const failure of failures) console.error(failure);
if (failures.length) process.exitCode = 1;
