import React, { useMemo, useState } from 'react';
import { useIsClient } from '@omnitron-dev/prism/core';
import { usePrismContext } from '@omnitron-dev/prism/core/ltr';
import { Lightbox, useLightbox, type LightboxSlide } from '@omnitron-dev/prism/components';
import { Tabs } from '@omnitron-dev/prism/components/tabs';
import { Box, Button, Chip, IconButton, Stack, Typography } from '@omnitron-dev/prism/ui';
import { FullscreenIcon, ThemeModeIcon } from '@omnitron-dev/prism/icons';
import { resolveLocale, type SiteLocale } from './i18n.ts';
import { EXTRA_STUDIO_COPY } from './studio-locales.ts';

export interface StudioScreen {
  id: string;
  index: string;
  label: string;
  title: string;
  summary: string;
  highlights: string[];
  lightSrc: string;
  darkSrc: string;
  altLight: string;
  altDark: string;
}

export interface StudioLocaleCopy {
  eyebrow: string;
  subtitle: string;
  regionAria: string;
  tabsAria: string;
  switcherAria: string;
  autoLabel: (dark: boolean) => string;
  darkBtn: string;
  lightBtn: string;
  compareBtn: string;
  darkBadge: string;
  lightBadge: string;
  zoomTitle: string;
  shotPrefix: string;
  screens: StudioScreen[];
}

