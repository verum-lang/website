import React, { useMemo, useRef } from 'react';
import { staticPageLinkProps } from '@omnitron-dev/lumen-ui/layout';
import { useDocSidebarScroll, type DocSidebarItem } from '@omnitron-dev/prism/components/doc-layout';
import { SITE_STRINGS, type SiteLocale } from './i18n.ts';
import { SectionNavigation } from './navigation.tsx';

// Public routes are unique within a section. Sending one tree of pairs avoids
// repeating document ids, object keys and a second copy for the mobile drawer.
type Entry = [label: string, target: string | Entry[]];
type SectionProps = { entries: Entry[]; activePath: string; title: string; locale: SiteLocale };

export function sectionEntries(items: DocSidebarItem[]): Entry[] {
  return items.map(({ label, href, children }) => {
    if (children && !href) return [label, sectionEntries(children)];
    if (!href || children) throw new Error('Expected a section group or a document link: ' + label);
    return [label, href];
  });
}

function sidebarItems(entries: Entry[], group = 'root'): DocSidebarItem[] {
  return entries.map(([label, target], index) => {
    if (typeof target === 'string') return { id: target, label, href: target };
    const id = group + '/' + index;
    return { id, label, children: sidebarItems(target, id) };
  });
}

// The drawer shares the server navigation's entries. Only the trigger and
// dialog use a portal so hydration cannot replace a link during a gesture.
export function SectionDrawer({ entries, activePath, title, locale }: SectionProps) {
  const items = useMemo(() => sidebarItems(entries), [entries]);
  const index = useRef<HTMLElement | null>(document.getElementById('section-index'));
  useDocSidebarScroll(index, { title, firstItem: items[0]?.id, activeId: activePath });
  return <SectionNavigation items={items} activeId={activePath} title={title} locale={locale} />;
}

export function SectionIndex({ entries, activePath, title, locale }: SectionProps) {
  function links(nodes: Entry[]): React.ReactNode {
    return nodes.map(([label, target], index) => typeof target === 'string' ? (
      <a key={index} {...staticPageLinkProps(target, target === activePath ? 'page' : undefined, {
        trailingSlash: 'ignore',
        fallback: 'label',
      })}>{label}</a>
    ) : (
      <details key={index} open>
        <summary>{label}</summary>
        {links(target)}
      </details>
    ));
  }

  return (
    <nav id="section-index" aria-label={SITE_STRINGS[locale].docSectionsAria} className="section-index">
      <strong>{title}</strong>
      {links(entries)}
    </nav>
  );
}
