import type { CorpusGate } from '@omnitron-dev/lumen';
import { parseConformanceFrontmatter } from './conformance-panel.tsx';

const LEGACY_COMPONENT = /<\/?(?:StdlibStatus|ModuleStatus|LifecycleBadge|TierBadge|TestCovBadge)\b/;
const IDENT = '[$A-Za-z_][$\\w]*';
const NAMED = '\\{[\\w$\\s,]*\\}';
const NAMESPACE = `\\*\\s+as\\s+${IDENT}`;
const BINDING = `(?:${NAMED}|${NAMESPACE}|${IDENT}(?:\\s*,\\s*(?:${NAMED}|${NAMESPACE}))?)`;
const ESM_IMPORT = new RegExp(`(?:^|\\n)\\s*(?:import\\s+${BINDING}|export\\s+(?:${namedPattern()}|\\*))\\s+from\\s+['"]`);
const SIDE_EFFECT_IMPORT = /(?:^|\n)\s*import\s+['"][^'"]+['"]\s*;?/;

function namedPattern() {
  return NAMED;
}

interface AstNodeLike {
  type?: string;
  value?: string;
  children?: AstNodeLike[];
}

function scanProseForLeaks(node: AstNodeLike, issues: string[]): void {
  if (!node || node.type === 'code' || node.type === 'inlineCode') return;
  if ((node.type === 'text' || node.type === 'html') && typeof node.value === 'string') {
    const value = node.value;
    if (LEGACY_COMPONENT.test(value) || ESM_IMPORT.test(value) || SIDE_EFFECT_IMPORT.test(value)) {
      issues.push('Leaked component source or ESM import found in documentation prose.');
    }
  }
  for (const child of node.children ?? []) {
    scanProseForLeaks(child, issues);
  }
}

/**
 * Native Lumen CorpusGate validating canonical conformance frontmatter
 * and rejecting legacy MDX/JSX component leaks in documentation prose.
 */
export const conformanceGate: CorpusGate = {
  name: 'verum-conformance',
  description: 'Validate canonical conformance frontmatter and reject leaked JSX/MDX component source in prose.',
  run(context) {
    const diagnostics = [];
    for (const doc of context.documents) {
      try {
        parseConformanceFrontmatter(doc.frontmatter as Record<string, unknown> | undefined);
      } catch (error) {
        diagnostics.push({
          code: 'VERUM_CONFORMANCE_FRONTMATTER',
          message: error instanceof Error ? error.message : String(error),
          severity: 'error' as const,
          file: doc.path,
          line: 1,
        });
      }

      const issues: string[] = [];
      for (const child of (doc.ast?.children ?? []) as AstNodeLike[]) {
        scanProseForLeaks(child, issues);
      }
      for (const message of issues) {
        diagnostics.push({
          code: 'VERUM_COMPONENT_LEAK',
          message,
          severity: 'error' as const,
          file: doc.path,
          line: 1,
        });
      }
    }
    return {
      name: 'verum-conformance',
      passed: diagnostics.length === 0,
      diagnostics,
    };
  },
};
