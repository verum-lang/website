import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { verifyPublication } from './check-live-pages.mjs';

function fixture(change = () => {}) {
  const files = {};
  const bodies = new Map();
  const add = (path, content = 'verified ' + path) => {
    const body = Buffer.from(content);
    const sri = 'sha256-' + createHash('sha256').update(body).digest('base64');
    files[path] = { path, sizeBytes: body.length, sri };
    bodies.set('/' + path.replace(/index\.html$/, ''), body);
  };
  const card = 'preview image';
  const hashPrefix = createHash('sha256').update(card).digest('hex').slice(0, 16);
  add('img/social-card.png', card);
  add('img/social-card.' + hashPrefix + '.png', card);
  const html = '<head><link href="/assets/react.abcd.js" rel="modulepreload">' +
    '<link rel="preload" as="style" href="/assets/ssr.css">' +
    '<link rel="stylesheet" href="/assets/main.css"></head>' +
    '<body><script type="module" src="/assets/client.js"></script></body>';
  for (const name of ['react.abcd.js', 'ssr.css', 'main.css', 'client.js']) add('assets/' + name);
  add('img/blog/logic.svg');
  const languages = {};
  for (const lang of [
    'en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh',
    'pt-br', 'ko', 'zh-tw', 'pl', 'it', 'tr', 'vi', 'id',
  ]) {
    const prefix = lang === 'en' ? '' : lang + '/';
    for (const dir of ['', 'search/', 'docs/intro/', 'blog/', 'blog/logic/']) add(prefix + dir + 'index.html', html);
    add(prefix + 'blog.md');
    const [tag] = Intl.getCanonicalLocales(lang);
    add('pagefind/lumen-titles.' + tag + '.f1aa.json');
    languages[lang] = { hash: lang + '_b32', wasm: lang === 'en' ? 'en' : null, page_count: 1 };
    add('pagefind/pagefind.' + lang + '_b32.pf_meta');
    for (const kind of ['index', 'fragment', 'filter']) {
      add('pagefind/' + kind + '/' + lang + '_one.pf_' + kind);
    }
  }
  const entry = JSON.stringify({ languages });
  add('pagefind/pagefind-entry.json', entry);
  const index = createHash('sha256').update(entry).digest('hex');
  const table = JSON.stringify({ schema: 1, language: 'ja', index, rules: ['参照|先'] });
  const hash = createHash('sha256').update(table).digest('hex');
  const name = 'lumen-segments.ja.' + hash.slice(0, 16) + '.json';
  add('pagefind/' + name, table);
  for (const file of ['pagefind.js', 'pagefind-worker.js']) {
    add('pagefind/' + file, JSON.stringify({ path: name, digest: hash, index }));
  }
  for (const name of ['wasm.en.pagefind', 'wasm.unknown.pagefind']) add('pagefind/' + name);
  change(files, add);
  const manifest = JSON.stringify(files);
  bodies.set('/asset-manifest.json', manifest);
  const digest = createHash('sha256').update(manifest).digest('hex');
  const calls = new Map();
  const delays = [];
  const verify = intercept => verifyPublication(digest, (url, options) => {
    const { pathname, origin, search } = new URL(url);
    assert.equal(origin, 'https://verum-lang.org');
    assert.equal(search, '');
    assert.equal(options.redirect, 'error');
    calls.set(pathname, (calls.get(pathname) ?? 0) + 1);
    return intercept?.(pathname, calls.get(pathname)) ?? new Response(bodies.get(pathname));
  }, async ms => { delays.push(ms); });
  return { calls, delays, verify };
}

test('waits for the published manifest and retries only unavailable or stale files', async () => {
  const { verify, calls, delays } = fixture();
  const count = await verify((url, attempt) => {
    if (attempt === 1) {
      if (url === '/asset-manifest.json' || url === '/fr/') return new Response('old release');
      if (url === '/pagefind/pagefind.ja_b32.pf_meta') return new Response('', { status: 503 });
    }
  });
  assert.equal(count, 189);
  assert.equal(calls.size, 190);
  assert.equal(calls.get('/assets/react.abcd.js'), 1);
  assert.equal(calls.get('/assets/client.js'), 1);
  assert.equal(calls.get('/assets/ssr.css'), 1);
  assert.deepEqual(delays, [2000, 2000, 2000]);
  assert.equal(calls.get('/ru/search/'), 1);
  assert.equal(calls.get('/pagefind/pagefind.ja_b32.pf_meta'), 2);
});

test('a previous successful deployment cannot satisfy the new release check', async () => {
  const { verify, calls } = fixture();
  await assert.rejects(verify(() => new Response('{}')), /asset-manifest.json.*differs/);
  assert.deepEqual([...calls], [['/asset-manifest.json', 6]]);
});

test('rejects a corrupt title index even with a correct status and length', async () => {
  const { verify } = fixture();
  await assert.rejects(verify(path => path.includes('lumen-titles.uk.')
    ? new Response('tampered' + path) : undefined), /lumen-titles.uk.*differs/);
});

