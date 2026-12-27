---
sidebar_position: 10
title: Incremental Compilation
description: Compilation caches, invalidation boundaries, parallel stdlib checks and profiling.
---

# Incremental Compilation

Verum uses several caches at different compilation stages. A parsed module,
a compiled script and a native object have different inputs and validity
conditions. A hit in one cache does not establish that the rest of a build can
be skipped.

## Quick start {#quick-start}

Run a deterministic pure module whose content fingerprint stays stable across repeated incremental `verum check` / `verum build` runs:

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## Cache boundaries

| Cache | Reused work | Scope |
|---|---|---|
| Parsed modules | Source parsing | Module-loader state, with source hashes and file metadata |
| Incremental analysis | Span-insensitive interface fingerprints & item hashes | Compiler & LSP analysis; body-only edits reuse cached consumer checks and refresh definition spans without re-typechecking unchanged consumers |
| Persistent CLI `CheckCache` | Clean whole-project `verum check` verdicts and warning diagnostics | `target/.verum-check-cache/v1.bin`, keyed on BLAKE3 project fingerprint (disabled via `VERUM_NO_CHECK_CACHE=1`) |
| Standard-library archive & `VRMETA2` metadata | Compiled library bodies and sharded `CoreMetadataIndex` type metadata | Validated `.vbca` archive plus zero-copy sharded `VRMETA2` metadata decoded on demand per referenced stdlib module |
| Script bytecode | Whole-script compilation | `verum run` and its recorded dependency closure |
| Native objects | LLVM lowering and object emission | Eligible repeated AOT compilations of the same inputs |

These mechanisms do not form a uniform per-function cache of VBC, LLVM IR,
object files and proof certificates. The incremental analysis infrastructure
is not a guarantee that every command skips every unchanged function.

## Cache identity

Script bytecode, persistent `CheckCache`, and native object caches include the
content digest of the compiler executable. A changed compiler cannot reuse an
entry merely because its version, file length and timestamp match. An identical
executable copied to another path retains the same content identity.
Executables must remain immutable while running.

### Persistent CLI `CheckCache` {#persistent-cli-checkcache}

`verum check` persists clean (`0` errors) project check verdicts in
`target/.verum-check-cache/v1.bin`. The BLAKE3 cache key covers:

- the compiler executable content identity,
- the resolved standard-library identity and environment overrides (`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- build mode, verification mode, target triple/CPU/features, `cfg` flags, and language features,
- the `Verum.toml` manifest bytes, and
- every sorted `(module_path, physical_path, content_blake3)` entry across project modules and local path-dependency cogs.

Failing runs are never cached. Clean runs that produced warnings serialize those
`Diagnostic` records and replay them faithfully on cache hits. Disk I/O errors
degrade silently, and setting `VERUM_NO_CHECK_CACHE=1` bypasses the cache
completely.

### Span-insensitive interface fingerprinting and sharded `VRMETA2` metadata {#interface-fingerprinting-and-vrmeta2}

During incremental IDE and compiler analysis, exported module interfaces are
fingerprinted independently of source byte offsets and function bodies. When a
body-only edit lands in a dependency, consumers whose observed interface
fingerprint is unchanged reuse their cached type-check results while definition
spans are refreshed in place. Changes to exported signatures, type definitions,
or re-exports invalidate the interface fingerprint and re-check dependent
consumers.

Standard-library type metadata ships in the sharded `VRMETA2` binary format
opened through `CoreMetadataIndex`. Opening an embedded or sidecar `VRMETA2`
index decodes only the compact top-level module directory up front (zero-copy
for the embedded release sidecar) and loads individual module shards lazily on
first import, avoiding full stdlib deserialization on cold check or LSP
startup.

Script keys also include source bytes, compilation flags and the bytecode
schema. Lookup checks the recorded source and dependency metadata. If the
compiler identity cannot be read, the script key cannot be created.

The native object key includes input source bytes, the compiler executable
digest, the selected embedded standard-library archive digest and matching
declaration metadata, and the target and lowering configuration—so standalone
SDK binaries reuse cached AOT objects without requiring an adjacent `core/`
source tree. An unavailable compiler identity disables object reuse for that
compilation. The native cache is bypassed when its key cannot cover the
compilation, including explicit stdlib source overrides, injected declarations,
merged project modules or external cogs, builds without an embedded library
archive, and modes requiring live LLVM output such as LTO or IR emission.

Cache acceptance does not replace the verification obligations of the program.
See [verification caching](/docs/architecture/verification-pipeline#5-6-caching)
for the separate verification path.

## Standard-library compilation

The standard-library precompiler snapshots its source inputs before checking
and emitting an archive. Its producer identity covers the local Cargo
dependency closure and supported build inputs. Cargo manifests, the lockfile,
local dependency sources and compiler configuration participate in invalidation.
This is not a claim of hermetic execution for arbitrary build-script environment
variables or external native tools.

Independent original-source checks use isolated type-checking state and a
bounded worker pool. All selected modules must pass before lowering proceeds.
Independent failures are collected together; final diagnostics retain source
order. A failed run does not publish its staged archive as a successful result.

From a Verum source checkout, the worker budget can be selected explicitly:

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` selects serial admission. Omitting the option uses the compiler's
available-parallelism default. The worker budget controls independent source
checks; it does not make every code-generation or linking phase parallel.
Automatic compiler builds accept the same budget through
`VERUM_PRECOMPILE_THREADS`.

The archive is published with matching metadata and a producer receipt. A
cached archive must match those inputs; a stale successful build does not
qualify a different source tree or compiler. See
[the CLI reference](/docs/tooling/cli) for archive production and installation.

## Inspection tools

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` manages the script bytecode cache, normally under
`~/.verum/script-cache`. It does not report per-function compiler hit rates or
manage the native object cache. Native objects use the project's
`target/aot-object-cache` directory.

For compiler investigations, `RUST_LOG=verum_compiler::profile=info` exposes
recorded compilation phase intervals. Adding
`verum_compiler::phases::semantic_analysis=debug` identifies standard-library
source checks and their workers. Keep the exact producer, source snapshot,
target, worker count and process outcome with a measurement.

## Interpreting performance

Measure clean builds, warm-cache rebuilds and failed diagnostic passes
separately. A failed admission pass is not a full compilation time. An
unoptimized compiler build is also a different measurement from an optimized
distributed executable.

Worker count can improve throughput where checks are independent, while
increasing concurrent memory use. Compare complete workloads under the same
conditions; neither a cache hit nor a small parallel fixture establishes a
universal speedup or byte-for-byte determinism for every native build.

## See also

- [Compilation pipeline](/docs/architecture/compilation-pipeline)
- [Performance](/docs/guides/performance)
- [Modules and imports](/docs/language/modules)
