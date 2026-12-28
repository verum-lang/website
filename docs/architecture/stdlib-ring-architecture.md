---
sidebar_position: 21
title: Standard Library Ring Architecture
description: The nine-ring acyclic dependency architecture of Verum core/, cohesive rings, runtime profiles, and the precompiled .vbca archive.
---

# Standard Library Ring Architecture

Verum's standard library lives in a single layered tree — `core/` — governed by a machine-checked dependency law in `core/rings.toml` and baked ahead of time into an embedded bytecode archive (`runtime.vbca`) with a demand-loaded metadata sidecar (`runtime.core_metadata`).

Every module in `core/` belongs to one of **nine ordered rings**, from the language's primitive vocabulary in Ring `0` up to remote-service integration clients in Ring `5.5`. The governing law is simple:

> **A module in ring `N` may depend only on rings `< N`, or acyclically within ring `N`. Upward edges never exist, and intra-ring cycles are forbidden outside explicitly declared cohesive rings.**

```verum
// Explicit selective mounts keep low-ring dependencies honest:
// mounting the defining submodule targets Ring 0 rather than the Ring 2 umbrella.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Quick start {#quick-start}

Combine Ring 0 primitives (`core.base`, `core.collections.list`,
`core.text.text`) from the precompiled `core/` archive in a single runnable
script (Ring 1 holds the `platform` layer — `sys`, `mem`, `target`,
`sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — and
Ring 2 provides the `core.collections` and `core.text` umbrellas):

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Why a Single Layered `core/` Library {#single-layered-core}

### Mental Model

Rather than splitting the standard library across separate `core`, `alloc`, and `std` crates — where identical protocols and adapters must be duplicated across crate boundaries — Verum organizes the entire library as **one unified `core/` cog** compiled into `runtime.vbca`. Target-specific capability subsets are selected at compile time through `@cfg(runtime = ...)` profiles instead of switching library crates.

### Runtime Profiles (`@cfg(runtime = ...)`)

| Profile | `@cfg` Selector | Runtime Configuration (`core.runtime`) | Capabilities & Target Use Case |
|---|---|---|---|
| Full | `@cfg(runtime = "full")` | `FullRuntime` | Work-stealing async executor, CBGR heap allocator, OS threads, native I/O driver (`io_uring` / `kqueue` / `IOCP`) |
| Single-thread | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Single-threaded async event loop for WASM and constrained environments |
| No-async | `@cfg(runtime = "no_async")` | `SyncRuntime` | Synchronous blocking I/O and threads without an async scheduler |
| No-heap | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Stack, arena, and fixed-pool allocators (`core.runtime.stack_alloc`) with no dynamic heap |
| Embedded | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Minimal core intrinsics, static ring buffers, and bare-metal panic handler for microcontrollers |
| No-runtime | `@cfg(runtime = "none")` (also `no_runtime` mode) | `core.sys.no_runtime` | Synchronous stubs (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) with zero runtime bootstrap |

During default archive precompilation, `crates/verum_compiler/src/module_utils.rs` excludes file submodules gated to reduced runtimes (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — specifically `core/sys/embedded.vr` and `core/sys/no_runtime.vr`) so reduced-runtime stubs never collide with full-runtime types in `runtime.vbca`. Target-OS and target-architecture gates (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) remain in the module graph so cross-target compilation always sees every platform declaration.

### Curated Prelude Discipline

`core/mod.vr` enforces a strict inclusion law for `core.prelude`: **a name enters the prelude only if the language grammar, type checker, or `@derive` requires it to be in scope everywhere**.

- The prelude explicitly re-exports curated `base` submodules (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, core `iterator` protocols and range constructors, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, compiler-targeted debug formatters (`text.format.{format_debug, format_debug_text}`), and `List`, `Map`, `Set` mounted directly from their Ring `0` defining submodules (`collections.{list,map,set}`).
- Domain utilities, synchronization primitives, math functions, and standard `context` services (`Database`, `Logger`, `Clock`, `FileSystem`) are never ambiently exported — code mounts them explicitly, honoring Verum's explicit-dependency principle.

---

## 2. The Nine-Ring Dependency Law (`core/rings.toml`) {#nine-ring-dependency-law}

The layering of `core/` is declared as data in `core/rings.toml`. Rings use numeric indices — including fractional indices (`0.5`, `1.5`, `5.5`) — because the dependency law compares only numerical order (`ring(src) < ring(dst)`). Inserting an intermediate semantic boundary costs one TOML section without renumbering existing rings.

```mermaid
flowchart BT
    R0["Ring 0 · primitive (cohesive)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Ring 0.5 · contract<br/>context.random, base.serde"]
    R1["Ring 1 · platform (cohesive)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Ring 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Ring 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Ring 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Ring 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Ring 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Ring 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Complete Ring Roster

Every standard-library module and submodule override declared in `core/rings.toml`:

| Ring | Name | Cohesive | Declared Modules (`core/rings.toml`) | Architectural Role |
|---|---|---|---|---|
| `0` | `primitive` | Yes (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Language vocabulary named by the grammar, type checker, `@derive`, and prelude |
| `0.5` | `contract` | No | `context.random`, `base.serde` | Pure protocol and `context` contracts depending only on Ring `0`, with no platform or I/O implementation |
| `1` | `platform` | Yes | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Hardware, target metadata, SIMD primitives, syscall, CBGR allocator, memory-ordering, process-environment, and address-value boundary |
| `1.5` | `byte-primitive` | No | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Pure computation over bytes: digests, keyed MACs, entropy, constant-time ops, elliptic curves, KDFs, ciphers, and AEADs |
| `2` | `data` | No | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Container, formatting, serialization, algebraic math, byte-level SIMD helpers, URL parsing, interrupt helpers, synchronous I/O, wall/monotonic clocks, locks, and value algorithms |
| `3` | `runtime` | No | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Execution services: async executors, tasks, channels, structured supervision, DI context scopes, signal watches, observability, and runtime-backed math |
| `4` | `language-services` | No | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Compile-time metaprogramming, package manifests/signing, proof-kernel bridges, verification APIs, embedded scripting, and diagnostics |
| `5` | `domain` | No | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Full application subsystems: SQLite/Postgres/MySQL clients, HTTP/TLS/QUIC networking, X.509/policy security, TUI, CLI/shell DSLs, adapters |
| `5.5` | `integration-client` | No | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Network-calling integration clients that sit strictly above `net` (Ring `5`) |

:::tip{title="Placement Follows Guarantee, Not Topic"}
Directory names reflect user-facing topics, while ring placement reflects **dependency guarantees**. For example, `security.cipher`, `security.aead`, `security.ecc`, and `security.kdf.{hkdf,pbkdf2}` live under `core/security/` because they are cryptographic algorithms, yet sit at Ring `1.5` so TLS and QUIC in `net` (Ring `5`) can encrypt packets without creating a `net <-> security` cycle. Conversely, `security.x509.crl_client` and `ocsp_client` perform HTTP round-trips and sit at Ring `5.5` above `net`, while offline certificate parsing remains in Ring `5`.
:::

---

## 3. Cohesive Rings, `inherited_budget` & Declared Exceptions {#cohesive-rings-and-enforcement}

### Mechanical Enforcement in CI

`scripts/ci/check_core_rings.py` (invoked via `make check-rings`) parses every `mount` statement across `core/**/*.vr` and enforces four invariants:

```bash
# Enforce the ring law (non-zero exit on any unplaced module, upward edge, cycle, or budget breach)
python3 scripts/ci/check_core_rings.py

# Print the full inter-module dependency census
python3 scripts/ci/check_core_rings.py --census
```

1. **Completeness**: every `.vr` file under `core/` must resolve to a ring via longest declared prefix in `core/rings.toml`. Adding a new top-level module without assigning its ring fails the gate.
2. **Upward-edge prohibition**: any `mount` from ring `rs` to ring `rd` with `rd > rs` fails unless explicitly listed under `[exceptions]`.
3. **Intra-ring acyclicity**: edges between two different modules in the *same* ring (`text -> collections`, `io -> time`) are legal lateral structure, but any cycle between two separately placed units in a non-cohesive ring fails the gate.
4. **Full mount visibility**:
   - **Root mounts (`mount core.*;` / `mount core.{...};`)** are expanded to the exact defining submodules re-exported by `core/mod.vr`, preventing a root re-export from smuggling an upward edge into hundreds of files.
   - **Relative `super.` mounts** are resolved against the filesystem so cross-module climbs (such as `mount super.super.mem.allocator.{...};`) are checked identically to absolute mounts.
   - **Case-sensitive path matching** ensures macOS and Linux compute identical module edges when a symbol name differs only in case from a file name (e.g., `collections.List` vs. `collections/list.vr`).

### Why Ring `0` and Ring `1` Are Cohesive

A ring sets `cohesive = true` only when its members are mutually dependent by mathematical or systems necessity, such that cutting the cycle would force artificial code duplication:

- **Ring `0` (`primitive`)**: `Maybe.ok_or` converts into `Result` while `Result.ok` converts back into `Maybe`; `base` and `intrinsics` mutually rely on each other; `base` uses `List`, `Map`, `Set`, and `Text` in core signatures while `collections.list` relies on `base.{coercion,memory,ordering}`.
- **Ring `1` (`platform`)**: blocking atomics in `sync.atomic` invoke OS futex syscalls in `sys.{linux,darwin,windows}.thread`, while `sys.windows.winsock2` requires `AtomicInt` to guard Winsock initialization; `intrinsics.lowlevel` reads `sys.linux.auxv` to probe CPU capabilities while `sys` builds on low-level intrinsics; `mem` invokes `sys` virtual-memory syscalls directly.

Cycle checking skips *only* rings explicitly marked `cohesive = true`. Every other ring (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) enforces strict DAG ordering among its placed units.

### Longest-Prefix Resolution & Narrow Submodule Overrides

A file's ring is resolved by **longest declared prefix** in `core/rings.toml`. This lets a single user-facing directory span multiple rings cleanly:

- **Lowered overrides**: `collections.{list,map,set,slice}` and `text.{text,char,binary64}` drop to Ring `0` while specialized containers (`deque`, `btree`, `bloom`) and regex/formatting remain in Ring `2`; `sync.atomic` and `net.addr` drop to Ring `1` while mutexes stay in Ring `2` and DNS resolution (`net.resolve`) stays in Ring `5`; `net.url` drops to Ring `2`.
- **Raised overrides**: `base.serde` rises to Ring `0.5` (serialization protocols unused by Ring `0`), `base.env` rises to Ring `1` (OS environment queries), `simd.bytes`, `sys.interrupt`, and value algorithms (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) rise to Ring `2`, and `sys.signal` rises to Ring `3` alongside `signal`.

Because prefix resolution sees umbrellas at their own ring, Ring `0` files must import defining submodules (`mount core.collections.list.List;`) rather than the Ring `2` umbrella (`mount core.collections.List;`), which would introduce an upward dependency.

### The Ring `0` `inherited_budget` Ratchet

Longest-prefix inheritance means a new file created inside `core/base/` or `core/intrinsics/` silently enters Ring `0` unless given an explicit override. To prevent foundation bloat without requiring boilerplate entries for every primitive file, `[ring.0]` declares:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` counts every module that lands in Ring `0` solely by inheriting a parent prefix (excluding entries explicitly listed in `ring.0.modules`). The count may fall freely (and the checker prompts lowering the budget to lock in reductions); exceeding `inherited_budget` fails CI and requires either placing the new file in its true ring or justifying a budget increase in `core/rings.toml`.

### Declared Exceptions (`[exceptions]`)

When moving an edge in either direction would degrade the architecture, `core/rings.toml` permits a narrowly scoped entry under `[exceptions]`. Every exception is **printed prominently on every checker run** (never hidden) and must document both why alternatives are worse and what architectural change will retire it:

| Declared Exception | Reason | Retirement Path |
|---|---|---|
| `base.memory -> mem` | CBGR reference checks in Ring `0` need `AllocationHeader`, `HEADER_SIZE`, and `cbgr_alloc`/`cbgr_dealloc`, while `mem` depends on OS `mmap` syscalls in Ring `1`. | Split syscall-free `mem/header.vr` into Ring `0` and bind allocation directly via CBGR intrinsics (or separate pure reference validation from allocating helpers). |
| `random.deterministic -> math.constants` | Box-Muller normal sampling in Ring `1.5` requires `PI`; raising `random.deterministic` breaks Ring `2` `math.{tensor,simple}`, while lowering `math.constants` widens Ring `1` for one consumer. | Extract transcendental samplers or supply a self-contained constant if Ring `1.5` is ever narrowed to uniform PRNGs only. |
| `random.deterministic -> math.elementary` | Transcendental distributions (`normal_01`, `exponential`, `gamma`) require scalar `sqrt`, `log`, `cos`, `sin`, `exp`, `abs`, and `floor`. | Paired with `math.constants` above. |

---

## 4. Precompiled Archive (`.vbca` v1.2) & Metadata (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Compiling all 53 top-level modules of `core/` from source on every `verum check` or `verum build` would add prohibitive cold-start latency. Instead, Verum precompiles `core/` once at toolchain build time via the standalone `verum_stdlib_precompiler` binary (`crates/verum_stdlib_precompiler/src/main.rs`) and embeds the verified outputs directly into the compiler binary.

### Build Pipeline & Strict Publication Policy

`verum_stdlib_precompiler` deliberately carries no embedded archive (breaking the bootstrap chicken-and-egg cycle). Running on an ordinary OS worker stack under `verum_common::memory_budget::BudgetedAllocator`, `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) executes five atomic stages:

1. **Source snapshot & request verification**: snapshots `core/` into an isolated staging directory so concurrent workspace edits cannot corrupt the bake.
2. **Bootstrap VBC compilation**: runs `CompilationPipeline::compile_core` across all 53 top-level modules (plus the inline `prelude`), using an optional persistent `.vbcm` per-module cache keyed by compiler digest, target, validation mode, and module AST. Any compilation error aborts publication (`!result.errors.is_empty()` fails the bake).
3. **Archive readback & sidecar generation**: reads back and validates the staged `runtime.vbca`, then emits `runtime.core_metadata` (`VRMETA2\0` v51) and `runtime.symbol_graph` (pre-scanned function/symbol index for fast lazy archive lookups).
4. **Receipt signing & atomic publish**: records a BLAKE3 content digest in the bake receipt, atomically renames all staged outputs into place, and verifies the published archive against the receipt.
5. **Compiler embedding**: `crates/verum_compiler/build.rs` embeds `runtime.vbca`, `runtime.core_metadata`, and `runtime.symbol_graph` into the `verum` executable's read-only data segment (`.rodata`).

### Wire Layout: `runtime.vbca` (VBCA v1.2) & `runtime.core_metadata` (`VRMETA2\0` v51)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — VBC Archive v1.2 (crates/verum_vbc/src/archive.rs)       │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 bytes)                                                       │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ MODULE FRAMES & COMPACT SHARED PAGES (ArchiveFlags::SHARED_BASE)        │
│   FRAME    (tag 0): independent zstd-compressed base VbcModule          │
│   PAGE     (tag 1): anchor_id + row table + zstd patches + BLAKE3 (32B) │
│                     (VBCA 1.2 adds reversible 8-byte delta predictor)   │
│   FOLLOWER (tag 2): 4-byte owner page index (non-recursive)             │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (at index_offset)                                                 │
│   Per module: name, data_offset, data_size, content_hash, dep indices   │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 bytes, zero-copy in .rodata)                                 │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (O(1) readable without decoding)               │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ COMPACT DIRECTORY (zstd-compressed MetadataDirectory, decoded < 2 ms)   │
│   Shard TOC (offset, lengths, BLAKE3 digest) + type/protocol/fn indices │
│   + coercion markers + variant ctors + public consts + context decls    │
├─────────────────────────────────────────────────────────────────────────┤
│ PER-MODULE SHARDS (contiguous zstd ModuleMetadataShard frames)          │
│   Verified by BLAKE3, bounded-decompressed, cached lock-free (OnceLock) │
└─────────────────────────────────────────────────────────────────────────┘
```

Key efficiency properties of both formats:

- **VBCA v1.2 shared pages (`crates/verum_vbc/src/archive/compact.rs`)**: multiple serialized stdlib modules share large stretches of constant pools, type descriptors, and correlated `(FunctionId, StringId)` tables. A `PAGE` frame borrows unchanged byte ranges from a single normal `FRAME` anchor (references are never recursive), verifies integrity with a trailing 32-byte BLAKE3 page fingerprint, and applies a reversible 8-byte-stride delta predictor on long correlated literal runs without needing to parse VBC tables. A per-archive thread-safe `PageCache` caches decoded bases and pages so walking the archive never decompresses the same page twice.
- **Demand-loaded `VRMETA2\0` schema v51 (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: startup opens the embedded sidecar zero-copy from `.rodata`, reads the 32-byte `content_hash` in constant time, and decodes **only** `MetadataDirectory` (sub-2 ms budget, zero module shards materialized). Type checking decodes individual `ModuleMetadataShard` frames on demand — verifying each shard's BLAKE3 digest and bounding zstd output (32 MiB shard ceiling, 16 MiB directory ceiling) — eliminating redundant parsing of `core/` on every compiler invocation.

---

## 5. Platform & Runtime Subtree Boundaries {#platform-and-runtime-boundaries}

Platform-specific OS interfaces, architecture-specific `@llvm_only` intrinsics, and reduced-runtime stubs are isolated behind explicit `@cfg` module gates so portable upper rings never leak OS-specific dependencies:

| Subtree | `@cfg` Gate | Boundary Responsibility |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Process-owned async signal watches backed by `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | Direct `syscall` / `svc #0` kernel ABI, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | Supported `libSystem.B.dylib` ABI, `kqueue`, Darwin `errno`, Mach / `ulock` threading |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, Windows synchronization primitives |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Bare-metal stack allocator, static ring buffer, abort/halt panic handler |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` and `@cfg(runtime = "embedded")` | Zero-runtime synchronous stubs (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, port I/O, privileged registers (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, system registers, memory barriers, cache operations (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | POSIX `termios` raw terminal mode (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Windows Console API input/output modes and handle waits |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Shared work-stealing / local task queues for async executors |

Portable facades sit directly above these gated subtrees so callers select hardware or OS capabilities through one uniform API:

```verum
// Pattern used in core/intrinsics/lowlevel/mod.vr and core/term/raw/mod.vr:
// platform subtrees are @cfg-gated, while portable entry points dispatch cleanly.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

Note that `core.runtime.stack_alloc` (stack, arena, and fixed-pool allocators) is deliberately **not** `@cfg`-gated: its fixed-buffer allocators carry zero OS dependencies and remain equally usable in deterministic-latency scopes under the `full` runtime profile as well as on `no_heap` and `embedded` targets.

---

## See Also

- [Standard Library Overview](/docs/stdlib/overview) — user-facing module directory, semantic type cheat sheet, and naming conventions.
- [Stdlib Module Status Convention](/docs/stdlib/status-convention) — conformance labels (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) and audit evidence rules.
- [Intrinsic, Value-Copy & ABI Contracts](/docs/architecture/intrinsic-and-abi-contracts) — VBC intrinsic dispatch, returned references, value copying, FFI byte buffers, and target-triple lowering.
- [No-libc Architecture](/docs/architecture/no-libc-architecture) — strict generated AOT platform boundaries and artifact inspection.
- [VBC Bytecode](/docs/architecture/vbc-bytecode) — VBC opcode families and instruction encoding.
- [Module System](/docs/architecture/module-system) — `mount` resolution, visibility modifiers, and cog structure.
