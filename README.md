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

## GitHub Pages

Pushes to `main` enter a release queue. GitHub Actions installs the locked dependencies, builds the site, runs the browser suite, checks the Pages archive and deploys it to [verum-lang.org](https://verum-lang.org/). A failed build stops before deployment. The final job checks the live manifest against the exact upload and verifies the home, search and introductory pages, their startup scripts and styles, title indexes, Pagefind metadata, WebAssembly modules, language filters and the Japanese segmentation table. For each language it checks the blog index, its Markdown mirror and every article. It fetches shared blog covers once and verifies a sample of full-text index and result files for each language. A failed live check reports a problem with the deployed site and does not roll it back.

The source build uses the dedicated registry reader `verum_website_ci`. Set `OMNITRON_REGISTRY_READ_USER` as an Actions variable and `OMNITRON_REGISTRY_READ_PASSWORD` as a repository Actions secret available to the build job. Keep the reader's package permissions in sync with the lockfile, including pnpm itself. Pull requests run public checks without using registry credentials.

To rerun the deployment checks from the repository root, use Node.js with the SHA-256 digest of the deployed build's `asset-manifest.json`.

```bash
node scripts/check-live-pages.mjs "$MANIFEST_SHA256"
```

## Development

```bash
pnpm start           # Lumen dev server with live reload
pnpm check           # Run Lumen corpus and conformance gates
pnpm typecheck       # TypeScript check (tsc6 --noEmit)
pnpm build           # Full Xec build pipeline (content, artefacts, freshness, lumen build, route, HTML and Pages checks)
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
2. `python3 scripts/check-no-internal-artefacts.py` — enforces zero internal artefacts (commit hashes, tracker numbers, FV labels, test/LOC counts). The public-content job checks out the public Verum history for commit and crate references. Locally, supply `--verum-repo PATH` if Verum is outside the sibling directory.
3. `python3 scripts/check-doc-freshness-labels.py` — enforces zero dated status/freshness labels in reference docs.
4. `python3 -B scripts/sync-downloads.py --check` — verifies the stable release metadata and its Markdown in all eight installation guides offline.
5. `pnpm exec lumen build` — compiles all docs and pages with `onBrokenLinks: 'throw'`, `onBrokenAnchors: 'throw'`, and the `translationGate`, `blogGate` and `conformanceGate` checks. Missing translations, stale canonical hashes, duplicate English article text, mismatched public routes and inconsistent module status stop the build before rendering.
6. `node scripts/check-routes.js` — audits every emitted HTML file, meta description, unique IDs, internal links/anchors, exact 1-to-1 route parity across all 8 locales (`en`, `ru`, `uk`, `es`, `fr`, `de`, `ja`, `zh`), zero GitHub Pages directory collisions, heading IDs, language alternates, Pagefind counts, the destinations and hashes of each localized title index, the Japanese segmentation table and its references from both Pagefind clients, and all 20 EN+RU Studio theme captures.
7. `python3 scripts/check-rendered-docs.py` — checks for leaked JSX/imports, validates table widths including row and column spans, and compares each rendered status panel with the metadata read by Lumen. The panel must follow the page title.
8. `python3 scripts/check-pages-artifact.py` — checks the uncompressed Pages archive, including tar padding, against a 1,000,000,000-byte budget. CI also compares every file in the uploaded tar with the build before deployment.

Run `node --test scripts/test-blog.mjs scripts/test-translations.mjs scripts/test-check-routes.js scripts/test-live-pages.mjs` and `python3 -B scripts/test-pages-artifact.py` to exercise the release checks with valid and deliberately invalid inputs. Set `LUMEN_OUT_DIR` to use a separate output directory for a full build and its checks.

## Publishing stable download links

The installation guides have a `#stable-downloads` section. With no
`src/data/verum-release.json` they explicitly offer development builds and
source instructions. Keep that state until a complete stable release exists.
Edit the section copy in `scripts/sync-downloads.py` and the eight guides
together. Run `python3 -B scripts/test-sync-downloads.py` to exercise the importer.

After publication, obtain the receipt directly from the official repository.
Set `TAG` to the reviewed stable tag. Only these two `gh` commands use the network.

```sh
: "${TAG:?Set TAG to the published stable tag}"
directory=$(mktemp -d)
gh api "repos/verum-lang/verum/releases/tags/$TAG" > "$directory/release.json"
gh release download "$TAG" --repo verum-lang/verum --dir "$directory" -p downloads.json -p SHA256SUMS
python3 -B scripts/sync-downloads.py --tag "$TAG" --from-dir "$directory"
python3 -B scripts/sync-downloads.py --tag "$TAG" --from-dir "$directory" --check
```

The importer checks the manifest, SHA256SUMS and the GitHub upload sizes and
digests for all six archives and both metadata files. Each platform link is
paired with the matching SHA-256 file. The importer checks its upload size and
digest against the exact checksum line for that archive, including the filename.
It accepts the text and binary markers and LF or CRLF. Verum’s release workflow
validates the contents of the per-archive checksum, host dependencies report
and standard library report. The site requires all 18 companion files and checks
their published names, upload states, IDs, sizes, digest formats and URLs.
The snapshot retains metadata for all 26 assets. The importer rejects prereleases,
rollbacks, same-tag changes and drift in the translated sections. The local
receipt is trusted input. Review its origin and the changes to the snapshot
and eight guides together before running the usual build and browser checks.
An offline build cannot establish continued availability on GitHub.

## Publishing a blog article

Add the English Markdown file under `pages/blog/` and its translations under
`pages/<locale>/blog/`. Give each article a single H1 matching its title.
Keep its explicit heading ID unique across the blog and identical in every
translation. The same anchor works on the index and on the article.

Along with the page title, description and route, supply publication details
in frontmatter. Use the original calendar date on every translation. The
byline in the article should match it.

```yaml
publishedAt: "2026-10-28"
authors: ["Verum Team"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
```

Covers are optional. Put each file in `static/img/blog/` and record its
intrinsic dimensions. Decorative covers on English articles are shared
across languages. If the image adds information, include an `alt` field
inside `cover` in every language.

### Check the engineering series

Keep Verum, shell, TOML and diff blocks identical in each translation.
The blog gate compares them in reading order, including nested examples.
After reviewing the source, repeat the experiments with a built Verum CLI.
Run this separately from the website build. It executes the Verum examples
from the English articles in isolated temporary directories.

```sh
VERUM_BIN=/path/to/verum VERUM_SOURCE_REPLAY=/path/to/verum-source-replay node scripts/check-blog-examples.mjs
```

The runner checks both the normal cases and the intentional failures.
If the worker is omitted, it reports that the proof replay was skipped.
For a full editorial review, supply both tools. The examples use the
interpreter, the verifier and the architecture checker. They exercise
an in-memory recovery model without writing to a database.

### Blog index

Lumen builds the HTML cards, Markdown index and agent export from the same
public documents. It puts the latest publication first, breaking ties by
URL. Link each article back to its localized blog index. Keep the introduction in `pages/blog.md`. No manual list is needed.

## Search and rendering

Mobile search checks start in a fresh browser context for each language, with and without a worker. Navigation has 13 seconds to reach DOMContentLoaded. The first full-text result must appear within 5 seconds of input. The Playwright attachment `search-startup` records the request timeline for each case, including failed starts.

The current page language selects the Lumen search dialog, Pagefind index and title index. Exact title and first-heading matches take priority over body matches. The first confirmed input starts loading Pagefind while the 90 ms debounce runs. IME composition alone does not load the index. The dialog reuses successful results within the same session.

For transient network errors, Lumen can retry a Pagefind file once. The same retry covers a failed request or an interrupted response body. This applies to startup metadata, WebAssembly, index and filter files, result fragments and the Japanese segmentation table. A transfer can continue past the five-second performance target while data is arriving. Each attempt has a 15-second inactivity limit and a 90-second overall limit. If loading fails, the dialog shows a localized error and lets the reader search again without reloading the page.

For multiword searches, the dialog promotes continuous matches in the indexed text.

For unquoted Chinese and Japanese passages, Lumen uses word positions to select up to 14 results in the current language. When multiple candidates compete for those positions it can use exact phrase matches from the index to prioritize pages before loading their text. Each displayed literal match is checked against the indexed text.

For Japanese queries, Lumen loads a compact table of word boundaries from the indexed text. Both the worker and the main thread verify the table against the current index. A failed load leaves the dialog available for a retry.

Quotation marks request exact phrase matching. When a single quoted CJK phrase returns no matches, Lumen uses the same proximity information to check up to 14 full-text candidates. It accepts only contiguous matches after removing zero-width word separators and normalizing Unicode to NFC. A matching passage outside that candidate set can still be missed.

The home page keeps its navigation, links and examples in the original HTML so keyboard focus survives client startup. Lumen activates the Studio gallery and architecture matrix separately as they approach the viewport.

The desktop documentation index keeps its server-rendered links and groups when JavaScript starts. The mobile drawer uses the same entries. Keyboard focus returns to the search button in the header if a change of viewport has hidden the original drawer button.

The site uses static Prism themes. Lumen shares their server-rendered CSS and caches theme creation for the duration of a build. Revisit `cacheSsrThemes` if theme options ever depend on the current document.

## Structure

```text
docs/                  # English docs + 1-to-1 translations under docs/{ru,uk,es,fr,de,ja,zh}/
pages/                 # Home, Verum Studio, Blog, Search, 404, category indexes across all 8 locales
src/
  data/                # 48 sidebars (8 locales × 6 sections) in sidebars.json, verum.tmLanguage.json (Shiki grammar)
  site/                # Prism theme, 8-locale SSR layout, i18n dictionaries, locale switcher, Studio gallery, architecture matrix, conformance gate
static/
  fonts/               # Self-hosted Manrope, Golos Text, JetBrains Mono
  img/                 # Verum SVG brand marks and Light/Dark EN + RU Verum Studio captures (img/studio/, img/studio/ru/)
scripts/               # Content, artefact, freshness, route/i18n parity, and rendered-HTML verification gates
tests/                 # Playwright Chromium acceptance suite (8 locales, brand marks, Light & Dark, 320/768/1440px)
lumen.config.ts        # Lumen corpus, locales (en/ru/uk/es/fr/de/ja/zh), layout, island registry, gates, and sidebars
omnitron.config.js     # Local Omnitron dev stack definition
```

## License

Documentation: CC-BY-4.0. Language: see [verum-lang/verum](https://github.com/verum-lang/verum).
