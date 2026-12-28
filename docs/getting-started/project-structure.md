---
sidebar_position: 6
title: Project Structure
description: Anatomy of a Verum project — files, modules, visibility, and workspaces.
---

# Project Structure

A Verum project is called a **cog**. This page covers the layout, the
manifest, the module system, and how all of that plays together.

## Anatomy of a cog

After `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # package manifest (also accepts Verum.toml)
├── README.md             # scaffolded
├── .gitignore            # scaffolded
├── src/
│   └── main.vr           # entry point
├── tests/
│   └── main_test.vr      # integration tests
├── benches/              # built-in benchmarks (verum bench)
└── examples/             # executable examples
```

As the project grows you organise `src/` into modules — `.vr` files
and `mod.vr`-directories:

```
my-project/src/
├── main.vr
├── lib.vr                # optional library root
├── config.vr             # module: my_project.config
├── handlers/             # directory module: my_project.handlers
│   ├── mod.vr            #   the module's root
│   ├── user.vr           #   submodule: my_project.handlers.user
│   └── order.vr          #   submodule: my_project.handlers.order
└── protocols.vr          # module: my_project.protocols
```

Optional project-level subtrees picked up by the build system:

| Directory     | Purpose                                             |
|---------------|-----------------------------------------------------|
| `tests/`      | Integration tests — one file per binary             |
| `benches/`    | Built-in statistical benchmarks runnable with `verum bench` |
| `examples/`   | Executable examples runnable with `verum run examples/<name>.vr` |
| `proofs/`     | Optional directory for theorem certificates (`verum elaborate-proof` defaults to `<source-dir>/elaborated/*.vproof`; override with `--output-dir`; general foreign project proof export is unavailable) |
| `target/`     | Build artefacts (gitignored): `debug/`, `release/`, `doc/`, plus `target/.verum_cache/closure-hashes/` when `--closure-cache` is used. The default verification cache lives at `.verum/verify-cache` (configurable via `[verify].cache_dir`). |
| `verum.lock`  | Dependency lock file (capitalised `Verum.lock` is also recognised) |

Only three things are required: `verum.toml`, `src/`, and either
`main.vr` or `lib.vr` inside `src/`.

## `verum.toml` — the manifest

The manifest describes the cog's identity and dependencies. The CLI
probes `Verum.toml` first and falls back to `verum.toml` (which
`verum new` currently scaffolds). Keep one manifest per project.

