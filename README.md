# Verum Documentation Site

Official documentation and platform site for the [Verum programming language](https://github.com/verum-lang/verum), built with **Omnitron Lumen** and **Prism**.

Lumen compiles Verum's Markdown/PDX corpus into static HTML, a local Pagefind search index, build-time dual-theme Shiki syntax highlighting (using Verum's TextMate grammar), Markdown mirrors (`.md`), and agent-readable corpus indexes (`/llms.txt`, `/llms-full.txt`). Prism supplies the dual-theme design system, UI components, drawers, breadcrumbs, tabs, and Lightbox used across the site and Verum Studio showcase.

## Prerequisites & package registry

Packages are distributed from **`https://registry.omnitron.dev/`** (`.npmrc` and `pnpm-workspace.yaml` route `@omnitron-dev`, `@xec-sh`, and `@kysera` scopes automatically). Use Node **24.13.0** (`.nvmrc`) and the pnpm version pinned in `package.json`.

Sign in with a read-only registry account before installing:

```bash
npm login --auth-type=legacy --registry=https://registry.omnitron.dev/
pnpm install --frozen-lockfile
```

## Development

```bash
pnpm start           # Lumen dev server with live reload
pnpm check           # Run Lumen corpus and conformance gates
pnpm typecheck       # TypeScript check (tsc6 --noEmit)
pnpm build           # Full Xec build pipeline (content, artefacts, freshness, lumen build, route + HTML audit)
pnpm serve           # Serve the verified production build locally
pnpm test:browser    # Playwright Chromium verification (320px/768px/1440px, Light & Dark, search, Studio)
```

For local supervised development with Omnitron:

```bash
omnitron project add verum-docs "$PWD"
omnitron stack start verum-docs dev --working-tree
```

## Verification gates

`pnpm build` runs `.xec/config.yaml`:

1. `node scripts/check-content.mjs` — validates Lumen admonition syntax (`:::note{title="..."}`) and rejects non-public local paths.
2. `python3 scripts/check-no-internal-artefacts.py` — enforces zero internal artefacts (commit hashes, tracker numbers, FV labels, test/LOC counts).
3. `python3 scripts/check-doc-freshness-labels.py` — enforces zero dated status/freshness labels in reference docs.
4. `pnpm exec lumen build` — compiles all docs and pages with `onBrokenLinks: 'throw'`, `onBrokenAnchors: 'throw'`, and the native `conformanceGate`.
5. `node scripts/check-routes.js` — audits every emitted HTML file, meta description, unique IDs, internal links/anchors, exact 1-to-1 EN↔RU route parity, and all 20 EN+RU Studio theme captures.
6. `python3 scripts/check-rendered-docs.py` — verifies rendered HTML has zero leaked JSX/imports and every status-bearing EN and RU page renders its conformance panel right after `<h1>`.

## Structure

```text
docs/                  # English docs + 1-to-1 Russian translations under docs/ru/
pages/                 # Home (/ and /ru), Verum Studio (/studio, /ru/studio), Blog, Search, 404, category indexes
src/
  data/                # EN + ru-* sidebars.json, verum.tmLanguage.json (Shiki grammar)
  site/                # Prism theme, bilingual SSR layout, i18n dictionary, locale switcher, Studio gallery, architecture matrix, conformance gate
static/
  fonts/               # Self-hosted Inter, Space Grotesk, JetBrains Mono
  img/                 # Verum emblems and Light/Dark EN + RU Verum Studio captures (img/studio/, img/studio/ru/)
scripts/               # Content, artefact, freshness, route/i18n parity, and rendered-HTML verification gates
tests/                 # Playwright Chromium acceptance suite (EN + RU, Light & Dark, 320/768/1440px)
lumen.config.ts        # Lumen corpus, locales (en/ru), layout, island registry, gates, and sidebars
omnitron.config.js     # Local Omnitron dev stack definition
```

## License

Documentation: CC-BY-4.0. Language: see [verum-lang/verum](https://github.com/verum-lang/verum).
