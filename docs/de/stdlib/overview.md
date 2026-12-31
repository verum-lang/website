---
sidebar_position: 1
title: Überblick über die Standardbibliothek
description: "Eine kohärente Verum-Standardbibliothek — 53 Kernmodule in einer 9-Ringe-Abhängigkeitshierarchie, schneller Aufgabenindex, semantische Typen und Laufzeitverfügbarkeit."
locale: "de"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/de/docs/stdlib/overview"
---

# Überblick über die Standardbibliothek {#standard-library-overview}

Verum liefert **eine** Standardbibliothek aus — **`core`** — geschrieben in Verum und kompiliert in ein eingebettetes vorkompiliertes VBC-Archiv (`runtime.vbca`). Es gibt **keine Trennung zwischen `core` und `std`**: Grundvokabular (`Maybe`, `Result`, `List`, `Text`), direkte Betriebssystem-Schnittstellen, strukturierte Nebenläufigkeit, Netzwerk, Datenbanken, Kryptografie, reine Verum-Mathematik (als Ersatz für `libm` der libc) und Verifikationsprimitive leben gemeinsam unter `core/`.

Statt Bibliotheken entlang einer Allokator-Grenze aufzuspalten, organisiert Verum Fähigkeiten über `@cfg(runtime = "...")`-Profile (`full`, `single_thread`, `no_async`, `no_heap`, `embedded` und `no_runtime` (`"none"`)) und lädt Module verzögert aus `runtime.vbca` anhand der Erreichbarkeit aus Ihrem `mount`-Graphen.

## Schnellstart {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // Sprachvokabular (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // steht automatisch über core.prelude zur Verfügung; `print` ist ein Compiler-Built-in.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Ich möchte … — Schneller Aufgabenindex {#i-want-to-quick-task-index}

