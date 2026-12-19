import React from 'react';
import { Box, Typography } from '@omnitron-dev/prism/ui';

export function VerumBrand({ size = 28 }: { size?: number }) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.15 }}>
      <img
        src="/img/verum-emblem-64.png"
        alt=""
        width={size}
        height={size}
        decoding="async"
        className="verum-brand-mark"
      />
      <Typography
        component="span"
        sx={{
          fontFamily: 'var(--verum-font-display)',
          fontWeight: 600,
          fontSize: '0.95rem',
          letterSpacing: '0.14em',
          color: 'var(--verum-text)',
          lineHeight: 1,
        }}
      >
        VERUM
      </Typography>
    </Box>
  );
}