:::info{title="Core standard library vs external dependencies"}
`core` (Verum's standard library) is precompiled and bundled inside the `verum` toolchain — you can `mount core.*` without downloading external packages. Templates such as `verum new` may still record `stdlib = "0.1"` in `[dependencies]` as a compatibility marker, while third-party cogs are resolved via registry versions, local `path` entries, or `git` coordinates.
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` and `windows_subsystem` are active in codegen;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units`, and `panic`
# are forward-looking (active controls: [llvm].target_triple / --target,
# [profile.*], and [linker].lto).
target       = "native"        # "native" = host
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = CPU count
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

This mirrors a representative `verum.toml` after `verum new --profile
application`, trimmed for readability. The full schema covers
additional sections for `[codegen]`, `[meta]`, `[protocols]`,
`[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]`,
and `[verify.modules]`.

`[verify].default_strategy` accepts the nine values `runtime`, `static`,
`formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, and
`synthesize` (any other value fails manifest validation).
`[profile.*].verification` accepts `none`, those same nine strategies,
and the lowercase non-underscored spellings `complexitytyped`,
`coherentstatic`, `coherentruntime`, and `coherent` (there is no
`assume` profile level). All thirteen strategies — including the
underscored `complexity_typed`, `coherent_static`, `coherent_runtime`,
and `coherent` spellings — plus the audit-tracked `assume` escape hatch
are available on source-level `@verify(...)` / `@assume(...)`
attributes. (For CBGR policy, `[runtime].cbgr_mode` accepts `managed`,
`checked`, `mixed`, or `unsafe`, whereas `[profile.*].cbgr_checks`
accepts `all`, `optimized`, `proven`, or `audit-points`.) See
[gradual verification](/docs/verification/gradual-verification) for
what each strategy does.

See [reference/verum-toml](/docs/reference/verum-toml) for the full
schema and every configurable field.

### Profiles

`[language].profile` picks the default language capabilities and
verification settings for the project:

| Profile | `unsafe` blocks | Default verification (`dev` / `release`) | Typical use |
|---------|-----------------|------------------------------------------|-------------|
| `application` (default) | Disallowed | `runtime` / `runtime` | Services, CLIs, web APIs (safe by default). |
| `systems` | Allowed | `runtime` / `runtime` | Allocators, drivers, FFI, OS and low-level code. |
| `research` | Disallowed | `formal` / `certified` | Dependent types, formal proofs, SMT-heavy work. |

Override any individual setting in `[verify]`, `[safety]`, `[llvm]`,
`[linker]`, or `[profile.*]`.

## The module system

### Module files

The cog name in the manifest determines the first part of each module path.
For a cog named `my-project`, the compiler registers `src/main.vr` as
`my_project.main` and `src/model.vr` as `my_project.model`. Renaming the
checkout directory leaves both paths intact. A nested file adds a segment for
each directory. For example, `src/handlers/mod.vr` owns `my_project.handlers`.

A nested cog has its own source tree. When you build or run a project,
the compiler starts from the resolved entry file and stops collecting
sibling modules when it reaches a directory with its own `verum.toml` or
`Verum.toml`. You can keep a second project there without adding its
functions or its `main` to the parent cog.

### Mounting modules

Start with this manifest in an empty directory.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

In `src/model.vr`, give other modules in this cog access to the reading's value.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

In `src/main.vr`, mount the function. The type of `reading` comes from its
return signature, so the caller can use the field without mounting `Reading`
separately.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

From the directory containing the manifest, run `verum check`, then
`verum run --tier interpret`. The program prints `42`. Remove `public(cog)`
from the field declaration and check again. The compiler reports `E202` at
the field access because `value` is now private to `my_project.model`.

### Paths

| Root | Meaning |
|------|---------|
| `cog` | The current cog's root module |
| `self` | The current module |
| `super` | The parent module |

:::note{title="crate currently parses too"}
`crate` lexes to the same token as `cog`, so `crate.types.User` and
`public(crate)` are accepted. `cog` is the canonical name: it is what
the unit is called, what diagnostics print, and what the grammar
specifies. Write `cog`.
:::

### Visibility

Visibility belongs to each declaration. `public` is the canonical
keyword (`pub` is accepted as a synonym); an unmarked declaration is
private.

The module access checker uses these rules when an item reaches it:

| Modifier | Accessible from |
|----------|-----------------|
| `public` | Any module. |
| `public(cog)` | Modules in the same cog. |
| `public(super)` | The immediate parent module only. |
| `public(in net)` | The named module and its subtree. |
| `private` or no modifier | The defining module only. |
| `internal` or `protected` | The defining module only in the current checker. |

`internal` is distinct from `public(cog)`. `protected` does not grant access to
implementing types or submodules through this check. Source export extraction
can reject restricted declarations before checking their scope; project loading
and qualified access also have limitations. See
[Modules → visibility](/docs/language/modules#visibility) before relying on a
modifier to establish an import boundary.

## Entry points

When you pass a source file to `verum run --tier interpret`, the
interpreter looks for `main` in that file's module. A sibling can
provide declarations for the program without taking over as its
entry point. For a regular module with no `main`, the command reports
an error. Executable scripts can still use top-level statements.

- **Binaries** (`verum new my-app`, default `--template binary`):
  compile `src/main.vr` to an executable. Entry point is `fn main()`,
  which may be `async`.
- **Libraries** (`verum new my-lib --lib` or `--template library`):
  compile `src/lib.vr` to a reusable cog.
- **Both**: a cog can contain both `src/main.vr` and `src/lib.vr`.
- **Language profile** (`[language].profile`: `application`, `systems`,
  or `research`) is orthogonal to binary vs library layout.

A minimal `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

A minimal `lib.vr`:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Tests

Tests live in `tests/`. Three styles, all discovered automatically:

```verum
// tests/arith.vr

// Plain unit test — passes iff no panic.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Property-based test — harness generates 256 random List<Int> inputs
// by default and shrinks any failure to a minimal counterexample.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Parametrised table-driven test — expands into add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Each file is compiled as a separate top-level program; they share the
project's dependencies but run independently. A file with `fn main()`
and no attributes is treated as one whole-file test (exit-0 means pass).

See **[Tooling → Testing](/docs/tooling/testing)** for the full guide,
or **[Tooling → Property testing](/docs/tooling/property-testing)**
for the `@property` harness in depth.

Run tests:

```bash
verum test
verum test --filter "addition"             # substring match by name
verum test --interp                        # Tier 0 interpreter (--tier interpret)
verum test --aot                           # Tier 1 native AOT (--tier aot, default)
```

## Benchmarks

Verum includes a built-in statistical benchmarking harness (`verum bench`)
with warm-up budgets, adaptive sampling, outlier reporting, and saved
baselines. Benchmarks live in `benches/`:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` discovers zero-argument `@bench` functions and times them
directly (in-process on Tier 0 with `--interp`, or via a synthesized
driver binary on Tier 1 AOT by default).

Run:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Tier 0 in-process (--tier interpret)
```

## Examples

Runnable examples live in `examples/`:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Each example is a full Verum program (has its own `fn main`).

## Workspaces

Multi-cog workspaces share a lock file and a build target:

```
my-workspace/
├── verum.toml                 # workspace root
├── verum.lock                 # shared lock (Verum.lock also recognised)
├── target/                    # shared build target
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Workspace manifest:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

Individual member manifests reference local sibling cogs via `path` and
declare external versions explicitly:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

See [tooling/build-system](/docs/tooling/build-system) for workspace
build semantics and [tooling/cog-packages](/docs/tooling/cog-packages)
for publishing.

## Compile-time work — there is no build script

Verum has **no `build.vr`**, and the two jobs a build script
usually does are handled in ordinary source instead. This is a
deliberate difference from Cargo: a build script is a second
program, in a second language-of-conventions, whose output the
type checker cannot see. Both replacements below are checked by
the same compiler that checks the rest of the cog.

**Linking a native library** is declarative — `@ffi` names the
library, `extern` declares its symbols, and the linker line is
derived from what the module actually uses:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Reading an asset at compile time** is a `meta` function. It runs
during compilation with the `BuildAssets` context, which is
read-only — `load`, `load_text`, `exists`, `list_dir`, `metadata`,
`project_root`, `asset_dirs` — and it reports through `CompileDiag`,
so a missing asset is a compile error at a span rather than a
message on stderr:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` cannot write, and it cannot read outside the project
boundary: paths containing `..` are refused. A `meta` function that
needs to emit code returns a `TokenStream` — see
[meta/overview](/docs/language/meta/overview).

## The `target/` directory

`target/` holds all build artefacts. The layout:

```
target/
├── debug/                      # `verum build` output
│   ├── my-project              # compiled binary (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # per-cog object files
├── release/                    # `verum build --release` output
├── cog-vbca/                   # `verum cog precompile` archives (`.vbca`)
├── doc/                        # `verum doc` output (HTML docs)
└── .verum_cache/
    └── closure-hashes/         # `verum verify --closure-cache` incremental cache
```

`target/` is safe to delete; it regenerates from scratch. The default
on-disk verification cache lives outside `target/` at
`.verum/verify-cache` (configurable via `[verify].cache_dir`) — keeping
it speeds up subsequent verifications.

## Ignore patterns

A minimum `.gitignore`:

```
target/
verum.lock              # applications: commit  |  libraries: don't commit
```

Commit `verum.lock` (or `Verum.lock`) for applications to keep builds
reproducible; leave it out for libraries so consumers resolve their own
dependency versions. The CLI probes `Verum.lock` first and falls back to
`verum.lock`.

## verum.toml minimum

The minimum project manifest declares the cog's identity and language
profile:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

No `src/main.vr`? `verum new hello` generates both.

## Next

- **[Hello, World](/docs/getting-started/hello-world)** — build a
  running program.
- **[Language Tour](/docs/getting-started/tour)** — walk through the
  language features in 10 minutes.
- **[tooling/build-system](/docs/tooling/build-system)** — how
  `verum build` works, profiles, targets.
- **[tooling/cog-packages](/docs/tooling/cog-packages)** — publishing
  and consuming cogs.
- **[reference/verum-toml](/docs/reference/verum-toml)** — every
  manifest field.
- **[language/modules](/docs/language/modules)** — the full module
  and visibility story.
