import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('./check-routes.js', import.meta.url));
const locales = [
  'en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh',
  'pt-br', 'ko', 'zh-tw', 'pl', 'it', 'tr', 'vi', 'id',
];
const routes = [
  '/', '/404.html', '/studio', '/search', '/blog', '/blog/verum-examined',
  '/blog/architecture-as-types', '/blog/ai-agents-tests-and-proofs', '/docs/intro',
  '/docs/language/overview', '/docs/stdlib/overview', '/docs/architecture/overview',
  '/docs/tooling/studio', '/docs/tooling/native-proof-replay',
  '/docs/reference/grammar-ebnf', '/docs/reference/cli-commands',
];

function fixture(t, mutateTitles = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'verum-routes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function write(path, data = '') {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  }

  const card = 'preview bytes';
  const cardHash = createHash('sha256').update(card).digest('hex').slice(0, 16);
  const cardPath = 'img/social-card.' + cardHash + '.png';
  write('img/social-card.png', card);
  write(cardPath, card);
  const image = 'https://verum-lang.org/' + cardPath;
  write('_headers', '/*\n  X-Content-Type-Options: nosniff\n');
  write('_redirects', '/pt /pt-br/ 301\n');
  for (const name of ['workspace', 'proof', 'diagnostics', 'architecture', 'commands']) {
    for (const theme of ['dark', 'light']) {
      write(`img/studio/${name}-${theme}.png`);
      write(`img/studio/ru/${name}-${theme}.png`);
    }
  }
  const languages = Object.fromEntries(locales.map((code) => [code, { page_count: routes.length }]));
  const entry = JSON.stringify({ languages });
  write('pagefind/pagefind-entry.json', entry);
  const index = createHash('sha256').update(entry).digest('hex');
  const table = JSON.stringify({ schema: 1, language: 'ja', index, rules: ['参照|先'] });
  const hash = createHash('sha256').update(table).digest('hex');
  const name = 'lumen-segments.ja.' + hash.slice(0, 16) + '.json';
  write('pagefind/' + name, table);
  for (const file of ['pagefind.js', 'pagefind-worker.js']) {
    write('pagefind/' + file, JSON.stringify({ path: name, digest: hash, index }));
  }

  const titleFiles = new Map();
  for (const code of locales) {
    const rows = routes.map(route => {
      const path = (code === 'en' ? '' : '/' + code) + route;
      return [route === '/404.html' || route === '/' ? path : path + '/', 'Title'];
    });
    mutateTitles(code, rows);
    const bytes = JSON.stringify(rows);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    const [tag] = Intl.getCanonicalLocales(code);
    const path = `pagefind/lumen-titles.${tag}.${hash}.json`;
    titleFiles.set(code, path);
    write(path, bytes);
  }
  for (const route of routes) {
    const path = (code) => code === 'en' || code === 'x-default' ? route : '/' + code + (route === '/' ? '' : route);
    const links = [...locales, 'x-default'].map((code) => {
      const target = path(code);
      // Exercise both forms of directory URLs, including the default language.
      const slash = target !== '/' && route !== '/404.html' && code !== 'ja' ? '/' : '';
      return `<link href="https://verum-lang.org${target}${slash}" hrefLang="${code}" rel="alternate">`;
    }).join('');
    const headings = [1, 2, 3, 4, 5, 6].map((i) => `<h${i} id="part-${i}">Heading</h${i}>`).join('');
    for (const code of locales) {
      const file = route === '/404.html' ? path(code) : join(path(code), 'index.html');
      const canonical = 'https://verum-lang.org/' + file.replace(/^\//, '').replace(/index\.html$/, '');
      write(file, `<html lang="${code}"><head><meta name="description" content="Page"><link rel="canonical" href="${canonical}">${links}
        <meta property="og:type" content="${route === '/' || route === '/blog' ? 'website' : 'article'}">
        <meta property="og:url" content="${canonical}">
        <meta property="og:image" content="${image}"><meta property="og:image:type" content="image/png">
        <meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
        <meta property="og:image:alt" content="Verum">
        <meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${image}">
        <meta name="twitter:image:alt" content="Verum"></head>
        <body>${headings}<a href="#part-2">Here</a><a href="/zh/docs/intro#part-4">Other</a></body></html>`);
    }
  }

  return {
    titleFiles,
    write,
    remove: (path) => rmSync(join(dir, path), { force: true }),
    read: (path) => readFileSync(join(dir, path), 'utf8'),
    check: () => spawnSync(process.execPath, [checker], {
      env: { ...process.env, LUMEN_OUT_DIR: dir },
      encoding: 'utf8',
    }),
  };
}

test('checks every translated route, heading and local anchor, including forward references', (t) => {
  const { read, write, check } = fixture(t);
  const pristine = check();
  assert.equal(pristine.status, 0, pristine.stderr);
  assert.match(pristine.stdout, /256 generated pages/);

  const path = 'fr/docs/intro/index.html';
  write(path, read(path)
    .replace('lang="fr"', 'lang="de"')
    .replace('https://verum-lang.org/ja/docs/intro', 'https://verum-lang.org/ja/blog')
    .replace('hrefLang="x-default"', 'hrefLang="ru"')
    .replace('<h6 id="part-6">Heading</h6>', '<div id="part-6"></div>')
    .replace('</body>', '<div id="part-5"></div><a href="#missing"></a><img src="/missing.png"></body>'));
  const later = 'zh/docs/intro/index.html';
  write(later, read(later).replace('id="part-4"', 'id="renamed"'));
  write('404.html', read('404.html').replace('https://verum-lang.org/zh/404.html', 'https://verum-lang.org/zh/404.html/'));
  const bad = check();
  assert.equal(bad.status, 1);
  for (const message of [
    '/fr/docs/intro: html lang must be fr', 'hreflang ja must point to https://verum-lang.org/ja/docs/intro',
    'duplicate hreflang ru', 'missing hreflang x-default', 'missing translated heading #part-6',
    '/404: hreflang zh must point to https://verum-lang.org/zh/404.html',
    'duplicate ids part-5', 'broken anchor #missing', 'missing src /missing.png',
    '/blog: broken anchor /zh/docs/intro#part-4',
  ]) assert.ok(bad.stderr.includes(message), message);
});

test('rejects incomplete, extra and mismatched Pagefind language counts', (t) => {
  const { read, write, check } = fixture(t);
  const path = 'pagefind/pagefind-entry.json';
  const { languages } = JSON.parse(read(path));
  languages.es.page_count--;
  delete languages.ja;
  languages.sv = { page_count: 1 };
  write(path, JSON.stringify({ languages }));
  const bad = check();
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Pagefind es: expected 16 indexed pages, got 15/);
  assert.match(bad.stderr, /Pagefind ja: expected 16 indexed pages, got none/);
  assert.match(bad.stderr, /Unexpected Pagefind language: sv/);
});

