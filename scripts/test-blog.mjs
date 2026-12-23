import assert from 'node:assert/strict';
import test from 'node:test';
import { blogGate, blogPosts } from '../src/site/blog.ts';

function article(slug, locale = 'en') {
  const root = (locale === 'en' ? '' : '/' + locale) + '/blog/';
  return {
    path: root + slug + '.md', routePath: root + slug, id: locale + slug, locale,
    title: slug + ' ' + locale, headers: [{ depth: 1, title: slug + ' ' + locale, id: slug }],
    frontmatter: {
      publishedAt: '2024-02-29', authors: ['Team ' + locale], description: 'Description ' + locale,
      ...(locale === 'en' ? {} : { canonicalId: 'en' + slug }),
    },
  };
}

const art = { src: '/img/blog/logic.svg', width: 960, height: 540 };

test('article discovery follows the localized public projection, even for a new slug', () => {
  const post = article('logic');
  post.frontmatter.cover = art;
  const documents = [
    { routePath: '/blog' }, { routePath: '/blogroll/ignored' }, { routePath: '/docs/blog/sample' },
    article('new'), post, article('logic', 'ja'),
  ];
  assert.equal(blogGate.run({ documents }).passed, true);
  assert.deepEqual(blogPosts(documents, 'en').map(p => p.id), ['logic', 'new']);
  assert.deepEqual(blogPosts(documents, 'ja'), [{
    id: 'logic', title: 'logic ja', href: '/ja/blog/logic/', documentId: 'jalogic',
    publishedAt: '2024-02-29', authors: ['Team ja'], description: 'Description ja', cover: { ...art, alt: '' },
  }]);
  assert.equal(blogPosts(documents, 'en')[1].cover, undefined);
});

test('a shared informative cover retains the translation’s own alternative text', () => {
  const source = article('logic');
  source.frontmatter.cover = { ...art, alt: 'Proof diagram' };
  const translation = article('logic', 'ja');
  translation.frontmatter.cover = { ...art, alt: '証明の図' };
  const documents = [source, translation];
  assert.equal(blogGate.run({ documents }).passed, true);
  assert.deepEqual(blogPosts(documents, 'ja')[0].cover, translation.frontmatter.cover);
});

for (const [label, cover] of [
  ['inherited', undefined], ['missing', art], ['empty', { ...art, alt: '' }], ['blank', { ...art, alt: '  ' }],
]) {
  test('rejects ' + label + ' localized alt on a shared informative cover', () => {
    const source = article('logic');
    source.frontmatter.cover = { ...art, alt: 'Proof diagram' };
    const translation = article('logic', 'ja');
    translation.frontmatter.cover = cover;
    const result = blogGate.run({ documents: [source, translation] });
    assert.equal(result.passed, false);
    assert.deepEqual(result.diagnostics.map(d => d.file), [translation.path]);
    assert.match(result.diagnostics[0].message, /alt/i);
  });
}

for (const [label, mutate] of Object.entries({
  'missing date': ([a]) => { delete a.frontmatter.publishedAt; },
  'year zero': ([a]) => { a.frontmatter.publishedAt = '0000-01-01'; },
  'translated anchor drift': ([, b]) => { b.headers[0].id += '-other'; },
  'invalid day': ([a]) => { a.frontmatter.publishedAt = '2026-02-29'; },
  'localized date drift': ([, b]) => { b.frontmatter.publishedAt = '2024-03-01'; },
  'missing author': ([a]) => { a.frontmatter.authors = [' ']; },
  'missing description': ([a]) => { a.frontmatter.description = ''; },
  'missing canonical post': ([, b]) => { b.frontmatter.canonicalId = 'absent'; },
  'divergent headline': ([a]) => { a.headers[0].title += '!'; },
  'duplicate anchor': ([a,, c]) => { c.headers[0].id = a.headers[0].id; },
  'foreign image': ([a]) => { a.frontmatter.cover = { ...art, src: 'https://example.org/a.png' }; },
  'zero-width image': ([a]) => { a.frontmatter.cover = { ...art, width: 0 }; },
  'blank original alt': ([a]) => { a.frontmatter.cover = { ...art, alt: '  ' }; },
})) {
  test('rejects ' + label + ' with a source path', () => {
    const documents = [article('logic'), article('logic', 'ja'), article('new')];
    mutate(documents);
    const result = blogGate.run({ documents });
    assert.equal(result.passed, false);
    assert.ok(result.diagnostics.some(d => d.file && d.code === 'VERUM_BLOG' && d.severity === 'error'));
  });
}

test('a newer post wins and ties use the public route with its trailing slash', () => {
  const docs = ['proof', 'proof2', 'proof-api', 'latest'].map(slug => article(slug));
  docs[3].frontmatter.publishedAt = '2026-10-28';
  assert.deepEqual(blogPosts(docs, 'en').map(p => p.id), ['latest', 'proof-api', 'proof', 'proof2']);
});

test('localized engineering examples preserve the tested commands and inputs in order', () => {
  const original = article('example');
  const localized = article('example', 'uk');
  const code = { type: 'codeBlock', lang: 'verum', value: 'sample(65535, true);' };
  const command = { type: 'codeBlock', lang: 'sh', value: 'verum verify policy.vr' };
  original.ast = { children: [{ type: 'admonition', children: [code] }, command] };
  const check = children => {
    localized.ast = { children };
    return blogGate.run({ documents: [original, localized] });
  };
  assert.equal(check([{type: 'text', value: 'Перевірка'}, code, command]).passed, true);
  for (const [children, block] of [
    [[{ ...code, value: 'sample(65534, true);' }, command], 1],
    [[code, { ...command, value: 'verum check policy.vr' }], 2],
    [[{ ...code, lang: 'text' }, command], 1],
    [[command, code], 1], [[code], 2], [[code, command, code], 3],
  ]) {
    const report = check(children);
    assert.equal(report.passed, false);
    assert.equal(report.diagnostics.length, 1);
    assert.equal(report.diagnostics[0].file, localized.path);
    assert.match(report.diagnostics[0].message, new RegExp('example ' + block, 'i'));
  }
});
