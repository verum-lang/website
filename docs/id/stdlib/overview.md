---
sidebar_position: 1
title: Ikhtisar Pustaka Standar
description: "Satu pustaka standar Verum yang koheren — 53 modul inti yang disusun dalam hierarki ketergantungan 9-cincin, indeks tugas cepat, tipe semantik, dan ketersediaan runtime."
locale: "id"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/id/docs/stdlib/overview"
---

# Ikhtisar Pustaka Standar {#standard-library-overview}

Verum menyediakan **satu** pustaka standar — **`core`** — yang ditulis dalam Verum dan dikompilasi menjadi arsip VBC terprakompilasi tertanam (`runtime.vbca`). **Tidak ada pemisahan `core` vs `std`**: kosakata dasar (`Maybe`, `Result`, `List`, `Text`), antarmuka sistem OS langsung, konkurensi terstruktur, jaringan, basis data, kriptografi, matematika Verum murni (menggantikan `libm` milik libc), dan primitif verifikasi semuanya berada di bawah `core/`.

Alih-alih memisahkan pustaka di sepanjang batas alokator, Verum mengatur kapabilitas melalui profil `@cfg(runtime = "...")` (`full`, `single_thread`, `no_async`, `no_heap`, `embedded`, dan `no_runtime` (`"none"`)) dan memuat modul secara malas (lazy) dari `runtime.vbca` berdasarkan keterjangkauan dari graf `mount` Anda.

## Mulai cepat {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // Kosakata bahasa (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // tersedia secara otomatis melalui core.prelude; `print` adalah bawaan kompilator.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Saya ingin… — Indeks Tugas Cepat {#i-want-to-quick-task-index}

