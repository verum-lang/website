---
sidebar_position: 1
title: Contributing
description: How to propose changes, open issues, and submit pull requests.
---

# Contributing to Verum

Thanks for wanting to help. The Verum project grows through
contributions of all sizes — documentation fixes, bug reports,
conformance tests, compiler and stdlib implementations, and
research prototypes.

## Where to start

### Using Verum and found a bug

Open an issue on the project repository with:

- `verum --version` output.
- Minimal reproducer (under 20 lines if possible).
- What you expected vs what happened.
- Build command, OS, CPU architecture.

**If the compiler itself crashed (panic or `segmentation fault`),**
the toolchain has already written a structured report under
`~/.verum/crashes/`. Attach it with:

```bash
verum diagnose bundle --scrub-paths     # safe-to-share tar.gz
# or, if `gh` CLI is configured:
verum diagnose submit --dry-run         # preview, then drop --dry-run
```

The report contains the phase the compiler was in, a backtrace, the
exact command, and a filtered environment (secret-looking env vars
are redacted automatically; `--scrub-paths` also replaces `$HOME`
with `~` and the username with `<user>`). See
**[Tooling → Crash diagnostics](/docs/tooling/diagnostics)** for the
full workflow.

### Want to suggest a feature

Small additions: open an issue describing the use case.

Anything touching the language surface, the type system, the verification
model, or the stdlib ABI: **propose an RFC** first as a design issue or
pull request describing the motivation, grammar impact, type-system rules,
and alternatives.

RFCs undergo a **two-week comment period** before merge. Larger proposals
(type-system changes, verification model) can take longer.

### Want to implement something