| Aufgabe | Hier starten |
| --- | --- |
| `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, Wiederholungen, Semver oder Globs nutzen | [`core.base`](/de/docs/stdlib/base) |
| Mit `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, LRU-Caches oder Graphen arbeiten | [`core.collections`](/de/docs/stdlib/collections) |
| UTF-8-`Text`, Formatierung, Regex oder exakte `Decimal`- / `BigInt`-Zahlen verarbeiten | [`core.text`](/de/docs/stdlib/text), [`core.text.numeric.decimal`](/de/docs/stdlib/decimal) |
| Dateien lesen/schreiben, Pfade bearbeiten, Stdio nutzen oder Kindprozesse starten | [`core.io`](/de/docs/stdlib/io) |
| `Duration`, monotones `Instant` oder Wanduhr-`SystemTime` messen | [`core.time`](/de/docs/stdlib/time) |
| Strukturierte Nebenläufigkeit schreiben (`Future`, Tasks, Nurseries, Kanäle, `select`, Timer, Generatoren) | [`core.async`](/de/docs/stdlib/async) |
| Threads synchronisieren (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/de/docs/stdlib/sync) |
| Executoren, Thread-Pools, Stack-/Arena-Allokatoren oder OTP-Supervision-Trees konfigurieren | [`core.runtime`](/de/docs/stdlib/runtime) |
| Laufzeitdienste injizieren (`context`, `provide`, `using [...]`, Scopes, Provider) | [`core.context`](/de/docs/stdlib/context) |
| Einen HTTP/1.1-, HTTP/2-, HTTP/3-, TLS-, WebSocket- oder REST-Server (Weft) bauen | [`core.net`](/de/docs/stdlib/net), [`core.net.weft`](/de/docs/stdlib/net/weft/overview), [`core.net.http2`](/de/docs/stdlib/http2), [`QUIC & HTTP/3`](/de/docs/stdlib/quic-http3) |
| JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf oder TOML/YAML/INI-Konfiguration parsen | [`core.encoding`](/de/docs/stdlib/encoding), [`core.configuration`](/de/docs/stdlib/configuration), [`core.protobuf`](/de/docs/stdlib/protobuf) |
| SQLite (reine Verum-Engine), PostgreSQL oder MySQL mit affinen Transaktionen abfragen | [`core.database`](/de/docs/stdlib/database), [`postgres`](/de/docs/stdlib/database-postgres), [`mysql`](/de/docs/stdlib/database-mysql) |
| Mit Redis, S3-kompatiblem Objektspeicher, Caches oder MeiliSearch verbinden | [`core.redis`](/de/docs/stdlib/redis), [`core.storage`](/de/docs/stdlib/storage), [`core.cache`](/de/docs/stdlib/cache), [`core.search`](/de/docs/stdlib/search) |
| Daten komprimieren (`gzip`, `zstd`, `brotli`, `lz4`) oder `tar`- / `zip`-Archive lesen/schreiben | [`core.compress`](/de/docs/stdlib/compress), [`core.archive`](/de/docs/stdlib/archive) |
| Hashes, MACs, sichere/deterministische Zufallszahlen oder Konstantzeit-Vergleiche berechnen | [`core.hash`](/de/docs/stdlib/hash), [`core.mac`](/de/docs/stdlib/mac), [`core.random`](/de/docs/stdlib/random), [`core.subtle`](/de/docs/stdlib/subtle) |
| Verschlüsseln, signieren (Ed25519/RSA), X.509/JWT/OIDC/TUF/Sigstore verifizieren oder Secrets abrufen | [`core.security`](/de/docs/stdlib/security), [`security overview`](/de/docs/stdlib/security/overview) |
| CLI-Werkzeuge, Shell-Pipelines (`sh#"..."`) oder interaktive Terminal-UIs bauen | [`core.cli`](/de/docs/stdlib/cli), [`core.shell`](/de/docs/stdlib/shell), [`core.term`](/de/docs/stdlib/term) |
| OpenTelemetry-Traces oder Prometheus-Metriken ausgeben, Unix-Signale behandeln oder Panic-Dumps inspizieren | [`core.tracing`](/de/docs/stdlib/tracing), [`core.metrics`](/de/docs/stdlib/metrics), [`core.signal`](/de/docs/stdlib/signal), [`core.diagnostics`](/de/docs/stdlib/diagnostics) |
| Lineare Algebra, Autodiff, Tensoren, portables SIMD oder exakte ISO-4217-Währungsarithmetik berechnen | [`core.math`](/de/docs/stdlib/math), [`core.simd`](/de/docs/stdlib/simd), [`core.money`](/de/docs/stdlib/money) |
| UUID/ULID/NanoID/Snowflake-IDs erzeugen, Verum-Skripte einbetten oder `.vbca`-Cogs inspizieren | [`core.id`](/de/docs/stdlib/id), [`core.script`](/de/docs/stdlib/script), [`core.cog`](/de/docs/stdlib/cog) |
| Compile-Time-Metaprogramme, formale Beweise, Verifikations-APIs oder ATS-V-Prüfungen schreiben | [`core.meta`](/de/docs/stdlib/meta), [`core.proof`](/de/docs/stdlib/proof), [`core.verify`](/de/docs/stdlib/verify), [`core.architecture`](/de/docs/stdlib/architecture) |

## Module der obersten Ebene {#top-level-modules}

`core/` veröffentlicht **53 Module auf oberster Ebene** (51 Modulverzeichnisse sowie `core/diagnostics.vr` und `core/signal.vr`), die im Folgenden in 12 Domänen gruppiert sind.

### 1. Basisvokabular & Speicher {#1-core-vocabulary-memory}

