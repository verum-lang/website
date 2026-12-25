# Verum website — public documentation

This is the **public** documentation site for the Verum language, built with
**Omnitron Lumen** (`@omnitron-dev/lumen`) and **Prism** (`@omnitron-dev/prism`).
Everything under `docs/` and `pages/` is reader-facing.

## CRITICAL: No internal-development artefacts in public docs

Public documentation must read as a stable language reference, not
as an engineering changelog. The following classes of content are
**banned** from `docs/` and `pages/`:

### Forbidden tokens

| Pattern | Why banned | What to write instead |
|---------|-----------|------------------------|
| `FV-N`, `Pre-FV-N`, `post-FV-N`, `FV-9 → FV-18`, etc. | Internal feature-versioning identifiers — meaningless to readers; rot as the project evolves. | Describe the current state directly (e.g. "the IOU registry is empty"). |
| Internal commit hashes (`76dc0ae1c`, `c7e4cbb7f`, …) | Implementation-specific; expire on rebase. | Cite the file path + structural property (`crates/verum_kernel/src/proof_tree.rs::KernelRule`). |
| Internal task numbers (`#56`, `#88`, `#125`, …) | Tracker-specific; meaningless outside the team. | Describe the change content, not its ticket. |
| Source LOC counts (`~2.4K`, `633-LOC`, `5 000 lines of Rust`, …) | Drift on every commit; useless to language users. | Describe roles and audit budgets ("single-reviewer audit budget", "one Rust crate"). |
| Specific test counts (`1 341 lib tests`, `1 818 full suite`) | Drift on every commit. | "Extensive lib-test suite", "regression-pinned via `cargo test -p verum_kernel --lib`". |

### Enforced

`scripts/check-no-internal-artefacts.py`, run by `pnpm build` and CI on every pull request. **Baseline is zero**.

### Performance characteristics — keep

Performance budgets that describe **expected user-facing behaviour** (e.g. "compiles at >50K LOC/s", "CBGR check < 15ns") are user-facing characteristics, not internal source-size metrics.

## Current reference documentation

Describe current language behavior, supported APIs and known limitations.
Do not add dates to headings, status badges, limitation labels or freshness
notes such as "as of", "measured" or "last updated". Do not publish a
roadmap or changelog under `docs/`. Remove obsolete behavior when updating a
page instead of adding an editorial correction log.

`scripts/check-doc-freshness-labels.py` enforces this rule and runs its own positive and negative controls.

## Lumen & Prism authoring contract

- Use **only** Lumen and Prism capabilities (`@omnitron-dev/lumen`, `@omnitron-dev/lumen-ui`, `@omnitron-dev/lumen-ast`, `@omnitron-dev/prism`) without custom workarounds.
- Admonitions use Lumen attribute syntax: `:::note{title="..."}`, `:::tip{title="..."}`, `:::warning{title="..."}`, `:::caution{title="..."}`, `:::danger{title="..."}`, `:::info{title="..."}`. Bare Docusaurus-style titles are rejected by `scripts/check-content.mjs`.
- Conformance panels have one source of truth: `status`, `status_detail`, and `status_defects` frontmatter, validated by the native Lumen `conformanceGate` (`src/site/gates.ts`) and rendered SSR by `ConformancePanel` (`src/site/conformance-panel.tsx`).
- Interactive islands (`StudioGallery`, `StudioShot`, `VerumArchitectureModel`) must be registered in `src/site/islands.ts` and hydrated via `LumenShell` in `src/site/client.ts` with literal props only—never embed JavaScript `import`/`export` statements in Markdown prose.
- Packages are installed from `https://registry.omnitron.dev/` (configured in `.npmrc` and `pnpm-workspace.yaml`).
- Multilingual i18n (`en` default + `ru`, `uk`, `es`, `fr`, `de`, `ja`, `zh`, `pt-br`, `ko`, `zh-tw`, `pl`, `it`, `tr`, `vi`, `id` under `/<locale>`) uses Lumen's native `locales` config (`lumen.config.ts`). Every translated counterpart in `docs/<locale>/**` and `pages/<locale>/**` sets `locale: "<locale>"`, `canonicalId`, `canonicalSha256` (16-char SHA-256 prefix of the English source), and `slug: "/<locale>..."`, preserves explicit `{#english-anchor-id}` heading anchors (with whitespace before `{#...}`) for hash-preserving locale switching, and pairs with `<locale>-*` sidebars in `src/data/sidebars.json`. `scripts/check-routes.js` enforces exact 1-to-1 route parity across all 16 locales, zero directory collisions, and verifies all 20 EN+RU Studio captures (`static/img/studio/` and `static/img/studio/ru/`). `scripts/check-pages-artifact.py --stage build-cf` verifies and stages the Cloudflare Workers Static Assets output (`build-cf/`, configured in `wrangler.jsonc`).

## Anchor and link discipline

Lumen enforces `onBrokenLinks: 'throw'` and `onBrokenAnchors: 'throw'`.
Heading anchors follow Lumen's `slugifyHeading` semantics:

- Lowercase the heading and collapse runs of non-alphanumeric Unicode characters to a single hyphen `-` (trimming leading/trailing hyphens).
- Use explicit heading IDs (`## Title {#explicit-id}`) whenever external links depend on a specific anchor.

## Verification before committing

```bash
pnpm typecheck
pnpm check
python3 scripts/check-no-internal-artefacts.py --verum-repo ../verum
pnpm build
pnpm test:browser
```
