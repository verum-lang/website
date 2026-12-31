---
sidebar_position: 1
title: Standart Kütüphane Genel Bakış
description: "Tek ve tutarlı bir Verum standart kütüphanesi — 9 halkalı bağımlılık hiyerarşisinde düzenlenmiş 53 çekirdek modül, hızlı görev dizini, anlamsal türler ve çalışma zamanı kullanılabilirliği."
locale: "tr"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/tr/docs/stdlib/overview"
---

# Standart Kütüphane Genel Bakış {#standard-library-overview}

Verum, Verum dilinde yazılmış ve gömülü, önceden derlenmiş bir VBC arşivine (`runtime.vbca`) derlenen **tek** bir standart kütüphane — **`core`** — ile gelir. **`core` ve `std` şeklinde bir ayrım yoktur**: temel sözlük dağarcığı (`Maybe`, `Result`, `List`, `Text`), doğrudan işletim sistemi arayüzleri, yapılandırılmış eşzamanlılık, ağ iletişimi, veritabanları, kriptografi, saf-Verum matematik (`libc`'deki `libm`'in yerini alan) ve doğrulama ilkelleri tamamen `core/` altında yer alır.

Verum, kütüphaneleri bir ayırıcı (allocator) sınırına göre bölmek yerine yetenekleri `@cfg(runtime = "...")` profilleri (`full`, `single_thread`, `no_async`, `no_heap`, `embedded` ve `no_runtime` (`"none"`)) üzerinden düzenler ve modülleri `mount` grafiğinizden erişilebilirliğe göre `runtime.vbca` arşivinden tembel olarak (lazily) yükler.

## Hızlı başlangıç {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // Dil sözlük dağarcığı (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // core.prelude aracılığıyla otomatik olarak kullanılabilir; `print` bir derleyici yerleşiğidir.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Şunu yapmak istiyorum… — Hızlı Görev Dizini {#i-want-to-quick-task-index}

