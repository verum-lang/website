---
sidebar_position: 1
title: Panoramica della libreria standard
description: "Una libreria standard Verum coerente: 53 moduli core organizzati in una gerarchia di dipendenze a 9 anelli, indice rapido delle attività, tipi semantici e disponibilità a runtime."
locale: "it"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/it/docs/stdlib/overview"
---

# Panoramica della libreria standard {#standard-library-overview}

Verum distribuisce **un'unica** libreria standard — **`core`** — scritta in Verum e compilata in un archivio VBC (bytecode Verum) precompilato incorporato (`runtime.vbca`). Non esiste **alcuna separazione `core` vs `std`**: il vocabolario di base (`Maybe`, `Result`, `List`, `Text`), le interfacce dirette di sistema operativo, la concorrenza strutturata, il networking, i database, la crittografia, la matematica in puro Verum (che sostituisce `libm` di libc) e le primitive di verifica risiedono tutti sotto `core/`.

Invece di suddividere le librerie lungo il confine dell'allocatore, Verum organizza le capacità attraverso profili `@cfg(runtime = "...")` (`full`, `single_thread`, `no_async`, `no_heap`, `embedded` e `no_runtime` (`"none"`)) e carica i moduli in modo lazy da `runtime.vbca` in base alla raggiungibilità dal grafo dei `mount`.

## Avvio rapido {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // Il vocabolario del linguaggio (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // è disponibile automaticamente tramite core.prelude; `print` è un built-in del compilatore.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Vorrei… — Indice rapido delle attività {#i-want-to-quick-task-index}

| Attività | Inizia da qui |
| --- | --- |
| Usare `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, tentativi ripetuti (retry), semver o glob | [`core.base`](/it/docs/stdlib/base) |
| Lavorare con `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, cache LRU o grafi | [`core.collections`](/it/docs/stdlib/collections) |
| Elaborare `Text` UTF-8, formattazione, espressioni regolari o numeri esatti `Decimal` / `BigInt` | [`core.text`](/it/docs/stdlib/text), [`core.text.numeric.decimal`](/it/docs/stdlib/decimal) |
| Leggere/scrivere file, manipolare percorsi, usare stdio o avviare processi figli | [`core.io`](/it/docs/stdlib/io) |
| Misurare `Duration`, `Instant` monotonico o `SystemTime` di orologio di sistema | [`core.time`](/it/docs/stdlib/time) |
| Scrivere concorrenza strutturata (`Future`, task, nursery, canali, `select`, timer, generatori) | [`core.async`](/it/docs/stdlib/async) |
| Sincronizzare thread (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/it/docs/stdlib/sync) |
| Configurare esecutori, pool di thread, allocatori stack/arena o alberi di supervisione OTP | [`core.runtime`](/it/docs/stdlib/runtime) |
| Iniettare servizi a runtime (`context`, `provide`, `using [...]`, scope, provider) | [`core.context`](/it/docs/stdlib/context) |
| Costruire un server HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket o REST (Weft) | [`core.net`](/it/docs/stdlib/net), [`core.net.weft`](/it/docs/stdlib/net/weft/overview), [`core.net.http2`](/it/docs/stdlib/http2), [`QUIC & HTTP/3`](/it/docs/stdlib/quic-http3) |
| Effettuare il parsing di JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf o configurazioni TOML/YAML/INI | [`core.encoding`](/it/docs/stdlib/encoding), [`core.configuration`](/it/docs/stdlib/configuration), [`core.protobuf`](/it/docs/stdlib/protobuf) |
| Interrogare SQLite (motore in puro Verum), PostgreSQL o MySQL con transazioni affini | [`core.database`](/it/docs/stdlib/database), [`postgres`](/it/docs/stdlib/database-postgres), [`mysql`](/it/docs/stdlib/database-mysql) |
| Connettersi a Redis, object storage compatibile con S3, cache o MeiliSearch | [`core.redis`](/it/docs/stdlib/redis), [`core.storage`](/it/docs/stdlib/storage), [`core.cache`](/it/docs/stdlib/cache), [`core.search`](/it/docs/stdlib/search) |
| Comprimere dati (`gzip`, `zstd`, `brotli`, `lz4`) o leggere/scrivere archivi `tar` / `zip` | [`core.compress`](/it/docs/stdlib/compress), [`core.archive`](/it/docs/stdlib/archive) |
| Calcolare hash, MAC, valori casuali sicuri/deterministici o confronti a tempo costante | [`core.hash`](/it/docs/stdlib/hash), [`core.mac`](/it/docs/stdlib/mac), [`core.random`](/it/docs/stdlib/random), [`core.subtle`](/it/docs/stdlib/subtle) |
| Cifrare, firmare (Ed25519/RSA), verificare X.509/JWT/OIDC/TUF/Sigstore o recuperare segreti | [`core.security`](/it/docs/stdlib/security), [`panoramica sicurezza`](/it/docs/stdlib/security/overview) |
| Costruire strumenti CLI, pipeline shell (`sh#"..."`) o interfacce terminale interattive | [`core.cli`](/it/docs/stdlib/cli), [`core.shell`](/it/docs/stdlib/shell), [`core.term`](/it/docs/stdlib/term) |
| Emettere tracce OpenTelemetry, metriche Prometheus, gestire segnali Unix o ispezionare dump di panic | [`core.tracing`](/it/docs/stdlib/tracing), [`core.metrics`](/it/docs/stdlib/metrics), [`core.signal`](/it/docs/stdlib/signal), [`core.diagnostics`](/it/docs/stdlib/diagnostics) |
| Calcolare algebra lineare, autodiff, tensori, SIMD portabile o aritmetica valutaria esatta ISO 4217 | [`core.math`](/it/docs/stdlib/math), [`core.simd`](/it/docs/stdlib/simd), [`core.money`](/it/docs/stdlib/money) |
| Generare ID UUID/ULID/NanoID/Snowflake, incorporare script Verum o ispezionare cog `.vbca` | [`core.id`](/it/docs/stdlib/id), [`core.script`](/it/docs/stdlib/script), [`core.cog`](/it/docs/stdlib/cog) |
| Scrivere metaprogrammi a compile-time, prove formali, API di verifica o controlli ATS-V | [`core.meta`](/it/docs/stdlib/meta), [`core.proof`](/it/docs/stdlib/proof), [`core.verify`](/it/docs/stdlib/verify), [`core.architecture`](/it/docs/stdlib/architecture) |

