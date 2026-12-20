import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { verifyPublication } from './check-live-pages.mjs';

function fixture(change = () => {}) {
  const files = {};
  const bodies = new Map();
  const add = path => {
    const body = Buffer.from('verified ' + path);
    const sri = 'sha256-' + createHash('sha256').update(body).digest('base64');
    files[path] = { path, sizeBytes: body.length, sri };
    bodies.set('/' + path.replace(/index\.html$/, ''), body);
  };
  for (const lang of ['en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh']) {
    const prefix = lang === 'en' ? '' : lang + '/';
    for (const dir of ['', 'search/', 'docs/intro/']) add(prefix + dir + 'index.html');
    add('pagefind/lumen-titles.' + lang + '.f1aa.json');
    add('pagefind/pagefind.' + lang + '_b32.pf_meta');
  }
  for (const name of ['pagefind.js', 'pagefind-worker.js', 'pagefind-entry.json']) add('pagefind/' + name);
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
  assert.equal(count, 43);
  assert.equal(calls.size, 44);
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

test('rejects missing or ambiguous indexes and missing localized routes', async () => {
  await assert.rejects(fixture(files => { delete files['pagefind/pagefind.de_b32.pf_meta']; }).verify(), /index for de/);
  await assert.rejects(fixture((_, add) => add('pagefind/lumen-titles.zh.other.json')).verify(), /index for zh/);
  await assert.rejects(fixture(files => { delete files['es/search/index.html']; }).verify(), /es\/search/);
});