for (const [locale, tag] of [['pt-br', 'pt-BR'], ['zh-tw', 'zh-TW']]) {
  test(`requires one title index with canonical tag ${tag}`, (t) => {
    const { titleFiles, read, write, remove, check } = fixture(t);
    const original = titleFiles.get(locale);
    assert.ok(original.startsWith('pagefind/lumen-titles.' + tag + '.'));
    const bytes = read(original);
    const duplicate = `pagefind/lumen-titles.${locale}.0000000000000000.json`;
    write(duplicate, bytes);
    const both = check();
    assert.equal(both.status, 1);
    assert.ok(both.stderr.includes(`Expected one title index for ${locale}, got 2`));
    remove(duplicate);
    remove(original);
    write(original.toLowerCase(), bytes);
    const wrongCase = check();
    assert.equal(wrongCase.status, 1);
    assert.ok(wrongCase.stderr.includes('Expected title index tag ' + tag));
  });
}

test('rejects duplicate, empty and cross-language titles even with correct counts', (t) => {
  const { check } = fixture(t, (code, rows) => {
    if (code === 'uk') rows[0] = rows[1];
    if (code === 'zh') rows[0][0] = '/ja/';
    if (code === 'de') rows[0][1] = ' ';
  });
  const bad = check();
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /duplicate title destination for uk/);
  assert.match(bad.stderr, /duplicate title destination for zh/);
  assert.match(bad.stderr, /Malformed title entry for de/);
  assert.match(bad.stderr, /Missing 1 title destination\(s\) for uk/);
});

test('uses the real Pages directory URL for relative links, checks canonical hosts and Cloudflare Pages config files', (t) => {
  const { read, write, remove, check } = fixture(t);
  const file = 'pt-br/docs/intro/index.html';
  write('pt-br/docs/intro/detail.png', 'png');
  write(file, read(file).replace('</body>', '<img src="detail.png"></body>'));
  const good = check();
  assert.equal(good.status, 0, good.stderr);
  remove('_headers');
  remove('_redirects');
  write(file, read(file).replace('rel="canonical" href="https://verum-lang.org', 'rel="canonical" href="https://wrong.example'));
  const bad = check();
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /incorrect canonical URL/);
  assert.match(bad.stderr, /Missing Cloudflare Pages artifact file: _headers/);
  assert.match(bad.stderr, /Missing Cloudflare Pages artifact file: _redirects/);
});

test('rejects a previous Japanese segmentation table even if language counts are unchanged', (t) => {
  const { read, write, check } = fixture(t);
  const path = 'pagefind/pagefind-entry.json';
  write(path, JSON.stringify({ ...JSON.parse(read(path)), version: 'another generation' }));
  const result = check();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /segmentation table does not match/);
});

test('a localized page cannot reuse a stale card or advertise a second preview', (t) => {
  const { read, write, check } = fixture(t);
  const file = 'ja/docs/intro/index.html';
  write(file, read(file)
    .replace(/social-card\.[a-f0-9]{16}\.png/g, 'social-card.png')
    .replace('</head>', '<meta property="og:image" content="https://verum-lang.org/img/social-card.png"></head>'));
  const result = check();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /duplicate og:image/);
  assert.match(result.stderr, /missing or incorrect twitter:image/);
});

test('localized home and blog indexes use website, individual articles use article', (t) => {
  const { read, write, check } = fixture(t);
  const home = 'ru/index.html';
  const blog = 'fr/blog/index.html';
  const post = 'uk/blog/verum-examined/index.html';
  write(blog, read(blog).replace('content="website"', 'content="article"'));
  write(post, read(post).replace('content="article"', 'content="website"'));
  const doc = 'de/docs/intro/index.html';
  write(home, read(home).replace('content="website"', 'content="article"'));
  write(doc, read(doc).replace('content="article"', 'content="website"'));
  const result = check();
  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes('/ru: missing or incorrect og:type'));
  assert.ok(result.stderr.includes('/fr/blog: missing or incorrect og:type'));
  assert.ok(result.stderr.includes('/uk/blog/verum-examined: missing or incorrect og:type'));
  assert.ok(result.stderr.includes('/de/docs/intro: missing or incorrect og:type'));
});
