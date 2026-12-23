import React from 'react';
import { Box, Link } from '@omnitron-dev/prism/ui';
import type { SiteLocale } from './i18n.ts';
import type { BlogPost } from './blog.ts';

const latest: Record<SiteLocale, string> = {
  en: 'Latest article', ru: 'Последняя статья', uk: 'Найновіша стаття',
  de: 'Neuester Artikel', fr: 'Dernier article', es: 'Último artículo',
  ja: '最新記事', zh: '最新文章',
};

/** Static Prism layout. The title is the sole focus stop, including the cover. */
export function BlogFeed({ items, locale }: { items: readonly BlogPost[]; locale: SiteLocale }) {
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' });
  const authors = new Intl.ListFormat(locale, { type: 'conjunction' });
  return (
    <Box component="ol" className="lumen-article-feed" role="list">
      {items.map(({ id, href, title, publishedAt, authors: names, description, cover }, index) => (
        <li key={href}>
          <Box component="article" aria-labelledby={id} data-featured={index === 0 || undefined}
            className={'lumen-article-card' + (cover ? ' lumen-article-illustrated' : '')}>
            {cover && <img className="lumen-article-cover" src={cover.src} alt={cover.alt}
              width={cover.width} height={cover.height} loading={index === 0 ? 'eager' : 'lazy'}
              fetchPriority={index === 0 ? 'high' : 'auto'} decoding="async" />}
            <div className="lumen-article-body">
              <div className="article-dateline">
                {index === 0 && <span className="lumen-article-featured">{latest[locale]}</span>}
                <time className="lumen-article-date" dateTime={publishedAt}>
                  {date.format(new Date(publishedAt))}
                </time>
              </div>
              <h2 className="lumen-article-title" id={id}>
                <Link href={href} color="inherit" underline="none" variant="inherit">{title}</Link>
              </h2>
              <p className="lumen-article-authors">{authors.format(names)}</p>
              <p className="lumen-article-description">{description}</p>
            </div>
          </Box>
        </li>
      ))}
    </Box>
  );
}