const STUDIO_COPY: Record<SiteLocale, StudioLocaleCopy> = {
  en: {
    eyebrow: 'VERUM STUDIO · LIVE CAPTURE GALLERY',
    subtitle: 'Captured directly from running verum-studio in both Dark and Light themes. Click any frame to inspect full screen.',
    regionAria: 'Verum Studio interactive screenshot showcase',
    tabsAria: 'Verum Studio views',
    switcherAria: 'Screenshot theme preview',
    autoLabel: (dark) => `Auto (${dark ? 'Dark' : 'Light'})`,
    darkBtn: 'Dark theme',
    lightBtn: 'Light theme',
    compareBtn: 'Compare both',
    darkBadge: 'Dark UI',
    lightBadge: 'Light UI',
    zoomTitle: 'Inspect full screen',
    shotPrefix: 'STUDIO',
    screens: [
      {
        id: 'workspace',
        index: '01',
        label: 'Workspace',
        title: 'Integrated 3-pane workbench with source-bound execution receipts',
        summary:
          'Explorer with live Git change status on the left, Verum source editor in the center, bounded execution output and SHA-256 receipts in Results below, and the Collaborator panel on the right.',
        highlights: ['Loopback token session', 'Git change badges & diff review', 'SHA-256 execution receipts'],
        lightSrc: '/img/studio/workspace-light.png',
        darkSrc: '/img/studio/workspace-dark.png',
        altLight: 'Verum Studio workspace in light theme showing Explorer, Verum source editor, execution output receipt, and Collaborator panel',
        altDark: 'Verum Studio workspace in dark theme showing Explorer, Verum source editor, execution output receipt, and Collaborator panel',
      },
      {
        id: 'proof',
        index: '02',
        label: 'Proof Evidence',
        title: 'Source-bound theorem and finite contract replay',
        summary:
          'Invoke verum-source-replay directly on logical theorems (verum-source-pi-id/1) or finite function contracts. Inspect verified checker bundles, obligation ranges, and reveal exact source spans.',
        highlights: ['verum-source-pi-id/1 & finite contracts', 'Revision-bound checker evidence', 'Source-range jump'],
        lightSrc: '/img/studio/proof-light.png',
        darkSrc: '/img/studio/proof-dark.png',
        altLight: 'Verum Studio proof evidence panel in light theme showing verified theorem and checker report',
        altDark: 'Verum Studio proof evidence panel in dark theme showing verified theorem and checker report',
      },
      {
        id: 'diagnostics',
        index: '03',
        label: 'Diagnostics',
        title: 'Live LSP diagnostics, phrase filtering, and workspace project lint',
        summary:
          'The shared verum lsp analysis worker underlines issues in unsaved buffers, exposes compiler notes and quick fixes, and scans saved workspace sources under package lint rules.',
        highlights: ['Shared verum lsp worker', 'Exact phrase & severity filters', 'Undoable quick-fix previews'],
        lightSrc: '/img/studio/diagnostics-light.png',
        darkSrc: '/img/studio/diagnostics-dark.png',
        altLight: 'Verum Studio diagnostics and project lint view in light theme with compiler details and filters',
        altDark: 'Verum Studio diagnostics and project lint view in dark theme with compiler details and filters',
      },
      {
        id: 'architecture',
        index: '04',
        label: 'ATS-V & CBGR',
        title: 'AST structure, @arch_module inspection, Proof Infoview, and CBGR Heatmap',
        summary:
          'Inspect parsed declarations, context requirements, @arch_module kernel defaults, live proof contracts, and the CBGR reference heatmap with one-click promotion to &checked.',
        highlights: ['@arch_module kernel defaults', 'Proof Infoview', 'CBGR Reference Heatmap'],
        lightSrc: '/img/studio/architecture-light.png',
        darkSrc: '/img/studio/architecture-dark.png',
        altLight: 'Verum Studio architecture and CBGR heatmap in light theme showing @arch_module defaults and promotion controls',
        altDark: 'Verum Studio architecture and CBGR heatmap in dark theme showing @arch_module defaults and promotion controls',
      },
      {
        id: 'commands',
        index: '05',
        label: 'Commands',
        title: 'Keyboard-first command palette, remappable shortcuts, and dual themes',
        summary:
          'Access every workspace action via Cmd/Ctrl+Shift+P, remap bindings in Settings, switch between English and Russian UI without losing drafts, and toggle Light, Dark, or System themes.',
        highlights: ['Cmd/Ctrl+Shift+P palette', 'EN / RU interface switcher', 'System / Light / Dark themes'],
        lightSrc: '/img/studio/commands-light.png',
        darkSrc: '/img/studio/commands-dark.png',
        altLight: 'Verum Studio command palette and settings in light theme',
        altDark: 'Verum Studio command palette and settings in dark theme',
      },
    ],
  },
  ru: {
    eyebrow: 'VERUM STUDIO · ГАЛЕРЕЯ РЕАЛЬНЫХ СНИМКОВ',
    subtitle: 'Снято напрямую с работающего verum-studio в тёмной и светлой темах. Нажмите на любой кадр для полноэкранного просмотра.',
    regionAria: 'Интерактивная галерея снимков Verum Studio',
    tabsAria: 'Представления Verum Studio',
    switcherAria: 'Выбор темы снимков',
    autoLabel: (dark) => `Авто (${dark ? 'Тёмная' : 'Светлая'})`,
    darkBtn: 'Тёмная тема',
    lightBtn: 'Светлая тема',
    compareBtn: 'Сравнить обе',
    darkBadge: 'Тёмная',
    lightBadge: 'Светлая',
    zoomTitle: 'Открыть во весь экран',
    shotPrefix: 'СТУДИЯ',
    screens: [
      {
        id: 'workspace',
        index: '01',
        label: 'Рабочая область',
        title: 'Трёхпанельная среда с квитанциями выполнения, привязанными к исходнику',
        summary:
          'Проводник со статусом изменений Git слева, редактор Verum по центру, вывод выполнения с SHA-256 квитанцией в панели «Результаты» снизу и панель «Помощник» справа.',
        highlights: ['Локальная сессия с токеном', 'Статус Git и просмотр диффов', 'SHA-256 квитанции запусков'],
        lightSrc: '/img/studio/ru/workspace-light.png',
        darkSrc: '/img/studio/ru/workspace-dark.png',
        altLight: 'Рабочая область Verum Studio в светлой теме: файлы, редактор, вывод выполнения и панель Помощника',
        altDark: 'Рабочая область Verum Studio в тёмной теме: файлы, редактор, вывод выполнения и панель Помощника',
      },
      {
        id: 'proof',
        index: '02',
        label: 'Доказательства',
        title: 'Воспроизведение теорем и конечных контрактов функций по исходнику',
        summary:
          'Запуск verum-source-replay на логических теоремах (verum-source-pi-id/1) и конечных контрактах. Проверка сертификатов, диапазонов обязательств и переход к точной позиции в исходнике.',
        highlights: ['verum-source-pi-id/1 и контракты', 'Привязка отчёта к ревизии', 'Переход к диапазону в коде'],
        lightSrc: '/img/studio/ru/proof-light.png',
        darkSrc: '/img/studio/ru/proof-dark.png',
        altLight: 'Панель проверки доказательств Verum Studio в светлой теме с успешным вердиктом и отчётом ядра',
        altDark: 'Панель проверки доказательств Verum Studio в тёмной теме с успешным вердиктом и отчётом ядра',
      },
      {
        id: 'diagnostics',
        index: '03',
        label: 'Диагностика',
        title: 'Живая диагностика LSP, точный поиск по фразам и линтер проекта',
        summary:
          'Общий воркер verum lsp подчёркивает ошибки в несохранённых буферах, показывает примечания компилятора и быстрые исправления, а также сканирует проект по правилам линтера.',
        highlights: ['Общий сервис verum lsp', 'Фильтры по фразам и уровню', 'Предпросмотр правок с отменой'],
        lightSrc: '/img/studio/ru/diagnostics-light.png',
        darkSrc: '/img/studio/ru/diagnostics-dark.png',
        altLight: 'Диагностика и линтер Verum Studio в светлой теме с фильтрами и деталями компилятора',
        altDark: 'Диагностика и линтер Verum Studio в тёмной теме с фильтрами и деталями компилятора',
      },
      {
        id: 'architecture',
        index: '04',
        label: 'ATS-V и CBGR',
        title: 'Архитектура модуля @arch_module, инфовью доказательств и карта CBGR',
        summary:
          'Просмотр объявлений AST, контекстов, интерпретации @arch_module ядром со значениями по умолчанию, инфовью контрактов и тепловой карты CBGR с переводом ссылок в &checked.',
        highlights: ['Интерпретация @arch_module', 'Инфовью доказательств', 'Тепловая карта ссылок CBGR'],
        lightSrc: '/img/studio/ru/architecture-light.png',
        darkSrc: '/img/studio/ru/architecture-dark.png',
        altLight: 'Архитектура модуля и тепловая карта CBGR в Verum Studio в светлой теме',
        altDark: 'Архитектура модуля и тепловая карта CBGR в Verum Studio в тёмной теме',
      },
      {
        id: 'commands',
        index: '05',
        label: 'Команды',
        title: 'Палитра команд, переназначаемые сочетания клавиш и две темы',
        summary:
          'Доступ ко всем действиям через Cmd/Ctrl+Shift+P, настройка сочетаний клавиш, переключение русского и английского интерфейса без потери черновиков, светлая, тёмная и системная темы.',
        highlights: ['Палитра Cmd/Ctrl+Shift+P', 'Интерфейс EN / RU', 'Системная / Светлая / Тёмная'],
        lightSrc: '/img/studio/ru/commands-light.png',
        darkSrc: '/img/studio/ru/commands-dark.png',
        altLight: 'Палитра команд Verum Studio в светлой теме',
        altDark: 'Палитра команд Verum Studio в тёмной теме',
      },
    ],
  },
  ...EXTRA_STUDIO_COPY,
};

