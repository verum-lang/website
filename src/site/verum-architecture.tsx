import React, { useState } from 'react';
import { useIsClient } from '@omnitron-dev/prism/core';
import { Tabs } from '@omnitron-dev/prism/components/tabs';
import {
  Box,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@omnitron-dev/prism/ui';
import { resolveLocale, type SiteLocale } from './i18n.ts';
import { EXTRA_ARCHITECTURE_MATRICES } from './architecture-locales.ts';

type Tone = 'success' | 'info' | 'warning' | 'default';

interface MatrixRow {
  subject: string;
  detail: string;
  mechanism: string;
  badge: string;
  tone: Tone;
}

interface MatrixTab {
  id: string;
  label: string;
  summary: string;
  columns: [string, string, string];
  rows: MatrixRow[];
}

export interface ArchitectureLocaleSpec {
  eyebrow: string;
  aria: string;
  tabsAria: string;
  tabs: MatrixTab[];
}

const MATRICES_BY_LOCALE: Record<SiteLocale, ArchitectureLocaleSpec> = {
  en: {
    eyebrow: 'ARCHITECTURAL SPECIFICATION MATRIX · CURRENT IMPLEMENTATION MODEL',
    aria: 'Verum platform specification matrix',
    tabsAria: 'Architecture views',
    tabs: [
      {
        id: 'references',
        label: 'Three-tier references (CBGR)',
        summary:
          'Verum separates reference safety tiers explicitly in type syntax. Escape analysis promotes eligible Tier 0 references to zero-cost checks while keeping unsafe boundaries explicit.',
        columns: ['Reference form', 'Mechanism & layout', 'Safety tier'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Default capability-based generational reference (ThinRef 16 B, FatRef 32 B)',
            mechanism: 'Runtime generation + epoch capability validation at dereference',
            badge: 'Tier 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Compiler-verified non-escaping borrow proven safe statically',
            mechanism: 'Escape & ownership analysis eliminates runtime check overhead',
            badge: 'Tier 1 · 0 ns',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Raw boundary reference for FFI, allocators, and low-level intrinsics',
            mechanism: 'Manual safety proof obligation outside automatic CBGR checks',
            badge: 'Tier 2 · Manual',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'VBC-first execution & verification',
        summary:
          'One parser, type checker, and Verum Bytecode (VBC) lowering feed both execution tiers and the verification pipeline. Each tier is validated independently with differential checks.',
        columns: ['Path', 'Responsibility & evidence boundary', 'Stage'],
        rows: [
          {
            subject: 'Tier 0 · VBC Interpreter',
            detail: 'Direct bytecode execution via verum run --tier interpret',
            mechanism: 'Fast iteration, script mode, runtime diagnostics & CBGR table capture',
            badge: 'Interpreter',
            tone: 'info',
          },
          {
            subject: 'Tier 1 · LLVM AOT',
            detail: 'Native compilation via verum build / verum run --tier aot',
            mechanism: 'VBC lowered directly to LLVM IR; zero-libc target invariant outside macOS ABI',
            badge: 'Native AOT',
            tone: 'success',
          },
          {
            subject: 'Formal Verifier & Proof Kernel',
            detail: 'Refinements, requires/ensures contracts, tactics, verum-native/1 checker',
            mechanism: 'Dual substitution + NbE term checker and solver-backed discharge',
            badge: 'Formal',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Differential tier judgment across interpreter and native binary',
            mechanism: 'Executes both tiers and exits 3 on any observable divergence',
            badge: 'Parity Gate',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'No-libc AOT platform targets',
        summary:
          'Generated AOT binaries lower standard-library primitives through VBC intrinsics directly to each target OS ABI—never through authored C/C++ shims or bundled libc.',
        columns: ['Target platform', 'OS boundary contract', 'Dependency'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Direct kernel interface via inline syscall / svc #0 instructions',
            mechanism: 'No glibc, musl, or C runtime startup dependency in AOT output',
            badge: 'Direct Syscall',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Documented system-ABI boundary via libSystem.B.dylib',
            mechanism: 'Apple kernel mandates libSystem entry points rather than raw syscall traps',
            badge: 'libSystem ABI',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Win32 and native NT entry points only',
            mechanism: 'kernel32.dll + ntdll.dll without MSVC CRT or UCRT',
            badge: 'Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD & Embedded',
            detail: 'Direct syscalls on FreeBSD; bare-metal zero-OS target for embedded',
            mechanism: 'Target triple read from LLVM module, never host cfg gates',
            badge: 'Bare / Syscall',
            tone: 'success',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Contexts vs properties',
        summary:
          'Dependency injection and side-effect tracking are orthogonal axes in Verum function signatures—never conflated into hidden global state or algebraic effects.',
        columns: ['Axis', 'Syntax & semantics', 'Phase'],
        rows: [
          {
            subject: 'Context System (DI)',
            detail: 'context Database { ... }, provide Database = ..., using [Database, Logger]',
            mechanism: 'Explicit runtime dependency injection carried across call boundaries',
            badge: 'Runtime DI',
            tone: 'info',
          },
          {
            subject: 'Computational Properties',
            detail: 'Inferred Pure, IO, Async, Fallible, Mutates sets on function types',
            mechanism: 'Compile-time static analysis with zero runtime representation',
            badge: 'Compile-time · 0 ns',
            tone: 'success',
          },
          {
            subject: 'Architectural Shape (ATS-V)',
            detail: '@arch_module(foundation, stratum, lifecycle) declarations & audits',
            mechanism: 'Declares permitted capabilities, boundaries, and evidence maturity',
            badge: 'Static Audit',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  ru: {
    eyebrow: 'АРХИТЕКТУРНАЯ МАТРИЦА СПЕЦИФИКАЦИЙ · ТЕКУЩАЯ РЕАЛИЗАЦИЯ',
    aria: 'Архитектурная матрица платформы Verum',
    tabsAria: 'Представления архитектуры',
    tabs: [
      {
        id: 'references',
        label: 'Трёхуровневые ссылки (CBGR)',
        summary:
          'Verum явно разделяет уровни безопасности ссылок прямо в синтаксисе типов. Анализ ускользания (escape analysis) переводит безопасные ссылки уровня 0 в нулевые накладные расходы, сохраняя границы небезопасного кода явными.',
        columns: ['Форма ссылки', 'Механизм и раскладка памяти', 'Уровень безопасности'],
        rows: [
          {
            subject: '&T / &mut T',
            detail: 'Поколенческая ссылка по умолчанию с правами доступа (ThinRef 16 Б, FatRef 32 Б)',
            mechanism: 'Проверка поколения и эпохи в рантайме при разыменовании',
            badge: 'Уровень 0 · CBGR',
            tone: 'info',
          },
          {
            subject: '&checked T / &checked mut T',
            detail: 'Доказанное компилятором неускользающее заимствование',
            mechanism: 'Анализ ускользания и владения полностью устраняет проверки в рантайме',
            badge: 'Уровень 1 · 0 нс',
            tone: 'success',
          },
          {
            subject: '&unsafe T / &unsafe mut T',
            detail: 'Сырая граничная ссылка для FFI, аллокаторов и низкоуровневых интринсиков',
            mechanism: 'Ручное доказательство безопасности вне автоматических проверок CBGR',
            badge: 'Уровень 2 · Вручную',
            tone: 'warning',
          },
        ],
      },
      {
        id: 'execution',
        label: 'Исполнение VBC и верификация',
        summary:
          'Единый парсер, тайпчекер и понижение в байткод Verum Bytecode (VBC) питают оба уровня исполнения и конвейер верификации. Каждый уровень проверяется независимо, включая дифференциальное сравнение.',
        columns: ['Путь', 'Ответственность и граница доказательств', 'Этап'],
        rows: [
          {
            subject: 'Уровень 0 · Интерпретатор VBC',
            detail: 'Прямое исполнение байткода через verum run --tier interpret',
            mechanism: 'Быстрый цикл разработки, режим скриптов, диагностика рантайма и захват CBGR',
            badge: 'Интерпретатор',
            tone: 'info',
          },
          {
            subject: 'Уровень 1 · LLVM AOT',
            detail: 'Нативная компиляция через verum build / verum run --tier aot',
            mechanism: 'Понижение VBC напрямую в LLVM IR; инвариант без libc (кроме системного ABI macOS)',
            badge: 'Нативный AOT',
            tone: 'success',
          },
          {
            subject: 'Формальный верификатор и ядро доказательств',
            detail: 'Типы уточнения, контракты requires/ensures, тактики, ядро verum-native/1',
            mechanism: 'Двойная проверка (подстановка + NbE) и разгрузка обязательств в решателях',
            badge: 'Верификация',
            tone: 'warning',
          },
          {
            subject: 'verum diff-tiers',
            detail: 'Дифференциальный контроль паритета между интерпретатором и AOT',
            mechanism: 'Запускает оба уровня и завершается с кодом 3 при любом расхождении',
            badge: 'Контроль паритета',
            tone: 'default',
          },
        ],
      },
      {
        id: 'abi',
        label: 'Целевые платформы AOT без libc',
        summary:
          'Сгенерированные AOT-бинарники понижают примитивы стандартной библиотеки через интринсики VBC напрямую в целевой ABI операционной системы — без самописных прослоек C/C++ и без прилинкованной libc.',
        columns: ['Целевая платформа', 'Контракт границы ОС', 'Зависимость'],
        rows: [
          {
            subject: 'Linux (x86_64 / aarch64)',
            detail: 'Прямой интерфейс ядра через инструкции syscall / svc #0',
            mechanism: 'Отсутствие glibc, musl и стартового рантайма C в AOT-артефактах',
            badge: 'Прямые syscall',
            tone: 'success',
          },
          {
            subject: 'macOS (Darwin)',
            detail: 'Задокументированная граница системного ABI через libSystem.B.dylib',
            mechanism: 'Ядро Apple требует использования точек входа libSystem вместо прямых системных вызовов',
            badge: 'libSystem ABI',
            tone: 'info',
          },
          {
            subject: 'Windows',
            detail: 'Исключительно системные точки входа Win32 и нативного NT',
            mechanism: 'Только kernel32.dll + ntdll.dll без MSVC CRT и без UCRT',
            badge: 'Win32 / NT',
            tone: 'info',
          },
          {
            subject: 'FreeBSD и Embedded',
            detail: 'Прямые системные вызовы на FreeBSD; bare-metal без ОС для встраиваемых систем',
            mechanism: 'Целевой триплет читается из модуля LLVM, а не из cfg хоста',
            badge: 'Bare / Syscall',
            tone: 'success',
          },
        ],
      },
      {
        id: 'contexts',
        label: 'Контексты и вычислительные свойства',
        summary:
          'Внедрение зависимостей и отслеживание побочных эффектов — ортогональные оси в сигнатурах функций Verum; они не смешиваются со скрытым глобальным состоянием или алгебраическими эффектами.',
        columns: ['Ось', 'Синтаксис и семантика', 'Фаза'],
        rows: [
          {
            subject: 'Система контекстов (DI)',
            detail: 'context Database { ... }, provide Database = ..., using [Database, Logger]',
            mechanism: 'Явное внедрение зависимостей в рантайме через границы вызовов',
            badge: 'Рантайм DI',
            tone: 'info',
          },
          {
            subject: 'Вычислительные свойства',
            detail: 'Выводимые множества Pure, IO, Async, Fallible, Mutates на типах функций',
            mechanism: 'Статический анализ времени компиляции с нулевой стоимостью в рантайме',
            badge: 'Компиляция · 0 нс',
            tone: 'success',
          },
          {
            subject: 'Архитектурная форма (ATS-V)',
            detail: 'Объявления @arch_module(foundation, stratum, lifecycle) и аудиты',
            mechanism: 'Фиксирует разрешённые возможности, границы и уровень зрелости доказательств',
            badge: 'Статический аудит',
            tone: 'warning',
          },
        ],
      },
    ],
  },
  ...EXTRA_ARCHITECTURE_MATRICES,
};

/** Interactive Prism specification table for Verum's architectural invariants. */
export function VerumArchitectureModel({ locale: rawLocale }: { locale?: string } = {}) {
  const interactive = useIsClient();
  const locale = resolveLocale(rawLocale ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'en'));
  const data = MATRICES_BY_LOCALE[locale];
  const [selected, setSelected] = useState(data.tabs[0].id);

  return (
    <Box
      component="section"
      aria-label={data.aria}
      className="architecture-matrix"
      sx={{ borderRadius: 1, backgroundColor: 'background.paper' }}
    >
      <Box sx={{ px: 2.5, pt: 2, pb: 0.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="overline" color="text.secondary">
          {data.eyebrow}
        </Typography>
      </Box>
      <Tabs
        value={selected}
        onChange={setSelected}
        variant="scrollable"
        scrollButtons="auto"
        aria-label={data.tabsAria}
        tabs={data.tabs.map((tab) => ({
          value: tab.id,
          label: tab.label,
          disabled: !interactive,
          content: (
            <Box className="matrix-panel">
              <Typography variant="body2" color="text.secondary" sx={{ pb: 2, lineHeight: 1.75, maxWidth: '78ch' }}>
                {tab.summary}
              </Typography>
              <TableContainer
                className="matrix-scroll"
                role="region"
                tabIndex={0}
                aria-label={tab.label}
                data-lumen-focus={`matrix-${tab.id}`}
                data-lumen-scroll={`matrix-${tab.id}`}
              >
                <Table size="small" sx={{ '& th, & td': { px: { xs: 1, sm: 1.5 }, py: 1.25 } }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>{tab.columns[0]}</TableCell>
                      <TableCell>{tab.columns[1]}</TableCell>
                      <TableCell align="right">{tab.columns[2]}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {tab.rows.map((row) => (
                      <TableRow key={row.subject}>
                        <TableCell component="th" scope="row">
                          <Typography variant="body2" sx={{ fontFamily: 'var(--verum-font-mono)', fontWeight: 600, display: 'block' }}>
                            {row.subject}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {row.detail}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                            {row.mechanism}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Chip size="small" variant="outlined" label={row.badge} color={row.tone} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          ),
        }))}
      />
    </Box>
  );
}
