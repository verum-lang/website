import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

const origin = 'https://verum-lang.org';
const languages = ['en', 'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh'];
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

export async function verifyPublication(expected, request = fetch, sleep = wait) {
  if (!/^[a-f0-9]{64}$/.test(expected ?? '')) throw new Error('Expected a SHA-256 manifest digest');
  const manifest = JSON.parse(await read('asset-manifest.json',
    bytes => hash(bytes, 'hex') === expected, request, sleep));
  const paths = new Map(Object.values(manifest).filter(entry => entry?.sri).map(entry => [entry.path, entry]));
  const targets = new Set(['pagefind/pagefind.js', 'pagefind/pagefind-worker.js', 'pagefind/pagefind-entry.json']);
  const files = [...paths.keys()];
  for (const locale of languages) {
    const prefix = locale === 'en' ? '' : locale + '/';
    for (const page of ['index.html', 'search/index.html', 'docs/intro/index.html']) targets.add(prefix + page);
    for (const [start, end] of [['lumen-titles.' + locale + '.', '.json'], ['pagefind.' + locale + '_', '.pf_meta']]) {
      const matches = files.filter(path => path.startsWith('pagefind/' + start) && path.endsWith(end));
      if (matches.length !== 1) throw new Error('Expected one ' + start + ' index for ' + locale);
      targets.add(matches[0]);
    }
  }

  for (const path of targets) {
    const entry = paths.get(path);
    if (!entry) throw new Error('Missing from release manifest: ' + path);
    const route = path.replace(/index\.html$/, '');
    await read(route, bytes => bytes.length === entry.sizeBytes &&
      'sha256-' + hash(bytes, 'base64') === entry.sri, request, sleep);
  }
  return targets.size;
}

if (import.meta.main) {
  const count = await verifyPublication(process.argv[2]);
  console.log('Verified the published manifest and ' + count + ' files across eight languages on ' + origin);
}