1. **Check the [issue tracker](https://github.com/verum-lang/verum/issues)** for active work and discuss priorities with maintainers.
2. **Claim it in an issue** before starting — prevents duplicate work.
3. **Draft PR early** — mark "WIP" in the title, push initial work,
   get feedback before polishing.
4. **Tests + documentation** mandatory for anything non-trivial.

## Development setup

Prerequisites:

- **Rust toolchain**: pinned by `rust-toolchain.toml` (Rust edition 2024; `rustup` auto-installs the pinned nightly channel when you run `cargo`).
- **LLVM 23.1.8**: built locally under `llvm/install/` via `./llvm/build.sh` (`verum_llvm_sys` and `verum_codegen` link against it).
- The default build compiles Z3 5.5.0 from `vendor/z3`. The optional cvc5 backend uses cvc5 1.5.0.
- **Host OS**: macOS or Linux natively; Windows is supported via MSVC or WSL2.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# Optional: if working on the cvc5 backend, also initialize its submodule:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # builds local LLVM 23.1.8 under llvm/install/
cargo build --release -p verum_cli
./target/release/verum --version
```

To keep LLVM sources, build files and the installation outside the repository, set `VERUM_LLVM_BUILD_ROOT` to an absolute directory before running the build. Use a fresh directory when changing the SDK version.

### Working on the compiler

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

Core crates include `verum_common`, `verum_lexer`, `verum_fast_parser`,
`verum_parser`, `verum_ast`, `verum_types`, `verum_cbgr`, `verum_smt`,
`verum_kernel`, `verum_vbc`, `verum_codegen`, `verum_verification`,
`verum_modules`, `verum_compiler`, `verum_cli`, `verum_lsp`, `verum_dap`,
and `verum_workbench`.

See [Architecture → Crate map](/docs/architecture/crate-map) for the full
workspace map and what each crate owns.

### Working on the stdlib and conformance suite

Standard library sources live under `core/` and their conformance suites
live under `core-tests/` and `vcs/specs/`:

```bash
# Validate core/ stdlib contracts from the compiler test suite
cargo test -p verum_compiler --test core_stdlib_validation_test

# Run the Verum Conformance Suite (VCS)
cd vcs
make test-l0 test-l1
```

### Working on the docs site

Public documentation lives in the separate `website` repository, built
with **Omnitron Lumen** and **Prism** using Node 24 and `pnpm`:

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # Lumen dev server with live reload
pnpm check           # Lumen corpus, translation, and conformance gates
pnpm build           # Full verified production build
```

See the `website` repository `README.md` for registry setup and release
verification gates.

## Code standards

### Rust (compiler code)

- **Formatting**: `cargo fmt --all` before committing.
- **Warnings and lints**: `RUSTFLAGS="-D warnings" cargo build --workspace --locked`
  and `cargo clippy --workspace --all-targets` must stay clean.
- **Tests**: place tests in `tests/` (not inline `#[cfg(test)]` blocks).
  Every new `pub fn` needs a rustdoc comment.
- **Semantic types**: use `verum_common::{List, Text, Map, Set, Maybe, Shared}`
  at Verum-facing boundaries rather than raw Rust standard collections.
- **Bounded traversal**: do not use stack-growing libraries or increased
  thread stack sizes to work around deep recursion; use explicit bounded
  work queues and structurally bounded operations.
- **VBC intrinsics**: implement language and stdlib primitives as VBC
  intrinsics lowered directly in the interpreter and native backend — never
  through project-authored C/C++ shims.
- **Panic policy**: library crates **must not** panic on user input
  (propagate `Result`). Binary crates (`verum_cli`) may report
  unrecoverable system errors with a clear message.
- **Unsafe**: every `unsafe` block must carry a `// SAFETY:` comment
  justifying the invariant.

### Verum (stdlib + tests)

- **Grammar**: follow `grammar/verum.ebnf` strictly (`type Name is ...`,
  `implement`, `mount`, `Heap`, `List`, `Text`, `f"..."`, `@macro(...)`,
  with no Rust-style `!` macro syntax).
- **`verum fmt`** before committing.
- **`verum lint --deny-warnings`** must pass.
- **Refinement types** wherever the invariant is load-bearing.
- **Verification annotations**: project profiles default to `runtime`
  (`application` and `systems`) or `formal` / `certified` (`research`),
  and `[verify].default_strategy` defaults to `"formal"`; annotate
  safety-critical stdlib functions explicitly with `@verify(formal)`
  (or higher).

### Commit messages

```
type(scope): <subject>

<body>

<footer>
```

Types: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. Example:

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Pull-request flow

1. Fork the repo.
2. Create a branch: `feat/short-description` or `fix/short-description`.
3. Push early, mark as draft.
4. Address review feedback in additional commits; let reviewers
   see the progression.
5. Keep commit messages clear and self-contained for the long-term
   repository history.

Do **not** force-push to PR branches during review — it loses the
discussion context.

### Review checklist

Before asking for review:

- [ ] `cargo fmt --all -- --check` clean.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` clean.
- [ ] `cargo clippy --workspace --all-targets` clean.
- [ ] `cargo test --workspace --lib --bins` passes.
- [ ] `cd vcs && make test-l0 test-l1` passes for language or stdlib changes.
- [ ] Commit messages follow the format.
- [ ] New behaviour has tests.
- [ ] Public API changes documented (rustdoc and website docs).

## Licensing

Verum is open source (see the repository `LICENSE` file and workspace
`Cargo.toml` for the MIT / Apache-2.0 licensing terms). By submitting a
PR you certify compliance with the Developer Certificate of Origin and
agree to license your contribution under the project's license.

## Communication

- **GitHub**: issues, pull requests, and Discussions for open-ended questions.
- **Zulip**: `verum-lang.zulipchat.com` for day-to-day technical discussion and office hours.
- **Security**: report vulnerabilities privately to `security@verum-lang.org` rather than opening a public issue.

## Backwards compatibility

### Before 1.0

Verum is pre-1.0. **Breaking changes happen.** We try to minimise
them and announce them in release notes; semver cannot be relied on
for the pre-1.0 period.

### After 1.0

Stable semver. `1.x` will not break `1.x-1` API contracts without a
deprecation path of at least one minor release.

## Core-team decision process

- **Lazy consensus** for non-contentious changes. Leave the PR open
  for 48 hours; no objections → merge.
- **Majority vote** among core maintainers for language / stdlib
  ABI changes.
- **RFC approval** required for anything that changes the grammar,
  type system, verification model, or VBC opcode set.

## Expectations

- **Respond to review**: within a week if the change is under
  active review.
- **Shepherd issues you open**: close issues promptly once resolved;
  update status if you've moved on.
- **Welcome newcomers**: every Verum engineer was once a first-time
  contributor.

## Recognition

Contributions are recorded in the commit history and release notes.
Notable contributions — especially sustained effort on stdlib modules
or verification infrastructure — are acknowledged in release blog posts.

## Related

- **[Code of conduct](/docs/community/code-of-conduct)** — standards
  we hold each other to.
- **[Architecture → crate map](/docs/architecture/crate-map)** —
  what each crate does.