| Görev | Buradan başlayın |
| --- | --- |
| `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, yeniden denemeler, semver veya glob kullanmak | [`core.base`](/tr/docs/stdlib/base) |
| `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, LRU önbellekleri veya graflarla çalışmak | [`core.collections`](/tr/docs/stdlib/collections) |
| UTF-8 `Text`, biçimlendirme, düzenli ifadeler (regex) veya kesin `Decimal` / `BigInt` sayıları işlemek | [`core.text`](/tr/docs/stdlib/text), [`core.text.numeric.decimal`](/tr/docs/stdlib/decimal) |
| Dosya okumak/yazmak, yolları (path) düzenlemek, stdio kullanmak veya alt süreçler başlatmak | [`core.io`](/tr/docs/stdlib/io) |
| `Duration`, monoton `Instant` veya duvar saati `SystemTime` ölçmek | [`core.time`](/tr/docs/stdlib/time) |
| Yapılandırılmış eşzamanlılık yazmak (`Future`, görevler, yuvalar/nurseries, kanallar, `select`, zamanlayıcılar, üreteçler) | [`core.async`](/tr/docs/stdlib/async) |
| İş parçacıklarını senkronize etmek (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/tr/docs/stdlib/sync) |
| Yürütücüleri, iş parçacığı havuzlarını, yığın/arena ayırıcılarını veya OTP gözetim ağaçlarını yapılandırmak | [`core.runtime`](/tr/docs/stdlib/runtime) |
| Çalışma zamanı servislerini enjekte etmek (`context`, `provide`, `using [...]`, kapsamlar, sağlayıcılar) | [`core.context`](/tr/docs/stdlib/context) |
| Bir HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket veya REST sunucusu (Weft) oluşturmak | [`core.net`](/tr/docs/stdlib/net), [`core.net.weft`](/tr/docs/stdlib/net/weft/overview), [`core.net.http2`](/tr/docs/stdlib/http2), [`QUIC & HTTP/3`](/tr/docs/stdlib/quic-http3) |
| JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf veya TOML/YAML/INI yapılandırması ayrıştırmak | [`core.encoding`](/tr/docs/stdlib/encoding), [`core.configuration`](/tr/docs/stdlib/configuration), [`core.protobuf`](/tr/docs/stdlib/protobuf) |
| SQLite (saf-Verum motoru), PostgreSQL veya MySQL üzerinde afin işlemlerle (affine transactions) sorgu çalıştırmak | [`core.database`](/tr/docs/stdlib/database), [`postgres`](/tr/docs/stdlib/database-postgres), [`mysql`](/tr/docs/stdlib/database-mysql) |
| Redis, S3 uyumlu nesne depolama, önbellekler veya MeiliSearch'e bağlanmak | [`core.redis`](/tr/docs/stdlib/redis), [`core.storage`](/tr/docs/stdlib/storage), [`core.cache`](/tr/docs/stdlib/cache), [`core.search`](/tr/docs/stdlib/search) |
| Veri sıkıştırmak (`gzip`, `zstd`, `brotli`, `lz4`) veya `tar` / `zip` arşivlerini okumak/yazmak | [`core.compress`](/tr/docs/stdlib/compress), [`core.archive`](/tr/docs/stdlib/archive) |
| Özetler (hash), MAC'ler, güvenli/deterministik rastgele değerler veya sabit zamanlı karşılaştırmalar hesaplamak | [`core.hash`](/tr/docs/stdlib/hash), [`core.mac`](/tr/docs/stdlib/mac), [`core.random`](/tr/docs/stdlib/random), [`core.subtle`](/tr/docs/stdlib/subtle) |
| Şifreleme, imzalama (Ed25519/RSA), X.509/JWT/OIDC/TUF/Sigstore doğrulama veya gizli anahtar (secret) alma | [`core.security`](/tr/docs/stdlib/security), [`güvenliğe genel bakış`](/tr/docs/stdlib/security/overview) |
| CLI araçları, kabuk boru hatları (`sh#"..."`) veya etkileşimli terminal kullanıcı arayüzleri oluşturmak | [`core.cli`](/tr/docs/stdlib/cli), [`core.shell`](/tr/docs/stdlib/shell), [`core.term`](/tr/docs/stdlib/term) |
| OpenTelemetry izleri, Prometheus metrikleri üretmek, Unix sinyallerini işlemek veya panik dökümlerini incelemek | [`core.tracing`](/tr/docs/stdlib/tracing), [`core.metrics`](/tr/docs/stdlib/metrics), [`core.signal`](/tr/docs/stdlib/signal), [`core.diagnostics`](/tr/docs/stdlib/diagnostics) |
| Doğrusal cebir, otomatik türev (autodiff), tensörler, taşınabilir SIMD veya kesin ISO 4217 para birimi matematiği hesaplamak | [`core.math`](/tr/docs/stdlib/math), [`core.simd`](/tr/docs/stdlib/simd), [`core.money`](/tr/docs/stdlib/money) |
| UUID/ULID/NanoID/Snowflake kimlikleri üretmek, Verum betiklerini gömmek veya `.vbca` dişlilerini (cogs) incelemek | [`core.id`](/tr/docs/stdlib/id), [`core.script`](/tr/docs/stdlib/script), [`core.cog`](/tr/docs/stdlib/cog) |
| Derleme zamanı metaprogramları, biçimsel kanıtlar, doğrulama API'leri veya ATS-V denetimleri yazmak | [`core.meta`](/tr/docs/stdlib/meta), [`core.proof`](/tr/docs/stdlib/proof), [`core.verify`](/tr/docs/stdlib/verify), [`core.architecture`](/tr/docs/stdlib/architecture) |

## Üst düzey modüller {#top-level-modules}

`core/`, aşağıda 12 alan altında gruplanmış **53 üst düzey modül** (51 modül dizini ile `core/diagnostics.vr` ve `core/signal.vr`) yayımlar.

### 1. Çekirdek sözlük dağarcığı ve bellek {#1-core-vocabulary-memory}

