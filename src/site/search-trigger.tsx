import React, { createContext, useContext } from 'react';
import { getLumenSearchMessages } from '@omnitron-dev/lumen-ui/search';
import { Button, IconButton } from '@omnitron-dev/prism/ui';
import { Tooltip } from '@omnitron-dev/prism/components';
import { SearchIcon } from '@omnitron-dev/prism/icons';
import { SITE_STRINGS, type SiteLocale } from './i18n.ts';
import { SEARCH_MESSAGE_OVERRIDES } from './search-locales.ts';

export const SearchControls = createContext<{
  open: () => void;
  headerButton: React.RefObject<HTMLButtonElement | null>;
} | null>(null);

export function SearchTrigger({ full = false, locale = 'en' }: { full?: boolean; locale?: SiteLocale }) {
  const controls = useContext(SearchControls);
  const strings = SITE_STRINGS[locale];
  const label = getLumenSearchMessages(locale, SEARCH_MESSAGE_OVERRIDES[locale]).dialog;
  return full ? (
    <Button
      type="button"
      variant="contained"
      disabled={!controls}
      onClick={controls?.open}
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
          disabled={!controls}
          onClick={controls?.open}
          aria-haspopup="dialog"
          aria-label={label}
          aria-keyshortcuts="/ Control+k Meta+k"
          ref={controls?.headerButton}
          data-open-search=""
        >
          <SearchIcon />
        </IconButton>
      </span>
    </Tooltip>
  );
}
