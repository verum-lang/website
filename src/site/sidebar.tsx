import React, { useMemo, useRef } from 'react';
import { staticPageLinkProps } from '@omnitron-dev/lumen-ui/layout';
import { useDocSidebarPrepaint, useDocSidebarScroll, type DocSidebarItem } from '@omnitron-dev/prism/components/doc-layout';
import { SITE_STRINGS, localeFromRoute, type SiteLocale } from './i18n.ts';
import { SectionNavigation } from './navigation.tsx';

type SectionProps = { activePath: string; title: string; locale: SiteLocale };

// A single count lets the drawer reject an incomplete index without sending
// a second copy of every label and route in the island's data-props.
export function sectionSize(items: DocSidebarItem[]): number {
  return items.reduce((size, item) => size + 1 + (item.children ? sectionSize(item.children) : 0), 0);
}

function sectionRoute(link: HTMLAnchorElement, activePath: string, locale: SiteLocale): string | null {
  const href = link.getAttribute('href');
  const pending = link.getAttribute('data-lumen-href');
  // Lumen adds href to the current page only after installing its handler.
  if (pending !== null && (pending !== activePath || (href !== null && href !== pending))) return null;
  const route = href ?? pending;
  if (!route || !route.startsWith('/') || route.startsWith('//') || localeFromRoute(route) !== locale) return null;
  if (link.getAttribute('aria-current') !== (route === activePath ? 'page' : null)) return null;
  try {
    const url = new URL(route, link.baseURI);
    return /^https?:$/.test(url.protocol) && url.origin === location.origin && url.pathname === route ? route : null;
  } catch {
    return null;
  }
}

// Read only the native structure emitted by SectionIndex. Never move or
// replace its nodes, including disclosures a reader closed during startup.
function readSection(index: HTMLElement | null, { activePath, title, locale }: SectionProps, size: number) {
  if (!index?.matches('.section-drawer[data-lumen-island="documentation-navigation"] + nav.section-index')) return null;
  const [heading, ...rows] = index.children;
  if (heading?.localName !== 'strong' || heading.textContent !== title) return null;
  const routes = new Set<string>();
  let count = 0;

  function readRows(nodes: Element[], group: string): DocSidebarItem[] | null {
    if (!nodes.length) return null;
    const items: DocSidebarItem[] = [];
    for (const node of nodes) {
      if (++count > size) return null;
      if (node instanceof HTMLAnchorElement) {
        const label = node.textContent;
        const href = sectionRoute(node, activePath, locale);
        if (!href || routes.has(href) || node.childElementCount || !label?.trim()) return null;
        routes.add(href);
        items.push({ id: href, href, label });
      } else if (node instanceof HTMLDetailsElement) {
        const [summary, ...rows] = node.children;
        if (summary?.localName !== 'summary' || summary.childElementCount || !summary.textContent?.trim()) return null;
        const id = group + '/' + items.length;
        const children = readRows(rows, id);
        if (!children) return null;
        items.push({ id, label: summary.textContent, children });
      } else {
        return null;
      }
    }
    return items;
  }

  const items = readRows(rows, 'root');
  return count === size && routes.has(activePath) ? items : null;
}

export function SectionDrawer({ activePath, title, locale, size }: SectionProps & { size: number }) {
  const index = useRef(document.getElementById('section-index'));
  const items = useMemo(() => readSection(index.current, { activePath, title, locale }, size),
    [activePath, title, locale, size]);
  useDocSidebarScroll(index, { title, firstItem: items?.[0]?.id, activeId: activePath, enabled: !!items });
  if (!items) return <span hidden data-section-fallback="" />;
  return <SectionNavigation items={items} activeId={activePath} title={title} locale={locale} />;
}

export function SectionIndex({ items, activePath, title, locale }: SectionProps & { items: DocSidebarItem[] }) {
  // readSection identifies a native link by its route and a group by its tree position.
  const first = items[0];
  const prepaint = useDocSidebarPrepaint({ title, firstItem: first?.href ?? first?.id, enabled: !!first });
  function links(nodes: DocSidebarItem[]): React.ReactNode {
    return nodes.map(({ id, label, href, children }) => {
      if (children && !href) {
        return (
          <details key={id} open>
            <summary>{label}</summary>
            {links(children)}
          </details>
        );
      }
      if (!href || children) throw new Error('Expected a section group or a document link: ' + label);
      return (
        <a key={id} {...staticPageLinkProps(href, href === activePath ? 'page' : undefined, {
          trailingSlash: 'ignore',
          fallback: 'label',
        })}>{label}</a>
      );
    });
  }

  return (
    <nav {...prepaint} id="section-index" aria-label={SITE_STRINGS[locale].docSectionsAria} className="section-index">
      <strong>{title}</strong>
      {links(items)}
    </nav>
  );
}