| Modül | Amaç |
| --- | --- |
| [`core.base`](/tr/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, operatör ve yetki protokolleri, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/tr/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/tr/docs/stdlib/text) | UTF-8 `Text`, `Char`, `TextBuilder`, biçimlendirme, saf-Verum `Regex`, etiketli değişmezler, büyük/küçük harf katlama, kesin sayısallar ([`Decimal`](/tr/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/tr/docs/stdlib/mem) | CBGR ayırıcı, 32 baytlık `AllocationHeader`, `ThinRef`/`FatRef`, yetkiler, dönemler (epochs), tehlike işaretçileri (hazard pointers), arenalar |
| [`core.intrinsics`](/tr/docs/stdlib/intrinsics) | Derleyici intrinsikleri: aritmetik, bit düzeyi, kayan nokta, bellek, atomikler, SIMD, çalışma zamanı ve `@llvm_only` mimariye özgü düşük düzey işlemler |

### 2. Sistem, G/Ç ve zaman {#2-system-i-o-time}

| Modül | Amaç |
| --- | --- |
| [`core.sys`](/tr/docs/stdlib/sys) | V-LLSI çekirdek önyüklemesi: doğrudan işletim sistemi sistem çağrıları (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, kesmeler, `embedded`/`no_runtime` |
| [`core.io`](/tr/docs/stdlib/io) | `Read`/`Write`/`BufRead` protokolleri, `File`, `Path`, dosya sistemi işlemleri, stdio, alt süreçler |
| [`core.time`](/tr/docs/stdlib/time) | `Duration`, monoton `Instant`, duvar saati `SystemTime` |
| [`core.signal`](/tr/docs/stdlib/signal) | Asenkron Unix (`linux` / `macos`) sinyal abonelikleri (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Eşzamanlılık, çalışma zamanı ve bağlamlar {#3-concurrency-runtime-contexts}

| Modül | Amaç |
| --- | --- |
| [`core.sync`](/tr/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/tr/docs/stdlib/async) | `Future`, `Task`, yapılandırılmış yuvalar (nurseries), kanallar, `select`, `join`, asenkron aralıklar/zamanlayıcılar, üreteçler, iptal |
| [`core.runtime`](/tr/docs/stdlib/runtime) | Modüler çalışma zamanı profilleri, iş çalan (work-stealing) yürütücü, işletim sistemi iş parçacıkları ve iş parçacığı havuzu, `ExecutionEnv`, kurtarma stratejileri, OTP gözetim ağaçları, yığın/arena ayırıcıları |
| [`core.context`](/tr/docs/stdlib/context) | `context`, `provide` ve `using [...]` yapılarını destekleyen çalışma zamanı bağımlılık enjeksiyonu: kapsamlar, sağlayıcılar, bağlam hataları, standart servis sözleşmeleri |

### 4. Ağ iletişimi ve servis ağı (service mesh) {#4-networking-service-mesh}

| Modül | Amaç |
| --- | --- |
| [`core.net`](/tr/docs/stdlib/net) | IP/CIDR adresleri, DNS, TCP/UDP/Unix soketleri, TLS 1.3, HTTP/1.1, [HTTP/2](/tr/docs/stdlib/http2), [QUIC & HTTP/3](/tr/docs/stdlib/quic-http3), WebSocket, [proxy](/tr/docs/stdlib/proxy), [Weft](/tr/docs/stdlib/net/weft/overview) sunucu çatısı |
| [`core.mesh`](/tr/docs/stdlib/mesh) | Vekil sunucusuz (proxyless) servis ağı entegrasyonu: Envoy xDS v3 (ADS) istemcisi ve Kubernetes Gateway API v1 istemcisi/CRD'leri |

### 5. Veri biçimleri, sıkıştırma ve yapılandırma {#5-data-formats-compression-configuration}

| Modül | Amaç |
| --- | --- |
| [`core.encoding`](/tr/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/tr/docs/stdlib/protobuf) | Protocol Buffers tel biçimi (wire-format) kodeği ve akış okuyucusu |
| [`core.compress`](/tr/docs/stdlib/compress) | gzip, deflate, zlib, brotli, zstd ve lz4 üzerinde birleşik `Codec` |
| [`core.archive`](/tr/docs/stdlib/archive) | `core.compress` ile birleştirilebilen kapsayıcı biçimleri (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`) |
| [`core.configuration`](/tr/docs/stdlib/configuration) | Çapraz biçim dönüştürme ve `LossPolicy` ile TOML, YAML, JSON, INI ve ortam değişkeni kaynakları genelinde evrensel `ConfigValue` ağacı |

### 6. Veritabanları, önbellekleme ve depolama {#6-databases-caching-storage}

| Modül | Amaç |
| --- | --- |
| [`core.database`](/tr/docs/stdlib/database) | Spindle DB istemci çatısı: saf-Verum SQLite motoru, afin `Transaction`, çevrimiçi yedekleme, kancalar (hooks), BLOB G/Ç, `LISTEN/NOTIFY` ve `COPY` özellikleriyle [PostgreSQL](/tr/docs/stdlib/database-postgres) ve [MySQL](/tr/docs/stdlib/database-mysql) bağdaştırıcıları |
| [`core.redis`](/tr/docs/stdlib/redis) | RESP3 istemcisi, türlendirilmiş komutlar, pub/sub, akışlar, işlemler ve Lua betikleme |
| [`core.cache`](/tr/docs/stdlib/cache) | Bellek, Redis ve çok katmanlı bağdaştırıcılarla soyut `CacheBackend` protokolü |
| [`core.storage`](/tr/docs/stdlib/storage) | İş parçacığı güvenli `MemoryObjectStore` ve S3 uyumlu (SigV4) bağdaştırıcılarıyla soyut `ObjectStore` protokolü |
| [`core.search`](/tr/docs/stdlib/search) | Fasetli sorgu cebiri, iş parçacığı güvenli `MemorySearchIndex` ve Meilisearch bağdaştırıcısıyla soyut `SearchIndex` protokolü |
| [`core.money`](/tr/docs/stdlib/money) | ISO 4217 `Currency` tanımlayıcıları, alt birim hassasiyetinde `Money` aritmetiği ve adil bölüştürme |

### 7. Kriptografi, güvenlik ve kimlik {#7-cryptography-security-identity}

| Modül | Amaç |
| --- | --- |
| [`core.hash`](/tr/docs/stdlib/hash) | Garantiye göre gruplanmış özetler: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/tr/docs/stdlib/mac) | Anahtarlı ileti kimlik doğrulaması: sabit zamanlı doğrulamayla HMAC-SHA-1/256/384/512 ve Poly1305 |
| [`core.random`](/tr/docs/stdlib/random) | `secure` (platform CSPRNG) ve `deterministic` (yeniden üretilebilir PRNG ve dağılımlar) |
| [`core.subtle`](/tr/docs/stdlib/subtle) | Sabit zamanlı karşılaştırma ve optimizasyona dirençli sıfırlama |
| [`core.id`](/tr/docs/stdlib/id) | Benzersiz tanımlayıcılar: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/tr/docs/stdlib/security) | Konsolide güvenlik paketi ([genel bakış](/tr/docs/stdlib/security/overview)): KDF'ler (HKDF, PBKDF2), simetrik şifreler (AES, ChaCha20), AEAD'ler (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, kuantum sonrası (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/şeffaflık günlükleri, SPIFFE iş yükü kimliği, gizli anahtar yöneticileri (Vault, AWS, GCP), bilgi akışı etiketleri, bellek bölgeleri ve çalışma zamanı yetkileri |

### 8. Gözlemlenebilirlik ve tanılama {#8-observability-diagnostics}

| Modül | Amaç |
| --- | --- |
| [`core.tracing`](/tr/docs/stdlib/tracing) | OpenTelemetry uyumlu `TraceId`/`SpanId`, `Span`, örnekleyiciler, işlemciler, dışa aktarıcılar ve W3C Trace Context yayılımı |
| [`core.metrics`](/tr/docs/stdlib/metrics) | Kilitsiz `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, sınırlı kardinaliteli `Registry`, EWMA sayaçları ve Prometheus metin biçimi |
| [`core.diagnostics`](/tr/docs/stdlib/diagnostics) | Salt okunur çalışma zamanı içebakış şemsiyesi: `PanicReport`, `MemHeaderView`, `CallFrame`, CBGR yetki denetim halkası (`CapEvent`) ve asenkron `TaskInfo` |

### 9. CLI, kabuk ve terminal kullanıcı arayüzü {#9-cli-shell-terminal-ui}

| Modül | Amaç |
| --- | --- |
| [`core.cli`](/tr/docs/stdlib/cli) | Bildirimsel argv ayrıştırma, iyileştirme türleriyle donatılmış argümanlar, `AppBuilder`, uyarlanabilir yardım, kabuk tamamlamaları/man sayfaları, `sysexits` kodları |
| [`core.shell`](/tr/docs/stdlib/shell) | `sh#"..."` etiketli değişmezler, güvenli kaçış (escaping), türlendirilmiş akış boru hatları, Git ve Docker komut DSL'leri, korumalı sinyal işleme |
| [`core.term`](/tr/docs/stdlib/term) | 7 katmanlı TUI çatısı: ham G/Ç (`termios`/`wincon`), olaylar, stillendirme, hücre işleme, yerleşim motoru, bileşenler, Elm mimarisi uygulamaları |

### 10. Matematik ve vektör hesaplama {#10-math-vector-compute}

| Modül | Amaç |
| --- | --- |
| [`core.math`](/tr/docs/stdlib/math) | Saf-Verum matematik (`libm` yerine), temel/özel fonksiyonlar, doğrusal cebir, otomatik türev, ODE'ler, optimizasyon, tensörler, sinir ağları, HoTT/kübik tür kuramı ve biçimsel çerçeveler |
| [`core.simd`](/tr/docs/stdlib/simd) | Taşınabilir SIMD türleri ve işlemleri: `Vec<T, N>`, `Mask<N>`, toplama/dağıtma (gather/scatter), indirgemeler, karıştırmalar (shuffles) |

### 11. Metaprogramlama, araçlar ve doğrulama {#11-metaprogramming-tooling-verification}

| Modül | Amaç |
| --- | --- |
| [`core.meta`](/tr/docs/stdlib/meta) | Derleme zamanı programlama: `TokenStream`, AST yansıması, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/tr/docs/stdlib/cog) | Paket araçları: türlendirilmiş `CogManifest`, `.vbca` arşiv okuyucusu, Ed25519 imza zarfları, bağımlılık çözücü |
| [`core.script`](/tr/docs/stdlib/script) | Gömülü betikleme: Verum betiklerini süreç içinde VBC yorumlayıcısı üzerinde derleme ve yürütme |
| [`core.proof`](/tr/docs/stdlib/proof) | Kanıt taşıyan kod, çekirdek köprüsü, yansıma protokolü ve taktik yapı taşları |
| [`core.verify`](/tr/docs/stdlib/verify) | Birinci sınıf doğrulama API'si: doğrulama düzeyleri, kanıt girişimleri, sertifikalar, tutarlılık denetimleri |
| [`core.architecture`](/tr/docs/stdlib/architecture) | Mimari Tür Sistemi (ATS-V): `@arch_module` sözlük dağarcığı (`Foundation`, `MsfsStratum`, `Lifecycle`), kanonik türler, anti-desen kataloğu, MTAC |

### 12. Biçimsel anlambilim ve tür kuramı temelleri {#12-formal-semantics-type-theory-foundations}

| Modül | Amaç |
| --- | --- |
| [`core.types`](/tr/docs/stdlib/types) | Çok biçimli çeşitler (polymorphic kinds), nicel tür kuramı (QTT) ve iki düzeyli tür kuramı (2LTT) |
| [`core.logic`](/tr/docs/stdlib/logic) | Modal (Kripke), doğrusal ve ayrım (separation) mantığı çekirdekleri |
| [`core.concurrency`](/tr/docs/stdlib/concurrency) | Türlendirilmiş eşzamanlılık modelleri: π-kalkülüs süreçleri ve oturum türleri |
| [`core.control`](/tr/docs/stdlib/control) | Sınırlandırılmış devamlılıklar (`shift` / `reset`) |
| [`core.eval`](/tr/docs/stdlib/eval) | Değere göre itmeli çağrı (call-by-push-value / CBPV) terim cebiri |
| [`core.action`](/tr/docs/stdlib/action) | Aktik/Ontik ikiliği: eklemlenmeler (articulations), yürürlüğe koymalar (enactments), ε-ilkelleri, hesaplama monadları, ludik tasarımlar, ayar tutarlılığı (gauge coherence) |
| [`core.theory_interop`](/tr/docs/stdlib/theory-interop) | Kuram kayıt defteri, Kan uzantısı çevirisi, iniş tutarlılığı denetimi ve JSON-RPC değişim protokolü |

:::info{title="core.prelude ve core/target hakkında"}
- **`core.prelude`**, `core/mod.vr` içinde satır içi tanımlanır ve her Verum modülüne otomatik olarak içe aktarılır (`@no_implicit_prelude` ile bastırılmadığı sürece). Katı bir **dil kapsama yasası** izler: yalnızca dilbilgisi, tür denetleyicisi ve `@derive(...)` tarafından gereksinim duyulanları yeniden dışa aktarır (`Maybe`, `Result`, `Ordering`, çekirdek protokoller/operatörler/hatalar, `Iterator` modeli ve aralık oluşturucuları, `panic`/`assert` yardımcıları, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, ilkel yöntemler, dönüştürmeler, `Text`, `format_debug`/`format_debug_text` ve doğrudan Halka 0 tanımlayıcı modüllerinden `List`/`Map`/`Set`). `print` bir prelude yeniden dışa aktarımı değil derleyici yerleşiğidir ve `io`, `sync`, `time`, `math` gibi kütüphaneler ile standart `context` servisleri her zaman açıkça bağlanır (mount edilir).
- **`target`**, platform hedef tanımlayıcıları için `core/rings.toml` içinde Halka 1'e atanmıştır; disk üzerindeki `core/target/` dizini ise yayımlanmış bir üst düzey stdlib modülü değil, yerel derleme ve denetim yapıtlarını tutar.
:::

## Katmanlı mimari {#layered-architecture}

Standart kütüphanenin bağımlılık hiyerarşisi **her pull request üzerinde zorlanan bildirimsel veridir**. `core/rings.toml`, her modülü (ve rafine edilmiş alt modülü) **9 halkadan** birine (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) atar ve `scripts/ci/check_core_rings.py` gerçek `mount` grafiğini buna göre denetler:

```sh
python3 scripts/ci/check_core_rings.py
```

Bir kök bağlama (`mount core.*;`), `core/mod.vr` içindeki tam yeniden dışa aktarım yüzeyine bağımlı sayılır. Alt halkalar, yukarı yönlü kenarlar oluşturmamak için tanımlayıcı modüllere seçici bağlamalar kullanır.

| Halka | Katman adı | Üyeler (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(bütünleşik)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(bütünleşik)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (`runtime.thread`, `runtime.pool` dahil), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**Halka yasası:** *N* halkasındaki bir modül yalnızca kesinlikle *N*'den küçük halkalara bağımlı olabilir. İki halka *bütünleşik (cohesive)* olarak işaretlenmiştir çünkü içlerindeki karşılıklı bağımlılıklar tesadüfi değil özseldir: Halka 0'da `Maybe` ↔ `Result` ve `base` ↔ `intrinsics` / `collections.list` ayrılmaz tek bir dil sözlük dağarcığı oluşturur; Halka 1'de futex destekli `sync.atomic` `sys`'i çağırırken `sys` ilklendirmesi atomikleri kullanır ve `intrinsics.lowlevel` `sys` CPU özellik tablolarını okurken `sys` intrinsikler üzerine inşa edilir.

**Yerleşim konuya göre değil, gerçek bağımlılık kenarlarına göre yapılır:**

- **Halka 0'daki dil sözlük dağarcığı:** `collections.{list, map, set, slice}` ve `text.{text, char, binary64}`, `base` ve prelude doğrudan bunlara bağımlı olduğu için Halka 0'da yer alır; `collections`'ın geri kalanı (B-ağaçları, deque'lar, LRU önbellekler, Bloom filtreleri) ve `text` (regex, biçimlendiriciler) ise Halka 2'de kalır.
- **Halka 0.5'teki bağımlılıksız sözleşmeler:** `context.random` ve `base.serde`, yalnızca Halka 0 türleri üzerinde protokoller ve `context` imzaları bildirerek Halka 2 matematik ve kodlama modüllerinin Halka 3 servislerine yukarı yönlü bağımlı olmadan bunlara başvurmasını sağlar.
- **Halka 1'deki platform sınırı:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, taşınabilir `simd`, değer düzeyinde `net.addr` ve `base.env` işletim sistemi ve donanım sınırını oluşturur; daha üst düzey bayt tarama `simd.bytes`, `net.url` ve `sys.interrupt` Halka 2'de, `sys.signal` ise Halka 3'te yer alır.
- **Halka 1.5'teki bayt ilkelleri:** özetler, MAC'ler, entropi, sabit zamanlı işlemler, eğriler, KDF'ler (`hkdf`, `pbkdf2`), şifreler ve AEAD'ler Halka 2 ve Halka 5'in altında yer alır; böylece `collections`, `encoding`, `cog` ve TLS/QUIC hiçbir zaman tam `security` yığınına yukarı yönlü bağımlı olmaz.
- **Halka 3'teki çalışma zamanı servisleri:** `runtime.thread`, `runtime.pool`, `signal` ve `sys.signal`, `async` ve `runtime` ile birlikte Halka 3'te yer alırken ağ bağlantılı istemci yarıları (`sigstore`, `tuf`, `oidc`, `secrets`, `x509` iptal istemcileri, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) `net`'in üzerinde Halka 5.5'te bulunur.

Tam halka yasası, bildirilen istisnalar ve CI zorlama kuralları için [standart kütüphane halka mimarisine](/tr/docs/architecture/stdlib-ring-architecture) bakın.

## Anlamsal olarak dürüst türler — kopya kâğıdı {#semantic-honest-types-the-cheat-sheet}

| Bunu kullanın | Bunu değil (diğer dillerde) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (atomik referans sayımlı; CBGR izlemeli) |
| `Cow<T>` | `Cow<T>` (yazmada kopyalayan ödünç alma, değişiklikte sahiplenme) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Adlandırma kuralları {#naming-conventions}

- **Türler:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Protokoller:** `UpperCamelCase`, fiil veya yetki biçimli (`Clone`, `Display`, `Iterator`, `Read`).
- **Fonksiyonlar ve yöntemler:** `snake_case`.
- **Sabitler:** `UPPER_SNAKE_CASE`.
- **Modüller:** `lower_snake_case`.

## Çalışma zamanı ve yabancı bağımlılıklar {#zero-ffi}

Standart kütüphane Verum ile yazılmıştır ve VBC intrinsikleri yorumlayıcı işleyicilerine (Katman 0) veya yerel hedef koduna (Katman 1) indirgenir. Üretilen AOT programları, belgelenmiş macOS `libSystem` ABI'si dışında hiçbir libc bağımlılığı olmadan doğrudan işletim sistemi arayüzlerini hedefler: Linux ve FreeBSD üzerinde doğrudan sistem çağrıları, macOS üzerinde `libSystem.B.dylib` ve Windows üzerinde `kernel32.dll` + `ntdll.dll`. Üretilen bazı çalışma zamanı yollarında hâlâ bu sınırın kayıtlı ihlalleri bulunmaktadır. Konak CLI ve yorumlayıcı, ek üçüncü taraf kurulumlar olmadan temiz bir desteklenen işletim sisteminde kendi kendine yeterli kalırken temel işletim sistemi kütüphanelerine bağlanabilir.

Tam sınır sözleşmesi için [AOT libc’siz mimariye](/tr/docs/architecture/no-libc-architecture) ve [çapraz derleme gereksinimlerine](/tr/docs/tooling/build-system#cross-compilation) bakın.

## Çalışma zamanı kullanılabilirliği ve platform uyarıları {#tier-specific-availability}

**53 üst düzey modülün tamamı** gömülü `runtime.vbca` arşivine temiz bir şekilde derlenir. Tekil alt modüllerin çalışma zamanındaki kullanılabilirliği hedef OS/mimari kapılarına, çalışma zamanı profillerine ve mevcut çalışma zamanı bağlama kapsamına bağlıdır.

### Çalışma zamanı profilleri (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

Standart kütüphane altı çalışma zamanı profili etrafında düzenlenmiştir:

| Profil | Asenkron yürütücü | Yığın (Heap) | İş parçacıkları | Tipik hedef |
| --- | --- | --- | --- | --- |
| `full` | İş çalan (Work-stealing) | Sistem ayırıcısı | İşletim sistemi iş parçacıkları | Sunucular, CLI'ler, masaüstü uygulamaları |
| `single_thread` | İşbirlikçi (Cooperative) | Sistem ayırıcısı | Tek iş parçacığı | WASM, tek çekirdekli konaklar |
| `no_async` | Yok (engelleyen G/Ç) | Sistem ayırıcısı | İşletim sistemi iş parçacıkları | Eşzamanlı toplu işleme araçları |
| `no_heap` | İşbirlikçi | Yığın / sabit arenalar | Tek iş parçacığı | Gerçek zamanlı, güvenlik açısından kritik |
| `embedded` | Yok | Yığın / sabit arenalar | Tek iş parçacığı | Mikrodenetleyiciler, çıplak donanım |
| `no_runtime` (`"none"`) | Taslaklar (Stubs) | Yok | Tek iş parçacığı | Bağımsız / işletim sistemi çalışma zamansız |

:::note{title="Mevcut profil seçimi davranışı"}
Varsayılan `runtime.vbca` arşiv derlemesi, kalan profilleri birlikte derlerken `embedded` ve `none` (`no_runtime`) modüllerini (`core/sys/embedded.vr` ve `core/sys/no_runtime.vr`) hariç tutar. `verum.toml` veya CLI bayraklarından özel `@cfg(runtime = "...")` profillerini seçmek henüz `verum build` içine bağlanmamıştır; ayrıntılar için [çalışma zamanı profillerine](/tr/docs/architecture/runtime-tiers#axis-3-runtime-profiles) bakın.
:::

### Platform kapılı (`@cfg`) alt ağaçlar {#platform-gated-cfg-subtrees}

| Alt ağaç | Kapı | Notlar |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Yalnızca Unix sinyal akışları. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | İşletim sistemine özgü sistem çağrısı / ABI bağlamaları. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Bağımsız yığın ayırıcısı ve çalışma zamansız taslaklar. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Mimariye özgü intrinsikler; `@llvm_only` öğeleri Katman 1 AOT gerektirir. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Platform ham terminal arka uçları. |

### Saf-Verum alan uygulamaları ve kalan kısmi indirgemeler {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Doğrudan `runtime.vbca` içine derlenmiş saf-Verum alan uygulamaları şunları içerir:

- **`core.security`**: Saf-Verum BLS12-381 eşleştirmeleri ve eşik imzaları, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, SPIFFE Workload API (Unix alan soketleri üzerinden gRPC/HTTP/2) ve gizli anahtar istemcileri.
- **`core.net`**: Saf-Verum QUIC (`core.net.quic`) ve HTTP/3 (`core.net.h3`, `core.net.http3`) aktarım yığınları, çerçeveleme, QPACK ve TLS 1.3 kayıt/el sıkışma katmanları.
- **`core.mesh`**: Saf-Verum Envoy xDS v3 ADS istemcisi (`core.net.http2` + `core.protobuf.wire` üzerinden `core.mesh.xds.client`) ve Kubernetes REST / Gateway API v1 istemcisi (`core.net.http1_client` + `core.net.tls` + `core.encoding.json` üzerinden `core.mesh.k8s`).

Kalan kısmi çalışma zamanı indirgemeleri:

| Modül | Kısmi alt ağaç | Mevcut durum |
| --- | --- | --- |
| [`core.math`](/tr/docs/stdlib/math) | [`core.math.cubical`](/tr/docs/reference/meta-functions#empty-face-glue) | Boş yüzde `@builtin_glue_empty` genel tabanı saklar ve `@builtin_unglue` onu döndürür. Boş olmayan bir yüzde inşa desteklenmez. |
| [`core.net`](/tr/docs/stdlib/net) | `core.net.quic.transport.batch_io` | İsteğe bağlı OS toplu-UDP (`sendmmsg`/`recvmmsg`) hızlı yol intrinsikleri kısmi kalmaktadır; standart tek datagramlı QUIC G/Ç saf Verum ile çalışır. |

Belirli bir arka uç yoluna bağımlı olmadan önce [durum kuralına](/tr/docs/stdlib/status-convention) ve her modülün durum paneline başvurun.

## Standart kütüphaneye göz atma {#browsing-the-stdlib}

```bash
verum doc --open                   # geçerli proje için HTML belgelerini üret ve aç
verum doc --format json            # makine tarafından okunabilir çıktı
```

:::warning{title="Desteklenen verum doc bayrakları"}
`verum doc`, geçerli projeyi (`verum.toml` + `src/`) belge yorumlarından belgeler, konumsal modül argümanı kabul etmez ve `--open`, `--format`, `--no-deps` ile `--document-private-items` seçeneklerini destekler. Bir `verum api` alt komutu ve `verum doc` üzerinde bir `--search` bayrağı yoktur. Standart kütüphane kaynağı `core/` dizininde yer alır.
:::

## Stdlib durum rozeti sistemi {#stdlib-status-badge-system}

Bir modülün durum paneli uyumluluk kapsamını özetler. Durumu API ve arka uç ayrıntıları ile bilinen sınırlamalarla birlikte okuyun. Bir yorumlayıcı sonucu yerel (native) eşitliği kanıtlamaz ve başarılı bir oluşturucu temizlik veya yaşam döngüsü doğruluğunu kanıtlamaz.

### Durum anahtar sözcükleri {#status-keywords}

[Durum kuralı](/tr/docs/stdlib/status-convention#status-keywords) her etiketi tanımlar. `unaudited`, yüzey için hiçbir uyumluluk değerlendirmesinin yayımlanmadığı anlamına gelir; uyumluluk envanteri bunu `undocumented` olarak adlandırır. `unverified`, geçen veya başarısız olan hiçbir sonucun ileri sürülmediği anlamına gelir.

### Kapsam ayrıntıları {#coverage-details}

Bir panel kapsanan API'leri açıklayabilir ve alana göre belirli sınırlamaları listeleyebilir. Modül gövdesi ve bağlantılı uyumluluk denetimi yeniden üretim ve yürütme kapsamını sağlar. Modül tabloları yaşam döngüsü bildirimlerini, arka uç kapsamını ve bir test paketinin varlığını birbirinden ayırır; bunlar ayrı olgulardır.

### Durumu güncelleme {#updating-status}

Bir kapsam değişikliği modülün uyumluluk denetiminde kanıt gerektirir; ardından envanter ve bu başvuru güncellenir. Tek başına bir etiket yeni bir davranışı doğrulamaz. [Güncelleme prosedürüne](/tr/docs/stdlib/status-convention#update-procedure) bakın.