## Moduli di primo livello {#top-level-modules}

`core/` pubblica **53 moduli di primo livello** (51 directory di moduli più `core/diagnostics.vr` e `core/signal.vr`), raggruppati di seguito in 12 domini.

### 1. Vocabolario di base e memoria {#1-core-vocabulary-memory}

| Modulo | Scopo |
| --- | --- |
| [`core.base`](/it/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, protocolli per operatori e capability, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/it/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/it/docs/stdlib/text) | `Text` UTF-8, `Char`, `TextBuilder`, formattazione, `Regex` in puro Verum, letterali con tag, case-folding, numeri esatti ([`Decimal`](/it/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/it/docs/stdlib/mem) | Allocatore CBGR (riferimenti generazionali basati su capability), `AllocationHeader` da 32 byte, `ThinRef`/`FatRef`, capability, epoche, hazard pointer, arene |
| [`core.intrinsics`](/it/docs/stdlib/intrinsics) | Intrinsic del compilatore: operazioni aritmetiche, bitwise, floating-point, memoria, atomiche, SIMD, runtime e operazioni a basso livello specifiche dell'architettura `@llvm_only` |

### 2. Sistema, I/O e tempo {#2-system-i-o-time}

| Modulo | Scopo |
| --- | --- |
| [`core.sys`](/it/docs/stdlib/sys) | Bootstrap del kernel V-LLSI: syscall dirette del SO (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, interrupt, `embedded`/`no_runtime` |
| [`core.io`](/it/docs/stdlib/io) | Protocolli `Read`/`Write`/`BufRead`, `File`, `Path`, operazioni sul filesystem, stdio, processi figli |
| [`core.time`](/it/docs/stdlib/time) | `Duration`, `Instant` monotonico, `SystemTime` di orologio di sistema |
| [`core.signal`](/it/docs/stdlib/signal) | Sottoscrizioni asincrone ai segnali Unix (`linux` / `macos`) (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Concorrenza, runtime e contesti {#3-concurrency-runtime-contexts}

| Modulo | Scopo |
| --- | --- |
| [`core.sync`](/it/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/it/docs/stdlib/async) | `Future`, `Task`, nursery strutturate, canali, `select`, `join`, intervalli/timer asincroni, generatori, cancellazione |
| [`core.runtime`](/it/docs/stdlib/runtime) | Profili runtime modulari, esecutore work-stealing, thread del SO e pool di thread, `ExecutionEnv`, strategie di recupero, alberi di supervisione OTP, allocatori stack/arena |
| [`core.context`](/it/docs/stdlib/context) | Dependency injection a runtime a supporto di `context`, `provide` e `using [...]`: scope, provider, errori di contesto, contratti standard di servizio |

### 4. Rete e service mesh {#4-networking-service-mesh}

| Modulo | Scopo |
| --- | --- |
| [`core.net`](/it/docs/stdlib/net) | Indirizzi IP/CIDR, DNS, socket TCP/UDP/Unix, TLS 1.3, HTTP/1.1, [HTTP/2](/it/docs/stdlib/http2), [QUIC & HTTP/3](/it/docs/stdlib/quic-http3), WebSocket, [proxy](/it/docs/stdlib/proxy), framework server [Weft](/it/docs/stdlib/net/weft/overview) |
| [`core.mesh`](/it/docs/stdlib/mesh) | Integrazione service-mesh proxyless: client Envoy xDS v3 (ADS) e client/CRD Kubernetes Gateway API v1 |

### 5. Formati dati, compressione e configurazione {#5-data-formats-compression-configuration}

| Modulo | Scopo |
| --- | --- |
| [`core.encoding`](/it/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/it/docs/stdlib/protobuf) | Codec per il formato wire Protocol Buffers e lettore streaming |
| [`core.compress`](/it/docs/stdlib/compress) | `Codec` unificato su gzip, deflate, zlib, brotli, zstd e lz4 |
| [`core.archive`](/it/docs/stdlib/archive) | Formati contenitore (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`) componibili su `core.compress` |
| [`core.configuration`](/it/docs/stdlib/configuration) | Albero universale `ConfigValue` tra sorgenti TOML, YAML, JSON, INI e variabili d'ambiente con conversione cross-formato e `LossPolicy` |

### 6. Database, caching e storage {#6-databases-caching-storage}

| Modulo | Scopo |
| --- | --- |
| [`core.database`](/it/docs/stdlib/database) | Framework client Spindle DB: motore SQLite in puro Verum, adattatori [PostgreSQL](/it/docs/stdlib/database-postgres) e [MySQL](/it/docs/stdlib/database-mysql) con `Transaction` affine, backup online, hook, BLOB I/O, `LISTEN/NOTIFY` e `COPY` |
| [`core.redis`](/it/docs/stdlib/redis) | Client RESP3, comandi tipizzati, pub/sub, stream, transazioni e scripting Lua |
| [`core.cache`](/it/docs/stdlib/cache) | Protocollo astratto `CacheBackend` con adattatori in memoria, Redis e multi-livello |
| [`core.storage`](/it/docs/stdlib/storage) | Protocollo astratto `ObjectStore` con adattatori `MemoryObjectStore` thread-safe e compatibili S3 (SigV4) |
| [`core.search`](/it/docs/stdlib/search) | Protocollo astratto `SearchIndex` con algebra di query a faccette, `MemorySearchIndex` thread-safe e adattatore Meilisearch |
| [`core.money`](/it/docs/stdlib/money) | Descrittori `Currency` ISO 4217, aritmetica `Money` esatta alle unità minime e suddivisione equa |

### 7. Crittografia, sicurezza e identità {#7-cryptography-security-identity}

| Modulo | Scopo |
| --- | --- |
| [`core.hash`](/it/docs/stdlib/hash) | Digest raggruppati per garanzia: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/it/docs/stdlib/mac) | Autenticazione dei messaggi con chiave: HMAC-SHA-1/256/384/512 e Poly1305 con verifica a tempo costante |
| [`core.random`](/it/docs/stdlib/random) | `secure` (CSPRNG della piattaforma) vs `deterministic` (PRNG riproducibile e distribuzioni) |
| [`core.subtle`](/it/docs/stdlib/subtle) | Confronto a tempo costante e azzeramento resistente alle ottimizzazioni |
| [`core.id`](/it/docs/stdlib/id) | Identificatori univoci: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/it/docs/stdlib/security) | Suite di sicurezza consolidata ([panoramica](/it/docs/stdlib/security/overview)): KDF (HKDF, PBKDF2), cifrari simmetrici (AES, ChaCha20), AEAD (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, post-quantum (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/log di trasparenza, identità dei workload SPIFFE, gestori di segreti (Vault, AWS, GCP), etichette di flusso informativo, regioni di memoria e capability a runtime |

### 8. Osservabilità e diagnostica {#8-observability-diagnostics}

| Modulo | Scopo |
| --- | --- |
| [`core.tracing`](/it/docs/stdlib/tracing) | `TraceId`/`SpanId` compatibili con OpenTelemetry, `Span`, campionatori, processori, esportatori e propagazione W3C Trace Context |
| [`core.metrics`](/it/docs/stdlib/metrics) | `Counter`, `UpDownCounter`, `Gauge`, `Histogram` lock-free, `Registry` a cardinalità limitata, misuratori EWMA e formato testo Prometheus |
| [`core.diagnostics`](/it/docs/stdlib/diagnostics) | Modulo ombrello di introspezione a runtime in sola lettura: `PanicReport`, `MemHeaderView`, `CallFrame`, anello di audit delle capability CBGR (`CapEvent`) e `TaskInfo` asincrono |

### 9. CLI, shell e interfaccia terminale {#9-cli-shell-terminal-ui}

| Modulo | Scopo |
| --- | --- |
| [`core.cli`](/it/docs/stdlib/cli) | Parsing dichiarativo di `argv`, argomenti con tipi di raffinamento, `AppBuilder`, help adattivo, completamenti shell/manpage, codici `sysexits` |
| [`core.shell`](/it/docs/stdlib/shell) | Letterali con tag `sh#"..."`, escaping sicuro, pipeline streaming tipizzate, DSL per comandi Git e Docker, gestione protetta dei segnali |
| [`core.term`](/it/docs/stdlib/term) | Framework TUI a 7 livelli: I/O raw (`termios`/`wincon`), eventi, stile, rendering a celle, motore di layout, widget, applicazioni ad architettura Elm |

### 10. Matematica e calcolo vettoriale {#10-math-vector-compute}

| Modulo | Scopo |
| --- | --- |
| [`core.math`](/it/docs/stdlib/math) | Matematica in puro Verum (sostituto di `libm`), funzioni elementari/speciali, algebra lineare, autodiff, ODE, ottimizzazione, tensori, reti neurali, teoria dei tipi HoTT/cubica e framework formali |
| [`core.simd`](/it/docs/stdlib/simd) | Tipi e operazioni SIMD portabili: `Vec<T, N>`, `Mask<N>`, gather/scatter, riduzioni, shuffle |

### 11. Metaprogrammazione, strumenti e verifica {#11-metaprogramming-tooling-verification}

| Modulo | Scopo |
| --- | --- |
| [`core.meta`](/it/docs/stdlib/meta) | Programmazione a compile-time: `TokenStream`, riflessione AST, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/it/docs/stdlib/cog) | Strumenti per pacchetti: `CogManifest` tipizzato, lettore di archivi `.vbca`, buste di firma Ed25519, risolutore delle dipendenze |
| [`core.script`](/it/docs/stdlib/script) | Scripting incorporato: compila ed esegue script Verum in-process sull'interprete VBC |
| [`core.proof`](/it/docs/stdlib/proof) | Codice con prova allegata (proof-carrying code), bridge verso il kernel, protocollo di riflessione e blocchi costitutivi per tattiche |
| [`core.verify`](/it/docs/stdlib/verify) | API di verifica di prima classe: livelli di verifica, tentativi di prova, certificati, controlli di coerenza |
| [`core.architecture`](/it/docs/stdlib/architecture) | Architectural Type System (ATS-V): vocabolario `@arch_module` (`Foundation`, `MsfsStratum`, `Lifecycle`), tipi canonici, catalogo anti-pattern, MTAC |

### 12. Semantica formale e fondamenti di teoria dei tipi {#12-formal-semantics-type-theory-foundations}

| Modulo | Scopo |
| --- | --- |
| [`core.types`](/it/docs/stdlib/types) | Kind polimorfici, teoria dei tipi quantitativa (QTT) e teoria dei tipi a due livelli (2LTT) |
| [`core.logic`](/it/docs/stdlib/logic) | Kernel di logica modale (Kripke), lineare e di separazione |
| [`core.concurrency`](/it/docs/stdlib/concurrency) | Modelli di concorrenza tipizzati: processi π-calcolo e session type |
| [`core.control`](/it/docs/stdlib/control) | Continuazioni delimitate (`shift` / `reset`) |
| [`core.eval`](/it/docs/stdlib/eval) | Algebra dei termini call-by-push-value (CBPV) |
| [`core.action`](/it/docs/stdlib/action) | Dualità Actic/Ontic: articolazioni, enactment, primitive ε, monadi computazionali, disegni della ludica, coerenza di gauge |
| [`core.theory_interop`](/it/docs/stdlib/theory-interop) | Registro delle teorie, traduzione mediante estensione di Kan, audit di coerenza della discesa e protocollo di interscambio JSON-RPC |

:::info{title="Informazioni su core.prelude e core/target"}
- **`core.prelude`** è definito inline dentro `core/mod.vr` e importato automaticamente in ogni modulo Verum (salvo disattivazione tramite `@no_implicit_prelude`). Segue una rigorosa **legge di inclusione del linguaggio**: riesporta solo ciò che la grammatica, il type checker e `@derive(...)` richiedono (`Maybe`, `Result`, `Ordering`, protocolli/operatori/errori fondamentali, il modello `Iterator` e i costruttori di intervalli, gli helper `panic`/`assert`, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, i metodi primitivi, le coercizioni, `Text`, `format_debug`/`format_debug_text`, e `List`/`Map`/`Set` direttamente dai loro moduli definitori nell'Anello 0). `print` è un built-in del compilatore anziché una riesportazione del preludio, e librerie come `io`, `sync`, `time`, `math` e i servizi `context` standard vengono sempre montati esplicitamente.
- **`target`** è assegnato all'Anello 1 in `core/rings.toml` per i descrittori del target di piattaforma, mentre la directory su disco `core/target/` contiene artefatti locali di build e audit anziché un modulo pubblicato di primo livello della libreria standard.
:::

## Architettura stratificata {#layered-architecture}

La gerarchia delle dipendenze della libreria standard è espressa come **dati dichiarativi, verificati a ogni pull request**. `core/rings.toml` assegna ogni modulo (e sottomodulo raffinato) a uno dei **9 anelli** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`), e `scripts/ci/check_core_rings.py` controlla il grafo reale dei `mount` rispetto a tale definizione:

```sh
python3 scripts/ci/check_core_rings.py
```

Un mount alla radice (`mount core.*;`) equivale a dipendere dall'intera superficie riesportata in `core/mod.vr`. Gli anelli inferiori usano mount selettivi verso i moduli definitori in modo da non creare mai archi verso l'alto.

| Anello | Nome del livello | Membri (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(coesivo)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(coesivo)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (inclusi `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**La legge degli anelli:** un modulo nell'anello *N* può dipendere solo da anelli strettamente inferiori a *N*. Due anelli sono contrassegnati come *coesivi* perché le dipendenze reciproche al loro interno sono intrinseche anziché accidentali: nell'Anello 0, `Maybe` ↔ `Result` e `base` ↔ `intrinsics` / `collections.list` formano un unico vocabolario inscindibile del linguaggio; nell'Anello 1, `sync.atomic` basato su futex chiama `sys` mentre l'inizializzazione di `sys` usa operazioni atomiche, e `intrinsics.lowlevel` legge le tabelle delle funzionalità CPU di `sys` mentre `sys` si appoggia agli intrinsic.

**La collocazione segue gli archi di dipendenza effettivi, non l'argomento:**

- **Vocabolario del linguaggio nell'Anello 0:** `collections.{list, map, set, slice}` e `text.{text, char, binary64}` risiedono nell'Anello 0 perché `base` e il preludio dipendono direttamente da essi, mentre il resto di `collections` (alberi B, deque, cache LRU, filtri di Bloom) e `text` (regex, formattatori) restano nell'Anello 2.
- **Contratti privi di dipendenze nell'Anello 0.5:** `context.random` e `base.serde` dichiarano protocolli e firme `context` esclusivamente su tipi dell'Anello 0, consentendo ai moduli matematici e di codifica dell'Anello 2 di farvi riferimento senza dipendere verso l'alto dai servizi dell'Anello 3.
- **Confine di piattaforma nell'Anello 1:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd` portabile, `net.addr` a livello di valore e `base.env` formano il confine con il sistema operativo e l'hardware; `simd.bytes` per la scansione dei byte a livello superiore, `net.url` e `sys.interrupt` risiedono nell'Anello 2, mentre `sys.signal` risiede nell'Anello 3.
- **Primitive a byte nell'Anello 1.5:** digest, MAC, entropia, operazioni a tempo costante, curve, KDF (`hkdf`, `pbkdf2`), cifrari e AEAD si trovano sotto l'Anello 2 e l'Anello 5 affinché `collections`, `encoding`, `cog` e TLS/QUIC non dipendano mai verso l'alto dall'intero stack `security`.
- **Servizi a runtime nell'Anello 3:** `runtime.thread`, `runtime.pool`, `signal` e `sys.signal` risiedono nell'Anello 3 insieme ad `async` e `runtime`, mentre i client di rete (`sigstore`, `tuf`, `oidc`, `secrets`, client di revoca `x509`, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) risiedono nell'Anello 5.5 sopra `net`.

Per la legge completa degli anelli, le eccezioni dichiarate e le regole di verifica CI, consulta l'[architettura ad anelli della libreria standard](/it/docs/architecture/stdlib-ring-architecture).

## Tipi semanticamente onesti — il promemoria rapido {#semantic-honest-types-the-cheat-sheet}

| Usa questo | Non questo (in altri linguaggi) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (con conteggio atomico dei riferimenti; tracciato da CBGR) |
| `Cow<T>` | `Cow<T>` (prestito clone-on-write, possesso alla mutazione) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Convenzioni di denominazione {#naming-conventions}

- **Tipi:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Protocolli:** `UpperCamelCase`, in forma di verbo o capability (`Clone`, `Display`, `Iterator`, `Read`).
- **Funzioni e metodi:** `snake_case`.
- **Costanti:** `UPPER_SNAKE_CASE`.
- **Moduli:** `lower_snake_case`.

## Dipendenze a runtime ed esterne {#zero-ffi}

La libreria standard è scritta in Verum e i suoi intrinsic VBC vengono abbassati a handler dell'interprete (Livello 0) o a codice nativo del target (Livello 1). I programmi AOT generati hanno come target interfacce dirette del sistema operativo senza dipendenza da libc al di fuori dell'ABI documentata `libSystem` su macOS: syscall dirette su Linux e FreeBSD, `libSystem.B.dylib` su macOS e `kernel32.dll` + `ntdll.dll` su Windows. Alcuni percorsi di runtime emessi presentano ancora violazioni registrate di tale confine. La CLI host e l'interprete possono collegare librerie di base del sistema operativo restando autosufficienti su un sistema operativo supportato pulito senza installazioni aggiuntive di terze parti.

Consulta l'[architettura AOT senza libc](/it/docs/architecture/no-libc-architecture) e i [requisiti di cross-compilazione](/it/docs/tooling/build-system#cross-compilation) per il contratto completo dei confini.

## Disponibilità a runtime e note sulle piattaforme {#tier-specific-availability}

Tutti i **53 moduli di primo livello** compilano in modo pulito nell'archivio incorporato `runtime.vbca`. La disponibilità dei singoli sottomoduli a runtime dipende dai gate di sistema operativo/architettura target, dai profili di runtime e dalla copertura attuale dei binding di runtime.

### Profili di runtime (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

La libreria standard è organizzata attorno a sei profili di runtime:

| Profilo | Esecutore asincrono | Heap | Thread | Target tipico |
| --- | --- | --- | --- | --- |
| `full` | Work-stealing | Allocatore di sistema | Thread del SO | Server, CLI, app desktop |
| `single_thread` | Cooperativo | Allocatore di sistema | Thread singolo | WASM, host single-core |
| `no_async` | Nessuno (I/O bloccante) | Allocatore di sistema | Thread del SO | Strumenti batch sincroni |
| `no_heap` | Cooperativo | Stack / arene fisse | Thread singolo | Real-time, safety-critical |
| `embedded` | Nessuno | Stack / arene fisse | Thread singolo | Microcontrollori, bare metal |
| `no_runtime` (`"none"`) | Stub | Nessuno | Thread singolo | Freestanding / senza runtime SO |

:::note{title="Comportamento attuale della selezione dei profili"}
La generazione predefinita dell'archivio `runtime.vbca` esclude i moduli `embedded` e `none` (`no_runtime`) (`core/sys/embedded.vr` e `core/sys/no_runtime.vr`) compilando insieme i profili rimanenti. La selezione di profili `@cfg(runtime = "...")` personalizzati da `verum.toml` o da flag CLI non è ancora collegata in `verum build`; consulta i [profili di runtime](/it/docs/architecture/runtime-tiers#axis-3-runtime-profiles) per i dettagli.
:::

### Sottoalberi vincolati alla piattaforma (`@cfg`) {#platform-gated-cfg-subtrees}

| Sottoalbero | Gate | Note |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Solo stream di segnali Unix. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | Binding a syscall / ABI specifici del SO. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Allocatore su stack freestanding e stub no-runtime. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Intrinsic specifici dell'architettura; gli elementi `@llvm_only` richiedono AOT di Livello 1. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Backend raw per terminale specifici della piattaforma. |

### Implementazioni di dominio in puro Verum e lowering parziali rimanenti {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Le implementazioni di dominio in puro Verum compilate direttamente in `runtime.vbca` includono:

- **`core.security`**: pairing BLS12-381 e firme a soglia in puro Verum, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, SPIFFE Workload API (gRPC/HTTP/2 su Unix domain socket) e client per segreti.
- **`core.net`**: stack di trasporto QUIC (`core.net.quic`) e HTTP/3 (`core.net.h3`, `core.net.http3`) in puro Verum, framing, QPACK e livelli record/handshake TLS 1.3.
- **`core.mesh`**: client Envoy xDS v3 ADS in puro Verum (`core.mesh.xds.client` su `core.net.http2` + `core.protobuf.wire`) e client Kubernetes REST / Gateway API v1 (`core.mesh.k8s` su `core.net.http1_client` + `core.net.tls` + `core.encoding.json`).

Lowering a runtime parziali rimanenti:

| Modulo | Sottoalbero parziale | Stato attuale |
| --- | --- | --- |
| [`core.math`](/it/docs/stdlib/math) | [`core.math.cubical`](/it/docs/reference/meta-functions#empty-face-glue) | Sulla faccia vuota `@builtin_glue_empty` memorizza la base globale e `@builtin_unglue` la restituisce. La costruzione su una faccia non vuota non è supportata. |
| [`core.net`](/it/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Gli intrinsic opzionali del percorso rapido batch-UDP del SO (`sendmmsg`/`recvmmsg`) restano parziali; l'I/O QUIC standard a singolo datagramma viene eseguito in puro Verum. |

Consulta la [convenzione sullo stato](/it/docs/stdlib/status-convention) e il pannello di stato di ciascun modulo prima di fare affidamento su uno specifico percorso di backend.

## Esplorare la libreria standard {#browsing-the-stdlib}

```bash
verum doc --open                   # genera e apre la documentazione HTML per il progetto corrente
verum doc --format json            # output leggibile dalle macchine
```

:::warning{title="Flag supportati da verum doc"}
`verum doc` documenta il progetto corrente (`verum.toml` + `src/`) dai commenti doc, non accetta alcun argomento posizionale di modulo e supporta `--open`, `--format`, `--no-deps` e `--document-private-items`. Non esiste alcun sottocomando `verum api` né alcun flag `--search` su `verum doc`. I sorgenti della libreria standard si trovano in `core/`.
:::

## Sistema dei badge di stato della stdlib {#stdlib-status-badge-system}

Il pannello di stato di un modulo ne riassume la copertura di conformità. Leggi lo stato insieme ai dettagli di API e backend e alle limitazioni note. Un risultato dell'interprete non dimostra la parità nativa, e un costruttore andato a buon fine non dimostra la correttezza della pulizia o del ciclo di vita.

### Parole chiave di stato {#status-keywords}

La [convenzione sullo stato](/it/docs/stdlib/status-convention#status-keywords) definisce ogni etichetta. `unaudited` significa che non è stata pubblicata alcuna valutazione di conformità per la superficie; l'inventario di conformità la denomina `undocumented`. `unverified` significa che non viene asserito alcun risultato di successo o fallimento.

### Dettagli sulla copertura {#coverage-details}

Un pannello può descrivere le API coperte ed elencare limitazioni specifiche per area. Il corpo del modulo e l'audit di conformità collegato forniscono l'ambito di riproduzione ed esecuzione. Le tabelle del modulo distinguono le dichiarazioni sul ciclo di vita, la copertura dei backend e la presenza di una suite di test; si tratta di fatti distinti.

### Aggiornamento dello stato {#updating-status}

Una modifica della copertura richiede evidenze nell'audit di conformità del modulo, seguite dall'inventario e da questo riferimento. Un'etichetta da sola non stabilisce un nuovo comportamento. Consulta la [procedura di aggiornamento](/it/docs/stdlib/status-convention#update-procedure).
