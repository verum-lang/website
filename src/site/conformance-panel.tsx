import React, { Children, cloneElement, isValidElement, type ReactNode } from 'react';
import { SITE_STRINGS, type SiteLocale } from './i18n.ts';

export interface ConformanceDefect {
  area: string;
  summary: string;
}

export interface ConformanceMetadata {
  status: keyof typeof CONFORMANCE_STATUSES;
  label: string;
  description: string;
  detail?: string;
  defects?: ConformanceDefect[];
}

export const CONFORMANCE_STATUSES = {
  complete: [
    'complete',
    'All public APIs, algebraic laws and cross-module integration have conformance coverage on the interpreter and native AOT paths.',
  ],
  stable: [
    'stable',
    'The covered interpreter suite passes. Native parity and broader coverage require separate evidence.',
  ],
  partial: [
    'partial',
    'A subset of the API has conformance coverage. Consult the documented backend and API limitations.',
  ],
  'regression-only': [
    'regression-only',
    'Upstream defects block public API paths. Regression controls record the failing shapes and any working subset.',
  ],
  undocumented: [
    'unaudited',
    'No conformance assessment is published for this surface; consult the module documentation and tests.',
  ],
  unverified: [
    'unverified',
    'No conformance result is asserted for this surface. This is neither a passing nor a failing result.',
  ],
} as const;

export function parseConformanceFrontmatter(frontmatter: Record<string, unknown> | undefined): ConformanceMetadata | null {
  if (!frontmatter) return null;
  if ('conformance' in frontmatter) {
    throw new Error('Use canonical status/status_detail/status_defects frontmatter, not a separate conformance value.');
  }
  const status = frontmatter['status'];
  const detail = frontmatter['status_detail'];
  const defects = frontmatter['status_defects'];

  if (status === undefined) {
    if (detail !== undefined || defects !== undefined) {
      throw new Error('Conformance details require an explicit status.');
    }
    return null;
  }

  if (typeof status !== 'string' || !Object.hasOwn(CONFORMANCE_STATUSES, status)) {
    throw new Error(`Unsupported conformance status: ${String(status)}`);
  }

  if (detail !== undefined && (typeof detail !== 'string' || !detail.trim())) {
    throw new Error('status_detail must be a non-empty string.');
  }

  if (defects !== undefined) {
    if (
      !Array.isArray(defects) ||
      defects.some(
        (defect) =>
          !defect ||
          typeof defect !== 'object' ||
          Array.isArray(defect) ||
          Object.keys(defect).some((key) => key !== 'area' && key !== 'summary') ||
          typeof (defect as Record<string, unknown>)['area'] !== 'string' ||
          !((defect as Record<string, unknown>)['area'] as string).trim() ||
          typeof (defect as Record<string, unknown>)['summary'] !== 'string' ||
          !((defect as Record<string, unknown>)['summary'] as string).trim(),
      )
    ) {
      throw new Error('status_defects must contain only non-empty area/summary strings.');
    }
  }

  const key = status as keyof typeof CONFORMANCE_STATUSES;
  const [label, description] = CONFORMANCE_STATUSES[key];
  return {
    status: key,
    label,
    description,
    detail: detail as string | undefined,
    defects: defects as ConformanceDefect[] | undefined,
  };
}

export function ConformancePanel({ metadata, locale = 'en' }: { metadata: ConformanceMetadata; locale?: SiteLocale }) {
  const strings = SITE_STRINGS[locale];
  const [displayLabel, displayDescription] = strings.conformanceStatuses[metadata.status] ?? [metadata.label, metadata.description];
  const paragraphs = metadata.detail ? metadata.detail.split(/\n\s*\n/).filter(Boolean) : [];
  return (
    <aside
      className="conformance-status"
      data-conformance-status={metadata.label}
      aria-label={`${strings.conformanceAriaPrefix}: ${displayLabel}`}
    >
      <div className="conformance-status__header">
        <strong className="conformance-status__badge">{displayLabel}</strong>
        <p>{displayDescription}</p>
      </div>
      {paragraphs.map((text, index) => (
        <p key={index} className="conformance-status__detail">{text}</p>
      ))}
      {metadata.defects && metadata.defects.length > 0 && (
        <details open className="conformance-status__limitations">
          <summary>{strings.knownLimitations}</summary>
          <table>
            <thead>
              <tr>
                <th>{strings.areaColumn}</th>
                <th>{strings.limitationColumn}</th>
              </tr>
            </thead>
            <tbody>
              {metadata.defects.map((defect, index) => (
                <tr key={index}>
                  <td>{defect.area}</td>
                  <td>{defect.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </aside>
  );
}

/** Insert the conformance status panel immediately after the document title (<h1>). */
export function injectConformancePanel(
  children: ReactNode,
  metadata: ConformanceMetadata | null,
  locale: SiteLocale = 'en',
): ReactNode {
  if (!metadata) return children;
  let inserted = false;
  const panel = <ConformancePanel key="__verum-conformance-panel" metadata={metadata} locale={locale} />;

  function walk(node: ReactNode): ReactNode {
    if (inserted || node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) {
      const next: ReactNode[] = [];
      for (const item of node) {
        if (!inserted && isValidElement(item) && item.type === 'h1') {
          next.push(item, panel);
          inserted = true;
        } else {
          next.push(walk(item));
        }
      }
      return next;
    }
    if (isValidElement<{ children?: ReactNode }>(node)) {
      const childArray = Children.toArray(node.props.children);
      const h1Index = childArray.findIndex((child) => isValidElement(child) && child.type === 'h1');
      if (h1Index !== -1) {
        inserted = true;
        const nextChildren = [...childArray];
        nextChildren.splice(h1Index + 1, 0, panel);
        return cloneElement(node, {}, ...nextChildren);
      }
      if (node.props.children !== undefined) {
        const updated = walk(node.props.children);
        if (inserted) return cloneElement(node, {}, updated);
      }
    }
    return node;
  }

  const result = walk(children);
  return inserted ? result : [panel, result];
}
