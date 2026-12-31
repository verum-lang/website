---
sidebar_position: 1
title: Обзор стандартной библиотеки
description: Единая согласованная стандартная библиотека Verum — 53 модуля ядра, организованных в 9-кольцевую иерархию зависимостей, быстрый указатель по задачам, семантические типы и доступность в средах выполнения.
locale: "ru"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/ru/docs/stdlib/overview"
---

# Обзор стандартной библиотеки {#standard-library-overview}

Verum поставляет **одну** стандартную библиотеку — **`core`**, — написанную на Verum и скомпилированную во встроенный предварительно скомпилированный VBC (байткод Verum) архив (`runtime.vbca`). Разделения на `core` и `std` **нет**: базовый лексикон (`Maybe`, `Result`, `List`, `Text`), прямые системные интерфейсы ОС, структурированная конкурентность, сети, базы данных, криптография, математика на чистом Verum (заменяющая `libm` из libc) и примитивы верификации находятся в каталоге `core/`.

Вместо разделения библиотек по границе аллокатора Verum организует возможности по профилям `@cfg(runtime = "...")` (`full`, `single_thread`, `no_async`, `no_heap`, `embedded` и `no_runtime` (`"none"`)) и лениво загружает модули из `runtime.vbca` по достижимости из вашего графа `mount`.

## Быстрый старт {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // Лексикон языка (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // доступен автоматически через core.prelude; `print` является встроенной функцией компилятора.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Я хочу… — Быстрый указатель по задачам {#i-want-to-quick-task-index}

