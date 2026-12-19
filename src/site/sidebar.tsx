import React, { useMemo } from 'react';
import { useMediaQuery } from '@omnitron-dev/prism/core';
import { DocSidebar, type DocSidebarItem } from '@omnitron-dev/prism/components/doc-layout';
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

export function AdaptiveSidebar({ entries, activePath, title, locale }: SectionProps) {
  const narrow = useMediaQuery('(max-width: 960px)', { noSsr: true });
  const items = useMemo(() => sidebarItems(entries), [entries]);
  const props = { items, activeId: activePath, title };
  if (narrow) return <SectionNavigation {...props} locale={locale} />;
  return (
    <nav aria-label={SITE_STRINGS[locale].docSectionsAria}>
      <DocSidebar {...props} />
    </nav>
  );
}

// One set of native links for crawlers, keyboard users and script-free readers.
// Lumen retains these children until the responsive Prism island is mounted.
export function SectionIndex({ entries, activePath, title, locale }: SectionProps) {
  function links(nodes: Entry[]): React.ReactNode {
    return nodes.map(([label, target], index) => typeof target === 'string' ? (
      <a key={index} href={target} aria-current={target === activePath ? 'page' : undefined}>{label}</a>
    ) : (
      <details key={index} open>
        <summary>{label}</summary>
        {links(target)}
      </details>
    ));
  }

  return (
    <nav aria-label={SITE_STRINGS[locale].docSectionsAria} className="section-index">
      <strong>{title}</strong>
      {links(entries)}
    </nav>
  );
}
