---
sidebar_position: 1
title: "Przegląd biblioteki standardowej"
description: "Jedna spójna biblioteka standardowa Verum — 53 moduły core zorganizowane w 9-pierścieniową hierarchię zależności, szybki indeks zadań, typy semantyczne oraz dostępność w środowisku uruchomieniowym."
locale: "pl"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/pl/docs/stdlib/overview"
---

# Przegląd biblioteki standardowej {#standard-library-overview}

Verum dostarcza **jedną** bibliotekę standardową — **`core`** — napisaną w Verum i skompilowaną do wbudowanego, wstępnie skompilowanego archiwum VBC (`runtime.vbca`). Nie ma tu **podziału na `core` i `std`**: podstawowe słownictwo (`Maybe`, `Result`, `List`, `Text`), bezpośrednie interfejsy systemowe OS, współbieżność strukturalna, obsługa sieci, bazy danych, kryptografia, matematyka w czystym Verum (zastępująca `libm` z libc) oraz prymitywy weryfikacji znajdują się pod wspólną przestrzenią `core/`.

Zamiast dzielić biblioteki wzdłuż granicy alokatora, Verum organizuje możliwości w ramach profili `@cfg(runtime = "...")` (`full`, `single_thread`, `no_async`, `no_heap`, `embedded` oraz `no_runtime` (`"none"`)) i ładuje moduły z `runtime.vbca` leniwie, na podstawie osiągalności w grafie instrukcji `mount`.

## Szybki start {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // Słownictwo języka (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // jest dostępne automatycznie poprzez core.prelude; `print` jest funkcją wbudowaną kompilatora.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Chcę… — Szybki indeks zadań {#i-want-to-quick-task-index}