for (const [locale, tag] of [['pt-br', 'pt-BR'], ['zh-tw', 'zh-TW']]) {
  test(`checks the canonical ${tag} title index independently of lowercase Pagefind keys`, async () => {
    const canonical = `pagefind/lumen-titles.${tag}.f1aa.json`;
    const { verify, calls } = fixture();
    await verify();
    assert.equal(calls.get('/' + canonical), 1);
    assert.equal(calls.get(`/pagefind/pagefind.${locale}_b32.pf_meta`), 1);
    await assert.rejects(fixture((_, add) => add(canonical.toLowerCase())).verify(),
      { message: 'Expected one title index for ' + locale });
    await assert.rejects(fixture((files, add) => {
      delete files[canonical];
      add(canonical.toLowerCase());
    }).verify(), { message: 'Expected title index tag ' + tag });
  });
}

test('rejects missing or ambiguous indexes and missing localized routes', async () => {
  await assert.rejects(fixture(files => { delete files['pagefind/pagefind.de_b32.pf_meta']; }).verify(), /pagefind\.de_b32\.pf_meta/);
  await assert.rejects(fixture((_, add) => add('pagefind/lumen-titles.zh.other.json')).verify(), /index for zh/);
  await assert.rejects(fixture(files => { delete files['es/search/index.html']; }).verify(), /es\/search/);
});

test('checks shared runtimes, language filters and full-text data independently of titles', async () => {
  const { verify, calls } = fixture((_, add) => add('pagefind/filter/ru_second.pf_filter'));
  await verify();
  assert.equal(calls.get('/pagefind/wasm.unknown.pagefind'), 1);
  assert.equal(calls.get('/pagefind/filter/ru_second.pf_filter'), 1);
  assert.equal(calls.get('/pagefind/index/uk_one.pf_index'), 1);
  assert.equal(calls.get('/pagefind/fragment/de_one.pf_fragment'), 1);
  await assert.rejects(fixture(files => { delete files['pagefind/filter/es_one.pf_filter']; }).verify(), /filter for es/);
  await assert.rejects(fixture((_, add) => add('pagefind/fragment/fr_duplicate.pf_fragment')).verify(), /count for fr/);
  await assert.rejects(fixture().verify(path => path.endsWith('.pf_index')
    ? new Response('', { status: 503 }) : undefined), /pf_index.*HTTP 503/);
});

test('requires the Japanese segmentation table and matching clients on Pages', async () => {
  await assert.rejects(fixture(files => {
    delete files[Object.keys(files).find(path => path.includes('lumen-segments.ja.'))];
  }).verify(), /Expected one Japanese/);
  await assert.rejects(fixture((_, add) => add('pagefind/pagefind-worker.js', 'previous'))
    .verify(), /pagefind-worker.js does not reference/);
  await assert.rejects(fixture().verify(path => path.includes('lumen-segments.ja.')
    ? new Response('stale') : undefined), /lumen-segments.ja.*differs/);
});

test('checks both image URLs even when the HTML is current', async () => {
  await assert.rejects(fixture().verify(path => path === '/img/social-card.png'
    ? new Response('old card') : undefined), /social-card.png.*differs/);
  await assert.rejects(fixture(files => {
    delete files[Object.keys(files).find(key => /^img\/social-card\.[0-9a-f]{16}\.png$/.test(key))];
  }).verify(), /Missing from release manifest: img\/social-card/);
});

test('checks startup assets across localized routes against the release manifest', async () => {
  await assert.rejects(fixture().verify(path => path === '/assets/client.js'
    ? new Response('previous bundle') : undefined), /client.js.*differs/);
  await assert.rejects(fixture(files => { delete files['assets/react.abcd.js']; }).verify(),
    /Missing from release manifest: assets\/react/);
  await assert.rejects(fixture((_, add) => add('zh/search/index.html', '<head></head>')).verify(),
    /zh\/search.*expected one client entry/);
  await assert.rejects(fixture((_, add) => add('uk/docs/intro/index.html',
    '<script src="https://example.org/client.js" type="module"></script>')).verify(),
    /uk\/docs\/intro.*unexpected startup asset/);
});

test('checks every published blog mirror, article and shared cover', async () => {
  const { verify, calls } = fixture();
  await verify();
  assert.equal(calls.get('/img/blog/logic.svg'), 1);
  for (const locale of [
    '', 'ru/', 'uk/', 'es/', 'fr/', 'de/', 'ja/', 'zh/',
    'pt-br/', 'ko/', 'zh-tw/', 'pl/', 'it/', 'tr/', 'vi/', 'id/',
  ]) {
    for (const route of ['blog/', 'blog.md', 'blog/logic/']) {
      assert.equal(calls.get('/' + locale + route), 1);
    }
  }
  await assert.rejects(fixture(files => { delete files['ja/blog/logic/index.html']; }).verify(),
    /Missing from release manifest: ja\/blog\/logic/);
  await assert.rejects(fixture(files => { delete files['pt-br/blog/logic/index.html']; }).verify(),
    /Missing from release manifest: pt-br\/blog\/logic/);
  for (const target of ['/de/blog/', '/fr/blog.md', '/ru/blog/logic/', '/zh-tw/blog.md', '/img/blog/logic.svg']) {
    const stale = fixture();
    await assert.rejects(stale.verify(path => path === target ? new Response('old') : undefined),
      error => error.message.includes(target) && error.message.includes('differs'));
    assert.equal(stale.calls.get(target), 6);
  }
});
