---
sidebar_position: 1
title: Огляд стандартної бібліотеки
description: "Єдина узгоджена стандартна бібліотека Verum — 53 основні модулі, організовані в 9-кільцеву ієрархію залежностей, швидкий покажчик завдань, семантичні типи та доступність середовища виконання."
locale: "uk"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/uk/docs/stdlib/overview"
---

# Огляд стандартної бібліотеки {#standard-library-overview}

Verum постачає **одну** стандартну бібліотеку — **`core`**, написану мовою Verum і скомпільовану у вбудований попередньо скомпільований архів VBC (`runtime.vbca`). Тут **немає поділу на `core` і `std`**: базовий словник (`Maybe`, `Result`, `List`, `Text`), прямі системні інтерфейси ОС, структурована конкурентність, мережева взаємодія, бази даних, криптографія, математика чистою мовою Verum (заміна `libm` із libc) та примітиви верифікації містяться в `core/`.

Замість поділу бібліотек за межею алокатора Verum організовує можливості за профілями `@cfg(runtime = "...")` (`full`, `single_thread`, `no_async`, `no_heap`, `embedded` і `no_runtime` (`"none"`)) та завантажує модулі ліниво з `runtime.vbca` за досяжністю з вашого графа `mount`.

## Швидкий старт {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // Словник мови (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // доступний автоматично через core.prelude; `print` є вбудованою конструкцією компілятора.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Я хочу… — швидкий покажчик завдань {#i-want-to-quick-task-index}

