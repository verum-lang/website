import type { LumenNode } from '@omnitron-dev/lumen-ast';
import type { CorpusDocument, CorpusGate, LumenGateDiagnostic } from '@omnitron-dev/lumen';
import { localizeRoute, stripLocalePrefix, type SiteLocale } from './i18n.ts';
import { corpusIndex } from './translations.ts';

type Documents = readonly CorpusDocument[];
type Cover = { src: string; alt: string; width: number; height: number };
export type BlogPost = {
  documentId: string;
  id: string;
  href: string;
  title: string;
  description: string;
  authors: readonly string[];
  publishedAt: string;
  cover?: Cover;
};

// Decorative illustrations are shared. Meaning-bearing art must supply
// alternative text in the language of each article.
function blogCover(value: unknown): Cover | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a cover object.');
  const { src, width, height, alt = '' } = value as Record<string, unknown>;
  if (typeof src !== 'string' || !/^\/img\/blog\/[a-z0-9-]+\.(svg|webp|avif|png)$/.test(src)) {
    throw new Error('Expected a local blog cover under /img/blog/.');
  }
  if (typeof alt !== 'string' || typeof width !== 'number' || typeof height !== 'number' ||
      !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new Error('Provide valid intrinsic cover dimensions and optional alt text.');
  }
  if (alt && !alt.trim()) throw new Error('Cover alt text cannot be whitespace only.');
  return { src, width, height, alt };
}

// A translation can have the current source hash yet change a boundary
// value, remove a failing test or run a different verifier command.
function* examples(nodes: LumenNode[]): Generator<{ lang: string; value: string }> {
  for (const node of nodes) {
    if (node.type === 'codeBlock' && node.lang && ['verum', 'sh', 'bash', 'shell', 'diff', 'toml'].includes(node.lang)) {
      if (typeof node.value !== 'string') throw new Error('Missing source for ' + node.lang + ' example.');
      yield { lang: node.lang, value: node.value };
    } else if ('children' in node && node.children) {
      yield* examples(node.children);
    }
  }
}

function checkExamples(source: CorpusDocument, translation: CorpusDocument) {
  const translated = examples(translation.ast?.children ?? []);
  let position = 0;
  for (const block of examples(source.ast?.children ?? [])) {
    position++;
    const next = translated.next();
    if (next.done || next.value.lang !== block.lang || next.value.value !== block.value) {
      throw new Error(`Example ${position} (${block.lang}) must match the tested source in ${source.path}.`);
    }
  }
  if (!translated.next().done) throw new Error(`Extra example ${position + 1} compared with ${source.path}.`);
}

function article(doc: CorpusDocument, documents: Documents): BlogPost {
  if (!doc.routePath) throw new Error('Missing article route.');
  const { publishedAt, authors, description, canonicalId } = doc.frontmatter ?? {};
  const original = typeof canonicalId === 'string' ? corpusIndex(documents).byId.get(canonicalId) : doc;
  const heading = doc.headers?.filter((h) => h.depth === 1);
  if (heading?.length !== 1 || !heading[0].id || heading[0].title !== doc.title) {
    throw new Error('Provide one anchored H1 matching the article title.');
  }
  if (typeof publishedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(publishedAt) ||
      publishedAt.startsWith('0000') || !Number.isFinite(Date.parse(publishedAt)) || new Date(publishedAt).toISOString().slice(0, 10) !== publishedAt) {
    throw new Error('Expected a calendar date in publishedAt (YYYY-MM-DD).');
  }
  if (doc !== original && heading[0].id !== original?.headers?.find((h) => h.depth === 1)?.id) {
    throw new Error('Use the original heading ID for links across translations.');
  }
  if (original?.frontmatter?.publishedAt !== publishedAt || original.routePath !== stripLocalePrefix(doc.routePath)) {
    throw new Error('The canonical article, route and publication date must agree across locales.');
  }
  if (doc !== original) checkExamples(original, doc);
  if (!Array.isArray(authors) || !authors.length || authors.some((name) => typeof name !== 'string' || !name.trim())) {
    throw new Error('Provide the localized names of the article authors.');
  }
  if (typeof description !== 'string' || !description.trim()) throw new Error('Missing article description.');
  const sourceCover = blogCover(original.frontmatter?.cover);
  const ownCover = doc === original ? sourceCover : blogCover(doc.frontmatter?.cover);
  if (sourceCover?.alt && (!ownCover || (ownCover.src === sourceCover.src && !ownCover.alt))) {
    throw new Error('Provide localized alternative text for the article illustration.');
  }
  const cover = ownCover ?? sourceCover;
  return {
    documentId: doc.id, id: heading[0].id, title: doc.title, href: doc.routePath + '/',
    publishedAt, description, authors, cover,
  };
}

// Both consumers receive Lumen's public corpus projection. Never scan the
// filesystem to discover additional articles outside that projection.
export function blogPosts(documents: Documents, locale: SiteLocale): BlogPost[] {
  const prefix = localizeRoute('/blog/', locale);
  const entries = documents.filter((doc) => doc.routePath?.startsWith(prefix));
  if (!entries.length) throw new Error('No articles for ' + prefix);
  // Strict ISO calendar dates sort in publication order without a local time zone.
  return entries.map((doc) => article(doc, documents)).sort((a, b) => {
    if (a.publishedAt !== b.publishedAt) return a.publishedAt > b.publishedAt ? -1 : 1;
    return a.href < b.href ? -1 : a.href > b.href ? 1 : 0;
  });
}

export const blogGate: CorpusGate = {
  name: 'verum-blog',
  run({ documents }) {
    const diagnostics: LumenGateDiagnostic[] = [];
    const seen = new Map<string, string>();
    for (const doc of documents) {
      if (!doc.routePath || !stripLocalePrefix(doc.routePath).startsWith('/blog/')) continue;
      try {
        const post = article(doc, documents);
        const key = doc.locale + '#' + post.id;
        if (seen.has(key)) throw new Error('Duplicate blog heading also used in ' + seen.get(key));
        seen.set(key, doc.path);
      } catch (error) {
        diagnostics.push({
          code: 'VERUM_BLOG', severity: 'error', file: doc.path, line: 1,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return { name: 'verum-blog', passed: diagnostics.length === 0, diagnostics };
  },
};
