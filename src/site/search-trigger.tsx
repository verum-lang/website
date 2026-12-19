import React, { createContext, useContext } from 'react';
import { getLumenSearchMessages } from '@omnitron-dev/lumen-ui/search';
import { Button, IconButton } from '@omnitron-dev/prism/ui';
import { Tooltip } from '@omnitron-dev/prism/components';
import { SearchIcon } from '@omnitron-dev/prism/icons';
import { SITE_STRINGS, type SiteLocale } from './i18n.ts';

export const OpenSearch = createContext<(() => void) | null>(null);

export function SearchTrigger({ full = false, locale = 'en' }: { full?: boolean; locale?: SiteLocale }) {
  const open = useContext(OpenSearch);
  const strings = SITE_STRINGS[locale];
  const label = getLumenSearchMessages(locale).dialog;
  return full ? (
    <Button
      type="button"
      variant="contained"
      disabled={!open}
      onClick={open ?? undefined}
      aria-haspopup="dialog"
      startIcon={<SearchIcon />}
    >
      {strings.searchButtonFull}
    </Button>
  ) : (
    <Tooltip title={label + ' (/)'}>
      <span>
        <IconButton
          type="button"
          disabled={!open}
          onClick={open ?? undefined}
          aria-haspopup="dialog"
          aria-label={label}
          aria-keyshortcuts="/ Control+k Meta+k"
          data-open-search=""
        >
          <SearchIcon />
        </IconButton>
      </span>
    </Tooltip>
  );
}