| Tugas | Mulai dari sini |
| --- | --- |
| Menggunakan `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, percobaan ulang, semver, atau glob | [`core.base`](/id/docs/stdlib/base) |
| Bekerja dengan `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, cache LRU, atau graf | [`core.collections`](/id/docs/stdlib/collections) |
| Memproses `Text` UTF-8, pemformatan, regex, atau angka `Decimal` / `BigInt` eksak | [`core.text`](/id/docs/stdlib/text), [`core.text.numeric.decimal`](/id/docs/stdlib/decimal) |
| Membaca/menulis berkas, memanipulasi jalur, menggunakan stdio, atau memicu proses anak | [`core.io`](/id/docs/stdlib/io) |
| Mengukur `Duration`, `Instant` monotonik, atau `SystemTime` jam dinding | [`core.time`](/id/docs/stdlib/time) |
| Menulis konkurensi terstruktur (`Future`, tugas, nursery, kanal, `select`, pewaktu, generator) | [`core.async`](/id/docs/stdlib/async) |
| Menyinkronkan utas (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/id/docs/stdlib/sync) |
| Mengonfigurasi eksekutor, pool utas, alokator stack/arena, atau pohon supervisi OTP | [`core.runtime`](/id/docs/stdlib/runtime) |
| Menyuntikkan layanan runtime (`context`, `provide`, `using [...]`, cakupan, penyedia) | [`core.context`](/id/docs/stdlib/context) |
| Membangun server HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket, atau REST (Weft) | [`core.net`](/id/docs/stdlib/net), [`core.net.weft`](/id/docs/stdlib/net/weft/overview), [`core.net.http2`](/id/docs/stdlib/http2), [`QUIC & HTTP/3`](/id/docs/stdlib/quic-http3) |
| Mengurai konfigurasi JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf, atau TOML/YAML/INI | [`core.encoding`](/id/docs/stdlib/encoding), [`core.configuration`](/id/docs/stdlib/configuration), [`core.protobuf`](/id/docs/stdlib/protobuf) |
| Mengueri SQLite (mesin Verum murni), PostgreSQL, atau MySQL dengan transaksi afin | [`core.database`](/id/docs/stdlib/database), [`postgres`](/id/docs/stdlib/database-postgres), [`mysql`](/id/docs/stdlib/database-mysql) |
| Terhubung ke Redis, penyimpanan objek yang kompatibel dengan S3, cache, atau MeiliSearch | [`core.redis`](/id/docs/stdlib/redis), [`core.storage`](/id/docs/stdlib/storage), [`core.cache`](/id/docs/stdlib/cache), [`core.search`](/id/docs/stdlib/search) |
| Mengompresi data (`gzip`, `zstd`, `brotli`, `lz4`) atau membaca/menulis arsip `tar` / `zip` | [`core.compress`](/id/docs/stdlib/compress), [`core.archive`](/id/docs/stdlib/archive) |
| Menghitung hash, MAC, nilai acak aman/deterministik, atau perbandingan waktu-konstan | [`core.hash`](/id/docs/stdlib/hash), [`core.mac`](/id/docs/stdlib/mac), [`core.random`](/id/docs/stdlib/random), [`core.subtle`](/id/docs/stdlib/subtle) |
| Mengenkripsi, menandatangani (Ed25519/RSA), memverifikasi X.509/JWT/OIDC/TUF/Sigstore, atau mengambil rahasia | [`core.security`](/id/docs/stdlib/security), [`ikhtisar keamanan`](/id/docs/stdlib/security/overview) |
| Membangun alat CLI, alur pipa shell (`sh#"..."`), atau antarmuka terminal interaktif | [`core.cli`](/id/docs/stdlib/cli), [`core.shell`](/id/docs/stdlib/shell), [`core.term`](/id/docs/stdlib/term) |
| Memancarkan jejak OpenTelemetry, metrik Prometheus, menangani sinyal Unix, atau memeriksa dump panik | [`core.tracing`](/id/docs/stdlib/tracing), [`core.metrics`](/id/docs/stdlib/metrics), [`core.signal`](/id/docs/stdlib/signal), [`core.diagnostics`](/id/docs/stdlib/diagnostics) |
| Menghitung aljabar linear, autodiff, tensor, SIMD portabel, atau aritmetika mata uang ISO 4217 eksak | [`core.math`](/id/docs/stdlib/math), [`core.simd`](/id/docs/stdlib/simd), [`core.money`](/id/docs/stdlib/money) |
| Membuat ID UUID/ULID/NanoID/Snowflake, menyematkan skrip Verum, atau memeriksa cog `.vbca` | [`core.id`](/id/docs/stdlib/id), [`core.script`](/id/docs/stdlib/script), [`core.cog`](/id/docs/stdlib/cog) |
| Menulis metaprogram waktu-kompilasi, bukti formal, API verifikasi, atau pemeriksaan ATS-V | [`core.meta`](/id/docs/stdlib/meta), [`core.proof`](/id/docs/stdlib/proof), [`core.verify`](/id/docs/stdlib/verify), [`core.architecture`](/id/docs/stdlib/architecture) |

## Modul tingkat atas {#top-level-modules}

`core/` menerbitkan **53 modul tingkat atas** (51 direktori modul ditambah `core/diagnostics.vr` dan `core/signal.vr`), yang dikelompokkan di bawah ini ke dalam 12 domain.

### 1. Kosakata inti & memori {#1-core-vocabulary-memory}