| Zadanie | Zacznij tutaj |
| --- | --- |
| Użyć `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, ponowień, semver lub globów | [`core.base`](/pl/docs/stdlib/base) |
| Pracować z `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, pamięciami podręcznymi LRU lub grafami | [`core.collections`](/pl/docs/stdlib/collections) |
| Przetwarzać `Text` w UTF-8, formatowanie, wyrażenia regularne lub dokładne liczby `Decimal` / `BigInt` | [`core.text`](/pl/docs/stdlib/text), [`core.text.numeric.decimal`](/pl/docs/stdlib/decimal) |
| Czytać/zapisywać pliki, operować na ścieżkach, używać stdio lub uruchamiać procesy potomne | [`core.io`](/pl/docs/stdlib/io) |
| Mierzyć `Duration`, monotoniczny `Instant` lub zegar systemowy `SystemTime` | [`core.time`](/pl/docs/stdlib/time) |
| Pisać współbieżność strukturalną (`Future`, zadania, żłobki (nurseries), kanały, `select`, timery, generatory) | [`core.async`](/pl/docs/stdlib/async) |
| Synchronizować wątki (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/pl/docs/stdlib/sync) |
| Konfigurować egzekutory, pule wątków, alokatory stosowe/arenowe lub drzewa nadzoru OTP | [`core.runtime`](/pl/docs/stdlib/runtime) |
| Wstrzykiwać usługi czasu wykonania (`context`, `provide`, `using [...]`, zakresy, dostawcy) | [`core.context`](/pl/docs/stdlib/context) |
| Zbudować serwer HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket lub REST (Weft) | [`core.net`](/pl/docs/stdlib/net), [`core.net.weft`](/pl/docs/stdlib/net/weft/overview), [`core.net.http2`](/pl/docs/stdlib/http2), [`QUIC i HTTP/3`](/pl/docs/stdlib/quic-http3) |
| Parsować JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf lub konfigurację TOML/YAML/INI | [`core.encoding`](/pl/docs/stdlib/encoding), [`core.configuration`](/pl/docs/stdlib/configuration), [`core.protobuf`](/pl/docs/stdlib/protobuf) |
| Odpytywać SQLite (silnik w czystym Verum), PostgreSQL lub MySQL z afinicznymi transakcjami | [`core.database`](/pl/docs/stdlib/database), [`postgres`](/pl/docs/stdlib/database-postgres), [`mysql`](/pl/docs/stdlib/database-mysql) |
| Łączyć się z Redisem, pamięcią obiektową zgodną z S3, pamięcią podręczną lub MeiliSearch | [`core.redis`](/pl/docs/stdlib/redis), [`core.storage`](/pl/docs/stdlib/storage), [`core.cache`](/pl/docs/stdlib/cache), [`core.search`](/pl/docs/stdlib/search) |
| Kompresować dane (`gzip`, `zstd`, `brotli`, `lz4`) lub czytać/zapisywać archiwa `tar` / `zip` | [`core.compress`](/pl/docs/stdlib/compress), [`core.archive`](/pl/docs/stdlib/archive) |
| Obliczać skróty, kody MAC, bezpieczne/deterministyczne wartości losowe lub porównania w czasie stałym | [`core.hash`](/pl/docs/stdlib/hash), [`core.mac`](/pl/docs/stdlib/mac), [`core.random`](/pl/docs/stdlib/random), [`core.subtle`](/pl/docs/stdlib/subtle) |
| Szyfrować, podpisywać (Ed25519/RSA), weryfikować X.509/JWT/OIDC/TUF/Sigstore lub pobierać sekrety | [`core.security`](/pl/docs/stdlib/security), [`przegląd bezpieczeństwa`](/pl/docs/stdlib/security/overview) |
| Budować narzędzia CLI, potoki powłoki (`sh#"..."`) lub interaktywne interfejsy terminalowe (TUI) | [`core.cli`](/pl/docs/stdlib/cli), [`core.shell`](/pl/docs/stdlib/shell), [`core.term`](/pl/docs/stdlib/term) |
| Emitować ślady OpenTelemetry, metryki Prometheusa, obsługiwać sygnały Uniksa lub analizować zrzuty paniki | [`core.tracing`](/pl/docs/stdlib/tracing), [`core.metrics`](/pl/docs/stdlib/metrics), [`core.signal`](/pl/docs/stdlib/signal), [`core.diagnostics`](/pl/docs/stdlib/diagnostics) |
| Liczyć algebrę liniową, automatyczne różniczkowanie, tensory, przenośne SIMD lub dokładne obliczenia walutowe ISO 4217 | [`core.math`](/pl/docs/stdlib/math), [`core.simd`](/pl/docs/stdlib/simd), [`core.money`](/pl/docs/stdlib/money) |
| Generować identyfikatory UUID/ULID/NanoID/Snowflake, osadzać skrypty Verum lub badać pakiety `.vbca` | [`core.id`](/pl/docs/stdlib/id), [`core.script`](/pl/docs/stdlib/script), [`core.cog`](/pl/docs/stdlib/cog) |
| Pisać metaprogramy czasu kompilacji, dowody formalne, wywołania API weryfikacji lub kontrole ATS-V | [`core.meta`](/pl/docs/stdlib/meta), [`core.proof`](/pl/docs/stdlib/proof), [`core.verify`](/pl/docs/stdlib/verify), [`core.architecture`](/pl/docs/stdlib/architecture) |

## Moduły najwyższego poziomu {#top-level-modules}

`core/` udostępnia **53 moduły najwyższego poziomu** (51 katalogów modułów oraz pliki `core/diagnostics.vr` i `core/signal.vr`), pogrupowane poniżej w 12 domen.

### 1. Podstawowe słownictwo i pamięć {#1-core-vocabulary-memory}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.base`](/pl/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, protokoły operatorów i uprawnień, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/pl/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/pl/docs/stdlib/text) | `Text` UTF-8, `Char`, `TextBuilder`, formatowanie, `Regex` w czystym Verum, literały ze znacznikami, zmiana wielkości znaków (case-folding), dokładne typy liczbowe ([`Decimal`](/pl/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/pl/docs/stdlib/mem) | Alokator CBGR, 32-bajtowy `AllocationHeader`, `ThinRef`/`FatRef`, uprawnienia, epoki, wskaźniki zagrożenia (hazard pointers), areny |
| [`core.intrinsics`](/pl/docs/stdlib/intrinsics) | Funkcje wbudowane kompilatora: operacje arytmetyczne, bitowe, zmiennoprzecinkowe, pamięciowe, atomowe, SIMD, czasu wykonania oraz niskopoziomowe operacje specyficzne dla architektury z atrybutem `@llvm_only` |