| Modul | Zweck |
| --- | --- |
| [`core.base`](/de/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, Operator- und Fähigkeitsprotokolle, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/de/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/de/docs/stdlib/text) | UTF-8-`Text`, `Char`, `TextBuilder`, Formatierung, reines Verum-`Regex`, Tagged Literals, Case-Folding, exakte Numerik ([`Decimal`](/de/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/de/docs/stdlib/mem) | CBGR-Allokator, 32-Byte-`AllocationHeader`, `ThinRef`/`FatRef`, Capabilities, Epochen, Hazard-Pointer, Arenen |
| [`core.intrinsics`](/de/docs/stdlib/intrinsics) | Compiler-Intrinsics: Arithmetik, Bitoperationen, Gleitkomma, Speicher, Atomics, SIMD, Laufzeit sowie `@llvm_only`-architekturspezifische Low-Level-Operationen |

### 2. System, E/A & Zeit {#2-system-i-o-time}

| Modul | Zweck |
| --- | --- |
| [`core.sys`](/de/docs/stdlib/sys) | V-LLSI-Kernel-Bootstrap: direkte OS-Syscalls (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, Interrupts, `embedded`/`no_runtime` |
| [`core.io`](/de/docs/stdlib/io) | `Read`/`Write`/`BufRead`-Protokolle, `File`, `Path`, Dateisystemoperationen, Stdio, Kindprozesse |
| [`core.time`](/de/docs/stdlib/time) | `Duration`, monotones `Instant`, Wanduhr-`SystemTime` |
| [`core.signal`](/de/docs/stdlib/signal) | Asynchrone Unix-Signal-Abonnements (`linux` / `macos`) (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Nebenläufigkeit, Laufzeit & Kontexte {#3-concurrency-runtime-contexts}

| Modul | Zweck |
| --- | --- |
| [`core.sync`](/de/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/de/docs/stdlib/async) | `Future`, `Task`, strukturierte Nurseries, Kanäle, `select`, `join`, asynchrone Intervalle/Timer, Generatoren, Abbruch |
| [`core.runtime`](/de/docs/stdlib/runtime) | Modulare Laufzeitprofile, Work-Stealing-Executor, OS-Threads und Thread-Pool, `ExecutionEnv`, Wiederherstellungsstrategien, OTP-Supervision-Trees, Stack-/Arena-Allokatoren |
| [`core.context`](/de/docs/stdlib/context) | Laufzeit-Dependency-Injection hinter `context`, `provide` und `using [...]`: Scopes, Provider, Kontextfehler, Standard-Dienstverträge |

### 4. Netzwerk & Service-Mesh {#4-networking-service-mesh}

| Modul | Zweck |
| --- | --- |
| [`core.net`](/de/docs/stdlib/net) | IP-/CIDR-Adressen, DNS, TCP/UDP/Unix-Sockets, TLS 1.3, HTTP/1.1, [HTTP/2](/de/docs/stdlib/http2), [QUIC & HTTP/3](/de/docs/stdlib/quic-http3), WebSocket, [Proxy](/de/docs/stdlib/proxy), [Weft](/de/docs/stdlib/net/weft/overview)-Server-Framework |
| [`core.mesh`](/de/docs/stdlib/mesh) | Proxylose Service-Mesh-Integration: Envoy-xDS-v3-(ADS)-Client und Kubernetes-Gateway-API-v1-Client/CRDs |

### 5. Datenformate, Kompression & Konfiguration {#5-data-formats-compression-configuration}

| Modul | Zweck |
| --- | --- |
| [`core.encoding`](/de/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, Varint |
| [`core.protobuf`](/de/docs/stdlib/protobuf) | Protocol-Buffers-Wire-Format-Codec und Streaming-Reader |
| [`core.compress`](/de/docs/stdlib/compress) | Einheitlicher `Codec` für gzip, deflate, zlib, brotli, zstd und lz4 |
| [`core.archive`](/de/docs/stdlib/archive) | Containerformate (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`), kombinierbar mit `core.compress` |
| [`core.configuration`](/de/docs/stdlib/configuration) | Universeller `ConfigValue`-Baum über TOML-, YAML-, JSON-, INI- und Umgebungsquellen mit formatübergreifender Konvertierung und `LossPolicy` |

### 6. Datenbanken, Caching & Speicher {#6-databases-caching-storage}

| Modul | Zweck |
| --- | --- |
| [`core.database`](/de/docs/stdlib/database) | Spindle-DB-Client-Framework: reine Verum-SQLite-Engine, [PostgreSQL](/de/docs/stdlib/database-postgres)- und [MySQL](/de/docs/stdlib/database-mysql)-Adapter mit affiner `Transaction`, Online-Backup, Hooks, BLOB-E/A, `LISTEN/NOTIFY` und `COPY` |
| [`core.redis`](/de/docs/stdlib/redis) | RESP3-Client, typisierte Befehle, Pub/Sub, Streams, Transaktionen und Lua-Scripting |
| [`core.cache`](/de/docs/stdlib/cache) | Abstraktes `CacheBackend`-Protokoll mit Memory-, Redis- und Multi-Tier-Adaptern |
| [`core.storage`](/de/docs/stdlib/storage) | Abstraktes `ObjectStore`-Protokoll mit threadsicherem `MemoryObjectStore` und S3-kompatiblem (SigV4-)Adapter |
| [`core.search`](/de/docs/stdlib/search) | Abstraktes `SearchIndex`-Protokoll mit facettierter Abfragealgebra, threadsicherem `MemorySearchIndex` und Meilisearch-Adapter |
| [`core.money`](/de/docs/stdlib/money) | ISO-4217-`Currency`-Deskriptoren, exakt auf Nebeneinheiten arbeitende `Money`-Arithmetik und faires Aufteilen |

### 7. Kryptografie, Sicherheit & Identität {#7-cryptography-security-identity}

| Modul | Zweck |
| --- | --- |
| [`core.hash`](/de/docs/stdlib/hash) | Digests gruppiert nach Garantie: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/de/docs/stdlib/mac) | Schlüsselbasierte Nachrichtenauthentifizierung: HMAC-SHA-1/256/384/512 und Poly1305 mit Konstantzeit-Verifikation |
| [`core.random`](/de/docs/stdlib/random) | `secure` (Plattform-CSPRNG) vs. `deterministic` (reproduzierbarer PRNG und Verteilungen) |
| [`core.subtle`](/de/docs/stdlib/subtle) | Konstantzeit-Vergleich und optimierungsresistente Nullung (Zeroization) |
| [`core.id`](/de/docs/stdlib/id) | Eindeutige Bezeichner: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/de/docs/stdlib/security) | Konsolidierte Sicherheits-Suite ([Überblick](/de/docs/stdlib/security/overview)): KDFs (HKDF, PBKDF2), symmetrische Chiffren (AES, ChaCha20), AEADs (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, Post-Quanten-Kryptografie (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/Transparenz-Logs, SPIFFE-Workload-Identität, Secrets-Manager (Vault, AWS, GCP), Informationsfluss-Labels, Speicherregionen und Laufzeit-Capabilities |

### 8. Observability & Diagnose {#8-observability-diagnostics}

| Modul | Zweck |
| --- | --- |
| [`core.tracing`](/de/docs/stdlib/tracing) | OpenTelemetry-kompatible `TraceId`/`SpanId`, `Span`, Sampler, Prozessoren, Exporter und W3C-Trace-Context-Propagation |
| [`core.metrics`](/de/docs/stdlib/metrics) | Lock-freie `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, kardinalitätsbegrenzte `Registry`, EWMA-Meter und Prometheus-Textformat |
| [`core.diagnostics`](/de/docs/stdlib/diagnostics) | Schreibgeschützter Dachbereich für Laufzeitintrospektion: `PanicReport`, `MemHeaderView`, `CallFrame`, CBGR-Capability-Audit-Ring (`CapEvent`) und asynchrone `TaskInfo` |

### 9. CLI, Shell & Terminal-UI {#9-cli-shell-terminal-ui}

| Modul | Zweck |
| --- | --- |
| [`core.cli`](/de/docs/stdlib/cli) | Deklaratives Argv-Parsing, mit Verfeinerungstypen typisierte Argumente, `AppBuilder`, adaptive Hilfe, Shell-Vervollständigungen/Manpages, `sysexits`-Codes |
| [`core.shell`](/de/docs/stdlib/shell) | `sh#"..."`-Tagged-Literals, sicheres Escaping, typisierte Streaming-Pipelines, Git- und Docker-Befehls-DSLs, abgesicherte Signalbehandlung |
| [`core.term`](/de/docs/stdlib/term) | 7-Schichten-TUI-Framework: Raw-E/A (`termios`/`wincon`), Events, Styling, Zell-Rendering, Layout-Engine, Widgets, Elm-Architektur-Apps |

### 10. Mathematik & Vektorberechnung {#10-math-vector-compute}

| Modul | Zweck |
| --- | --- |
| [`core.math`](/de/docs/stdlib/math) | Reine Verum-Mathematik (`libm`-Ersatz), elementare/spezielle Funktionen, lineare Algebra, Autodiff, gewöhnliche Differentialgleichungen, Optimierung, Tensoren, neuronale Netze, HoTT/kubische Typtheorie und formale Frameworks |
| [`core.simd`](/de/docs/stdlib/simd) | Portable SIMD-Typen und -Operationen: `Vec<T, N>`, `Mask<N>`, Gather/Scatter, Reduktionen, Shuffles |

### 11. Metaprogrammierung, Tooling & Verifikation {#11-metaprogramming-tooling-verification}

| Modul | Zweck |
| --- | --- |
| [`core.meta`](/de/docs/stdlib/meta) | Compile-Time-Programmierung: `TokenStream`, AST-Reflexion, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/de/docs/stdlib/cog) | Paket-Tooling: typisiertes `CogManifest`, `.vbca`-Archiv-Reader, Ed25519-Signaturumschläge, Abhängigkeitsauflösung |
| [`core.script`](/de/docs/stdlib/script) | Eingebettetes Scripting: Verum-Skripte in-process auf dem VBC-Interpreter kompilieren und ausführen |
| [`core.proof`](/de/docs/stdlib/proof) | Proof-Carrying Code, Kernel-Brücke, Reflexionsprotokoll und Taktik-Bausteine |
| [`core.verify`](/de/docs/stdlib/verify) | Erstklassige Verifikations-API: Verifikationsstufen, Beweisversuche, Zertifikate, Kohärenzprüfungen |
| [`core.architecture`](/de/docs/stdlib/architecture) | Architectural Type System (ATS-V): `@arch_module`-Vokabular (`Foundation`, `MsfsStratum`, `Lifecycle`), kanonische Typen, Anti-Pattern-Katalog, MTAC |

### 12. Formale Semantik & typtheoretische Grundlagen {#12-formal-semantics-type-theory-foundations}

| Modul | Zweck |
| --- | --- |
| [`core.types`](/de/docs/stdlib/types) | Polymorphe Kinds, quantitative Typtheorie (QTT) und zweistufige Typtheorie (2LTT) |
| [`core.logic`](/de/docs/stdlib/logic) | Modale (Kripke-), lineare und Trennungslogik-Kernel |
| [`core.concurrency`](/de/docs/stdlib/concurrency) | Typisierte Nebenläufigkeitsmodelle: π-Kalkül-Prozesse und Session-Typen |
| [`core.control`](/de/docs/stdlib/control) | Begrenzte Fortsetzungen (`shift` / `reset`) |
| [`core.eval`](/de/docs/stdlib/eval) | Call-by-Push-Value-(CBPV-)Termalgebra |
| [`core.action`](/de/docs/stdlib/action) | Aktische/Ontische Dualität: Artikulationen, Enactments, ε-Primitive, Berechnungsmonaden, Ludics-Designs, Eichkohärenz |
| [`core.theory_interop`](/de/docs/stdlib/theory-interop) | Theorienregister, Kan-Erweiterungs-Übersetzung, Descent-Kohärenz-Auditing und JSON-RPC-Austauschprotokoll |

:::info{title="Über core.prelude und core/target"}
- **`core.prelude`** ist inline in `core/mod.vr` definiert und wird automatisch in jedes Verum-Modul importiert (sofern dies nicht mit `@no_implicit_prelude` unterdrückt wird). Es folgt einem strikten **Spracheinschlussgesetz**: Es re-exportiert nur das, was Grammatik, Typprüfer und `@derive(...)` benötigen (`Maybe`, `Result`, `Ordering`, Kernprotokolle/-operatoren/-fehler, das `Iterator`-Modell und Bereichskonstruktoren, `panic`/`assert`-Hilfsfunktionen, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, primitive Methoden, Coercions, `Text`, `format_debug`/`format_debug_text` sowie `List`/`Map`/`Set` direkt aus ihren definierenden Ring-0-Modulen). `print` ist ein Compiler-Built-in statt eines Prelude-Re-Exports, und Bibliotheken wie `io`, `sync`, `time`, `math` und Standard-`context`-Dienste werden stets explizit über `mount` eingebunden.
- **`target`** ist in `core/rings.toml` für Plattform-Zieldeskriptoren Ring 1 zugewiesen, während das lokale Verzeichnis `core/target/` Build- und Audit-Artefakte enthält und kein veröffentlichtes Top-Level-Stdlib-Modul darstellt.
:::

## Schichtenarchitektur {#layered-architecture}

Die Abhängigkeitshierarchie der Standardbibliothek besteht aus **deklarativen Daten, die bei jedem Pull Request durchgesetzt werden**. `core/rings.toml` weist jedes Modul (und verfeinerte Submodul) einem von **9 Ringen** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) zu, und `scripts/ci/check_core_rings.py` prüft den tatsächlichen `mount`-Graphen dagegen:

```sh
python3 scripts/ci/check_core_rings.py
```

Ein Root-Mount (`mount core.*;`) zählt als Abhängigkeit von der gesamten Re-Export-Oberfläche in `core/mod.vr`. Niedrigere Ringe verwenden selektive Mounts auf die definierenden Module, sodass sie niemals Aufwärtskanten erzeugen.

| Ring | Schichtenname | Mitglieder (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(kohäsiv)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(kohäsiv)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (einschließlich `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**Das Ringgesetz:** Ein Modul in Ring *N* darf nur von Ringen strikt unterhalb von *N* abhängen. Zwei Ringe sind als *kohäsiv* markiert, weil gegenseitige Abhängigkeiten innerhalb dieser Ringe intrinsisch und nicht zufällig sind: In Ring 0 bilden `Maybe` ↔ `Result` und `base` ↔ `intrinsics` / `collections.list` ein untrennbares Sprachvokabular; in Ring 1 ruft futex-gestütztes `sync.atomic` `sys` auf, während die `sys`-Initialisierung Atomics verwendet, und `intrinsics.lowlevel` liest `sys`-CPU-Feature-Tabellen, während `sys` auf Intrinsics aufbaut.

**Die Platzierung folgt tatsächlichen Abhängigkeitskanten, nicht Themen:**

- **Sprachvokabular in Ring 0:** `collections.{list, map, set, slice}` und `text.{text, char, binary64}` liegen in Ring 0, weil `base` und das Prelude direkt von ihnen abhängen, während der Rest von `collections` (B-Bäume, Deques, LRU-Caches, Bloom-Filter) und `text` (Regex, Formatierer) in Ring 2 verbleiben.
- **Abhängigkeitsfreie Verträge in Ring 0.5:** `context.random` und `base.serde` deklarieren Protokolle und `context`-Signaturen ausschließlich über Ring-0-Typen, sodass Ring-2-Mathematik- und -Kodierungsmodule darauf verweisen können, ohne nach oben auf Ring-3-Dienste abzuhängen.
- **Plattformgrenze in Ring 1:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, portables `simd`, wertbasiertes `net.addr` und `base.env` bilden die OS- und Hardware-Grenze; höherstufiges Byte-Scanning (`simd.bytes`), `net.url` und `sys.interrupt` liegen in Ring 2, und `sys.signal` liegt in Ring 3.
- **Byte-Primitive in Ring 1.5:** Digests, MACs, Entropie, Konstantzeit-Operationen, Kurven, KDFs (`hkdf`, `pbkdf2`), Chiffren und AEADs sitzen unterhalb von Ring 2 und Ring 5, damit `collections`, `encoding`, `cog` und TLS/QUIC niemals nach oben vom vollständigen `security`-Stack abhängen.
- **Laufzeitdienste in Ring 3:** `runtime.thread`, `runtime.pool`, `signal` und `sys.signal` sitzen in Ring 3 neben `async` und `runtime`, während vernetzte Client-Hälften (`sigstore`, `tuf`, `oidc`, `secrets`, `x509`-Widerrufsclients, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) in Ring 5.5 oberhalb von `net` liegen.

Das vollständige Ringgesetz, deklarierte Ausnahmen und die CI-Durchsetzungsregeln finden Sie in der [Ring-Architektur der Standardbibliothek](/de/docs/architecture/stdlib-ring-architecture).

## Semantisch ehrliche Typen — der Spickzettel {#semantic-honest-types-the-cheat-sheet}

| Dies verwenden | Nicht dies (aus anderen Sprachen) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (atomar referenzgezählt; CBGR-überwacht) |
| `Cow<T>` | `Cow<T>` (Clone-on-Write-Ausleihe, besitzt bei Mutation) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Namenskonventionen {#naming-conventions}

- **Typen:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Protokolle:** `UpperCamelCase`, verb- oder fähigkeitsorientiert (`Clone`, `Display`, `Iterator`, `Read`).
- **Funktionen & Methoden:** `snake_case`.
- **Konstanten:** `UPPER_SNAKE_CASE`.
- **Module:** `lower_snake_case`.

## Laufzeit und Fremdabhängigkeiten {#zero-ffi}

Die Standardbibliothek ist in Verum geschrieben, und ihre VBC-Intrinsics werden auf Interpreter-Handler (Stufe 0) oder nativen Zielcode (Stufe 1) abgesenkt. Generierte AOT-Programme zielen direkt auf Betriebssystem-Schnittstellen ohne libc-Abhängigkeit außerhalb des dokumentierten macOS-`libSystem`-ABI: direkte Syscalls unter Linux und FreeBSD, `libSystem.B.dylib` unter macOS sowie `kernel32.dll` + `ntdll.dll` unter Windows. Einige emittierte Laufzeitpfade weisen noch dokumentierte Verstöße gegen diese Grenze auf. Die Host-CLI und der Interpreter dürfen Basis-Betriebssystembibliotheken linken und bleiben dabei auf einem sauberen unterstützten Betriebssystem ohne zusätzliche Drittanbieter-Installationen eigenständig lauffähig.

Den vollständigen Grenzvertrag finden Sie unter [AOT-Architektur ohne libc](/de/docs/architecture/no-libc-architecture) und [Anforderungen an Cross-Kompilierung](/de/docs/tooling/build-system#cross-compilation).

## Laufzeitverfügbarkeit und Plattformhinweise {#tier-specific-availability}

Alle **53 Module auf oberster Ebene** kompilieren sauber in das eingebettete Archiv `runtime.vbca`. Die Verfügbarkeit einzelner Submodule zur Laufzeit hängt von Ziel-OS-/Architektur-Gates, Laufzeitprofilen und der aktuellen Abdeckung durch Laufzeitbindungen ab.

### Laufzeitprofile (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

Die Standardbibliothek ist um sechs Laufzeitprofile herum aufgebaut:

| Profil | Async-Executor | Heap | Threads | Typisches Ziel |
| --- | --- | --- | --- | --- |
| `full` | Work-Stealing | System-Allokator | OS-Threads | Server, CLIs, Desktop-Anwendungen |
| `single_thread` | Kooperativ | System-Allokator | Einzelner Thread | WASM, Single-Core-Hosts |
| `no_async` | Keiner (blockierende E/A) | System-Allokator | OS-Threads | Synchrone Batch-Werkzeuge |
| `no_heap` | Kooperativ | Stack / feste Arenen | Einzelner Thread | Echtzeit, sicherheitskritisch |
| `embedded` | Keiner | Stack / feste Arenen | Einzelner Thread | Mikrocontroller, Bare Metal |
| `no_runtime` (`"none"`) | Stubs | Keiner | Einzelner Thread | Freestanding / ohne OS-Laufzeit |

:::note{title="Aktuelles Verhalten bei der Profilauswahl"}
Das Standard-Baking des Archivs `runtime.vbca` schließt `embedded`- und `none`-(`no_runtime`-)Module (`core/sys/embedded.vr` und `core/sys/no_runtime.vr`) aus, während die übrigen Profile gemeinsam kompiliert werden. Die Auswahl benutzerdefinierter `@cfg(runtime = "...")`-Profile über `verum.toml` oder CLI-Flags ist in `verum build` noch nicht verdrahtet; Einzelheiten finden Sie unter [Laufzeitprofile](/de/docs/architecture/runtime-tiers#axis-3-runtime-profiles).
:::

### Plattformgesteuerte (`@cfg`) Teilbäume {#platform-gated-cfg-subtrees}

| Teilbaum | Gate | Hinweise |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Nur Unix-Signalströme. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | OS-spezifische Syscall-/ABI-Bindungen. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Freestanding-Stack-Allokator und No-Runtime-Stubs. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Architekturspezifische Intrinsics; `@llvm_only`-Elemente erfordern Stufe 1 AOT. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Plattformspezifische Raw-Terminal-Backends. |

### Domänenimplementierungen in reinem Verum und verbleibende partielle Lowerings {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Zu den direkt in `runtime.vbca` kompilierten Domänenimplementierungen in reinem Verum gehören:

- **`core.security`**: BLS12-381-Pairings und Schwellenwertsignaturen, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, SPIFFE Workload API (gRPC/HTTP/2 über Unix-Domain-Sockets) und Secrets-Clients in reinem Verum.
- **`core.net`**: QUIC- (`core.net.quic`) und HTTP/3-Transportstacks (`core.net.h3`, `core.net.http3`), Framing, QPACK sowie TLS-1.3-Record- und Handshake-Schichten in reinem Verum.
- **`core.mesh`**: Envoy-xDS-v3-ADS-Client (`core.mesh.xds.client` über `core.net.http2` + `core.protobuf.wire`) sowie Kubernetes-REST- / Gateway-API-v1-Client (`core.mesh.k8s` über `core.net.http1_client` + `core.net.tls` + `core.encoding.json`) in reinem Verum.

Verbleibende partielle Laufzeit-Lowerings:

| Modul | Partieller Teilbaum | Aktueller Status |
| --- | --- | --- |
| [`core.math`](/de/docs/stdlib/math) | [`core.math.cubical`](/de/docs/reference/meta-functions#empty-face-glue) | Auf der leeren Seite speichert `@builtin_glue_empty` den globalen Basiswert und `@builtin_unglue` gibt ihn zurück. Die Konstruktion auf einer nichtleeren Seite wird nicht unterstützt. |
| [`core.net`](/de/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Optionale OS-Batch-UDP-Fast-Path-Intrinsics (`sendmmsg`/`recvmmsg`) bleiben partiell; reguläre Einzel-Datagramm-QUIC-I/O läuft in reinem Verum. |

Konsultieren Sie die [Statuskonvention](/de/docs/stdlib/status-convention) und das Statuspanel des jeweiligen Moduls, bevor Sie sich auf einen bestimmten Backend-Pfad verlassen.

## Standardbibliothek durchsuchen {#browsing-the-stdlib}

```bash
verum doc --open                   # HTML-Dokumentation für das aktuelle Projekt generieren und öffnen
verum doc --format json            # maschinenlesbare Ausgabe
```

:::warning{title="Unterstützte Flags für verum doc"}
`verum doc` dokumentiert das aktuelle Projekt (`verum.toml` + `src/`) aus Doc-Kommentaren, akzeptiert kein positionales Modul-Argument und unterstützt `--open`, `--format`, `--no-deps` sowie `--document-private-items`. Es gibt keinen Unterbefehl `verum api` und kein Flag `--search` bei `verum doc`. Der Quellcode der Standardbibliothek liegt in `core/`.
:::

## Status-Badge-System der Standardbibliothek {#stdlib-status-badge-system}

Das Statuspanel eines Moduls fasst seine Konformitätsabdeckung zusammen. Lesen Sie den Status stets gemeinsam mit den API- und Backend-Details sowie den bekannten Einschränkungen. Ein Interpreter-Ergebnis belegt keine native Parität, und ein erfolgreicher Konstruktor belegt keine Korrektheit von Bereinigung oder Lebenszyklus.

### Status-Schlüsselwörter {#status-keywords}

Die [Statuskonvention](/de/docs/stdlib/status-convention#status-keywords) definiert jedes Label. `unaudited` bedeutet, dass für die Oberfläche keine Konformitätsbewertung veröffentlicht wurde; das Konformitätsinventar bezeichnet dies als `undocumented`. `unverified` bedeutet, dass weder ein bestandenes noch ein fehlgeschlagenes Ergebnis behauptet wird.

### Abdeckungsdetails {#coverage-details}

Ein Panel kann die abgedeckten APIs beschreiben und spezifische Einschränkungen nach Bereich auflisten. Der Modulhauptteil und das verlinkte Konformitätsaudit liefern den Reproduktions- und Ausführungsumfang. Modultabellen unterscheiden zwischen Lebenszyklus-Deklarationen, Backend-Abdeckung und dem Vorhandensein einer Testsuite; dies sind getrennte Sachverhalte.

### Status aktualisieren {#updating-status}

Eine Änderung der Abdeckung erfordert Nachweise im Konformitätsaudit des Moduls, gefolgt vom Inventar und dieser Referenz. Ein Label allein begründet kein neues Verhalten. Siehe das [Aktualisierungsverfahren](/de/docs/stdlib/status-convention#update-procedure).
