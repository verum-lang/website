import { attributes } from './html-attributes.mjs';
import { checkSegments, segmentFile } from './check-segments.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, relative, join } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, process.env.LUMEN_OUT_DIR || 'build');
const origin = 'https://verum-lang.org';
const TRANSLATED_LOCALES = [
  'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh',
  'pt-br', 'ko', 'zh-tw', 'pl', 'it', 'tr', 'vi', 'id',
];
const locales = ['en', ...TRANSLATED_LOCALES];
const alternateLanguages = [...locales, 'x-default'];
const pages = new Map();
const localeCounts = Object.fromEntries(locales.map((locale) => [locale, 0]));
let failures = 0;
let collisions = 0;
let links = 0;

function fail(message) {
  failures++;
  console.error(message);
}

function routeFromPath(path) {
  return path.replace(/(?:\/index)?\.html$/, '').replace(/\/$/, '') || '/';
}

function localized(route, locale) {
  if (locale === 'en') return route;
  return route === '/' ? `/${locale}` : `/${locale}${route}`;
}

// Discover every destination before checking links, without loading page bodies.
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
        fail(
          `Pages directory collision: ${relative(output, file)} collides with directory ${relative(output, join(dir, stem))}/ (missing index.html)`,
        );
      }
      const path = relative(output, file).replace(/\\/g, '/');
      const route = routeFromPath('/' + path);
      const first = route.split('/', 2)[1];
      const locale = TRANSLATED_LOCALES.includes(first) ? first : 'en';
      const base = locale === 'en' ? route : route.slice(locale.length + 1) || '/';
      if (pages.has(route)) fail(`Duplicate route ${route}: ${pages.get(route).file} and ${file}`);
      pages.set(route, { file, locale, base });
      localeCounts[locale]++;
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
for (const route of enRequiredRoutes) {
  for (const locale of locales) {
    const required = localized(route, locale);
    if (!pages.has(required)) fail(`Missing required route: ${required}`);
  }
}

const requiredFiles = [
  '_headers',
  '_redirects',
  '404.html',
  'index.html',
  'blog/index.html',
  ...TRANSLATED_LOCALES.flatMap((loc) => [`${loc}/index.html`, `${loc}/blog/index.html`]),
];
for (const requiredFile of requiredFiles) {
  if (!existsSync(join(output, requiredFile))) {
    fail(`Missing Cloudflare Pages artifact file: ${requiredFile}`);
  }
}

const studioNames = ['workspace', 'proof', 'diagnostics', 'architecture', 'commands'];
const requiredStudioAssets = [
  ...studioNames.flatMap((name) => [`img/studio/${name}-dark.png`, `img/studio/${name}-light.png`]),
  ...studioNames.flatMap((name) => [`img/studio/ru/${name}-dark.png`, `img/studio/ru/${name}-light.png`]),
];

for (const asset of requiredStudioAssets) {
  if (!existsSync(join(output, asset))) {
    fail(`Missing Studio theme screenshot in build output: /${asset}`);
  }
}

// A substring retained from a regexp match can keep the entire HTML string
// alive in V8. Copy only the small keys that outlive the page being checked.
function detached(value) {
  return Buffer.from(value).toString();
}

function publicPath(route) {
  if (pages.get(route).base === '/404') return route + '.html';
  return route === '/' ? route : route + '/';
}

// A cached card can outlive the page linking to it. The old address must
// serve the same image, and the shared URL must change whenever its bytes do.
const card = readFileSync(join(output, 'img/social-card.png'));
const cardHash = createHash('sha256').update(card).digest('hex').slice(0, 16);
const cardPath = `/img/social-card.${cardHash}.png`;
if (!readFileSync(join(output, cardPath)).equals(card)) fail('Mismatched social card images');

function checkSocial(route, head) {
  const tags = new Map();
  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
    const { property, name, content } = attributes(tag);
    const key = property ?? name;
    if (!key?.startsWith('og:') && !key?.startsWith('twitter:')) continue;
    if (tags.has(key)) fail(route + ': duplicate ' + key);
    tags.set(key, content);
  }
  for (const [tag, value] of Object.entries({
    'og:url': origin + publicPath(route),
    'og:type': ['/', '/blog'].includes(pages.get(route).base) ? 'website' : 'article',
    'og:image': origin + cardPath,
    'og:image:type': 'image/png',
    'og:image:width': '1200',
    'og:image:height': '630',
    'twitter:card': 'summary_large_image',
    'twitter:image': origin + cardPath,
  })) {
    if (tags.get(tag) !== value) fail(route + ': missing or incorrect ' + tag);
  }
  if (!tags.get('og:image:alt')?.trim() || tags.get('og:image:alt') !== tags.get('twitter:image:alt')) {
    fail(route + ': missing or inconsistent preview image description');
  }
}

