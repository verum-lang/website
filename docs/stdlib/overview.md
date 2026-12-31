---
sidebar_position: 1
title: Standard Library Overview
description: One coherent Verum standard library — 53 core modules organized in a 9-ring dependency hierarchy, quick task index, semantic types, and runtime availability.
---

# Standard Library Overview

Verum ships **one** standard library — **`core`** — written in Verum and compiled into an embedded precompiled VBC archive (`runtime.vbca`). There is **no `core` vs `std` split**: foundational vocabulary (`Maybe`, `Result`, `List`, `Text`), direct OS system interfaces, structured concurrency, networking, databases, cryptography, pure-Verum mathematics (replacing libc's `libm`), and verification primitives all live under `core/`.

Rather than splitting libraries along an allocator boundary, Verum organizes capabilities across `@cfg(runtime = "...")` profiles (`full`, `single_thread`, `no_async`, `no_heap`, `embedded`, and `no_runtime` (`"none"`)) and loads modules lazily from `runtime.vbca` by reachability from your `mount` graph.

## Quick start {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // Language vocabulary (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // is available automatically through core.prelude; `print` is a compiler built-in.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## I want to… — Quick Task Index

| Task | Start here |
| --- | --- |
| Use `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, retries, semver, or globs | [`core.base`](/docs/stdlib/base) |
| Work with `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, LRU caches, or graphs | [`core.collections`](/docs/stdlib/collections) |
| Process UTF-8 `Text`, formatting, regex, or exact `Decimal` / `BigInt` numbers | [`core.text`](/docs/stdlib/text), [`core.text.numeric.decimal`](/docs/stdlib/decimal) |
| Read/write files, manipulate paths, use stdio, or spawn child processes | [`core.io`](/docs/stdlib/io) |
| Measure `Duration`, monotonic `Instant`, or wall-clock `SystemTime` | [`core.time`](/docs/stdlib/time) |
| Write structured concurrency (`Future`, tasks, nurseries, channels, `select`, timers, generators) | [`core.async`](/docs/stdlib/async) |
| Synchronize threads (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/docs/stdlib/sync) |
| Configure executors, thread pools, stack/arena allocators, or OTP supervision trees | [`core.runtime`](/docs/stdlib/runtime) |
| Inject runtime services (`context`, `provide`, `using [...]`, scopes, providers) | [`core.context`](/docs/stdlib/context) |
| Build an HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket, or REST server (Weft) | [`core.net`](/docs/stdlib/net), [`core.net.weft`](/docs/stdlib/net/weft/overview), [`core.net.http2`](/docs/stdlib/http2), [`QUIC & HTTP/3`](/docs/stdlib/quic-http3) |
| Parse JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf, or TOML/YAML/INI config | [`core.encoding`](/docs/stdlib/encoding), [`core.configuration`](/docs/stdlib/configuration), [`core.protobuf`](/docs/stdlib/protobuf) |
| Query SQLite (pure-Verum engine), PostgreSQL, or MySQL with affine transactions | [`core.database`](/docs/stdlib/database), [`postgres`](/docs/stdlib/database-postgres), [`mysql`](/docs/stdlib/database-mysql) |
| Connect to Redis, S3-compatible object storage, caches, or MeiliSearch | [`core.redis`](/docs/stdlib/redis), [`core.storage`](/docs/stdlib/storage), [`core.cache`](/docs/stdlib/cache), [`core.search`](/docs/stdlib/search) |
| Compress data (`gzip`, `zstd`, `brotli`, `lz4`) or read/write `tar` / `zip` archives | [`core.compress`](/docs/stdlib/compress), [`core.archive`](/docs/stdlib/archive) |
| Compute hashes, MACs, secure/deterministic random values, or constant-time comparisons | [`core.hash`](/docs/stdlib/hash), [`core.mac`](/docs/stdlib/mac), [`core.random`](/docs/stdlib/random), [`core.subtle`](/docs/stdlib/subtle) |
| Encrypt, sign (Ed25519/RSA), verify X.509/JWT/OIDC/TUF/Sigstore, or fetch secrets | [`core.security`](/docs/stdlib/security), [`security overview`](/docs/stdlib/security/overview) |
| Build CLI tools, shell pipelines (`sh#"..."`), or interactive terminal UIs | [`core.cli`](/docs/stdlib/cli), [`core.shell`](/docs/stdlib/shell), [`core.term`](/docs/stdlib/term) |
| Emit OpenTelemetry traces, Prometheus metrics, handle Unix signals, or inspect panic dumps | [`core.tracing`](/docs/stdlib/tracing), [`core.metrics`](/docs/stdlib/metrics), [`core.signal`](/docs/stdlib/signal), [`core.diagnostics`](/docs/stdlib/diagnostics) |
| Compute linear algebra, autodiff, tensors, portable SIMD, or exact ISO 4217 currency math | [`core.math`](/docs/stdlib/math), [`core.simd`](/docs/stdlib/simd), [`core.money`](/docs/stdlib/money) |
| Generate UUID/ULID/NanoID/Snowflake IDs, embed Verum scripts, or inspect `.vbca` cogs | [`core.id`](/docs/stdlib/id), [`core.script`](/docs/stdlib/script), [`core.cog`](/docs/stdlib/cog) |
| Write compile-time metaprograms, formal proofs, verification APIs, or ATS-V checks | [`core.meta`](/docs/stdlib/meta), [`core.proof`](/docs/stdlib/proof), [`core.verify`](/docs/stdlib/verify), [`core.architecture`](/docs/stdlib/architecture) |

## Top-level modules

`core/` publishes **53 top-level modules** (51 module directories plus `core/diagnostics.vr` and `core/signal.vr`), grouped below into 12 domains.

### 1. Core vocabulary & memory

| Module | Purpose |
| --- | --- |
| [`core.base`](/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, operator and capability protocols, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/docs/stdlib/text) | UTF-8 `Text`, `Char`, `TextBuilder`, formatting, pure-Verum `Regex`, tagged literals, case-folding, exact numerics ([`Decimal`](/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/docs/stdlib/mem) | CBGR allocator, 32-byte `AllocationHeader`, `ThinRef`/`FatRef`, capabilities, epochs, hazard pointers, arenas |
| [`core.intrinsics`](/docs/stdlib/intrinsics) | Compiler intrinsics: arithmetic, bitwise, float, memory, atomics, SIMD, runtime, and `@llvm_only` architecture-specific low-level ops |

### 2. System, I/O & time

| Module | Purpose |
| --- | --- |
| [`core.sys`](/docs/stdlib/sys) | V-LLSI kernel bootstrap: direct OS syscalls (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, interrupts, `embedded`/`no_runtime` |
| [`core.io`](/docs/stdlib/io) | `Read`/`Write`/`BufRead` protocols, `File`, `Path`, filesystem operations, stdio, child processes |
| [`core.time`](/docs/stdlib/time) | `Duration`, monotonic `Instant`, wall-clock `SystemTime` |
| [`core.signal`](/docs/stdlib/signal) | Asynchronous Unix (`linux` / `macos`) signal subscriptions (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Concurrency, runtime & contexts

| Module | Purpose |
| --- | --- |
| [`core.sync`](/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/docs/stdlib/async) | `Future`, `Task`, structured nurseries, channels, `select`, `join`, async intervals/timers, generators, cancellation |
| [`core.runtime`](/docs/stdlib/runtime) | Modular runtime profiles, work-stealing executor, OS threads and thread pool, `ExecutionEnv`, recovery strategies, OTP supervision trees, stack/arena allocators |
| [`core.context`](/docs/stdlib/context) | Runtime dependency injection backing `context`, `provide`, and `using [...]`: scopes, providers, context errors, standard service contracts |

### 4. Networking & service mesh

| Module | Purpose |
| --- | --- |
| [`core.net`](/docs/stdlib/net) | IP/CIDR addresses, DNS, TCP/UDP/Unix sockets, TLS 1.3, HTTP/1.1, [HTTP/2](/docs/stdlib/http2), [QUIC & HTTP/3](/docs/stdlib/quic-http3), WebSocket, [proxy](/docs/stdlib/proxy), [Weft](/docs/stdlib/net/weft/overview) server framework |
| [`core.mesh`](/docs/stdlib/mesh) | Proxyless service-mesh integration: Envoy xDS v3 (ADS) client and Kubernetes Gateway API v1 client/CRDs |

### 5. Data formats, compression & configuration

| Module | Purpose |
| --- | --- |
| [`core.encoding`](/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/docs/stdlib/protobuf) | Protocol Buffers wire-format codec and streaming reader |
| [`core.compress`](/docs/stdlib/compress) | Unified `Codec` over gzip, deflate, zlib, brotli, zstd, and lz4 |
| [`core.archive`](/docs/stdlib/archive) | Container formats (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`) composable over `core.compress` |
| [`core.configuration`](/docs/stdlib/configuration) | Universal `ConfigValue` tree across TOML, YAML, JSON, INI, and environment sources with cross-format conversion and `LossPolicy` |

### 6. Databases, caching & storage

| Module | Purpose |
| --- | --- |
| [`core.database`](/docs/stdlib/database) | Spindle DB client framework: pure-Verum SQLite engine, [PostgreSQL](/docs/stdlib/database-postgres), and [MySQL](/docs/stdlib/database-mysql) adapters with affine `Transaction`, online backup, hooks, BLOB I/O, `LISTEN/NOTIFY`, and `COPY` |
| [`core.redis`](/docs/stdlib/redis) | RESP3 client, typed commands, pub/sub, streams, transactions, and Lua scripting |
| [`core.cache`](/docs/stdlib/cache) | Abstract `CacheBackend` protocol with memory, Redis, and multi-tier adapters |
| [`core.storage`](/docs/stdlib/storage) | Abstract `ObjectStore` protocol with thread-safe `MemoryObjectStore` and S3-compatible (SigV4) adapters |
| [`core.search`](/docs/stdlib/search) | Abstract `SearchIndex` protocol with faceted query algebra, thread-safe `MemorySearchIndex`, and Meilisearch adapter |
| [`core.money`](/docs/stdlib/money) | ISO 4217 `Currency` descriptors, minor-unit-exact `Money` arithmetic, and fair splitting |

### 7. Cryptography, security & identity

| Module | Purpose |
| --- | --- |
| [`core.hash`](/docs/stdlib/hash) | Digests grouped by guarantee: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/docs/stdlib/mac) | Keyed message authentication: HMAC-SHA-1/256/384/512 and Poly1305 with constant-time verification |
| [`core.random`](/docs/stdlib/random) | `secure` (platform CSPRNG) vs `deterministic` (reproducible PRNG and distributions) |
| [`core.subtle`](/docs/stdlib/subtle) | Constant-time comparison and optimization-resistant zeroization |
| [`core.id`](/docs/stdlib/id) | Unique identifiers: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/docs/stdlib/security) | Consolidated security suite ([overview](/docs/stdlib/security/overview)): KDFs (HKDF, PBKDF2), symmetric ciphers (AES, ChaCha20), AEADs (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, post-quantum (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/transparency logs, SPIFFE workload identity, secrets managers (Vault, AWS, GCP), information-flow labels, memory regions, and runtime capabilities |

### 8. Observability & diagnostics

| Module | Purpose |
| --- | --- |
| [`core.tracing`](/docs/stdlib/tracing) | OpenTelemetry-compatible `TraceId`/`SpanId`, `Span`, samplers, processors, exporters, and W3C Trace Context propagation |
| [`core.metrics`](/docs/stdlib/metrics) | Lock-free `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, bounded-cardinality `Registry`, EWMA meters, and Prometheus text format |
| [`core.diagnostics`](/docs/stdlib/diagnostics) | Read-only runtime introspection umbrella: `PanicReport`, `MemHeaderView`, `CallFrame`, CBGR capability audit ring (`CapEvent`), and async `TaskInfo` |

### 9. CLI, shell & terminal UI

| Module | Purpose |
| --- | --- |
| [`core.cli`](/docs/stdlib/cli) | Declarative argv parsing, refinement-typed arguments, `AppBuilder`, adaptive help, shell completions/manpages, `sysexits` codes |
| [`core.shell`](/docs/stdlib/shell) | `sh#"..."` tagged literals, safe escaping, typed streaming pipelines, Git and Docker command DSLs, guarded signal handling |
| [`core.term`](/docs/stdlib/term) | 7-layer TUI framework: raw I/O (`termios`/`wincon`), events, styling, cell rendering, layout engine, widgets, Elm-architecture apps |

### 10. Math & vector compute

| Module | Purpose |
| --- | --- |
| [`core.math`](/docs/stdlib/math) | Pure-Verum math (`libm` replacement), elementary/special functions, linear algebra, autodiff, ODEs, optimization, tensors, neural networks, HoTT/cubical type theory, and formal frameworks |
| [`core.simd`](/docs/stdlib/simd) | Portable SIMD types and operations: `Vec<T, N>`, `Mask<N>`, gather/scatter, reductions, shuffles |

### 11. Metaprogramming, tooling & verification

| Module | Purpose |
| --- | --- |
| [`core.meta`](/docs/stdlib/meta) | Compile-time programming: `TokenStream`, AST reflection, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/docs/stdlib/cog) | Package tooling: typed `CogManifest`, `.vbca` archive reader, Ed25519 signature envelopes, dependency resolver |
| [`core.script`](/docs/stdlib/script) | Embedded scripting: compile and execute Verum scripts in-process on the VBC interpreter |
| [`core.proof`](/docs/stdlib/proof) | Proof-carrying code, kernel bridge, reflection protocol, and tactic building blocks |
| [`core.verify`](/docs/stdlib/verify) | First-class verification API: verification levels, proof attempts, certificates, coherence checks |
| [`core.architecture`](/docs/stdlib/architecture) | Architectural Type System (ATS-V): `@arch_module` vocabulary (`Foundation`, `MsfsStratum`, `Lifecycle`), canonical types, anti-pattern catalog, MTAC |

### 12. Formal semantics & type-theory foundations

| Module | Purpose |
| --- | --- |
| [`core.types`](/docs/stdlib/types) | Polymorphic kinds, quantitative type theory (QTT), and two-level type theory (2LTT) |
| [`core.logic`](/docs/stdlib/logic) | Modal (Kripke), linear, and separation logic kernels |
| [`core.concurrency`](/docs/stdlib/concurrency) | Typed concurrency models: π-calculus processes and session types |
| [`core.control`](/docs/stdlib/control) | Delimited continuations (`shift` / `reset`) |
| [`core.eval`](/docs/stdlib/eval) | Call-by-push-value (CBPV) term algebra |
| [`core.action`](/docs/stdlib/action) | Actic/Ontic duality: articulations, enactments, ε-primitives, computational monads, ludics designs, gauge coherence |
| [`core.theory_interop`](/docs/stdlib/theory-interop) | Theory registry, Kan-extension translation, descent coherence auditing, and JSON-RPC interchange protocol |

:::info{title="About core.prelude and core/target"}
- **`core.prelude`** is defined inline inside `core/mod.vr` and imported automatically into every Verum module (unless suppressed with `@no_implicit_prelude`). It follows a strict **language inclusion law**: it re-exports only what the grammar, type checker, and `@derive(...)` require (`Maybe`, `Result`, `Ordering`, core protocols/operators/errors, the `Iterator` model and range constructors, `panic`/`assert` helpers, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, primitive methods, coercions, `Text`, `format_debug`/`format_debug_text`, and `List`/`Map`/`Set` directly from their Ring 0 defining modules). `print` is a compiler built-in rather than a prelude re-export, and libraries such as `io`, `sync`, `time`, `math`, and standard `context` services are always mounted explicitly.
- **`target`** is assigned to Ring 1 in `core/rings.toml` for platform target descriptors, while the on-disk `core/target/` directory holds local build and audit artifacts rather than a published top-level stdlib module.
:::

## Layered architecture

The standard library's dependency hierarchy is **declarative data, enforced on every pull request**. `core/rings.toml` assigns every module (and refined submodule) to one of **9 rings** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`), and `scripts/ci/check_core_rings.py` checks the actual `mount` graph against it:

```sh
python3 scripts/ci/check_core_rings.py
```

A root mount (`mount core.*;`) counts as depending on the full re-export surface in `core/mod.vr`. Lower rings use selective mounts to defining modules so they never create upward edges.

| Ring | Layer name | Members (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(cohesive)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(cohesive)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (including `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**The ring law:** a module in ring *N* may depend only on rings strictly below *N*. Two rings are marked *cohesive* because mutual dependencies inside them are intrinsic rather than accidental: in Ring 0, `Maybe` ↔ `Result` and `base` ↔ `intrinsics` / `collections.list` form one inseparable language vocabulary; in Ring 1, futex-backed `sync.atomic` calls `sys` while `sys` initialization uses atomics, and `intrinsics.lowlevel` reads `sys` CPU feature tables while `sys` builds on intrinsics.

**Placement follows actual dependency edges, not topic:**

- **Language vocabulary in Ring 0:** `collections.{list, map, set, slice}` and `text.{text, char, binary64}` sit in Ring 0 because `base` and the prelude depend directly on them, while the rest of `collections` (B-trees, deques, LRU caches, Bloom filters) and `text` (regex, formatters) stay in Ring 2.
- **Dependency-free contracts in Ring 0.5:** `context.random` and `base.serde` declare protocols and `context` signatures over Ring 0 types alone, allowing Ring 2 math and encoding modules to reference them without depending upward on Ring 3 services.
- **Platform boundary in Ring 1:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, portable `simd`, value-level `net.addr`, and `base.env` form the OS and hardware boundary; higher-level byte-scanning `simd.bytes`, `net.url`, and `sys.interrupt` sit in Ring 2, and `sys.signal` sits in Ring 3.
- **Byte primitives in Ring 1.5:** digests, MACs, entropy, constant-time operations, curves, KDFs (`hkdf`, `pbkdf2`), ciphers, and AEADs sit below Ring 2 and Ring 5 so `collections`, `encoding`, `cog`, and TLS/QUIC never depend upward on the full `security` stack.
- **Runtime services in Ring 3:** `runtime.thread`, `runtime.pool`, `signal`, and `sys.signal` sit in Ring 3 alongside `async` and `runtime`, while networked client halves (`sigstore`, `tuf`, `oidc`, `secrets`, `x509` revocation clients, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) sit in Ring 5.5 above `net`.

For the complete ring law, declared exceptions, and CI enforcement rules, see the [standard library ring architecture](/docs/architecture/stdlib-ring-architecture).

## Semantic-honest types — the cheat sheet

| Use this | Not this (in other languages) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (atomically refcounted; CBGR-tracked) |
| `Cow<T>` | `Cow<T>` (clone-on-write borrow, owned-on-mutation) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Naming conventions

- **Types:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Protocols:** `UpperCamelCase`, verb- or capability-shaped (`Clone`, `Display`, `Iterator`, `Read`).
- **Functions & methods:** `snake_case`.
- **Constants:** `UPPER_SNAKE_CASE`.
- **Modules:** `lower_snake_case`.

## Runtime and foreign dependencies {#zero-ffi}

The standard library is written in Verum, and its VBC intrinsics lower to interpreter handlers (Tier 0) or native target code (Tier 1). Generated AOT programs target direct OS interfaces with no libc dependency outside the documented macOS `libSystem` ABI: direct syscalls on Linux and FreeBSD, `libSystem.B.dylib` on macOS, and `kernel32.dll` + `ntdll.dll` on Windows. Some emitted runtime paths still have recorded violations of that boundary. The host CLI and interpreter may link baseline OS libraries while remaining self-contained on a clean supported OS without extra third-party installations.

See the [AOT no-libc architecture](/docs/architecture/no-libc-architecture) and [cross-compilation requirements](/docs/tooling/build-system#cross-compilation) for the full boundary contract.

## Runtime availability and platform caveats {#tier-specific-availability}

All **53 top-level modules** compile cleanly into the embedded `runtime.vbca` archive. Availability of individual submodules at runtime depends on target OS/architecture gates, runtime profiles, and current runtime-binding coverage.

### Runtime profiles (`@cfg(runtime = "...")`)

The standard library is organized around six runtime profiles:

| Profile | Async executor | Heap | Threads | Typical target |
| --- | --- | --- | --- | --- |
| `full` | Work-stealing | System allocator | OS threads | Servers, CLIs, desktop apps |
| `single_thread` | Cooperative | System allocator | Single thread | WASM, single-core hosts |
| `no_async` | None (blocking I/O) | System allocator | OS threads | Synchronous batch tools |
| `no_heap` | Cooperative | Stack / fixed arenas | Single thread | Real-time, safety-critical |
| `embedded` | None | Stack / fixed arenas | Single thread | Microcontrollers, bare metal |
| `no_runtime` (`"none"`) | Stubs | None | Single thread | Freestanding / no OS runtime |

:::note{title="Current profile selection behavior"}
The default `runtime.vbca` archive bake excludes `embedded` and `none` (`no_runtime`) modules (`core/sys/embedded.vr` and `core/sys/no_runtime.vr`) while compiling the remaining profiles together. Selecting custom `@cfg(runtime = "...")` profiles from `verum.toml` or CLI flags is not yet wired into `verum build`; see [runtime profiles](/docs/architecture/runtime-tiers#axis-3-runtime-profiles) for details.
:::

### Platform-gated (`@cfg`) subtrees

| Subtree | Gate | Notes |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Unix signal streams only. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | OS-specific syscall / ABI bindings. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Freestanding stack allocator and no-runtime stubs. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Architecture-specific intrinsics; `@llvm_only` items require Tier 1 AOT. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Platform raw terminal backends. |

### Pure-Verum domain implementations and remaining partial lowerings

Pure-Verum domain implementations compiled directly into `runtime.vbca` include:

- **`core.security`**: Pure-Verum BLS12-381 pairings & threshold signatures, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, SPIFFE Workload API (gRPC/HTTP/2 over Unix domain sockets), and secrets clients.
- **`core.net`**: Pure-Verum QUIC (`core.net.quic`) and HTTP/3 (`core.net.h3`, `core.net.http3`) transport stacks, framing, QPACK, and TLS 1.3 record/handshake layers.
- **`core.mesh`**: Pure-Verum Envoy xDS v3 ADS client (`core.mesh.xds.client` over `core.net.http2` + `core.protobuf.wire`) and Kubernetes REST / Gateway API v1 client (`core.mesh.k8s` over `core.net.http1_client` + `core.net.tls` + `core.encoding.json`).

Remaining partial runtime lowerings:

| Module | Partial subtree | Current status |
| --- | --- | --- |
| [`core.math`](/docs/stdlib/math) | [`core.math.cubical`](/docs/reference/meta-functions#empty-face-glue) | On the empty face `@builtin_glue_empty` stores the global base and `@builtin_unglue` returns it. Construction on a nonempty face is unsupported. |
| [`core.net`](/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Optional OS batch-UDP (`sendmmsg`/`recvmmsg`) fast-path intrinsics remain partial; standard single-datagram QUIC I/O runs in pure Verum. |

Consult the [status convention](/docs/stdlib/status-convention) and each module's status panel before depending on a specific backend path.

## Browsing the stdlib

```bash
verum doc --open                   # generate and open HTML docs for the current project
verum doc --format json            # machine-readable output
```

:::warning{title="Supported verum doc flags"}
`verum doc` documents the current project (`verum.toml` + `src/`) from doc comments, accepts no positional module argument, and supports `--open`, `--format`, `--no-deps`, and `--document-private-items`. There is no `verum api` subcommand and no `--search` flag on `verum doc`. Standard library source lives in `core/`.
:::

## Stdlib status badge system

A module's status panel summarizes its conformance coverage. Read the status together with the API and backend details and the known limitations. An interpreter result does not establish native parity, and a successful constructor does not establish cleanup or lifecycle correctness.

### Status keywords

The [status convention](/docs/stdlib/status-convention#status-keywords) defines each label. `unaudited` means no conformance assessment is published for the surface; the conformance inventory calls this `undocumented`. `unverified` means no passing or failing result is asserted.

### Coverage details

A panel may describe the covered APIs and list specific limitations by area. The module body and linked conformance audit provide the reproduction and execution scope. Module tables distinguish lifecycle declarations, backend coverage, and the presence of a test suite; those are separate facts.

### Updating status

A coverage change needs evidence in the module's conformance audit, followed by the inventory and this reference. A label alone does not establish new behaviour. See the [update procedure](/docs/stdlib/status-convention#update-procedure).