type PreviewThemeMode = 'follow' | 'dark' | 'light' | 'compare';

function ThemeSwitcherBar({
  viewMode,
  resolvedSiteMode,
  interactive,
  locale,
  onChange,
}: {
  viewMode: PreviewThemeMode;
  resolvedSiteMode: 'light' | 'dark';
  interactive: boolean;
  locale: SiteLocale;
  onChange: (next: PreviewThemeMode) => void;
}) {
  const copy = STUDIO_COPY[locale];
  const options: { value: PreviewThemeMode; label: string }[] = [
    { value: 'follow', label: copy.autoLabel(resolvedSiteMode === 'dark') },
    { value: 'dark', label: copy.darkBtn },
    { value: 'light', label: copy.lightBtn },
    { value: 'compare', label: copy.compareBtn },
  ];

  return (
    <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', alignItems: 'center' }} role="group" aria-label={copy.switcherAria}>
      {options.map((opt) => (
        <Button
          key={opt.value}
          type="button"
          size="small"
          variant={viewMode === opt.value ? 'contained' : 'outlined'}
          color={viewMode === opt.value ? 'primary' : 'inherit'}
          disabled={!interactive}
          onClick={() => onChange(opt.value)}
          startIcon={opt.value === 'dark' || opt.value === 'light' ? <ThemeModeIcon mode={opt.value} /> : undefined}
          sx={{ fontSize: '0.73rem', py: 0.35, px: 1.15, minHeight: 28 }}
        >
          {opt.label}
        </Button>
      ))}
    </Stack>
  );
}