| Задача | С чего начать |
| --- | --- |
| Использовать `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, повторы, semver или glob-шаблоны | [`core.base`](/ru/docs/stdlib/base) |
| Работать с `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, LRU-кешами или графами | [`core.collections`](/ru/docs/stdlib/collections) |
| Обрабатывать UTF-8 `Text`, форматирование, регулярные выражения или точные числа `Decimal` / `BigInt` | [`core.text`](/ru/docs/stdlib/text), [`core.text.numeric.decimal`](/ru/docs/stdlib/decimal) |
| Читать/записывать файлы, работать с путями, stdio или запускать дочерние процессы | [`core.io`](/ru/docs/stdlib/io) |
| Измерять `Duration`, монотонное время `Instant` или системное время `SystemTime` | [`core.time`](/ru/docs/stdlib/time) |
| Писать структурированную конкурентность (`Future`, задачи, nursery, каналы, `select`, таймеры, генераторы) | [`core.async`](/ru/docs/stdlib/async) |
| Синхронизировать потоки (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/ru/docs/stdlib/sync) |
| Настраивать исполнители, пулы потоков, стековые/аренные аллокаторы или деревья супервизии OTP | [`core.runtime`](/ru/docs/stdlib/runtime) |
| Внедрять сервисы времени выполнения (`context`, `provide`, `using [...]`, области видимости, провайдеры) | [`core.context`](/ru/docs/stdlib/context) |
| Построить HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket или REST-сервер (Weft) | [`core.net`](/ru/docs/stdlib/net), [`core.net.weft`](/ru/docs/stdlib/net/weft/overview), [`core.net.http2`](/ru/docs/stdlib/http2), [`QUIC & HTTP/3`](/ru/docs/stdlib/quic-http3) |
| Разбирать JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf или конфигурации TOML/YAML/INI | [`core.encoding`](/ru/docs/stdlib/encoding), [`core.configuration`](/ru/docs/stdlib/configuration), [`core.protobuf`](/ru/docs/stdlib/protobuf) |
| Делать запросы к SQLite (движок на чистом Verum), PostgreSQL или MySQL с аффинными транзакциями | [`core.database`](/ru/docs/stdlib/database), [`postgres`](/ru/docs/stdlib/database-postgres), [`mysql`](/ru/docs/stdlib/database-mysql) |
| Подключаться к Redis, S3-совместимому объектному хранилищу, кешам или MeiliSearch | [`core.redis`](/ru/docs/stdlib/redis), [`core.storage`](/ru/docs/stdlib/storage), [`core.cache`](/ru/docs/stdlib/cache), [`core.search`](/ru/docs/stdlib/search) |
| Сжимать данные (`gzip`, `zstd`, `brotli`, `lz4`) или читать/создавать архивы `tar` / `zip` | [`core.compress`](/ru/docs/stdlib/compress), [`core.archive`](/ru/docs/stdlib/archive) |
| Вычислять хеши, MAC, криптостойкие/детерминированные случайные значения или сравнения за постоянное время | [`core.hash`](/ru/docs/stdlib/hash), [`core.mac`](/ru/docs/stdlib/mac), [`core.random`](/ru/docs/stdlib/random), [`core.subtle`](/ru/docs/stdlib/subtle) |
| Шифровать, подписывать (Ed25519/RSA), проверять X.509/JWT/OIDC/TUF/Sigstore или получать секреты | [`core.security`](/ru/docs/stdlib/security), [`обзор безопасности`](/ru/docs/stdlib/security/overview) |
| Создавать CLI-утилиты, конвейеры оболочки (`sh#"..."`) или интерактивные терминальные интерфейсы | [`core.cli`](/ru/docs/stdlib/cli), [`core.shell`](/ru/docs/stdlib/shell), [`core.term`](/ru/docs/stdlib/term) |
| Отправлять трассировки OpenTelemetry, метрики Prometheus, обрабатывать сигналы Unix или анализировать дампы паник | [`core.tracing`](/ru/docs/stdlib/tracing), [`core.metrics`](/ru/docs/stdlib/metrics), [`core.signal`](/ru/docs/stdlib/signal), [`core.diagnostics`](/ru/docs/stdlib/diagnostics) |
| Вычислять линейную алгебру, автодифференцирование, тензоры, переносимый SIMD или точную валютную математику ISO 4217 | [`core.math`](/ru/docs/stdlib/math), [`core.simd`](/ru/docs/stdlib/simd), [`core.money`](/ru/docs/stdlib/money) |
| Генерировать идентификаторы UUID/ULID/NanoID/Snowflake, встраивать скрипты Verum или инспектировать `.vbca`-пакеты (cogs) | [`core.id`](/ru/docs/stdlib/id), [`core.script`](/ru/docs/stdlib/script), [`core.cog`](/ru/docs/stdlib/cog) |
| Писать метапрограммы времени компиляции, формальные доказательства, API верификации или проверки ATS-V | [`core.meta`](/ru/docs/stdlib/meta), [`core.proof`](/ru/docs/stdlib/proof), [`core.verify`](/ru/docs/stdlib/verify), [`core.architecture`](/ru/docs/stdlib/architecture) |

## Модули верхнего уровня {#top-level-modules}

`core/` публикует **53 модуля верхнего уровня** (51 каталог модулей плюс `core/diagnostics.vr` и `core/signal.vr`), сгруппированных ниже в 12 доменов.

### 1. Базовый лексикон и память {#1-core-vocabulary-memory}