### 2. System, I/O i czas {#2-system-i-o-time}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.sys`](/pl/docs/stdlib/sys) | Rozruch jądra V-LLSI: bezpośrednie wywołania systemowe OS (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, przerwania, `embedded`/`no_runtime` |
| [`core.io`](/pl/docs/stdlib/io) | Protokoły `Read`/`Write`/`BufRead`, `File`, `Path`, operacje na systemie plików, stdio, procesy potomne |
| [`core.time`](/pl/docs/stdlib/time) | `Duration`, monotoniczny `Instant`, zegar systemowy `SystemTime` |
| [`core.signal`](/pl/docs/stdlib/signal) | Asynchroniczne subskrypcje sygnałów Uniksa (`linux` / `macos`) (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Współbieżność, środowisko uruchomieniowe i konteksty {#3-concurrency-runtime-contexts}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.sync`](/pl/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/pl/docs/stdlib/async) | `Future`, `Task`, żłobki strukturalne (structured nurseries), kanały, `select`, `join`, asynchroniczne interwały/timery, generatory, anulowanie |
| [`core.runtime`](/pl/docs/stdlib/runtime) | Modularne profile środowiska uruchomieniowego, egzekutor kradnący pracę (work-stealing), wątki OS i pula wątków, `ExecutionEnv`, strategie odzyskiwania, drzewa nadzoru OTP, alokatory stosowe i arenowe |
| [`core.context`](/pl/docs/stdlib/context) | Wstrzykiwanie zależności w czasie wykonania wspierające `context`, `provide` oraz `using [...]`: zakresy, dostawcy, błędy kontekstu, standardowe kontrakty usług |

### 4. Sieć i siatki usług (service mesh) {#4-networking-service-mesh}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.net`](/pl/docs/stdlib/net) | Adresy IP/CIDR, DNS, gniazda TCP/UDP/Unix, TLS 1.3, HTTP/1.1, [HTTP/2](/pl/docs/stdlib/http2), [QUIC i HTTP/3](/pl/docs/stdlib/quic-http3), WebSocket, [proxy](/pl/docs/stdlib/proxy), szkielet serwerowy [Weft](/pl/docs/stdlib/net/weft/overview) |
| [`core.mesh`](/pl/docs/stdlib/mesh) | Integracja z siatką usług bez proxy: klient Envoy xDS v3 (ADS) oraz klient/zasoby CRD Kubernetes Gateway API v1 |

### 5. Formaty danych, kompresja i konfiguracja {#5-data-formats-compression-configuration}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.encoding`](/pl/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/pl/docs/stdlib/protobuf) | Kodek formatu binarnego Protocol Buffers oraz czytnik strumieniowy |
| [`core.compress`](/pl/docs/stdlib/compress) | Zunifikowany protokół `Codec` dla gzip, deflate, zlib, brotli, zstd oraz lz4 |
| [`core.archive`](/pl/docs/stdlib/archive) | Formaty kontenerowe (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`) komponowalne z `core.compress` |
| [`core.configuration`](/pl/docs/stdlib/configuration) | Uniwersalne drzewo `ConfigValue` dla źródeł TOML, YAML, JSON, INI i zmiennych środowiskowych z konwersją między formatami i polityką `LossPolicy` |

### 6. Bazy danych, buforowanie i pamięć masowa {#6-databases-caching-storage}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.database`](/pl/docs/stdlib/database) | Szkielet klienta bazodanowego Spindle: silnik SQLite w czystym Verum, adaptery [PostgreSQL](/pl/docs/stdlib/database-postgres) i [MySQL](/pl/docs/stdlib/database-mysql) z afiniczną transakcją `Transaction`, kopią zapasową online, hakami, BLOB I/O, `LISTEN/NOTIFY` i `COPY` |
| [`core.redis`](/pl/docs/stdlib/redis) | Klient RESP3, typowane polecenia, pub/sub, strumienie, transakcje i skrypty Lua |
| [`core.cache`](/pl/docs/stdlib/cache) | Abstrakcyjny protokół `CacheBackend` z adapterami pamięciowym, Redis i wielowarstwowym |
| [`core.storage`](/pl/docs/stdlib/storage) | Abstrakcyjny protokół `ObjectStore` z bezpiecznym wątkowo adapterem `MemoryObjectStore` i adapterami zgodnymi z S3 (SigV4) |
| [`core.search`](/pl/docs/stdlib/search) | Abstrakcyjny protokół `SearchIndex` z algebrą zapytań fasetowych, bezpiecznym wątkowo `MemorySearchIndex` i adapterem Meilisearch |
| [`core.money`](/pl/docs/stdlib/money) | Deskryptory walut ISO 4217 `Currency`, arytmetyka `Money` z dokładnością do najmniejszej jednostki oraz sprawiedliwy podział kwot |

### 7. Kryptografia, bezpieczeństwo i tożsamość {#7-cryptography-security-identity}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.hash`](/pl/docs/stdlib/hash) | Skróty pogrupowane według gwarancji: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/pl/docs/stdlib/mac) | Uwierzytelnianie komunikatów z kluczem: HMAC-SHA-1/256/384/512 oraz Poly1305 z weryfikacją w czasie stałym |
| [`core.random`](/pl/docs/stdlib/random) | `secure` (platformowy CSPRNG) vs `deterministic` (odtwarzalny PRNG i rozkłady) |
| [`core.subtle`](/pl/docs/stdlib/subtle) | Porównywanie w czasie stałym oraz zerowanie odporne na optymalizacje kompilatora |
| [`core.id`](/pl/docs/stdlib/id) | Unikalne identyfikatory: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/pl/docs/stdlib/security) | Skonsolidowany pakiet bezpieczeństwa ([przegląd](/pl/docs/stdlib/security/overview)): funkcje KDF (HKDF, PBKDF2), szyfry symetryczne (AES, ChaCha20), AEAD (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, postkwantowe (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/logi transparentności, tożsamość obciążeń SPIFFE, menedżery sekretów (Vault, AWS, GCP), etykiety przepływu informacji, regiony pamięci oraz uprawnienia czasu wykonania |

### 8. Obserwowalność i diagnostyka {#8-observability-diagnostics}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.tracing`](/pl/docs/stdlib/tracing) | Zgodne z OpenTelemetry `TraceId`/`SpanId`, `Span`, próbniki (samplers), procesory, eksportery oraz propagacja W3C Trace Context |
| [`core.metrics`](/pl/docs/stdlib/metrics) | Nieblokujące liczniki `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, rejestr `Registry` o ograniczonej kardynalności, mierniki EWMA oraz format tekstowy Prometheusa |
| [`core.diagnostics`](/pl/docs/stdlib/diagnostics) | Parasolowy moduł introspekcji czasu wykonania tylko do odczytu: `PanicReport`, `MemHeaderView`, `CallFrame`, pierścień audytu uprawnień CBGR (`CapEvent`) oraz asynchroniczny `TaskInfo` |

### 9. CLI, powłoka i terminalowy interfejs użytkownika {#9-cli-shell-terminal-ui}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.cli`](/pl/docs/stdlib/cli) | Deklaratywne parsowanie `argv`, argumenty z typami uściślającymi, `AppBuilder`, adaptacyjna pomoc, uzupełnianie powłoki i strony man, kody `sysexits` |
| [`core.shell`](/pl/docs/stdlib/shell) | Literały ze znacznikami `sh#"..."`, bezpieczne uciekanie znaków, typowane potoki strumieniowe, języki DSL poleceń Git i Docker, chroniona obsługa sygnałów |
| [`core.term`](/pl/docs/stdlib/term) | 7-warstwowy szkielet TUI: surowe I/O (`termios`/`wincon`), zdarzenia, stylowanie, renderowanie komórek, silnik układu, widżety, aplikacje w architekturze Elm |

### 10. Matematyka i obliczenia wektorowe {#10-math-vector-compute}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.math`](/pl/docs/stdlib/math) | Matematyka w czystym Verum (zamiennik `libm`), funkcje elementarne i specjalne, algebra liniowa, automatyczne różniczkowanie, równania różniczkowe zwyczajne (ODE), optymalizacja, tensory, sieci neuronowe, teoria typów HoTT/kubiczna oraz ramy formalne |
| [`core.simd`](/pl/docs/stdlib/simd) | Przenośne typy i operacje SIMD: `Vec<T, N>`, `Mask<N>`, gather/scatter, redukcje, tasowania (shuffles) |

### 11. Metaprogramowanie, narzędzia i weryfikacja {#11-metaprogramming-tooling-verification}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.meta`](/pl/docs/stdlib/meta) | Programowanie w czasie kompilacji: `TokenStream`, refleksja AST, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/pl/docs/stdlib/cog) | Narzędzia pakietowe: typowany `CogManifest`, czytnik archiwów `.vbca`, koperty podpisów Ed25519, rozwiązywanie zależności |
| [`core.script`](/pl/docs/stdlib/script) | Osadzone wykonywanie skryptów: kompilacja i uruchamianie skryptów Verum wewnątrz procesu na interpreterze VBC |
| [`core.proof`](/pl/docs/stdlib/proof) | Kod przenoszący dowody, pomost do jądra, protokół refleksji oraz bloki konstrukcyjne taktyk |
| [`core.verify`](/pl/docs/stdlib/verify) | Pierwszoklasowe API weryfikacji: poziomy weryfikacji, próby dowodzenia, certyfikaty, kontrole spójności |
| [`core.architecture`](/pl/docs/stdlib/architecture) | Architektoniczny System Typów (ATS-V): słownictwo `@arch_module` (`Foundation`, `MsfsStratum`, `Lifecycle`), typy kanoniczne, katalog antywzorców, MTAC |

### 12. Semantyka formalna i podstawy teorii typów {#12-formal-semantics-type-theory-foundations}

| Moduł | Przeznaczenie |
| --- | --- |
| [`core.types`](/pl/docs/stdlib/types) | Polimorficzne rodzaje (kinds), ilościowa teoria typów (QTT) oraz dwupoziomowa teoria typów (2LTT) |
| [`core.logic`](/pl/docs/stdlib/logic) | Jądra logiki modalnej (Kripkego), logiki liniowej oraz logiki separacji |
| [`core.concurrency`](/pl/docs/stdlib/concurrency) | Typowane modele współbieżności: procesy rachunku π oraz typy sesyjne |
| [`core.control`](/pl/docs/stdlib/control) | Ograniczone kontynuacje (`shift` / `reset`) |
| [`core.eval`](/pl/docs/stdlib/eval) | Algebra termów call-by-push-value (CBPV) |
| [`core.action`](/pl/docs/stdlib/action) | Dualizm Actic/Ontic: artykulacje, urzeczywistnienia (enactments), ε-prymitywy, monady obliczeniowe, projekty ludyki (ludics designs), spójność cechowania (gauge coherence) |
| [`core.theory_interop`](/pl/docs/stdlib/theory-interop) | Rejestr teorii, translacja rozszerzeń Kana, audyt spójności zstępowania (descent coherence) oraz protokół wymiany JSON-RPC |

:::info{title="O core.prelude oraz core/target"}
- **`core.prelude`** jest zdefiniowany bezpośrednio wewnątrz `core/mod.vr` i importowany automatycznie do każdego modułu Verum (o ile nie zostanie wyłączony przez `@no_implicit_prelude`). Przestrzega ścisłego **prawa inkluzji języka**: reeksportuje wyłącznie to, czego wymagają gramatyka, mechanizm sprawdzania typów oraz `@derive(...)` (`Maybe`, `Result`, `Ordering`, podstawowe protokoły/operatory/błędy, model `Iterator` i konstruktory zakresów, pomocniki `panic`/`assert`, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, metody typów prymitywnych, koercje, `Text`, `format_debug`/`format_debug_text`, a także `List`/`Map`/`Set` bezpośrednio z ich modułów definiujących w Pierścieniu 0). `print` jest funkcją wbudowaną kompilatora, a nie reeksportem z preludium, natomiast biblioteki takie jak `io`, `sync`, `time`, `math` oraz standardowe usługi `context` są zawsze podłączane jawnie przez `mount`.
- **`target`** jest przypisany do Pierścienia 1 w `core/rings.toml` jako moduł deskryptorów platformy docelowej, natomiast katalog `core/target/` na dysku przechowuje lokalne artefakty budowania i audytu, a nie opublikowany moduł najwyższego poziomu biblioteki standardowej.
:::

## Architektura warstwowa {#layered-architecture}

Hierarchia zależności biblioteki standardowej to **deklaratywne dane egzekwowane przy każdym pull requeście**. Plik `core/rings.toml` przypisuje każdy moduł (oraz doprecyzowany podmoduł) do jednego z **9 pierścieni** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`), a skrypt `scripts/ci/check_core_rings.py` weryfikuje względem niego rzeczywisty graf instrukcji `mount`:

```sh
python3 scripts/ci/check_core_rings.py
```

Import korzenia (`mount core.*;`) jest liczony jako zależność od całej powierzchni reeksportów w `core/mod.vr`. Niższe pierścienie stosują selektywne instrukcje `mount` do modułów definiujących, dzięki czemu nigdy nie tworzą krawędzi skierowanych w górę.

| Pierścień | Nazwa warstwy | Członkowie (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(spójny)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(spójny)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (w tym `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**Prawo pierścieni:** moduł w pierścieniu *N* może zależeć wyłącznie od pierścieni położonych ściśle poniżej *N*. Dwa pierścienie są oznaczone jako *spójne (cohesive)*, ponieważ wzajemne zależności wewnątrz nich są nieodłączne, a nie przypadkowe: w Pierścieniu 0 pary `Maybe` ↔ `Result` oraz `base` ↔ `intrinsics` / `collections.list` tworzą jedno nierozdzielne słownictwo języka; w Pierścieniu 1 oparty na futeksach moduł `sync.atomic` wywołuje `sys`, podczas gdy inicjalizacja `sys` korzysta z operacji atomowych, a `intrinsics.lowlevel` odczytuje tablice cech CPU z `sys`, podczas gdy `sys` buduje na funkcjach wbudowanych.

**Umiejscowienie wynika z rzeczywistych krawędzi zależności, a nie z tematyki:**

- **Słownictwo języka w Pierścieniu 0:** `collections.{list, map, set, slice}` oraz `text.{text, char, binary64}` znajdują się w Pierścieniu 0, ponieważ `base` i preludium zależą od nich bezpośrednio, natomiast reszta `collections` (B-drzewa, kolejki dwukierunkowe, pamięci podręczne LRU, filtry Blooma) oraz `text` (wyrażenia regularne, formatery) pozostaje w Pierścieniu 2.
- **Bez-zależnościowe kontrakty w Pierścieniu 0.5:** `context.random` i `base.serde` deklarują protokoły oraz sygnatury `context` wyłącznie nad typami z Pierścienia 0, co pozwala modułom matematycznym i kodowania z Pierścienia 2 odwoływać się do nich bez tworzenia zależności w górę od usług Pierścienia 3.
- **Granica platformy w Pierścieniu 1:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, przenośny `simd`, operujący na wartościach `net.addr` oraz `base.env` tworzą granicę systemu operacyjnego i sprzętu; wyższego poziomu skanowanie bajtów `simd.bytes`, `net.url` i `sys.interrupt` znajdują się w Pierścieniu 2, a `sys.signal` w Pierścieniu 3.
- **Prymitywy bajtowe w Pierścieniu 1.5:** skróty, kody MAC, entropia, operacje w czasie stałym, krzywe, funkcje KDF (`hkdf`, `pbkdf2`), szyfry i AEAD znajdują się poniżej Pierścienia 2 i Pierścienia 5, dzięki czemu `collections`, `encoding`, `cog` oraz TLS/QUIC nigdy nie zależą w górę od całego stosu `security`.
- **Usługi czasu wykonania w Pierścieniu 3:** `runtime.thread`, `runtime.pool`, `signal` oraz `sys.signal` znajdują się w Pierścieniu 3 obok `async` i `runtime`, podczas gdy sieciowe części klienckie (`sigstore`, `tuf`, `oidc`, `secrets`, klienci unieważniania `x509`, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) znajdują się w Pierścieniu 5.5 powyżej `net`.

Pełne prawo pierścieni, zadeklarowane wyjątki oraz reguły egzekwowania w CI opisuje dokument [architektura pierścieni biblioteki standardowej](/pl/docs/architecture/stdlib-ring-architecture).

## Typy uczciwe semantycznie — ściągawka {#semantic-honest-types-the-cheat-sheet}

| Używaj tego | Nie tego (z innych języków) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (atomowe zliczanie referencji; śledzone przez CBGR) |
| `Cow<T>` | `Cow<T>` (pożyczenie kopiuj-przy-zapisie, własność przy mutacji) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Konwencje nazewnicze {#naming-conventions}

- **Typy:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Protokoły:** `UpperCamelCase`, w formie czasownika lub nazwy zdolności (`Clone`, `Display`, `Iterator`, `Read`).
- **Funkcje i metody:** `snake_case`.
- **Stałe:** `UPPER_SNAKE_CASE`.
- **Moduły:** `lower_snake_case`.

## Środowisko uruchomieniowe i zależności zewnętrzne {#zero-ffi}

Biblioteka standardowa jest napisana w języku Verum, a jej funkcje wbudowane VBC są obniżane do procedur obsługi interpretera (Poziom 0) lub natywnego kodu docelowego (Poziom 1). Generowane programy AOT odwołują się do bezpośrednich interfejsów systemu operacyjnego bez zależności od libc poza udokumentowanym interfejsem ABI `libSystem` systemu macOS: bezpośrednich wywołań systemowych w systemach Linux i FreeBSD, `libSystem.B.dylib` w systemie macOS oraz `kernel32.dll` + `ntdll.dll` w systemie Windows. Niektóre emitowane ścieżki czasu wykonania wciąż mają odnotowane naruszenia tej granicy. Hostowe narzędzie CLI oraz interpreter mogą linkować podstawowe biblioteki systemowe, pozostając samowystarczalnymi na czystym, obsługiwanym systemie operacyjnym bez dodatkowych instalacji firm trzecich.

Pełny kontrakt granic opisują dokumenty [architektura AOT bez libc](/pl/docs/architecture/no-libc-architecture) oraz [wymagania kompilacji skrośnej](/pl/docs/tooling/build-system#cross-compilation).

## Dostępność w środowisku uruchomieniowym i zastrzeżenia platformowe {#tier-specific-availability}

Wszystkie **53 moduły najwyższego poziomu** kompilują się bez błędów do wbudowanego archiwum `runtime.vbca`. Dostępność poszczególnych podmodułów w czasie wykonania zależy od bramek docelowego systemu operacyjnego i architektury, profili środowiska uruchomieniowego oraz bieżącego pokrycia wiązań czasu wykonania.

### Profile środowiska uruchomieniowego (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

Biblioteka standardowa jest zorganizowana wokół sześciu profili środowiska uruchomieniowego:

| Profil | Egzekutor asynchroniczny | Sterta | Wątki | Typowy cel |
| --- | --- | --- | --- | --- |
| `full` | Kradnący pracę (work-stealing) | Alokator systemowy | Wątki OS | Serwery, CLI, aplikacje desktopowe |
| `single_thread` | Kooperatywny | Alokator systemowy | Pojedynczy wątek | WASM, hosty jednordzeniowe |
| `no_async` | Brak (blokujące I/O) | Alokator systemowy | Wątki OS | Synchroniczne narzędzia wsadowe |
| `no_heap` | Kooperatywny | Stos / stałe areny | Pojedynczy wątek | Czas rzeczywisty, systemy krytyczne |
| `embedded` | Brak | Stos / stałe areny | Pojedynczy wątek | Mikrokontrolery, bare metal |
| `no_runtime` (`"none"`) | Zaślepki | Brak | Pojedynczy wątek | Wolnostojące / bez środowiska uruchomieniowego OS |

:::note{title="Obecne zachowanie wyboru profili"}
Domyślne wypiekanie archiwum `runtime.vbca` pomija moduły `embedded` oraz `none` (`no_runtime`) (`core/sys/embedded.vr` i `core/sys/no_runtime.vr`), kompilując razem pozostałe profile. Wybór niestandardowych profili `@cfg(runtime = "...")` z pliku `verum.toml` lub za pomocą flag CLI nie jest jeszcze podłączony w `verum build`; szczegóły znajdują się w dokumencie [profile środowiska uruchomieniowego](/pl/docs/architecture/runtime-tiers#axis-3-runtime-profiles).
:::

### Poddrzewa bramkowane platformowo (`@cfg`) {#platform-gated-cfg-subtrees}

| Poddrzewo | Bramka | Uwagi |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Tylko strumienie sygnałów Uniksa. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | Wiązania wywołań systemowych / ABI specyficzne dla systemu operacyjnego. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Wolnostojący alokator stosowy i zaślepki braku środowiska uruchomieniowego. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Funkcje wbudowane specyficzne dla architektury; elementy `@llvm_only` wymagają Poziomu 1 AOT. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Platformowe zaplecza surowego terminala. |

### Implementacje domenowe w czystym Verum i pozostałe częściowe obniżania {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Implementacje domenowe w czystym Verum kompilowane bezpośrednio do `runtime.vbca` obejmują:

- **`core.security`**: parowania BLS12-381 i podpisy progowe w czystym Verum, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, SPIFFE Workload API (gRPC/HTTP/2 przez gniazda domeny Uniksa) oraz klienci sekretów.
- **`core.net`**: stosy transportowe QUIC (`core.net.quic`) i HTTP/3 (`core.net.h3`, `core.net.http3`) w czystym Verum, ramkowanie, QPACK oraz warstwy rekordów i uzgadniania TLS 1.3.
- **`core.mesh`**: klient Envoy xDS v3 ADS w czystym Verum (`core.mesh.xds.client` na `core.net.http2` + `core.protobuf.wire`) oraz klient Kubernetes REST / Gateway API v1 (`core.mesh.k8s` na `core.net.http1_client` + `core.net.tls` + `core.encoding.json`).

Pozostałe częściowe obniżania w środowisku uruchomieniowym:

| Moduł | Częściowe poddrzewo | Bieżący status |
| --- | --- | --- |
| [`core.math`](/pl/docs/stdlib/math) | [`core.math.cubical`](/pl/docs/reference/meta-functions#empty-face-glue) | Na pustej ścianie `@builtin_glue_empty` zapisuje bazę globalną, a `@builtin_unglue` ją zwraca. Konstrukcja na niepustej ścianie nie jest obsługiwana. |
| [`core.net`](/pl/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Opcjonalne funkcje wbudowane szybkiej ścieżki wsadowego UDP (`sendmmsg`/`recvmmsg`) systemu operacyjnego pozostają częściowe; standardowe I/O QUIC pojedynczych datagramów działa w czystym Verum. |

Przed uzależnieniem się od konkretnej ścieżki zaplecza zapoznaj się z [konwencją statusów](/pl/docs/stdlib/status-convention) oraz panelem statusu danego modułu.

## Przeglądanie biblioteki standardowej {#browsing-the-stdlib}

```bash
verum doc --open                   # wygeneruj i otwórz dokumentację HTML dla bieżącego projektu
verum doc --format json            # wyjście czytelne maszynowo
```

:::warning{title="Obsługiwane flagi verum doc"}
Polecenie `verum doc` dokumentuje bieżący projekt (`verum.toml` + `src/`) na podstawie komentarzy dokumentacyjnych, nie przyjmuje pozycyjnego argumentu modułu i obsługuje `--open`, `--format`, `--no-deps` oraz `--document-private-items`. Nie istnieje podkomenda `verum api` ani flaga `--search` dla `verum doc`. Źródła biblioteki standardowej znajdują się w katalogu `core/`.
:::

## System odznak statusu biblioteki standardowej {#stdlib-status-badge-system}

Panel statusu modułu podsumowuje pokrycie testami zgodności. Status należy odczytywać łącznie ze szczegółami API i zaplecza oraz znanymi ograniczeniami. Wynik w interpreterze nie przesądza o równoważności w kodzie natywnym, a poprawnie działający konstruktor nie przesądza o poprawności zwalniania zasobów ani cyklu życia.

### Słowa kluczowe statusu {#status-keywords}

[Konwencja statusów](/pl/docs/stdlib/status-convention#status-keywords) definiuje każdą etykietę. `unaudited` oznacza brak opublikowanej oceny zgodności dla danej powierzchni; inwentarz zgodności określa ten stan jako `undocumented`. `unverified` oznacza brak deklarowanego wyniku pozytywnego lub negatywnego.

### Szczegóły pokrycia {#coverage-details}

Panel może opisywać objęte oceną interfejsy API i wymieniać konkretne ograniczenia według obszarów. Treść modułu oraz powiązany audyt zgodności zawierają zakres reprodukcji i wykonania. Tabele modułów rozróżniają deklaracje cyklu życia, pokrycie zaplecza oraz obecność zestawu testów — są to odrębne fakty.

### Aktualizacja statusu {#updating-status}

Zmiana pokrycia wymaga dowodu w audycie zgodności modułu, a następnie aktualizacji w inwentarzu i w niniejszej dokumentacji. Sama etykieta nie ustanawia nowego zachowania. Zobacz [procedurę aktualizacji](/pl/docs/stdlib/status-convention#update-procedure).