function checkLanguage(route, { locale, base }, html) {
  const lang = attributes(/<html\b[^>]*>/i.exec(html)?.[0] ?? '').lang;
  if (lang !== locale) fail(`${route}: html lang must be ${locale}, got ${lang ?? 'none'}`);

  const seen = new Set();
  let canonical = 0;
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  checkSocial(route, head);
  for (const [tag] of head.matchAll(/<link\b[^>]*>/gi)) {
    const { rel, hreflang, href } = attributes(tag);
    const relations = rel?.toLowerCase().split(/\s+/);
    if (relations?.includes('canonical')) {
      canonical++;
      if (href !== origin + publicPath(route)) fail(route + ': incorrect canonical URL ' + href);
    }
    if (!relations?.includes('alternate') || hreflang === undefined) continue;
    if (seen.has(hreflang)) fail(`${route}: duplicate hreflang ${hreflang}`);
    seen.add(hreflang);
    const target = hreflang === 'x-default' ? 'en' : hreflang;
    if (!locales.includes(target)) {
      fail(`${route}: unexpected hreflang ${hreflang}`);
      continue;
    }
    const expected = origin + localized(base === '/404' ? '/404.html' : base, target);
    const directory = base !== '/404' && !expected.endsWith('/');
    if (href !== expected && !(directory && href === expected + '/')) {
      fail(`${route}: hreflang ${hreflang} must point to ${expected}, got ${href}`);
    }
  }
  if (canonical !== 1) fail(route + ': expected one canonical URL in head, got ' + canonical);
  for (const lang of alternateLanguages) {
    if (!seen.has(lang)) fail(`${route}: missing hreflang ${lang}`);
  }
}

const validRootLinks = new Set();
const crossPageAnchors = [];

function checkLinks(route, html, ids) {
  const baseUrl = origin + publicPath(route);
  for (const [, attr, value, single] of html.matchAll(/\b(href|src)=(?:"([^"]+)"|'([^']+)')/g)) {
    const raw = value ?? single;
    if (raw.startsWith('//') || /^(?:mailto|tel|data):/.test(raw)) continue;
    // Cache successful, fragment-free root links shared across pages.
    // Relative URLs and fragments depend on the individual document.
    const reusable = raw.startsWith('/') && !raw.includes('#');
    if (reusable && validRootLinks.has(raw)) {
      links++;
      continue;
    }
    let pathname, anchor;
    try {
      const url = new URL(raw.replaceAll('&amp;', '&'), baseUrl);
      if (url.origin !== origin) continue;
      pathname = decodeURIComponent(url.pathname).replace(/\/$/, '');
      anchor = decodeURIComponent(url.hash.slice(1));
    } catch {
      fail(`${route}: invalid ${attr} ${raw}`);
      continue;
    }
    links++;
    const path = routeFromPath(pathname);
    if (pages.has(path) && (!pathname.endsWith('.html') || existsSync(join(output, pathname)))) {
      if (anchor && path === route && !ids.has(anchor)) fail(`${route}: broken anchor ${raw}`);
      if (anchor && path !== route) crossPageAnchors.push({ route, path, anchor });
    } else if (!existsSync(join(output, pathname))) {
      fail(`${route}: missing ${attr} ${raw}`);
      continue;
    }
    if (reusable) validRootLinks.add(detached(raw));
  }
}