| Модуль | Назначение |
| --- | --- |
| [`core.base`](/ru/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, протоколы операторов и возможностей, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/ru/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/ru/docs/stdlib/text) | UTF-8 `Text`, `Char`, `TextBuilder`, форматирование, `Regex` на чистом Verum, тегированные литералы, приведение регистра, точная арифметика ([`Decimal`](/ru/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/ru/docs/stdlib/mem) | Аллокатор CBGR (ссылки с поколениями и полномочиями), 32-байтный `AllocationHeader`, `ThinRef`/`FatRef`, полномочия, эпохи, указатели опасности (hazard pointers), арены |
| [`core.intrinsics`](/ru/docs/stdlib/intrinsics) | Встроенные операции компилятора (интринсики): арифметика, битовые операции, числа с плавающей точкой, память, атомики, SIMD, среда выполнения и архитектурно-зависимые низкоуровневые операции `@llvm_only` |

### 2. Система, ввод-вывод и время {#2-system-i-o-time}

| Модуль | Назначение |
| --- | --- |
| [`core.sys`](/ru/docs/stdlib/sys) | Загрузка ядра V-LLSI: прямые системные вызовы ОС (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, прерывания, `embedded`/`no_runtime` |
| [`core.io`](/ru/docs/stdlib/io) | Протоколы `Read`/`Write`/`BufRead`, `File`, `Path`, операции с файловой системой, stdio, дочерние процессы |
| [`core.time`](/ru/docs/stdlib/time) | `Duration`, монотонное время `Instant`, системное время `SystemTime` |
| [`core.signal`](/ru/docs/stdlib/signal) | Асинхронные подписки на сигналы Unix (`linux` / `macos`) (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Конкурентность, среда выполнения и контексты {#3-concurrency-runtime-contexts}

| Модуль | Назначение |
| --- | --- |
| [`core.sync`](/ru/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/ru/docs/stdlib/async) | `Future`, `Task`, структурированные nursery, каналы, `select`, `join`, асинхронные интервалы/таймеры, генераторы, отмена |
| [`core.runtime`](/ru/docs/stdlib/runtime) | Модульные профили среды выполнения, исполнитель с захватом работы (work-stealing), потоки ОС и пул потоков, `ExecutionEnv`, стратегии восстановления, деревья супервизии OTP, стековые/аренные аллокаторы |
| [`core.context`](/ru/docs/stdlib/context) | Внедрение зависимостей во время выполнения, лежащее в основе `context`, `provide` и `using [...]`: области видимости, провайдеры, ошибки контекстов, стандартные контракты сервисов |

### 4. Сети и сервисная сетка {#4-networking-service-mesh}

| Модуль | Назначение |
| --- | --- |
| [`core.net`](/ru/docs/stdlib/net) | IP/CIDR-адреса, DNS, сокеты TCP/UDP/Unix, TLS 1.3, HTTP/1.1, [HTTP/2](/ru/docs/stdlib/http2), [QUIC & HTTP/3](/ru/docs/stdlib/quic-http3), WebSocket, [proxy](/ru/docs/stdlib/proxy), серверный фреймворк [Weft](/ru/docs/stdlib/net/weft/overview) |
| [`core.mesh`](/ru/docs/stdlib/mesh) | Интеграция с сервисной сеткой без прокси (proxyless): клиент Envoy xDS v3 (ADS) и клиент/CRD Kubernetes Gateway API v1 |

### 5. Форматы данных, сжатие и конфигурация {#5-data-formats-compression-configuration}

| Модуль | Назначение |
| --- | --- |
| [`core.encoding`](/ru/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/ru/docs/stdlib/protobuf) | Кодек бинарного формата Protocol Buffers и потоковый читатель |
| [`core.compress`](/ru/docs/stdlib/compress) | Единый `Codec` для gzip, deflate, zlib, brotli, zstd и lz4 |
| [`core.archive`](/ru/docs/stdlib/archive) | Контейнерные форматы (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`), компонуемые поверх `core.compress` |
| [`core.configuration`](/ru/docs/stdlib/configuration) | Универсальное дерево `ConfigValue` для TOML, YAML, JSON, INI и переменных окружения с кросс-форматным преобразованием и `LossPolicy` |

### 6. Базы данных, кеширование и хранилище {#6-databases-caching-storage}

| Модуль | Назначение |
| --- | --- |
| [`core.database`](/ru/docs/stdlib/database) | Клиентский фреймворк БД Spindle: движок SQLite на чистом Verum, адаптеры [PostgreSQL](/ru/docs/stdlib/database-postgres) и [MySQL](/ru/docs/stdlib/database-mysql) с аффинными `Transaction`, онлайн-резервным копированием, хуками, BLOB I/O, `LISTEN/NOTIFY` и `COPY` |
| [`core.redis`](/ru/docs/stdlib/redis) | Клиент RESP3, типизированные команды, pub/sub, потоки (streams), транзакции и скрипты Lua |
| [`core.cache`](/ru/docs/stdlib/cache) | Абстрактный протокол `CacheBackend` с адаптерами для памяти, Redis и многоуровневого кеширования |
| [`core.storage`](/ru/docs/stdlib/storage) | Абстрактный протокол `ObjectStore` с потокобезопасным адаптером `MemoryObjectStore` и S3-совместимым адаптером (SigV4) |
| [`core.search`](/ru/docs/stdlib/search) | Абстрактный протокол `SearchIndex` с фасетной алгеброй запросов, потокобезопасным `MemorySearchIndex` и адаптером Meilisearch |
| [`core.money`](/ru/docs/stdlib/money) | Дескрипторы валют ISO 4217 `Currency`, точная в минорных единицах арифметика `Money` и справедливое деление |

### 7. Криптография, безопасность и идентичность {#7-cryptography-security-identity}

| Модуль | Назначение |
| --- | --- |
| [`core.hash`](/ru/docs/stdlib/hash) | Дайджесты, сгруппированные по гарантиям: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/ru/docs/stdlib/mac) | Аутентификация сообщений с ключом: HMAC-SHA-1/256/384/512 и Poly1305 с проверкой за постоянное время |
| [`core.random`](/ru/docs/stdlib/random) | `secure` (платформенный CSPRNG) против `deterministic` (воспроизводимый PRNG и распределения) |
| [`core.subtle`](/ru/docs/stdlib/subtle) | Сравнение за постоянное время и зануление, устойчивое к оптимизациям компилятора |
| [`core.id`](/ru/docs/stdlib/id) | Уникальные идентификаторы: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/ru/docs/stdlib/security) | Консолидированный пакет безопасности ([обзор](/ru/docs/stdlib/security/overview)): KDF (HKDF, PBKDF2), симметричные шифры (AES, ChaCha20), AEAD (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, постквантовая криптография (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/журналы прозрачности, идентичность нагрузок SPIFFE, менеджеры секретов (Vault, AWS, GCP), метки информационных потоков, регионы памяти и полномочия времени выполнения |

### 8. Наблюдаемость и диагностика {#8-observability-diagnostics}

| Модуль | Назначение |
| --- | --- |
| [`core.tracing`](/ru/docs/stdlib/tracing) | Совместимые с OpenTelemetry `TraceId`/`SpanId`, `Span`, сэмплеры, процессоры, экспортёры и распространение контекста W3C Trace Context |
| [`core.metrics`](/ru/docs/stdlib/metrics) | Неблокирующие `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `Registry` с ограниченной кардинальностью, счётчики EWMA и текстовый формат Prometheus |
| [`core.diagnostics`](/ru/docs/stdlib/diagnostics) | Зонтичный модуль интроспекции среды выполнения (только для чтения): `PanicReport`, `MemHeaderView`, `CallFrame`, кольцо аудита полномочий CBGR (`CapEvent`) и асинхронный `TaskInfo` |

### 9. CLI, оболочка и терминальный интерфейс {#9-cli-shell-terminal-ui}

| Модуль | Назначение |
| --- | --- |
| [`core.cli`](/ru/docs/stdlib/cli) | Декларативный разбор argv, аргументы с типами-уточнениями, `AppBuilder`, адаптивная справка, автодополнение оболочки / man-страницы, коды `sysexits` |
| [`core.shell`](/ru/docs/stdlib/shell) | Тегированные литералы `sh#"..."`, безопасное экранирование, типизированные потоковые конвейеры, DSL для команд Git и Docker, защищённая обработка сигналов |
| [`core.term`](/ru/docs/stdlib/term) | 7-уровневый TUI-фреймворк: сырой ввод-вывод (`termios`/`wincon`), события, стилизация, поклеточный рендеринг, движок вёрстки, виджеты, приложения в архитектуре Elm |

### 10. Математика и векторные вычисления {#10-math-vector-compute}

| Модуль | Назначение |
| --- | --- |
| [`core.math`](/ru/docs/stdlib/math) | Математика на чистом Verum (замена `libm`), элементарные/специальные функции, линейная алгебра, автодифференцирование, ОДУ, оптимизация, тензоры, нейронные сети, HoTT / кубическая теория типов и формальные фреймворки |
| [`core.simd`](/ru/docs/stdlib/simd) | Переносимые типы и операции SIMD: `Vec<T, N>`, `Mask<N>`, gather/scatter, редукции, перестановки (shuffles) |

### 11. Метапрограммирование, инструментарий и верификация {#11-metaprogramming-tooling-verification}

| Модуль | Назначение |
| --- | --- |
| [`core.meta`](/ru/docs/stdlib/meta) | Программирование времени компиляции: `TokenStream`, рефлексия AST, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/ru/docs/stdlib/cog) | Инструментарий пакетов: типизированный `CogManifest`, читатель архивов `.vbca`, конверты подписей Ed25519, разрешитель зависимостей |
| [`core.script`](/ru/docs/stdlib/script) | Встраиваемые скрипты: компиляция и выполнение скриптов Verum внутри процесса на интерпретаторе VBC (байткод Verum) |
| [`core.proof`](/ru/docs/stdlib/proof) | Код с доказательствами (proof-carrying code), мост к ядру доказательств, протокол рефлексии и строительные блоки тактик |
| [`core.verify`](/ru/docs/stdlib/verify) | API верификации первого класса: уровни верификации, попытки доказательства, сертификаты, проверки согласованности |
| [`core.architecture`](/ru/docs/stdlib/architecture) | Архитектурная система типов (ATS-V): словарь `@arch_module` (`Foundation`, `MsfsStratum`, `Lifecycle`), канонические типы, каталог антипаттернов, MTAC |

### 12. Формальная семантика и основания теории типов {#12-formal-semantics-type-theory-foundations}

| Модуль | Назначение |
| --- | --- |
| [`core.types`](/ru/docs/stdlib/types) | Полиморфные кайнды (kinds), количественная теория типов (QTT) и двухуровневая теория типов (2LTT) |
| [`core.logic`](/ru/docs/stdlib/logic) | Ядра модальной (Крипке), линейной и сепарационной логики |
| [`core.concurrency`](/ru/docs/stdlib/concurrency) | Типизированные модели конкурентности: процессы π-исчисления и сеансовые типы |
| [`core.control`](/ru/docs/stdlib/control) | Ограниченные продолжения (`shift` / `reset`) |
| [`core.eval`](/ru/docs/stdlib/eval) | Алгебра термов вызова по значению-выталкиванию (Call-by-push-value, CBPV) |
| [`core.action`](/ru/docs/stdlib/action) | Дуальность Actic/Ontic: артикуляции, энактменты, ε-примитивы, вычислительные монады, дизайны лудики (ludics), калибровочная согласованность |
| [`core.theory_interop`](/ru/docs/stdlib/theory-interop) | Реестр теорий, трансляция расширением Кана, аудит согласованности спуска и протокол обмена JSON-RPC |

:::info{title="О core.prelude и core/target"}
- **`core.prelude`** определён встроенно внутри `core/mod.vr` и автоматически импортируется в каждый модуль Verum (если не подавлен с помощью `@no_implicit_prelude`). Он следует строгому **закону включения в язык**: реэкспортирует только то, что требуется грамматике, проверке типов и `@derive(...)` (`Maybe`, `Result`, `Ordering`, базовые протоколы/операторы/ошибки, модель `Iterator` и конструкторы диапазонов, вспомогательные функции `panic`/`assert`, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, методы примитивных типов, приведения, `Text`, `format_debug`/`format_debug_text`, а также `List`/`Map`/`Set` напрямую из их определяющих модулей Кольца 0). `print` является встроенной функцией компилятора, а не реэкспортом прелюдии, а такие библиотеки, как `io`, `sync`, `time`, `math` и стандартные сервисы системы контекстов (`context`), всегда подключаются явно.
- **`target`** отнесён к Кольцу 1 в `core/rings.toml` для дескрипторов целевой платформы, тогда как каталог `core/target/` на диске хранит локальные артефакты сборки и аудита и не является опубликованным модулем стандартной библиотеки верхнего уровня.
:::

## Слоистая архитектура {#layered-architecture}

Иерархия зависимостей стандартной библиотеки представляет собой **декларативные данные, принудительно проверяемые на каждом pull request**. `core/rings.toml` назначает каждому модулю (и уточнённому подмодулю) одно из **9 колец** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`), а `scripts/ci/check_core_rings.py` сверяет с ним фактический граф `mount`:

```sh
python3 scripts/ci/check_core_rings.py
```

Корневое подключение (`mount core.*;`) считается зависящим от всей поверхности реэкспорта в `core/mod.vr`. Нижние кольца используют выборочные подключения к определяющим модулям, чтобы никогда не создавать восходящих рёбер.

| Кольцо | Имя слоя | Участники (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(связное)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(связное)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (включая `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**Закон колец:** модуль в кольце *N* может зависеть только от колец строго ниже *N*. Два кольца помечены как *связные* (`cohesive`), поскольку взаимные зависимости внутри них являются внутренне присущими, а не случайными: в Кольце 0 `Maybe` ↔ `Result` и `base` ↔ `intrinsics` / `collections.list` образуют единый неразделимый лексикон языка; в Кольце 1 `sync.atomic` на базе futex вызывает `sys`, в то время как инициализация `sys` использует атомики, а `intrinsics.lowlevel` читает таблицы возможностей ЦП из `sys`, в то время как `sys` строится поверх интринсиков.

**Размещение определяется фактическими рёбрами зависимостей, а не тематикой:**

- **Лексикон языка в Кольце 0:** `collections.{list, map, set, slice}` и `text.{text, char, binary64}` находятся в Кольце 0, потому что `base` и прелюдия зависят от них напрямую, тогда как остальная часть `collections` (B-деревья, деки, LRU-кеши, фильтры Блума) и `text` (регулярные выражения, форматеры) остаются в Кольце 2.
- **Контракты без зависимостей в Кольце 0.5:** `context.random` и `base.serde` объявляют протоколы и сигнатуры `context` исключительно над типами Кольца 0, позволяя модулям математики и кодирования из Кольца 2 ссылаться на них без восходящей зависимости от сервисов Кольца 3.
- **Граница платформы в Кольце 1:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, переносимый `simd`, значения адресов `net.addr` и `base.env` образуют границу ОС и оборудования; более высокоуровневые модули байтового сканирования `simd.bytes`, `net.url` и `sys.interrupt` находятся в Кольце 2, а `sys.signal` — в Кольце 3.
- **Байтовые примитивы в Кольце 1.5:** дайджесты, MAC, энтропия, операции за постоянное время, эллиптические кривые, KDF (`hkdf`, `pbkdf2`), шифры и AEAD расположены ниже Кольца 2 и Кольца 5, чтобы `collections`, `encoding`, `cog` и TLS/QUIC никогда не зависели вверх от полного стека `security`.
- **Сервисы времени выполнения в Кольце 3:** `runtime.thread`, `runtime.pool`, `signal` и `sys.signal` находятся в Кольце 3 рядом с `async` и `runtime`, тогда как сетевые клиентские половины (`sigstore`, `tuf`, `oidc`, `secrets`, клиенты отзыва `x509`, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) расположены в Кольце 5.5 над `net`.

Полный закон колец, задекларированные исключения и правила проверки в CI описаны в разделе [архитектура колец стандартной библиотеки](/ru/docs/architecture/stdlib-ring-architecture).

## Семантически честные типы — шпаргалка {#semantic-honest-types-the-cheat-sheet}

| Используйте это | Не это (в других языках) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (с атомарным подсчётом ссылок; отслеживается CBGR) |
| `Cow<T>` | `Cow<T>` (заимствование с копированием при записи, владение при мутации) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Соглашения об именовании {#naming-conventions}

- **Типы:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Протоколы:** `UpperCamelCase`, в форме глагола или способности (`Clone`, `Display`, `Iterator`, `Read`).
- **Функции и методы:** `snake_case`.
- **Константы:** `UPPER_SNAKE_CASE`.
- **Модули:** `lower_snake_case`.

## Среда выполнения и внешние зависимости {#zero-ffi}

Стандартная библиотека написана на Verum, а её интринсики VBC (байткод Verum) понижаются в обработчики интерпретатора (Уровень 0) или в нативный целевой код (Уровень 1). Генерируемые AOT-программы обращаются к прямым интерфейсам ОС без зависимости от libc вне задокументированного ABI `libSystem` для macOS: прямые системные вызовы в Linux и FreeBSD, `libSystem.B.dylib` в macOS и `kernel32.dll` + `ntdll.dll` в Windows. В некоторых генерируемых путях среды выполнения всё ещё сохраняются зафиксированные нарушения этой границы. Хостовый CLI и интерпретатор могут линковать базовые библиотеки ОС, оставаясь самодостаточными на чистой поддерживаемой ОС без установки дополнительных сторонних библиотек.

Полный контракт границы описан в документах [архитектура AOT без libc](/ru/docs/architecture/no-libc-architecture) и [требования к кросс-компиляции](/ru/docs/tooling/build-system#cross-compilation).

## Доступность в средах выполнения и платформенные оговорки {#tier-specific-availability}

Все **53 модуля верхнего уровня** чисто компилируются во встроенный архив `runtime.vbca`. Доступность отдельных подмодулей во время выполнения зависит от условной компиляции для целевой ОС/архитектуры, профилей среды выполнения и текущего покрытия привязками среды выполнения.

### Профили среды выполнения (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

Стандартная библиотека организована вокруг шести профилей среды выполнения:

| Профиль | Асинхронный исполнитель | Куча | Потоки | Типичная цель |
| --- | --- | --- | --- | --- |
| `full` | С захватом работы (work-stealing) | Системный аллокатор | Потоки ОС | Серверы, CLI, десктопные приложения |
| `single_thread` | Кооперативный | Системный аллокатор | Один поток | WASM, одноядерные хосты |
| `no_async` | Отсутствует (блокирующий ввод-вывод) | Системный аллокатор | Потоки ОС | Синхронные пакетные утилиты |
| `no_heap` | Кооперативный | Стек / фиксированные арены | Один поток | Системы реального времени, критические к безопасности |
| `embedded` | Отсутствует | Стек / фиксированные арены | Один поток | Микроконтроллеры, bare metal |
| `no_runtime` (`"none"`) | Заглушки | Отсутствует | Один поток | Автономная среда / без среды выполнения ОС |

:::note{title="Текущее поведение выбора профиля"}
Сборка архива `runtime.vbca` по умолчанию исключает модули `embedded` и `none` (`no_runtime`) (`core/sys/embedded.vr` и `core/sys/no_runtime.vr`), компилируя остальные профили вместе. Выбор пользовательских профилей `@cfg(runtime = "...")` через `verum.toml` или флаги CLI ещё не подключён к `verum build`; подробнее см. в разделе [профили среды выполнения](/ru/docs/architecture/runtime-tiers#axis-3-runtime-profiles).
:::

### Платформенно-ограниченные (`@cfg`) поддеревья {#platform-gated-cfg-subtrees}

| Поддерево | Ограничение | Примечания |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Только потоки сигналов Unix. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | Платформенно-зависимые привязки системных вызовов / ABI. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Автономный стековый аллокатор и заглушки без среды выполнения. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Архитектурно-зависимые интринсики; элементы `@llvm_only` требуют Уровня 1 AOT. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Платформенные бэкенды сырого терминала. |

### Доменные реализации на чистом Verum и оставшиеся частичные понижения {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Реализации доменных модулей на чистом Verum, компилируемые напрямую в `runtime.vbca`, включают:

- **`core.security`**: спаривания и пороговые подписи BLS12-381, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, SPIFFE Workload API (gRPC/HTTP/2 поверх Unix-сокетов) и клиенты хранилищ секретов на чистом Verum.
- **`core.net`**: транспортные стеки QUIC (`core.net.quic`) и HTTP/3 (`core.net.h3`, `core.net.http3`), фрейминг, QPACK и уровни записей и рукопожатия TLS 1.3 на чистом Verum.
- **`core.mesh`**: клиент Envoy xDS v3 ADS (`core.mesh.xds.client` поверх `core.net.http2` + `core.protobuf.wire`) и клиент Kubernetes REST / Gateway API v1 (`core.mesh.k8s` поверх `core.net.http1_client` + `core.net.tls` + `core.encoding.json`) на чистом Verum.

Оставшиеся частичные понижения времени выполнения:

| Модуль | Частичное поддерево | Текущий статус |
| --- | --- | --- |
| [`core.math`](/ru/docs/stdlib/math) | [`core.math.cubical`](/ru/docs/reference/meta-functions#empty-face-glue) | На пустой грани `@builtin_glue_empty` сохраняет глобальное базовое значение, а `@builtin_unglue` возвращает его. Построение на непустой грани не поддерживается. |
| [`core.net`](/ru/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Опциональные интринсики ускоренного пакетного UDP-ввода-вывода ОС (`sendmmsg`/`recvmmsg`) остаются частичными; стандартный ввод-вывод одиночных дейтаграмм QUIC работает на чистом Verum. |

Перед тем как полагаться на конкретный путь бэкенда, сверяйтесь с [соглашением о статусах](/ru/docs/stdlib/status-convention) и панелью статуса каждого модуля.

## Просмотр документации стандартной библиотеки {#browsing-the-stdlib}

```bash
verum doc --open                   # сгенерировать и открыть HTML-документацию для текущего проекта
verum doc --format json            # машиночитаемый вывод
```

:::warning{title="Поддерживаемые флаги verum doc"}
`verum doc` документирует текущий проект (`verum.toml` + `src/`) из doc-комментариев, не принимает позиционного аргумента модуля и поддерживает `--open`, `--format`, `--no-deps` и `--document-private-items`. Подкоманды `verum api` и флага `--search` у `verum doc` не существует. Исходный код стандартной библиотеки находится в `core/`.
:::

## Система значков статуса стандартной библиотеки {#stdlib-status-badge-system}

Панель статуса модуля резюмирует его покрытие тестами соответствия. Читайте статус совместно с деталями API и бэкенда, а также известными ограничениями. Результат в интерпретаторе не доказывает паритета с нативным кодом, а успешная работа конструктора не доказывает корректности очистки ресурсов или жизненного цикла.

### Ключевые слова статуса {#status-keywords}

[Соглашение о статусах](/ru/docs/stdlib/status-convention#status-keywords) определяет каждую метку. `unaudited` означает, что оценка соответствия для этой поверхности не опубликована; в инвентаре соответствия это называется `undocumented`. `unverified` означает, что ни прохождение, ни падение не утверждаются.

### Подробности покрытия {#coverage-details}

Панель может описывать покрытые API и перечислять конкретные ограничения по областям. Текст страницы модуля и связанный аудит соответствия задают условия воспроизведения и область выполнения. Таблицы модулей различают объявления жизненного цикла, покрытие бэкендов и наличие набора тестов; это отдельные факты.

### Обновление статуса {#updating-status}

Изменение покрытия требует подтверждений в аудите соответствия модуля, затем в инвентаре и в этом справочнике. Сама по себе метка не устанавливает нового поведения. См. [процедуру обновления](/ru/docs/stdlib/status-convention#update-procedure).
