import { attributes } from './html-attributes.mjs';
import { checkSegments, segmentFile } from './check-segments.mjs';
import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

const origin = 'https://verum-lang.org';
const languages = [
  'en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh',
  'pt-br', 'ko', 'zh-tw', 'pl', 'it', 'tr', 'vi', 'id',
];
const hash = (bytes, encoding) => createHash('sha256').update(bytes).digest(encoding);

// Pages may report success before all edge caches serve the same generation.
// Retry each stale or unavailable file independently, without changing the URL.
async function read(path, check, request, sleep) {
  const url = origin + '/' + path;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await request(url, {
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(12_000),
      });
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new Error('HTTP ' + response.status);
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!check(bytes)) throw new Error('content differs from the uploaded Pages artifact');
      return bytes;
    } catch (err) {
      if (attempt === 5) throw new Error(url + ' — ' + err.message, { cause: err });
      await sleep(2000 * 2 ** attempt);
    }
  }
}

// A current HTML document can still point at an unavailable script or style.
// Inspect only verified markup and request each shared startup asset once.
function startupAssets(path, html) {
  const assets = new Set();
  const entries = [];
  for (const [tag, kind] of html.matchAll(/<(script|link)\b[^>]*>/gi)) {
    const { type, src, href, rel, as } = attributes(tag);
    let url;
    if (kind.toLowerCase() === 'script') {
      if (type !== 'module' || !src) continue;
      entries.push(src);
      url = src;
    } else {
      if (rel !== 'modulepreload' && rel !== 'stylesheet' && !(rel === 'preload' && as === 'style')) continue;
      url = href;
    }
    if (!/^\/assets\/[\w.-]+\.(?:js|css)$/.test(url)) throw new Error(path + ': unexpected startup asset ' + url);
    assets.add(url.slice(1));
  }
  if (entries.length !== 1) throw new Error(path + ': expected one client entry');
  return assets;
}

export async function verifyPublication(expected, request = fetch, sleep = wait) {
  if (!/^[a-f0-9]{64}$/.test(expected ?? '')) throw new Error('Expected a SHA-256 manifest digest');
  const manifest = JSON.parse(await read('asset-manifest.json',
    bytes => hash(bytes, 'hex') === expected, request, sleep));
  const paths = new Map(Object.values(manifest).filter(entry => entry?.sri).map(entry => [entry.path, entry]));
  async function checked(path) {
    const entry = paths.get(path);
    if (!entry) throw new Error('Missing from release manifest: ' + path);
    return read(path.replace(/index\.html$/, ''), bytes => bytes.length === entry.sizeBytes &&
      'sha256-' + hash(bytes, 'base64') === entry.sri, request, sleep);
  }

  const entry = await checked('pagefind/pagefind-entry.json');
  const metadata = JSON.parse(entry);
  const files = [...paths.keys()];
  const name = segmentFile(files.filter(path => path.startsWith('pagefind/')).map(path => path.slice(9)));
  const clients = [];
  for (const file of ['pagefind.js', 'pagefind-worker.js']) {
    clients.push([file, await checked('pagefind/' + file)]);
  }
  checkSegments(name, await checked('pagefind/' + name), entry, clients);

  // The corpus gate pairs article routes across all locales. A stale
  // translation or cover at the CDN must also fail the live check.
  const posts = files.filter(file => /^blog\/(?:[a-z0-9-]+\/)+index\.html$/.test(file));
  if (!posts.length) throw new Error('No published blog articles in the release manifest');
  const targets = new Set(files.filter(file => /^img\/blog\/[a-z0-9-]+\.(?:svg|webp|avif|png)$/.test(file)));
  const card = await checked('img/social-card.png');
  const versioned = 'img/social-card.' + hash(card, 'hex').slice(0, 16) + '.png';
  if (!(await checked(versioned)).equals(card)) throw new Error('Mismatched public social cards');
  for (const locale of languages) {
    const prefix = locale === 'en' ? '' : locale + '/';
    for (const page of ['index.html', 'search/index.html', 'docs/intro/index.html', 'blog/index.html', 'blog.md', ...posts]) targets.add(prefix + page);
    const info = metadata.languages?.[locale];
    if (!info?.hash?.startsWith(locale + '_')) throw new Error('Missing Pagefind metadata for ' + locale);
    targets.add('pagefind/pagefind.' + info.hash + '.pf_meta');
    targets.add('pagefind/wasm.' + (info.wasm || 'unknown') + '.pagefind');
    // Pagefind keys stay lowercase. Lumen names title indexes with canonical tags.
    const [tag] = Intl.getCanonicalLocales(locale);
    const titles = files.filter(path => path.toLowerCase().startsWith('pagefind/lumen-titles.' + locale + '.') && path.endsWith('.json'));
    if (titles.length !== 1) throw new Error('Expected one title index for ' + locale);
    if (!titles[0].startsWith('pagefind/lumen-titles.' + tag + '.')) throw new Error('Expected title index tag ' + tag);
    targets.add(titles[0]);

    // A working title index can hide an unavailable full-text index.
    // Fetch every language filter and sample one index and result per locale.
    for (const kind of ['filter', 'index', 'fragment']) {
      const parts = files.filter(path => path.startsWith('pagefind/' + kind + '/' + locale + '_') &&
        path.endsWith('.pf_' + kind));
      if (!parts.length) throw new Error('Missing search ' + kind + ' for ' + locale);
      if (kind === 'fragment' && parts.length !== info.page_count) {
        throw new Error('Pagefind fragment count differs from page count for ' + locale);
      }
      for (const path of kind === 'filter' ? parts : [parts.sort()[0]]) targets.add(path);
    }
  }

  const startup = new Set();
  for (const path of targets) {
    const bytes = await checked(path);
    if (path.endsWith('index.html')) {
      for (const file of startupAssets(path, bytes.toString('utf8'))) startup.add(file);
    }
  }
  for (const path of startup) await checked(path);
  return targets.size + startup.size + clients.length + 4; // Entry, segmentation table and both card URLs.
}

if (import.meta.main) {
  const count = await verifyPublication(process.argv[2]);
  console.log('Verified the published manifest and ' + count + ' files across 16 languages on ' + origin);
}