function checkPage(route, page, sourceHeadings) {
  const html = readFileSync(page.file, 'utf8');
  const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1];
  if (!description?.trim()) fail(`${route}: missing page description`);
  checkLanguage(route, page, html);

  const ids = new Set();
  const duplicates = new Set();
  for (const [, value, single] of html.matchAll(/\sid=(?:"([^"]+)"|'([^']+)')/g)) {
    const id = value ?? single;
    if (ids.has(id)) duplicates.add(id);
    ids.add(detached(id));
  }
  if (duplicates.size) fail(`${route}: duplicate ids ${[...duplicates].join(', ')}`);
  page.ids = ids;
  checkLinks(route, html, ids);

  const headings = new Set();
  for (const [tag] of html.matchAll(/<h[1-6]\b[^>]*>/gi)) {
    const { id } = attributes(tag);
    if (id) headings.add(sourceHeadings ? id : detached(id));
  }
  if (sourceHeadings) {
    for (const id of sourceHeadings) {
      if (!headings.has(id)) fail(`${route}: missing translated heading #${id} from ${page.base}`);
    }
  }
  return headings;
}

// The English headings define the anchors every translation must preserve
// on heading elements, independent of filesystem order.
for (const [route, page] of pages) {
  if (page.locale !== 'en') continue;
  page.headings = checkPage(route, page);
  for (const locale of TRANSLATED_LOCALES) {
    const expected = localized(route, locale);
    if (!pages.has(expected)) fail(`Missing ${locale.toUpperCase()} counterpart route for ${route}: expected ${expected}`);
  }
}
for (const [route, page] of pages) {
  if (page.locale === 'en') continue;
  const source = pages.get(page.base);
  if (source?.locale !== 'en') {
    fail(`Orphan ${page.locale.toUpperCase()} route without English counterpart: ${route} (expected ${page.base})`);
  }
  checkPage(route, page, source?.headings);
}

for (const { route, path, anchor } of crossPageAnchors) {
  if (!pages.get(path).ids.has(anchor)) fail(`${route}: broken anchor ${path}#${anchor}`);
}

// A full Pagefind index can still coexist with a missing or stale title
// index. Check the exact destinations, not only the number of rows.
function checkTitles(locale, files) {
  // Lumen uses canonical language tags for titles. Count case variants
  // together so a stale lowercase file cannot coexist with a regional index.
  const [tag] = Intl.getCanonicalLocales(locale);
  const names = files.filter(name => name.toLowerCase().startsWith('lumen-titles.' + locale + '.'));
  if (names.length !== 1) return fail(`Expected one title index for ${locale}, got ${names.length}`);
  if (!names[0].startsWith('lumen-titles.' + tag + '.')) return fail('Expected title index tag ' + tag);
  const bytes = readFileSync(join(output, 'pagefind', names[0]));
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  if (names[0] !== `lumen-titles.${tag}.${hash}.json`) fail(`Incorrect title index hash for ${locale}`);
  const pending = new Set();
  for (const [route, page] of pages) {
    if (page.locale !== locale) continue;
    pending.add(publicPath(route));
  }
  for (const row of JSON.parse(bytes)) {
    if (!Array.isArray(row) || row.length < 2 || !row.every(item => typeof item === 'string' && item.trim())) {
      fail(`Malformed title entry for ${locale}`);
    } else if (!pending.delete(row[0])) {
      fail(`Unexpected or duplicate title destination for ${locale}: ${row[0]}`);
    }
  }
  if (pending.size) fail(`Missing ${pending.size} title destination(s) for ${locale}, including ${pending.values().next().value}`);
}

try {
  const read = name => readFileSync(join(output, 'pagefind', name));
  const entry = read('pagefind-entry.json');
  const { languages } = JSON.parse(entry);
  const files = readdirSync(join(output, 'pagefind'));
  for (const [locale, count] of Object.entries(localeCounts)) {
    checkTitles(locale, files);
    const indexed = languages?.[locale]?.page_count;
    if (indexed !== count) fail(`Pagefind ${locale}: expected ${count} indexed pages, got ${indexed ?? 'none'}`);
  }
  for (const language of Object.keys(languages ?? {})) {
    if (!locales.includes(language)) fail(`Unexpected Pagefind language: ${language}`);
  }
  const name = segmentFile(files);
  checkSegments(name, read(name), entry, ['pagefind.js', 'pagefind-worker.js'].map(file => [file, read(file)]));
} catch (error) {
  fail(`Cannot verify search indexes: ${error.message}`);
}

const summary = Object.entries(localeCounts)
  .map(([loc, count]) => `${count} ${loc.toUpperCase()}`)
  .join(' / ');
console.log(
  `${pages.size} generated pages (${summary}); ${collisions} Pages dir collisions; ${links} local links/assets checked; ${requiredStudioAssets.length} Studio theme captures verified`,
);
if (failures) process.exitCode = 1;