| Завдання | Почніть тут |
| --- | --- |
| Використовувати `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, повтори спроб, semver або glob-шаблони | [`core.base`](/uk/docs/stdlib/base) |
| Працювати з `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, LRU-кешами або графами | [`core.collections`](/uk/docs/stdlib/collections) |
| Обробляти UTF-8 `Text`, форматування, регулярні вирази або точні числа `Decimal` / `BigInt` | [`core.text`](/uk/docs/stdlib/text), [`core.text.numeric.decimal`](/uk/docs/stdlib/decimal) |
| Читати й записувати файли, працювати зі шляхами, використовувати stdio або запускати дочірні процеси | [`core.io`](/uk/docs/stdlib/io) |
| Вимірювати `Duration`, монотонний `Instant` або настінний час `SystemTime` | [`core.time`](/uk/docs/stdlib/time) |
| Писати структуровану конкурентність (`Future`, задачі, розсадники, канали, `select`, таймери, генератори) | [`core.async`](/uk/docs/stdlib/async) |
| Синхронізувати потоки (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/uk/docs/stdlib/sync) |
| Налаштовувати виконавці, пули потоків, стекові/аренні алокатори або дерева супервізії OTP | [`core.runtime`](/uk/docs/stdlib/runtime) |
| Впроваджувати сервіси часу виконання (`context`, `provide`, `using [...]`, області видимості, провайдери) | [`core.context`](/uk/docs/stdlib/context) |
| Побудувати сервер HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket або REST (Weft) | [`core.net`](/uk/docs/stdlib/net), [`core.net.weft`](/uk/docs/stdlib/net/weft/overview), [`core.net.http2`](/uk/docs/stdlib/http2), [`QUIC і HTTP/3`](/uk/docs/stdlib/quic-http3) |
| Розбирати JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf або конфігурації TOML/YAML/INI | [`core.encoding`](/uk/docs/stdlib/encoding), [`core.configuration`](/uk/docs/stdlib/configuration), [`core.protobuf`](/uk/docs/stdlib/protobuf) |
| Робити запити до SQLite (рушій чистою мовою Verum), PostgreSQL або MySQL з афінними транзакціями | [`core.database`](/uk/docs/stdlib/database), [`postgres`](/uk/docs/stdlib/database-postgres), [`mysql`](/uk/docs/stdlib/database-mysql) |
| Підключатися до Redis, S3-сумісного об'єктного сховища, кешів або MeiliSearch | [`core.redis`](/uk/docs/stdlib/redis), [`core.storage`](/uk/docs/stdlib/storage), [`core.cache`](/uk/docs/stdlib/cache), [`core.search`](/uk/docs/stdlib/search) |
| Стискати дані (`gzip`, `zstd`, `brotli`, `lz4`) або читати/записувати архіви `tar` / `zip` | [`core.compress`](/uk/docs/stdlib/compress), [`core.archive`](/uk/docs/stdlib/archive) |
| Обчислювати геші, MAC, криптографічні/детерміновані випадкові значення або порівняння за сталий час | [`core.hash`](/uk/docs/stdlib/hash), [`core.mac`](/uk/docs/stdlib/mac), [`core.random`](/uk/docs/stdlib/random), [`core.subtle`](/uk/docs/stdlib/subtle) |
| Шифрувати, підписувати (Ed25519/RSA), перевіряти X.509/JWT/OIDC/TUF/Sigstore або отримувати секрети | [`core.security`](/uk/docs/stdlib/security), [`огляд безпеки`](/uk/docs/stdlib/security/overview) |
| Створювати CLI-інструменти, конвеєри оболонки (`sh#"..."`) або інтерактивні термінальні інтерфейси | [`core.cli`](/uk/docs/stdlib/cli), [`core.shell`](/uk/docs/stdlib/shell), [`core.term`](/uk/docs/stdlib/term) |
| Видавати трасування OpenTelemetry, метрики Prometheus, обробляти сигнали Unix або інспектувати дампи паніки | [`core.tracing`](/uk/docs/stdlib/tracing), [`core.metrics`](/uk/docs/stdlib/metrics), [`core.signal`](/uk/docs/stdlib/signal), [`core.diagnostics`](/uk/docs/stdlib/diagnostics) |
| Обчислювати лінійну алгебру, автодиференціювання, тензори, портативний SIMD або точну арифметику валют ISO 4217 | [`core.math`](/uk/docs/stdlib/math), [`core.simd`](/uk/docs/stdlib/simd), [`core.money`](/uk/docs/stdlib/money) |
| Генерувати ідентифікатори UUID/ULID/NanoID/Snowflake, вбудовувати скрипти Verum або інспектувати пакунки `.vbca` | [`core.id`](/uk/docs/stdlib/id), [`core.script`](/uk/docs/stdlib/script), [`core.cog`](/uk/docs/stdlib/cog) |
| Писати метапрограми часу компіляції, формальні доведення, API верифікації або перевірки ATS-V | [`core.meta`](/uk/docs/stdlib/meta), [`core.proof`](/uk/docs/stdlib/proof), [`core.verify`](/uk/docs/stdlib/verify), [`core.architecture`](/uk/docs/stdlib/architecture) |

## Модулі верхнього рівня {#top-level-modules}

`core/` публікує **53 модулі верхнього рівня** (51 каталог модулів плюс `core/diagnostics.vr` і `core/signal.vr`), згруповані нижче в 12 доменів.

### 1. Базовий словник і пам'ять {#1-core-vocabulary-memory}