| Modul | Tujuan |
| --- | --- |
| [`core.base`](/id/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, protokol operator dan kapabilitas, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/id/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/id/docs/stdlib/text) | `Text` UTF-8, `Char`, `TextBuilder`, pemformatan, `Regex` Verum murni, literal bertag, pelipatan huruf (case-folding), numerik eksak ([`Decimal`](/id/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/id/docs/stdlib/mem) | Alokator CBGR (referensi generasional berbasis kapabilitas), `AllocationHeader` 32-byte, `ThinRef`/`FatRef`, kapabilitas, epoch, pointer bahaya (hazard pointers), arena |
| [`core.intrinsics`](/id/docs/stdlib/intrinsics) | Intrinsik kompilator: aritmetika, bitwise, float, memori, atomik, SIMD, runtime, dan operasi tingkat rendah khusus arsitektur `@llvm_only` |

### 2. Sistem, I/O & waktu {#2-system-i-o-time}

| Modul | Tujuan |
| --- | --- |
| [`core.sys`](/id/docs/stdlib/sys) | Bootstrap kernel V-LLSI: syscall OS langsung (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, interupsi, `embedded`/`no_runtime` |
| [`core.io`](/id/docs/stdlib/io) | Protokol `Read`/`Write`/`BufRead`, `File`, `Path`, operasi sistem berkas, stdio, proses anak |
| [`core.time`](/id/docs/stdlib/time) | `Duration`, `Instant` monotonik, `SystemTime` jam dinding |
| [`core.signal`](/id/docs/stdlib/signal) | Langganan sinyal Unix (`linux` / `macos`) asinkron (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Konkurensi, runtime & konteks {#3-concurrency-runtime-contexts}

| Modul | Tujuan |
| --- | --- |
| [`core.sync`](/id/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/id/docs/stdlib/async) | `Future`, `Task`, nursery terstruktur, kanal, `select`, `join`, interval/pewaktu asinkron, generator, pembatalan |
| [`core.runtime`](/id/docs/stdlib/runtime) | Profil runtime modular, eksekutor pencuri-kerja (work-stealing), utas OS dan pool utas, `ExecutionEnv`, strategi pemulihan, pohon supervisi OTP, alokator stack/arena |
| [`core.context`](/id/docs/stdlib/context) | Injeksi ketergantungan runtime yang mendukung `context`, `provide`, dan `using [...]`: cakupan, penyedia, galat konteks, kontrak layanan standar |

### 4. Jaringan & service mesh {#4-networking-service-mesh}

| Modul | Tujuan |
| --- | --- |
| [`core.net`](/id/docs/stdlib/net) | Alamat IP/CIDR, DNS, soket TCP/UDP/Unix, TLS 1.3, HTTP/1.1, [HTTP/2](/id/docs/stdlib/http2), [QUIC & HTTP/3](/id/docs/stdlib/quic-http3), WebSocket, [proxy](/id/docs/stdlib/proxy), kerangka kerja server [Weft](/id/docs/stdlib/net/weft/overview) |
| [`core.mesh`](/id/docs/stdlib/mesh) | Integrasi service-mesh tanpa proxy: klien Envoy xDS v3 (ADS) dan klien/CRD Kubernetes Gateway API v1 |

### 5. Format data, kompresi & konfigurasi {#5-data-formats-compression-configuration}

| Modul | Tujuan |
| --- | --- |
| [`core.encoding`](/id/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/id/docs/stdlib/protobuf) | Kodek format kabel Protocol Buffers dan pembaca streaming |
| [`core.compress`](/id/docs/stdlib/compress) | `Codec` terpadu atas gzip, deflate, zlib, brotli, zstd, dan lz4 |
| [`core.archive`](/id/docs/stdlib/archive) | Format kontainer (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`) yang dapat dikomposisikan di atas `core.compress` |
| [`core.configuration`](/id/docs/stdlib/configuration) | Pohon `ConfigValue` universal di seluruh TOML, YAML, JSON, INI, dan sumber lingkungan dengan konversi lintas format dan `LossPolicy` |

### 6. Basis data, caching & penyimpanan {#6-databases-caching-storage}

| Modul | Tujuan |
| --- | --- |
| [`core.database`](/id/docs/stdlib/database) | Kerangka kerja klien Spindle DB: mesin SQLite Verum murni, adaptor [PostgreSQL](/id/docs/stdlib/database-postgres), dan [MySQL](/id/docs/stdlib/database-mysql) dengan `Transaction` afin, pencadangan daring, hook, I/O BLOB, `LISTEN/NOTIFY`, dan `COPY` |
| [`core.redis`](/id/docs/stdlib/redis) | Klien RESP3, perintah bertipe, pub/sub, stream, transaksi, dan skrip Lua |
| [`core.cache`](/id/docs/stdlib/cache) | Protokol abstrak `CacheBackend` dengan adaptor memori, Redis, dan multi-tingkat |
| [`core.storage`](/id/docs/stdlib/storage) | Protokol abstrak `ObjectStore` dengan adaptor `MemoryObjectStore` aman-utas dan adaptor yang kompatibel dengan S3 (SigV4) |
| [`core.search`](/id/docs/stdlib/search) | Protokol abstrak `SearchIndex` dengan aljabar kueri berfaset, `MemorySearchIndex` aman-utas, dan adaptor Meilisearch |
| [`core.money`](/id/docs/stdlib/money) | Deskriptor `Currency` ISO 4217, aritmetika `Money` eksak satuan-minor, dan pembagian adil |

### 7. Kriptografi, keamanan & identitas {#7-cryptography-security-identity}

| Modul | Tujuan |
| --- | --- |
| [`core.hash`](/id/docs/stdlib/hash) | Intisari (digest) yang dikelompokkan berdasarkan jaminan: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/id/docs/stdlib/mac) | Autentikasi pesan berkunci: HMAC-SHA-1/256/384/512 dan Poly1305 dengan verifikasi waktu-konstan |
| [`core.random`](/id/docs/stdlib/random) | `secure` (CSPRNG platform) vs `deterministic` (PRNG yang dapat direproduksi dan distribusi) |
| [`core.subtle`](/id/docs/stdlib/subtle) | Perbandingan waktu-konstan dan penolan (zeroization) yang tahan optimasi |
| [`core.id`](/id/docs/stdlib/id) | Pengenal unik: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/id/docs/stdlib/security) | Rangkaian keamanan terkonsolidasi ([ikhtisar](/id/docs/stdlib/security/overview)): KDF (HKDF, PBKDF2), sandi simetris (AES, ChaCha20), AEAD (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, pasca-kuantum (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/log transparansi, identitas beban kerja SPIFFE, pengelola rahasia (Vault, AWS, GCP), label aliran informasi, wilayah memori, dan kapabilitas runtime |

### 8. Observabilitas & diagnostik {#8-observability-diagnostics}

| Modul | Tujuan |
| --- | --- |
| [`core.tracing`](/id/docs/stdlib/tracing) | `TraceId`/`SpanId` yang kompatibel dengan OpenTelemetry, `Span`, sampler, prosesor, eksportir, dan propagasi W3C Trace Context |
| [`core.metrics`](/id/docs/stdlib/metrics) | `Counter`, `UpDownCounter`, `Gauge`, `Histogram` bebas-kunci (lock-free), `Registry` dengan kardinalitas terbatas, pengukur EWMA, dan format teks Prometheus |
| [`core.diagnostics`](/id/docs/stdlib/diagnostics) | Payung introspeksi runtime baca-saja: `PanicReport`, `MemHeaderView`, `CallFrame`, cincin audit kapabilitas CBGR (`CapEvent`), dan `TaskInfo` asinkron |

### 9. CLI, shell & antarmuka terminal {#9-cli-shell-terminal-ui}

| Modul | Tujuan |
| --- | --- |
| [`core.cli`](/id/docs/stdlib/cli) | Penguraian argv deklaratif, argumen bertipe penyempurnaan, `AppBuilder`, bantuan adaptif, pelengkapan shell/halaman manual, kode `sysexits` |
| [`core.shell`](/id/docs/stdlib/shell) | Literal bertag `sh#"..."`, pelolosan (escaping) aman, alur pipa streaming bertipe, DSL perintah Git dan Docker, penanganan sinyal terjaga |
| [`core.term`](/id/docs/stdlib/term) | Kerangka kerja TUI 7-lapisan: I/O mentah (`termios`/`wincon`), peristiwa, gaya, perenderan sel, mesin tata letak, widget, aplikasi arsitektur Elm |

### 10. Matematika & komputasi vektor {#10-math-vector-compute}

| Modul | Tujuan |
| --- | --- |
| [`core.math`](/id/docs/stdlib/math) | Matematika Verum murni (pengganti `libm`), fungsi elementer/khusus, aljabar linear, autodiff, ODE, optimasi, tensor, jaringan saraf, teori tipe HoTT/kubikal, dan kerangka kerja formal |
| [`core.simd`](/id/docs/stdlib/simd) | Tipe dan operasi SIMD portabel: `Vec<T, N>`, `Mask<N>`, gather/scatter, reduksi, pengacakan (shuffles) |

### 11. Metapemrograman, perkakas & verifikasi {#11-metaprogramming-tooling-verification}

| Modul | Tujuan |
| --- | --- |
| [`core.meta`](/id/docs/stdlib/meta) | Pemrograman waktu-kompilasi: `TokenStream`, refleksi AST, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/id/docs/stdlib/cog) | Perkakas paket: `CogManifest` bertipe, pembaca arsip `.vbca`, amplop tanda tangan Ed25519, penyelesai ketergantungan |
| [`core.script`](/id/docs/stdlib/script) | Pembuatan skrip tertanam: mengompilasi dan mengeksekusi skrip Verum dalam proses pada interpreter VBC (bytecode Verum) |
| [`core.proof`](/id/docs/stdlib/proof) | Kode pembawa bukti (proof-carrying code), jembatan kernel, protokol refleksi, dan blok penyusun taktik |
| [`core.verify`](/id/docs/stdlib/verify) | API verifikasi kelas satu: tingkat verifikasi, upaya pembuktian, sertifikat, pemeriksaan koherensi |
| [`core.architecture`](/id/docs/stdlib/architecture) | Sistem Tipe Arsitektural (ATS-V): kosakata `@arch_module` (`Foundation`, `MsfsStratum`, `Lifecycle`), tipe kanonis, katalog anti-pola, MTAC |

### 12. Semantik formal & fondasi teori tipe {#12-formal-semantics-type-theory-foundations}

| Modul | Tujuan |
| --- | --- |
| [`core.types`](/id/docs/stdlib/types) | Kind polimorfik, teori tipe kuantitatif (QTT), dan teori tipe dua tingkat (2LTT) |
| [`core.logic`](/id/docs/stdlib/logic) | Kernel logika modal (Kripke), linear, dan pemisahan (separation logic) |
| [`core.concurrency`](/id/docs/stdlib/concurrency) | Model konkurensi bertipe: proses kalkulus-π dan tipe sesi |
| [`core.control`](/id/docs/stdlib/control) | Kontinuasi terbatas (`shift` / `reset`) |
| [`core.eval`](/id/docs/stdlib/eval) | Aljabar term call-by-push-value (CBPV) |
| [`core.action`](/id/docs/stdlib/action) | Dualitas Actic/Ontic: artikulasi, enactment, ε-primitif, monad komputasional, desain ludics, koherensi gauge |
| [`core.theory_interop`](/id/docs/stdlib/theory-interop) | Registri teori, translasi ekstensi-Kan, audit koherensi descent, dan protokol pertukaran JSON-RPC |

:::info{title="Tentang core.prelude dan core/target"}
- **`core.prelude`** didefinisikan secara sebaris (inline) di dalam `core/mod.vr` dan diimpor secara otomatis ke dalam setiap modul Verum (kecuali ditekan dengan `@no_implicit_prelude`). Modul ini mengikuti **hukum inklusi bahasa** yang ketat: hanya mengekspor ulang apa yang dibutuhkan oleh tata bahasa, pemeriksa tipe, dan `@derive(...)` (`Maybe`, `Result`, `Ordering`, protokol/operator/galat inti, model `Iterator` dan konstruktor rentang, pembantu `panic`/`assert`, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, metode primitif, koersi, `Text`, `format_debug`/`format_debug_text`, dan `List`/`Map`/`Set` langsung dari modul pendefinisi Cincin 0-nya). `print` adalah bawaan kompilator alih-alih ekspor ulang prelude, dan pustaka seperti `io`, `sync`, `time`, `math`, dan layanan `context` standar selalu di-mount secara eksplisit.
- **`target`** ditetapkan ke Cincin 1 di `core/rings.toml` untuk deskriptor target platform, sedangkan direktori `core/target/` pada disk menyimpan artefak build dan audit lokal alih-alih modul stdlib tingkat atas yang diterbitkan.
:::

## Arsitektur berlapis {#layered-architecture}

Hierarki ketergantungan pustaka standar adalah **data deklaratif yang ditegakkan pada setiap pull request**. `core/rings.toml` menetapkan setiap modul (dan submodul yang diperhalus) ke salah satu dari **9 cincin** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`), dan `scripts/ci/check_core_rings.py` memeriksa graf `mount` yang sebenarnya terhadapnya:

```sh
python3 scripts/ci/check_core_rings.py
```

Mount akar (`mount core.*;`) dihitung sebagai bergantung pada seluruh permukaan ekspor ulang di `core/mod.vr`. Cincin yang lebih rendah menggunakan mount selektif ke modul pendefinisi sehingga tidak pernah membuat tepi ke atas.

| Cincin | Nama lapisan | Anggota (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(kohesif)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(kohesif)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (termasuk `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**Hukum cincin:** sebuah modul pada cincin *N* hanya boleh bergantung pada cincin yang secara ketat berada di bawah *N*. Dua cincin ditandai *kohesif* karena ketergantungan timbal balik di dalamnya bersifat intrinsik dan bukan tidak disengaja: di Cincin 0, `Maybe` ↔ `Result` dan `base` ↔ `intrinsics` / `collections.list` membentuk satu kosakata bahasa yang tidak terpisahkan; di Cincin 1, `sync.atomic` yang didukung futex memanggil `sys` sementara inisialisasi `sys` menggunakan atomik, dan `intrinsics.lowlevel` membaca tabel fitur CPU `sys` sementara `sys` dibangun di atas intrinsik.

**Penempatan mengikuti tepi ketergantungan aktual, bukan topik:**

- **Kosakata bahasa di Cincin 0:** `collections.{list, map, set, slice}` dan `text.{text, char, binary64}` berada di Cincin 0 karena `base` dan prelude bergantung langsung padanya, sementara sisa `collections` (B-tree, deque, cache LRU, filter Bloom) dan `text` (regex, pemformat) tetap di Cincin 2.
- **Kontrak bebas-ketergantungan di Cincin 0.5:** `context.random` dan `base.serde` mendeklarasikan protokol dan tanda tangan `context` di atas tipe Cincin 0 saja, memungkinkan modul matematika dan pengodean Cincin 2 merujuknya tanpa bergantung ke atas pada layanan Cincin 3.
- **Batas platform di Cincin 1:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd` portabel, `net.addr` tingkat-nilai, dan `base.env` membentuk batas OS dan perangkat keras; `simd.bytes` pemindaian-bita tingkat lebih tinggi, `net.url`, dan `sys.interrupt` berada di Cincin 2, serta `sys.signal` berada di Cincin 3.
- **Primitif byte di Cincin 1.5:** intisari, MAC, entropi, operasi waktu-konstan, kurva, KDF (`hkdf`, `pbkdf2`), sandi, dan AEAD berada di bawah Cincin 2 dan Cincin 5 sehingga `collections`, `encoding`, `cog`, dan TLS/QUIC tidak pernah bergantung ke atas pada seluruh tumpukan `security`.
- **Layanan runtime di Cincin 3:** `runtime.thread`, `runtime.pool`, `signal`, dan `sys.signal` berada di Cincin 3 bersama `async` dan `runtime`, sementara separuh klien berjaringan (`sigstore`, `tuf`, `oidc`, `secrets`, klien pencabutan `x509`, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) berada di Cincin 5.5 di atas `net`.

Untuk hukum cincin lengkap, pengecualian yang dideklarasikan, dan aturan penegakan CI, lihat [arsitektur cincin pustaka standar](/id/docs/architecture/stdlib-ring-architecture).

## Tipe jujur-semantik — lembar contekan {#semantic-honest-types-the-cheat-sheet}

| Gunakan ini | Bukan ini (dalam bahasa lain) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (dihitung referensi secara atomik; dilacak CBGR) |
| `Cow<T>` | `Cow<T>` (peminjaman clone-on-write, dimiliki saat mutasi) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Konvensi penamaan {#naming-conventions}

- **Tipe:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Protokol:** `UpperCamelCase`, berbentuk kata kerja atau kapabilitas (`Clone`, `Display`, `Iterator`, `Read`).
- **Fungsi & metode:** `snake_case`.
- **Konstanta:** `UPPER_SNAKE_CASE`.
- **Modul:** `lower_snake_case`.

## Ketergantungan runtime dan asing {#zero-ffi}

Pustaka standar ditulis dalam Verum, dan intrinsik VBC-nya diturunkan ke penangan interpreter (Tingkat 0) atau kode target asli (Tingkat 1). Program AOT yang dihasilkan menargetkan antarmuka OS langsung tanpa ketergantungan libc di luar ABI `libSystem` macOS yang terdokumentasi: syscall langsung di Linux dan FreeBSD, `libSystem.B.dylib` di macOS, serta `kernel32.dll` + `ntdll.dll` di Windows. Beberapa jalur runtime yang dipancarkan masih memiliki pelanggaran yang tercatat terhadap batas tersebut. CLI host dan interpreter dapat menautkan pustaka OS dasar sambil tetap mandiri pada OS bersih yang didukung tanpa instalasi pihak ketiga tambahan.

Lihat [arsitektur AOT tanpa libc](/id/docs/architecture/no-libc-architecture) dan [persyaratan kompilasi silang](/id/docs/tooling/build-system#cross-compilation) untuk kontrak batas lengkapnya.

## Ketersediaan runtime dan catatan platform {#tier-specific-availability}

Seluruh **53 modul tingkat atas** dikompilasi dengan bersih ke dalam arsip `runtime.vbca` tertanam. Ketersediaan submodul individual pada waktu runtime bergantung pada gerbang OS/arsitektur target, profil runtime, dan cakupan pengikatan runtime saat ini.

### Profil runtime (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

Pustaka standar diatur di sekitar enam profil runtime:

| Profil | Eksekutor asinkron | Heap | Utas | Target umum |
| --- | --- | --- | --- | --- |
| `full` | Pencurian kerja (work-stealing) | Alokator sistem | Utas OS | Server, CLI, aplikasi desktop |
| `single_thread` | Kooperatif | Alokator sistem | Utas tunggal | WASM, host inti-tunggal |
| `no_async` | Tidak ada (I/O pemblokiran) | Alokator sistem | Utas OS | Alat batch sinkron |
| `no_heap` | Kooperatif | Stack / arena tetap | Utas tunggal | Waktu-nyata, kritis-keselamatan |
| `embedded` | Tidak ada | Stack / arena tetap | Utas tunggal | Mikrokontroler, bare metal |
| `no_runtime` (`"none"`) | Stub | Tidak ada | Utas tunggal | Berdiri sendiri / tanpa runtime OS |

:::note{title="Perilaku pemilihan profil saat ini"}
Pembuatan (bake) arsip `runtime.vbca` default mengecualikan modul `embedded` dan `none` (`no_runtime`) (`core/sys/embedded.vr` dan `core/sys/no_runtime.vr`) sembari mengompilasi profil lainnya secara bersamaan. Pemilihan profil `@cfg(runtime = "...")` kustom dari `verum.toml` atau flag CLI belum dihubungkan ke `verum build`; lihat [profil runtime](/id/docs/architecture/runtime-tiers#axis-3-runtime-profiles) untuk rinciannya.
:::

### Subpohon bergerbang platform (`@cfg`) {#platform-gated-cfg-subtrees}

| Subpohon | Gerbang | Catatan |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Hanya aliran sinyal Unix. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | Pengikatan syscall / ABI spesifik OS. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Alokator stack berdiri sendiri dan stub tanpa runtime. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Intrinsik khusus arsitektur; item `@llvm_only` memerlukan AOT Tingkat 1. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Backend terminal mentah platform. |

### Implementasi domain Verum murni dan penurunan parsial yang tersisa {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Implementasi domain Verum murni yang dikompilasi langsung ke dalam `runtime.vbca` meliputi:

- **`core.security`**: Pemasangan & tanda tangan ambang batas BLS12-381 Verum murni, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, API Beban Kerja SPIFFE (gRPC/HTTP/2 melalui soket domain Unix), dan klien rahasia.
- **`core.net`**: Tumpukan transport QUIC (`core.net.quic`) dan HTTP/3 (`core.net.h3`, `core.net.http3`) Verum murni, pembingkaian (framing), QPACK, serta lapisan rekaman/jabat tangan (handshake) TLS 1.3.
- **`core.mesh`**: Klien Envoy xDS v3 ADS Verum murni (`core.mesh.xds.client` melalui `core.net.http2` + `core.protobuf.wire`) dan klien Kubernetes REST / Gateway API v1 (`core.mesh.k8s` melalui `core.net.http1_client` + `core.net.tls` + `core.encoding.json`).

Penurunan (lowering) runtime parsial yang tersisa:

| Modul | Subpohon parsial | Status saat ini |
| --- | --- | --- |
| [`core.math`](/id/docs/stdlib/math) | [`core.math.cubical`](/id/docs/reference/meta-functions#empty-face-glue) | Pada sisi kosong (empty face) `@builtin_glue_empty` menyimpan basis global dan `@builtin_unglue` mengembalikannya. Konstruksi pada sisi tak kosong tidak didukung. |
| [`core.net`](/id/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Intrinsik jalur cepat batch-UDP OS opsional (`sendmmsg`/`recvmmsg`) masih bersifat parsial; I/O QUIC datagram tunggal standar berjalan dalam Verum murni. |

Konsultasikan [konvensi status](/id/docs/stdlib/status-convention) dan panel status masing-masing modul sebelum bergantung pada jalur backend tertentu.

## Menjelajahi stdlib {#browsing-the-stdlib}

```bash
verum doc --open                   # buat dan buka dokumentasi HTML untuk proyek saat ini
verum doc --format json            # keluaran yang dapat dibaca mesin
```

:::warning{title="Flag verum doc yang didukung"}
`verum doc` mendokumentasikan proyek saat ini (`verum.toml` + `src/`) dari komentar doc, tidak menerima argumen modul posisional, dan mendukung `--open`, `--format`, `--no-deps`, serta `--document-private-items`. Tidak ada subperintah `verum api` dan tidak ada flag `--search` pada `verum doc`. Sumber pustaka standar berada di `core/`.
:::

## Sistem lencana status stdlib {#stdlib-status-badge-system}

Panel status sebuah modul merangkum cakupan kesesuaiannya. Baca status bersama dengan rincian API serta backend dan keterbatasan yang diketahui. Hasil interpreter tidak membuktikan paritas native, dan konstruktor yang berhasil tidak membuktikan kebenaran pembersihan atau siklus hidup.

### Kata kunci status {#status-keywords}

[Konvensi status](/id/docs/stdlib/status-convention#status-keywords) mendefinisikan setiap label. `unaudited` berarti tidak ada penilaian kesesuaian yang dipublikasikan untuk permukaan tersebut; inventaris kesesuaian menyebut ini `undocumented`. `unverified` berarti tidak ada hasil lulus atau gagal yang ditegaskan.

### Rincian cakupan {#coverage-details}

Sebuah panel dapat menjelaskan API yang tercakup dan mencantumkan keterbatasan spesifik menurut area. Badan modul dan audit kesesuaian yang ditautkan menyediakan cakupan reproduksi dan eksekusi. Tabel modul membedakan deklarasi siklus hidup, cakupan backend, dan keberadaan rangkaian pengujian; hal-hal tersebut adalah fakta terpisah.

### Memperbarui status {#updating-status}

Perubahan cakupan memerlukan bukti dalam audit kesesuaian modul, diikuti oleh inventaris dan referensi ini. Label saja tidak menetapkan perilaku baru. Lihat [prosedur pembaruan](/id/docs/stdlib/status-convention#update-procedure).