function StudioFrame({
  src,
  alt,
  caption,
  themeTag,
  zoomTitle,
  onZoom,
  interactive,
}: {
  src: string;
  alt: string;
  caption: string;
  themeTag: string;
  zoomTitle: string;
  onZoom: () => void;
  interactive: boolean;
}) {
  return (
    <figure className="studio-shot-figure">
      <div className="studio-shot-chrome">
        <span className="studio-shot-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span className="studio-shot-caption">{caption}</span>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', marginInlineStart: 'auto', flexShrink: 0 }}>
          <Chip size="small" variant="outlined" label={themeTag} sx={{ height: 22 }} />
          <IconButton
            type="button"
            size="small"
            disabled={!interactive}
            onClick={onZoom}
            aria-label={`${zoomTitle}: ${caption} (${themeTag})`}
            title={zoomTitle}
          >
            <FullscreenIcon fontSize="small" />
          </IconButton>
        </Stack>
      </div>
      <button
        type="button"
        className="studio-shot-trigger"
        disabled={!interactive}
        onClick={onZoom}
        aria-label={`${zoomTitle}: ${caption} (${themeTag})`}
      >
        <img src={src} alt={alt} width={1440} height={900} loading="lazy" decoding="async" />
      </button>
    </figure>
  );
}

export function StudioGallery({
  initialView = 'workspace',
  compact = false,
  locale: rawLocale,
}: {
  initialView?: string;
  compact?: boolean;
  locale?: string;
}) {
  const interactive = useIsClient();
  const { theme } = usePrismContext();
  const locale = resolveLocale(rawLocale ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'en'));
  const copy = STUDIO_COPY[locale];
  const siteMode: 'light' | 'dark' = theme.palette.mode === 'light' ? 'light' : 'dark';
  const [selected, setSelected] = useState(
    copy.screens.some((s) => s.id === initialView) ? initialView : copy.screens[0].id,
  );
  const [previewMode, setPreviewMode] = useState<PreviewThemeMode>('follow');

  const slides: LightboxSlide[] = useMemo(
    () =>
      copy.screens.flatMap((screen) => [
        {
          src: screen.darkSrc,
          alt: screen.altDark,
          title: `${screen.index} · ${screen.label} — ${copy.darkBtn}`,
          description: screen.summary,
        },
        {
          src: screen.lightSrc,
          alt: screen.altLight,
          title: `${screen.index} · ${screen.label} — ${copy.lightBtn}`,
          description: screen.summary,
        },
      ]),
    [copy],
  );

  const lightbox = useLightbox({ totalSlides: slides.length });
  const openSlide = (screenIndex: number, mode: 'dark' | 'light') => {
    lightbox.onOpen(screenIndex * 2 + (mode === 'dark' ? 0 : 1));
  };
  const activeTheme: 'dark' | 'light' = previewMode === 'follow' ? siteMode : previewMode === 'compare' ? siteMode : previewMode;

  return (
    <Box
      component="section"
      aria-label={copy.regionAria}
      className="studio-gallery"
      sx={{
        border: 1,
        borderColor: 'divider',
        borderRadius: 1,
        backgroundColor: 'background.paper',
        overflow: 'hidden',
        my: compact ? 0 : 3,
      }}
    >
      <Box
        sx={{
          px: { xs: 2, sm: 2.5 },
          py: 1.75,
          borderBottom: 1,
          borderColor: 'divider',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="overline" color="primary" sx={{ display: 'block', lineHeight: 1.4 }}>
            {copy.eyebrow}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {copy.subtitle}
          </Typography>
        </Box>
        <ThemeSwitcherBar
          viewMode={previewMode}
          resolvedSiteMode={siteMode}
          interactive={interactive}
          locale={locale}
          onChange={setPreviewMode}
        />
      </Box>

      <Tabs
        value={selected}
        onChange={setSelected}
        variant="scrollable"
        scrollButtons="auto"
        aria-label={copy.tabsAria}
        tabs={copy.screens.map((screen, idx) => ({
          value: screen.id,
          label: `${screen.index} ${screen.label}`,
          disabled: !interactive,
          content: (
            <Box sx={{ px: { xs: 1.5, sm: 2.5 }, pb: 2.5, pt: 1 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
                <Box sx={{ maxWidth: '68ch' }}>
                  <Typography variant="h3" component="h3" sx={{ fontSize: '1.12rem', mb: 0.75 }}>
                    {screen.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.7 }}>
                    {screen.summary}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
                  {screen.highlights.map((tag) => (
                    <Chip key={tag} size="small" variant="outlined" label={tag} />
                  ))}
                </Stack>
              </Box>

              {previewMode === 'compare' ? (
                <div className="studio-compare-grid">
                  <StudioFrame
                    src={screen.darkSrc}
                    alt={screen.altDark}
                    caption={screen.label}
                    themeTag={copy.darkBadge}
                    zoomTitle={copy.zoomTitle}
                    interactive={interactive}
                    onZoom={() => openSlide(idx, 'dark')}
                  />
                  <StudioFrame
                    src={screen.lightSrc}
                    alt={screen.altLight}
                    caption={screen.label}
                    themeTag={copy.lightBadge}
                    zoomTitle={copy.zoomTitle}
                    interactive={interactive}
                    onZoom={() => openSlide(idx, 'light')}
                  />
                </div>
              ) : (
                <StudioFrame
                  src={activeTheme === 'dark' ? screen.darkSrc : screen.lightSrc}
                  alt={activeTheme === 'dark' ? screen.altDark : screen.altLight}
                  caption={screen.label}
                  themeTag={activeTheme === 'dark' ? copy.darkBadge : copy.lightBadge}
                  zoomTitle={copy.zoomTitle}
                  interactive={interactive}
                  onZoom={() => openSlide(idx, activeTheme)}
                />
              )}
            </Box>
          ),
        }))}
      />

      {interactive && <Lightbox {...lightbox.getLightboxProps()} slides={slides} thumbnails zoom keyboard />}
    </Box>
  );
}

export function StudioShot({ view = 'workspace', locale: rawLocale }: { view?: string; locale?: string }) {
  const interactive = useIsClient();
  const { theme } = usePrismContext();
  const locale = resolveLocale(rawLocale ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'en'));
  const copy = STUDIO_COPY[locale];
  const siteMode: 'light' | 'dark' = theme.palette.mode === 'light' ? 'light' : 'dark';
  const [previewMode, setPreviewMode] = useState<PreviewThemeMode>('follow');

  const screen = copy.screens.find((s) => s.id === view) ?? copy.screens[0];
  const slides: LightboxSlide[] = useMemo(
    () => [
      { src: screen.darkSrc, alt: screen.altDark, title: `${screen.label} — ${copy.darkBtn}`, description: screen.summary },
      { src: screen.lightSrc, alt: screen.altLight, title: `${screen.label} — ${copy.lightBtn}`, description: screen.summary },
    ],
    [screen, copy],
  );
  const lightbox = useLightbox({ totalSlides: slides.length });
  const activeTheme: 'dark' | 'light' = previewMode === 'follow' ? siteMode : previewMode === 'compare' ? siteMode : previewMode;

  return (
    <Box
      component="section"
      aria-label={`Verum Studio: ${screen.label}`}
      className="studio-shot-card"
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, backgroundColor: 'background.paper', overflow: 'hidden', my: 3 }}
    >
      <Box
        sx={{
          px: 2,
          py: 1.25,
          borderBottom: 1,
          borderColor: 'divider',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        <Typography variant="overline" color="text.secondary">
          {copy.shotPrefix} // {screen.label.toUpperCase()}
        </Typography>
        <ThemeSwitcherBar
          viewMode={previewMode}
          resolvedSiteMode={siteMode}
          interactive={interactive}
          locale={locale}
          onChange={setPreviewMode}
        />
      </Box>
      <Box sx={{ p: 1.5 }}>
        {previewMode === 'compare' ? (
          <div className="studio-compare-grid">
            <StudioFrame
              src={screen.darkSrc}
              alt={screen.altDark}
              caption={screen.label}
              themeTag={copy.darkBadge}
              zoomTitle={copy.zoomTitle}
              interactive={interactive}
              onZoom={() => lightbox.onOpen(0)}
            />
            <StudioFrame
              src={screen.lightSrc}
              alt={screen.altLight}
              caption={screen.label}
              themeTag={copy.lightBadge}
              zoomTitle={copy.zoomTitle}
              interactive={interactive}
              onZoom={() => lightbox.onOpen(1)}
            />
          </div>
        ) : (
          <StudioFrame
            src={activeTheme === 'dark' ? screen.darkSrc : screen.lightSrc}
            alt={activeTheme === 'dark' ? screen.altDark : screen.altLight}
            caption={screen.label}
            themeTag={activeTheme === 'dark' ? copy.darkBadge : copy.lightBadge}
            zoomTitle={copy.zoomTitle}
            interactive={interactive}
            onZoom={() => lightbox.onOpen(activeTheme === 'dark' ? 0 : 1)}
          />
        )}
      </Box>
      {interactive && <Lightbox {...lightbox.getLightboxProps()} slides={slides} thumbnails zoom keyboard />}
    </Box>
  );
}
