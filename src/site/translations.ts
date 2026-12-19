import type { LumenNode } from '@omnitron-dev/lumen-ast';
import type { CorpusDocument, CorpusGate, LumenGateDiagnostic } from '@omnitron-dev/lumen';
import { SUPPORTED_LOCALES, TRANSLATED_LOCALES, localizeRoute, type SiteLocale } from './i18n.ts';

type Documents = readonly CorpusDocument[];

// One set of lookup tables per Lumen projection. Rebuilding or previewing a
// different corpus cannot reuse a previous build's routes.
const indices = new WeakMap<Documents, ReturnType<typeof indexDocuments>>();

function indexDocuments(documents: Documents) {
  const byId = new Map<string, CorpusDocument>();
  const byRoute = new Map<string, CorpusDocument>();
  for (const doc of documents) {
    byId.set(doc.id, doc);
    if (doc.routePath) byRoute.set(doc.routePath, doc);
  }
  return { byId, byRoute };
}

export function corpusIndex(documents: Documents) {
  let index = indices.get(documents);
  if (!index) {
    index = indexDocuments(documents);
    indices.set(documents, index);
  }
  return index;
}

export function alternateRoutes(doc: CorpusDocument, documents: Documents) {
  const { byId, byRoute } = corpusIndex(documents);
  const canonical = doc.frontmatter?.canonicalId;
  const source = typeof canonical === 'string' ? byId.get(canonical) : doc;
  if (!source?.routePath) throw new Error('Missing English source for ' + doc.path);
  const routes = {} as Record<SiteLocale, string>;
  for (const loc of SUPPORTED_LOCALES) {
    const route = localizeRoute(source.routePath, loc);
    if (!byRoute.has(route)) throw new Error('Missing counterpart: ' + route);
    routes[loc] = route;
  }
  return routes;
}

// A translated title, new source hash or localized link targets cannot attest
// that the article itself was translated. Compare paragraph text in source
// order, ignoring headings, examples, inline code and URL attributes.
function* paragraphs(nodes: LumenNode[], inside = false): Generator<string> {
  for (const node of nodes) {
    if (node.type === 'codeBlock' || node.type === 'inlineCode' || node.type === 'heading') continue;
    if (inside && node.type === 'text' && node.value) {
      const text = node.value.trim().replace(/\s+/gu, ' ');
      if (text) yield text;
    }
    if ('children' in node && node.children) {
      yield* paragraphs(node.children, inside || node.type === 'paragraph');
    }
  }
}

function sameArticle(source: CorpusDocument, translation: CorpusDocument) {
  if (!source.ast || !translation.ast) return false;
  const localized = paragraphs(translation.ast.children);
  let words = 0;
  for (const text of paragraphs(source.ast.children)) {
    if (localized.next().value !== text) return false;
    if (words < 12) words += text.match(/\p{L}+/gu)?.length ?? 0;
  }
  // Short labels and fragments such as API names can be identical by design.
  return words >= 12 && localized.next().done;
}

// A stale translation is a warning in Lumen's general-purpose math gate.
// This site publishes all languages together, including module status.
export const translationGate: CorpusGate = {
  name: 'verum-translations',
  run({ documents }) {
    const { byId, byRoute } = corpusIndex(documents);
    const diagnostics: LumenGateDiagnostic[] = [];
    for (const doc of documents) {
      const fail = (message: string) => diagnostics.push({
        code: 'VERUM_TRANSLATION', severity: 'error', file: doc.path, line: 1, message,
      });
      if (!doc.routePath) {
        fail('Missing public route.');
        continue;
      }
      if (doc.locale === 'en') {
        for (const locale of TRANSLATED_LOCALES) {
          const route = localizeRoute(doc.routePath, locale);
          if (byRoute.get(route)?.locale !== locale) fail('Missing translation at ' + route);
        }
        continue;
      }
      const locale = TRANSLATED_LOCALES.find(loc => loc === doc.locale);
      const id = doc.frontmatter?.canonicalId;
      const source = typeof id === 'string' ? byId.get(id) : undefined;
      if (!locale || !source?.routePath || source.locale !== 'en') {
        fail('Expected a supported locale and canonicalId pointing to an English document.');
        continue;
      }
      const expected = localizeRoute(source.routePath, locale);
      if (doc.routePath !== expected) fail('Wrong translated route, expected ' + expected);
      if (doc.frontmatter?.canonicalSha256 !== source.hash) {
        fail('Translation needs review against ' + source.path);
      }
      const summary = doc.frontmatter?.description;
      if (typeof summary !== 'string' || !summary.trim()) {
        fail('Missing localized search description.');
      } else if (summary.trim() === source.frontmatter?.description) {
        fail('Untranslated search description from ' + source.path);
      }
      if (sameArticle(source, doc)) fail('Article prose is identical to ' + source.path);
      if (doc.frontmatter?.status !== source.frontmatter?.status) {
        fail('Conformance status differs from ' + source.path);
      }
    }
    return { name: 'verum-translations', passed: diagnostics.length === 0, diagnostics };
  },
};
