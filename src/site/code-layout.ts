import { cloneElement, Fragment, isValidElement, type ReactNode } from 'react';

type Block = {
  children?: ReactNode;
  className?: string;
  'data-code'?: string;
  'data-line'?: string;
  'data-lines'?: number;
  'data-cols'?: number;
};

// Single-cell ranges in the bundled JetBrains Mono. Leave tabs, combining
// sequences, wide characters and fallback glyphs to normal browser layout.
const variableWidth = /[^\n -~\u00a1-\u00ac\u00ae-\u017f\u0391-\u03a1\u03a3-\u03c9\u0401-\u040c\u040e-\u044f\u0451-\u045c\u2013\u2014\u2018-\u201f\u2026\u2190-\u2199]/u;

/** Give offscreen code its intrinsic size without visiting the token tree. */
export function reserveCodeSpace(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(reserveCodeSpace);
  if (!isValidElement<Block>(node)) return node;
  const { children, className, 'data-code': text } = node.props;
  if (node.type === Fragment || node.type === 'article' || node.type === 'div') {
    return cloneElement(node, {}, reserveCodeSpace(children));
  }
  if (!text || !className?.startsWith('lumen-code-block ') ||
      !isValidElement<Block>(children) || children.type !== 'code') return node;

  // Lumen keeps a line grid for annotated blocks, diffs and Twoslash.
  const tokens = children.props.children;
  const first = Array.isArray(tokens) ? tokens[0] : tokens;
  if (isValidElement<Block>(first) && first.props['data-line'] !== undefined) return node;
  if (!text.includes('\n') || variableWidth.test(text)) return node;

  // A final line feed terminates the last line without adding a line box.
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  if (lines.length < 2) return node;
  let cols = 0;
  for (const line of lines) cols = Math.max(cols, line.length);
  if (!cols) return node;
  const code = cloneElement(children, { 'data-lines': lines.length, 'data-cols': cols });
  return cloneElement(node, {}, code);
}