| Модуль | Призначення |
| --- | --- |
| [`core.base`](/uk/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, протоколи операторів і повноважень, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/uk/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/uk/docs/stdlib/text) | UTF-8 `Text`, `Char`, `TextBuilder`, форматування, `Regex` чистою мовою Verum, теговані літерали, згортання регістру, точні числа ([`Decimal`](/uk/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/uk/docs/stdlib/mem) | Алокатор CBGR (посилання з поколіннями та повноваженнями), 32-байтовий `AllocationHeader`, `ThinRef`/`FatRef`, повноваження, епохи, вказівники небезпеки, арени |
| [`core.intrinsics`](/uk/docs/stdlib/intrinsics) | Інтринсики компілятора: арифметика, побітові операції, числа з рухомою комою, пам'ять, атоміки, SIMD, середовище виконання та архітектурно-специфічні низькорівневі операції `@llvm_only` |

### 2. Система, ввід-вивід і час {#2-system-i-o-time}

| Модуль | Призначення |
| --- | --- |
| [`core.sys`](/uk/docs/stdlib/sys) | Початкове завантаження ядра V-LLSI: прямі системні виклики ОС (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, переривання, `embedded`/`no_runtime` |
| [`core.io`](/uk/docs/stdlib/io) | Протоколи `Read`/`Write`/`BufRead`, `File`, `Path`, операції з файловою системою, stdio, дочірні процеси |
| [`core.time`](/uk/docs/stdlib/time) | `Duration`, монотонний `Instant`, настінний час `SystemTime` |
| [`core.signal`](/uk/docs/stdlib/signal) | Асинхронні підписки на сигнали Unix (`linux` / `macos`) (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Конкурентність, середовище виконання та контексти {#3-concurrency-runtime-contexts}

| Модуль | Призначення |
| --- | --- |
| [`core.sync`](/uk/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/uk/docs/stdlib/async) | `Future`, `Task`, структуровані розсадники, канали, `select`, `join`, асинхронні інтервали/таймери, генератори, скасування |
| [`core.runtime`](/uk/docs/stdlib/runtime) | Модульні профілі середовища виконання, виконавець із перехопленням роботи (work-stealing), потоки ОС і пул потоків, `ExecutionEnv`, стратегії відновлення, дерева супервізії OTP, стекові/аренні алокатори |
| [`core.context`](/uk/docs/stdlib/context) | Впровадження залежностей часу виконання (система контекстів), що забезпечує `context`, `provide` та `using [...]`: області видимості, провайдери, помилки контексту, стандартні сервісні контракти |

### 4. Мережа та сервісна сітка {#4-networking-service-mesh}

| Модуль | Призначення |
| --- | --- |
| [`core.net`](/uk/docs/stdlib/net) | Адреси IP/CIDR, DNS, сокети TCP/UDP/Unix, TLS 1.3, HTTP/1.1, [HTTP/2](/uk/docs/stdlib/http2), [QUIC і HTTP/3](/uk/docs/stdlib/quic-http3), WebSocket, [проксі](/uk/docs/stdlib/proxy), серверний фреймворк [Weft](/uk/docs/stdlib/net/weft/overview) |
| [`core.mesh`](/uk/docs/stdlib/mesh) | Безпроксійна інтеграція із сервісною сіткою: клієнт Envoy xDS v3 (ADS) та клієнт/CRD Kubernetes Gateway API v1 |

### 5. Формати даних, стиснення та конфігурація {#5-data-formats-compression-configuration}

| Модуль | Призначення |
| --- | --- |
| [`core.encoding`](/uk/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/uk/docs/stdlib/protobuf) | Кодек дротового формату Protocol Buffers та потоковий зчитувач |
| [`core.compress`](/uk/docs/stdlib/compress) | Уніфікований `Codec` для gzip, deflate, zlib, brotli, zstd та lz4 |
| [`core.archive`](/uk/docs/stdlib/archive) | Контейнерні формати (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`), що компонуються поверх `core.compress` |
| [`core.configuration`](/uk/docs/stdlib/configuration) | Універсальне дерево `ConfigValue` для TOML, YAML, JSON, INI та джерел середовища з крос-форматним перетворенням і `LossPolicy` |

### 6. Бази даних, кешування та сховища {#6-databases-caching-storage}

| Модуль | Призначення |
| --- | --- |
| [`core.database`](/uk/docs/stdlib/database) | Клієнтський фреймворк Spindle DB: рушій SQLite чистою мовою Verum, адаптери [PostgreSQL](/uk/docs/stdlib/database-postgres) і [MySQL](/uk/docs/stdlib/database-mysql) з афінною `Transaction`, онлайн-резервним копіюванням, хуками, BLOB I/O, `LISTEN/NOTIFY` та `COPY` |
| [`core.redis`](/uk/docs/stdlib/redis) | Клієнт RESP3, типізовані команди, pub/sub, потоки, транзакції та Lua-скриптинг |
| [`core.cache`](/uk/docs/stdlib/cache) | Абстрактний протокол `CacheBackend` з адаптерами в пам'яті, Redis та багаторівневими адаптерами |
| [`core.storage`](/uk/docs/stdlib/storage) | Абстрактний протокол `ObjectStore` із потокобезпечним адаптером `MemoryObjectStore` та S3-сумісним адаптером (SigV4) |
| [`core.search`](/uk/docs/stdlib/search) | Абстрактний протокол `SearchIndex` із фасетною алгеброю запитів, потокобезпечним `MemorySearchIndex` та адаптером Meilisearch |
| [`core.money`](/uk/docs/stdlib/money) | Дескриптори валют ISO 4217 `Currency`, точна до мінімальних одиниць арифметика `Money` і справедливий розподіл |

### 7. Криптографія, безпека та ідентичність {#7-cryptography-security-identity}

| Модуль | Призначення |
| --- | --- |
| [`core.hash`](/uk/docs/stdlib/hash) | Дайджести, згруповані за гарантіями: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/uk/docs/stdlib/mac) | Автентифікація повідомлень із ключем: HMAC-SHA-1/256/384/512 та Poly1305 із перевіркою за сталий час |
| [`core.random`](/uk/docs/stdlib/random) | `secure` (платформний CSPRNG) проти `deterministic` (відтворюваний PRNG і розподіли) |
| [`core.subtle`](/uk/docs/stdlib/subtle) | Порівняння за сталий час та занулення, стійке до оптимізацій компілятора |
| [`core.id`](/uk/docs/stdlib/id) | Унікальні ідентифікатори: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/uk/docs/stdlib/security) | Консолідований набір засобів безпеки ([огляд](/uk/docs/stdlib/security/overview)): KDF (HKDF, PBKDF2), симетричні шифри (AES, ChaCha20), AEAD (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, постквантова криптографія (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/журнали прозорості, ідентичність робочих навантажень SPIFFE, менеджери секретів (Vault, AWS, GCP), мітки інформаційних потоків, області пам'яті та повноваження часу виконання |

### 8. Спостережуваність і діагностика {#8-observability-diagnostics}

| Модуль | Призначення |
| --- | --- |
| [`core.tracing`](/uk/docs/stdlib/tracing) | Сумісні з OpenTelemetry `TraceId`/`SpanId`, `Span`, семплери, процесори, експортери та поширення W3C Trace Context |
| [`core.metrics`](/uk/docs/stdlib/metrics) | Безблокувальні `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `Registry` з обмеженою кардинальністю, лічильники EWMA та текстовий формат Prometheus |
| [`core.diagnostics`](/uk/docs/stdlib/diagnostics) | Зонт інтроспекції часу виконання лише для читання: `PanicReport`, `MemHeaderView`, `CallFrame`, кільце аудиту повноважень CBGR (`CapEvent`) та асинхронний `TaskInfo` |

### 9. CLI, оболонка та термінальний інтерфейс {#9-cli-shell-terminal-ui}

| Модуль | Призначення |
| --- | --- |
| [`core.cli`](/uk/docs/stdlib/cli) | Декларативний розбір argv, аргументи з типами-уточненнями, `AppBuilder`, адаптивна довідка, автодоповнення оболонки / man-сторінки, коди `sysexits` |
| [`core.shell`](/uk/docs/stdlib/shell) | Теговані літерали `sh#"..."`, безпечне екранування, типізовані потокові конвеєри, DSL команд Git і Docker, захищена обробка сигналів |
| [`core.term`](/uk/docs/stdlib/term) | 7-рівневий TUI-фреймворк: сирий ввід-вивід (`termios`/`wincon`), події, стилізація, рендеринг комірок, рушій компонування, віджети, застосунки в архітектурі Elm |

### 10. Математика та векторні обчислення {#10-math-vector-compute}

| Модуль | Призначення |
| --- | --- |
| [`core.math`](/uk/docs/stdlib/math) | Математика чистою мовою Verum (заміна `libm`), елементарні/спеціальні функції, лінійна алгебра, автодиференціювання, ЗДР, оптимізація, тензори, нейронні мережі, HoTT/кубічна теорія типів і формальні фреймворки |
| [`core.simd`](/uk/docs/stdlib/simd) | Портативні типи та операції SIMD: `Vec<T, N>`, `Mask<N>`, gather/scatter, редукції, перестановки |

### 11. Метапрограмування, інструментарій і верифікація {#11-metaprogramming-tooling-verification}

| Модуль | Призначення |
| --- | --- |
| [`core.meta`](/uk/docs/stdlib/meta) | Програмування часу компіляції: `TokenStream`, рефлексія AST, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/uk/docs/stdlib/cog) | Інструменти пакунків: типізований `CogManifest`, зчитувач архівів `.vbca`, конверти підписів Ed25519, розв'язувач залежностей |
| [`core.script`](/uk/docs/stdlib/script) | Вбудований скриптинг: компіляція та виконання скриптів Verum у процесі на інтерпретаторі VBC (байткоду Verum) |
| [`core.proof`](/uk/docs/stdlib/proof) | Код із доказами, міст до ядра доведень, протокол рефлексії та будівельні блоки тактик |
| [`core.verify`](/uk/docs/stdlib/verify) | Повноцінний API верифікації: рівні верифікації, спроби доведення, сертифікати, перевірки узгодженості |
| [`core.architecture`](/uk/docs/stdlib/architecture) | Архітектурна система типів (ATS-V): словник `@arch_module` (`Foundation`, `MsfsStratum`, `Lifecycle`), канонічні типи, каталог антипатернів, MTAC |

### 12. Формальна семантика та основи теорії типів {#12-formal-semantics-type-theory-foundations}

| Модуль | Призначення |
| --- | --- |
| [`core.types`](/uk/docs/stdlib/types) | Поліморфні роди (kinds), кількісна теорія типів (QTT) та дворівнева теорія типів (2LTT) |
| [`core.logic`](/uk/docs/stdlib/logic) | Ядра модальної (Кріпке), лінійної логіки та логіки розділення |
| [`core.concurrency`](/uk/docs/stdlib/concurrency) | Типізовані моделі конкурентності: процеси π-числення та сесійні типи |
| [`core.control`](/uk/docs/stdlib/control) | Обмежені продовження (`shift` / `reset`) |
| [`core.eval`](/uk/docs/stdlib/eval) | Алгебра термів call-by-push-value (CBPV) |
| [`core.action`](/uk/docs/stdlib/action) | Активно-онтична дуальність: артикуляції, втілення, ε-примітиви, обчислювальні монади, конструкції людіки, калібрувальна когерентність |
| [`core.theory_interop`](/uk/docs/stdlib/theory-interop) | Реєстр теорій, переклад розширенням Кана, аудит когерентності спуску та протокол обміну JSON-RPC |

:::info{title="Про core.prelude та core/target"}
- **`core.prelude`** визначено вбудовано всередині `core/mod.vr` і автоматично імпортується в кожен модуль Verum (якщо це не вимкнено через `@no_implicit_prelude`). Він дотримується суворого **закону включення мови**: реекспортує лише те, що потрібно граматиці, перевірнику типів і `@derive(...)` (`Maybe`, `Result`, `Ordering`, базові протоколи/оператори/помилки, модель `Iterator` і конструктори діапазонів, допоміжні функції `panic`/`assert`, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, методи примітивів, приведення типів, `Text`, `format_debug`/`format_debug_text`, а також `List`/`Map`/`Set` безпосередньо з їхніх визначальних модулів Кільця 0). `print` є вбудованою конструкцією компілятора, а не реекспортом прелюдії, і такі бібліотеки, як `io`, `sync`, `time`, `math`, і стандартні сервіси `context` завжди підключаються явно.
- **`target`** віднесено до Кільця 1 у `core/rings.toml` для дескрипторів цільових платформ, тоді як каталог `core/target/` на диску містить локальні артефакти збірки та аудиту, а не опублікований модуль верхнього рівня стандартної бібліотеки.
:::

## Шарувата архітектура {#layered-architecture}

Ієрархія залежностей стандартної бібліотеки — це **декларативні дані, що примусово перевіряються на кожному pull request**. `core/rings.toml` призначає кожен модуль (і уточнений підмодуль) до одного з **9 кілець** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`), а `scripts/ci/check_core_rings.py` перевіряє фактичний граф `mount` на відповідність цій схемі:

```sh
python3 scripts/ci/check_core_rings.py
```

Кореневе підключення (`mount core.*;`) вважається залежністю від повної поверхні реекспорту в `core/mod.vr`. Нижчі кільця використовують вибіркові `mount` до визначальних модулів, щоб ніколи не створювати висхідних ребер.

| Кільце | Назва шару | Учасники (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(когезійне)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(когезійне)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (зокрема `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**Закон кілець:** модуль у кільці *N* може залежати лише від кілець, що лежать строго нижче *N*. Два кільця позначені як *когезійні*, бо взаємні залежності всередині них є невід'ємними, а не випадковими: у Кільці 0 `Maybe` ↔ `Result` і `base` ↔ `intrinsics` / `collections.list` утворюють єдиний нерозривний словник мови; у Кільці 1 `sync.atomic` на основі futex викликає `sys`, тоді як ініціалізація `sys` використовує атоміки, а `intrinsics.lowlevel` читає таблиці можливостей CPU з `sys`, тоді як `sys` будується на інтринсиках.

**Розміщення визначається фактичними ребрами залежностей, а не тематикою:**

- **Мовний словник у Кільці 0:** `collections.{list, map, set, slice}` і `text.{text, char, binary64}` розташовані в Кільці 0, оскільки `base` і прелюдія залежать від них безпосередньо, тоді як решта `collections` (B-дерева, деки, LRU-кеші, фільтри Блума) та `text` (регулярні вирази, форматувальники) залишаються в Кільці 2.
- **Контракти без залежностей у Кільці 0.5:** `context.random` і `base.serde` оголошують протоколи та сигнатури `context` виключно над типами Кільця 0, дозволяючи модулям математики та кодування з Кільця 2 посилатися на них без висхідної залежності від сервісів Кільця 3.
- **Платформна межа в Кільці 1:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, портативний `simd`, рівнево-значеннєвий `net.addr` і `base.env` утворюють межу ОС та апаратури; вищорівневе побайтове сканування `simd.bytes`, `net.url` і `sys.interrupt` розташовані в Кільці 2, а `sys.signal` — у Кільці 3.
- **Байтові примітиви в Кільці 1.5:** дайджести, MAC, ентропія, операції за сталий час, криві, KDF (`hkdf`, `pbkdf2`), шифри та AEAD розташовані нижче Кільця 2 і Кільця 5, щоб `collections`, `encoding`, `cog` і TLS/QUIC ніколи не залежали вгору від усього стека `security`.
- **Сервіси середовища виконання в Кільці 3:** `runtime.thread`, `runtime.pool`, `signal` і `sys.signal` розташовані в Кільці 3 поруч із `async` і `runtime`, тоді як мережеві клієнтські частини (`sigstore`, `tuf`, `oidc`, `secrets`, клієнти відкликання `x509`, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) перебувають у Кільці 5.5 над `net`.

Повний закон кілець, задекларовані винятки та правила CI-перевірки наведено в документі [Архітектура кілець стандартної бібліотеки](/uk/docs/architecture/stdlib-ring-architecture).

## Семантично чесні типи — шпаргалка {#semantic-honest-types-the-cheat-sheet}

| Використовуйте це | А не це (з інших мов) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (атомарний підрахунок посилань; відстежується CBGR) |
| `Cow<T>` | `Cow<T>` (запозичення copy-on-write, перехід у володіння при мутації) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Угоди про найменування {#naming-conventions}

- **Типи:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Протоколи:** `UpperCamelCase`, у формі дієслова або здатності (`Clone`, `Display`, `Iterator`, `Read`).
- **Функції та методи:** `snake_case`.
- **Константи:** `UPPER_SNAKE_CASE`.
- **Модулі:** `lower_snake_case`.

## Середовище виконання та зовнішні залежності {#zero-ffi}

Стандартна бібліотека написана мовою Verum, а її VBC-інтринсики знижуються до обробників інтерпретатора (Рівень 0) або нативного цільового коду (Рівень 1). Згенеровані AOT-програми звертаються до прямих інтерфейсів ОС без залежності від libc поза задокументованим ABI `libSystem` на macOS: прямі системні виклики в Linux та FreeBSD, `libSystem.B.dylib` у macOS і `kernel32.dll` + `ntdll.dll` у Windows. Деякі згенеровані шляхи середовища виконання досі мають зафіксовані порушення цієї межі. Хостовий CLI та інтерпретатор можуть лінкувати базові бібліотеки ОС, залишаючись самодостатніми на чистій підтримуваній ОС без додаткових сторонніх інсталяцій.

Повний контракт меж наведено в документах [Архітектура AOT без libc](/uk/docs/architecture/no-libc-architecture) та [Вимоги до крос-компіляції](/uk/docs/tooling/build-system#cross-compilation).

## Доступність у середовищі виконання та платформні застереження {#tier-specific-availability}

Усі **53 модулі верхнього рівня** чисто компілюються у вбудований архів `runtime.vbca`. Доступність окремих підмодулів під час виконання залежить від обмежувачів цільової ОС/архітектури, профілів середовища виконання та поточного покриття прив'язками середовища виконання.

### Профілі середовища виконання (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

Стандартна бібліотека організована навколо шести профілів середовища виконання:

| Профіль | Асинхронний виконавець | Купа | Потоки | Типова ціль |
| --- | --- | --- | --- | --- |
| `full` | Перехоплення роботи (work-stealing) | Системний алокатор | Потоки ОС | Сервери, CLI, десктопні застосунки |
| `single_thread` | Кооперативний | Системний алокатор | Один потік | WASM, одноядерні хости |
| `no_async` | Немає (блокувальний I/O) | Системний алокатор | Потоки ОС | Синхронні пакетні інструменти |
| `no_heap` | Кооперативний | Стек / фіксовані арени | Один потік | Системи реального часу, критичні до безпеки |
| `embedded` | Немає | Стек / фіксовані арени | Один потік | Мікроконтролери, bare metal |
| `no_runtime` (`"none"`) | Заглушки | Немає | Один потік | Автономне середовище / без ОС |

:::note{title="Поточна поведінка вибору профілю"}
Стандартне запікання архіву `runtime.vbca` виключає модулі `embedded` та `none` (`no_runtime`) (`core/sys/embedded.vr` та `core/sys/no_runtime.vr`), компілюючи решту профілів разом. Вибір користувацьких профілів `@cfg(runtime = "...")` із `verum.toml` або прапорців CLI ще не підключено до `verum build`; докладніше див. у розділі [профілі середовища виконання](/uk/docs/architecture/runtime-tiers#axis-3-runtime-profiles).
:::

### Платформно-обмежені (`@cfg`) піддерева {#platform-gated-cfg-subtrees}

| Піддерево | Обмежувач | Примітки |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Лише потоки сигналів Unix. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | Системні виклики / прив'язки ABI конкретної ОС. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Автономний стековий алокатор і заглушки без середовища виконання. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Архітектурно-специфічні інтринсики; елементи `@llvm_only` потребують Рівня 1 AOT. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Платформні бекенди сирого термінала. |

### Доменні реалізації чистою мовою Verum і решта часткових знижень {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Доменні реалізації чистою мовою Verum, скомпільовані безпосередньо в `runtime.vbca`, охоплюють:

- **`core.security`**: спарювання й порогові підписи BLS12-381, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, SPIFFE Workload API (gRPC/HTTP/2 через доменні сокети Unix) та клієнти менеджерів секретів — усе чистою мовою Verum.
- **`core.net`**: транспортні стеки QUIC (`core.net.quic`) та HTTP/3 (`core.net.h3`, `core.net.http3`), фреймінг, QPACK і рівні записів/рукостискання TLS 1.3 чистою мовою Verum.
- **`core.mesh`**: клієнт Envoy xDS v3 ADS (`core.mesh.xds.client` поверх `core.net.http2` + `core.protobuf.wire`) та клієнт Kubernetes REST / Gateway API v1 (`core.mesh.k8s` поверх `core.net.http1_client` + `core.net.tls` + `core.encoding.json`) чистою мовою Verum.

Решта часткових знижень часу виконання:

| Модуль | Часткове піддерево | Поточний стан |
| --- | --- | --- |
| [`core.math`](/uk/docs/stdlib/math) | [`core.math.cubical`](/uk/docs/reference/meta-functions#empty-face-glue) | На порожній грані `@builtin_glue_empty` зберігає глобальне базове значення, а `@builtin_unglue` повертає його. Побудова на непорожній грані не підтримується. |
| [`core.net`](/uk/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Необов'язкові інтринсики швидкого шляху пакетного UDP-вводу-виводу ОС (`sendmmsg`/`recvmmsg`) залишаються частковими; стандартний однодейтаграмний I/O QUIC працює чистою мовою Verum. |

Перш ніж покладатися на конкретний бекенд-шлях, ознайомтеся з [конвенцією статусів](/uk/docs/stdlib/status-convention) і панеллю статусу кожного модуля.

## Перегляд стандартної бібліотеки {#browsing-the-stdlib}

```bash
verum doc --open                   # згенерувати й відкрити HTML-документацію для поточного проєкту
verum doc --format json            # машиночитний вивід
```

:::warning{title="Підтримувані прапорці verum doc"}
`verum doc` документує поточний проєкт (`verum.toml` + `src/`) із doc-коментарів, не приймає позиційного аргументу модуля та підтримує `--open`, `--format`, `--no-deps` і `--document-private-items`. Підкоманди `verum api` і прапорця `--search` у `verum doc` немає. Вихідний код стандартної бібліотеки міститься в `core/`.
:::

## Система значків статусу стандартної бібліотеки {#stdlib-status-badge-system}

Панель статусу модуля підсумовує його покриття перевіркою відповідності. Читайте статус разом із деталями API та бекендів і відомими обмеженнями. Результат інтерпретатора не доводить паритету з нативним виконанням, а успішний конструктор не доводить коректності очищення чи життєвого циклу.

### Ключові слова статусу {#status-keywords}

[Конвенція статусів](/uk/docs/stdlib/status-convention#status-keywords) визначає кожну мітку. `unaudited` означає, що для поверхні не опубліковано оцінки відповідності; інвентаризація відповідності називає це `undocumented`. `unverified` означає, що не стверджується ні успішний, ні невдалий результат.

### Деталі покриття {#coverage-details}

Панель може описувати покриті API та перелічувати конкретні обмеження за сферами. Тіло модуля та пов'язаний аудит відповідності містять межі відтворення й виконання. Таблиці модулів розрізняють оголошення життєвого циклу, покриття бекендів і наявність набору тестів; це окремі факти.

### Оновлення статусу {#updating-status}

Зміна покриття потребує підтвердження в аудиті відповідності модуля, а потім в інвентаризації та цьому довіднику. Сама по собі мітка не встановлює нової поведінки. Див. [процедуру оновлення](/uk/docs/stdlib/status-convention#update-procedure).
