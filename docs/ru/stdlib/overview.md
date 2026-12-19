---
sidebar_position: 1
title: Обзор стандартной библиотеки
description: "Документация Verum: обзор стандартной библиотеки."
locale: "ru"
canonicalId: "stdlib/overview"
canonicalSha256: "7d6498031071e8fe"
slug: "/ru/docs/stdlib/overview"
---

# Обзор стандартной библиотеки {#standard-library-overview}

Стандартная библиотека Verum — `core` — написана на Verum. Она предоставляет
семантически честные типы, примитивы конкурентности, ввод-вывод, сетевой стек, математику
и математическую библиотеку на чистом Verum (заменяющую `libm` из libc).

## Слоистая архитектура {#layered-architecture}

Разделение на слои — это не просто описание, а **данные, соблюдение которых проверяется принудительно**.
`core/rings.toml` объявляет, к какому кольцу принадлежит каждый модуль, а
`scripts/ci/check_core_rings.py` сверяет фактический граф `mount`
с этим описанием на каждом PR.

Используйте проверку колец для валидации рабочей копии:

```sh
python3 scripts/ci/check_core_rings.py
```

Корневой `mount` учитывается как зависимость от полного набора реэкспортов в
`core/mod.vr`. Используйте выборочный `mount` модулей в нижних кольцах, когда корневой
`mount` привнёс бы восходящую зависимость. Объявления колец ниже
определяют допустимое направление зависимостей.

```
Ring 5.5  integration-client  клиентские половины: sigstore, tuf, oidc,
                              spiffe.workload_api, клиенты отзыва x509
Ring 5    domain              net, security, database, storage, term, cli,
                              shell, mesh, redis, search, compress, money,
                              protobuf, architecture, theory_interop
Ring 4    language-services   meta, cog, proof, verify, archive, script,
                              diagnostics
Ring 3    runtime             async, runtime, concurrency, context, control,
                              tracing, metrics, signal, cache, action, eval
Ring 2    data                collections, text, encoding, math, simd, logic,
                              io, time, sync, configuration, id
Ring 1.5  byte-primitive      hash, mac, random, subtle,
                              security.{ecc, cipher, aead, kdf}
Ring 1    platform            sys, mem, target  (связное)
Ring 0    primitive           base, types, intrinsics,
                              collections.{list, map, set}, text.text  (связное)
```

**Закон:** модуль в кольце N зависит только от колец ниже N. Кольцо,
помеченное как *связное* (cohesive), представляет собой один слой, участники которого взаимно зависимы по
замыслу: `Maybe.ok_or → Result` и `Result.ok → Maybe` являются парными
преобразованиями; блокирующий атомик — это системный вызов, а слой системных вызовов
не может инициализироваться без атомика. Разрыв любого из этих рёбер привёл бы к дублированию
одной из сторон без какой-либо пользы, поэтому связность объявляется явно, и проверка
циклов пропускает только эти кольца.

**Размещение определяется измерениями, а не тематикой.** Два следствия, которые заметит читатель:

* `List`, `Map`, `Set` и `Text` находятся в кольце 0, а не вместе с `collections`
  и `text`. Это словарь самого ЯЗЫКА: `base` использует их в
  384 местах, а `collections/list.vr` зависит от `base` — подлинная
  взаимная зависимость. Остальная часть `collections` (btree, deque, lru,
  bloom) и `text` (regex, formatter) находится в кольце 2.
* Дайджесты, MAC, энтропия, операции постоянного времени, а также шифры,
  AEAD, кривые и KDF расположены в кольце 1.5, ниже `security`. Это
  вычисления над байтами: фильтру Блума нужен хэш, а не зависимость
  от криптографического стека, а TLS не может зашифровать пакет без AEAD.

Подмодули могут иметь собственное кольцо, если кольцо родителя им не
подходит: `runtime.{thread, pool}` относятся к кольцу 2, поскольку async ПОСТРОЕН НА
них, тогда как `runtime.{spawn, supervisor}` относятся к кольцу 3, поскольку они
построены поверх async.

## Модули верхнего уровня {#top-level-modules}

| Модуль | Назначение |
|--------|------------|
| [`base`](/ru/docs/stdlib/base) | `Maybe`, `Result`, `Iterator`, протоколы операторов, паника, окружение |
| [`collections`](/ru/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| [`text`](/ru/docs/stdlib/text) | `Text`, `Char`, форматирование, регулярные выражения, тегированные литералы |
| [`mem`](/ru/docs/stdlib/mem) | Аллокатор CBGR (ссылок с поколениями и возможностями), `Heap`, `Shared`, примитивы ссылок |
| [`intrinsics`](/ru/docs/stdlib/intrinsics) | Встроенные интринсики компилятора (SIMD, атомики, память, CPU) |
| [`hash`](/ru/docs/stdlib/hash) | Дайджесты, сгруппированные по ГАРАНТИЯМ: `checksum` / `fast` / `crypto` / `legacy` |
| [`mac`](/ru/docs/stdlib/mac) | Ключевая аутентификация — HMAC, Poly1305 |
| [`random`](/ru/docs/stdlib/random) | `secure` (платформенный CSPRNG) и `deterministic` (воспроизводимый) |
| [`subtle`](/ru/docs/stdlib/subtle) | Сравнение за постоянное время, обнуление памяти, не удаляемое оптимизатором |
| [`id`](/ru/docs/stdlib/id) | Уникальные идентификаторы — UUID, ULID, NanoID, Snowflake |
| [`io`](/ru/docs/stdlib/io) | Файлы, пути, stdio, процессы, протоколы `Read`/`Write` |
| [`time`](/ru/docs/stdlib/time) | `Duration`, `Instant`, `SystemTime`, таймеры |
| [`sys`](/ru/docs/stdlib/sys) | Начальная загрузка ядра V-LLSI (прямые системные вызовы) |
| [`term`](/ru/docs/stdlib/term) | 7-уровневый TUI-фреймворк |
| [`async`](/ru/docs/stdlib/async) | `Future`, `Task`, `Channel`, исполнители, генераторы |
| [`sync`](/ru/docs/stdlib/sync) | Атомики, мьютекс, rwlock, условные переменные, барьеры |
| [`runtime`](/ru/docs/stdlib/runtime) | Конфигурации среды выполнения, деревья супервизоров |
| [`net`](/ru/docs/stdlib/net) | TCP, UDP, HTTP, TLS, DNS |
| [`math`](/ru/docs/stdlib/math) | Математика на чистом Verum (замена libm), линейная алгебра, автодифференцирование, тензоры, нейронные сети |
| [`simd`](/ru/docs/stdlib/simd) | Портативные SIMD-типы и операции |
| [`meta`](/ru/docs/stdlib/meta) | Метапрограммирование времени компиляции (токены, AST, quote, рефлексия) |
| [`proof`](/ru/docs/stdlib/proof) | Proof-carrying code, протокол рефлексии |
| [`theory_interop`](/ru/docs/stdlib/theory-interop) | Реестр теорий, трансляция, аудит когерентности, протокол обмена JSON-RPC |
| [`context`](/ru/docs/stdlib/context) | Области видимости, провайдеры, слои контекстов |
| [`security`](/ru/docs/stdlib/security) | Метки безопасности, регионы |
| [`database`](/ru/docs/stdlib/database) | SQLite («loom» — чистая реимплементация на Verum), адаптеры Postgres и MySQL; аффинная `Transaction`, онлайн-резервное копирование, хуки, типизированные прагмы, BLOB I/O, `LISTEN/NOTIFY`, COPY |
| [`action`](/ru/docs/stdlib/action) | Двойственность AC/OC — артикуляции, акты исполнения, ε-примитивы, монады, людика |
| [`architecture`](/ru/docs/stdlib/architecture) | Архитектурная система типов ATS-V — канонические типы, антипаттерны, MTAC |
| [`archive`](/ru/docs/stdlib/archive) | tar / zip / ar / cpio под единым функтором упаковки; компонуется с `compress` |
| [`cache`](/ru/docs/stdlib/cache) | Протокол `CacheBackend` + адаптеры (на сегодня Redis) |
| [`cli`](/ru/docs/stdlib/cli) | Типизированные протоколы аргументов, `AppBuilder`, комбинаторный парсер, коды sysexits |
| [`cog`](/ru/docs/stdlib/cog) | Разбор манифестов, чтение `.vbca`, подписи Ed25519, разрешение зависимостей |
| [`compress`](/ru/docs/stdlib/compress) | Единый `Codec` для gzip / deflate / zlib / brotli / zstd / lz4 |
| [`concurrency`](/ru/docs/stdlib/concurrency) | Процессы π-исчисления и сессионные типы |
| [`configuration`](/ru/docs/stdlib/configuration) | Разбор / валидация / преобразование / слияние для TOML, YAML, JSON, INI, env |
| [`control`](/ru/docs/stdlib/control) | Ограниченные продолжения — `shift` / `reset` |
| [`encoding`](/ru/docs/stdlib/encoding) | JSON, CBOR, MessagePack, Base64, hex, PEM, JCS, varint, DER |
| [`eval`](/ru/docs/stdlib/eval) | Алгебра термов call-by-push-value |
| [`logic`](/ru/docs/stdlib/logic) | Модальная (Крипке) и линейная логика — метатеория за сессионными типами |
| [`mesh`](/ru/docs/stdlib/mesh) | Сервисная сетка — Envoy xDS, Kubernetes Gateway API |
| [`metrics`](/ru/docs/stdlib/metrics) | Неблокирующие счётчики / шкалы / гистограммы, текстовый формат Prometheus |
| [`money`](/ru/docs/stdlib/money) | Минорные единицы ISO 4217, валютно-корректная арифметика, справедливое распределение |
| [`protobuf`](/ru/docs/stdlib/protobuf) | Канонический бинарный формат Protocol Buffers, потоковый читатель |
| [`redis`](/ru/docs/stdlib/redis) | Клиент RESP3, команды, pub/sub, потоки, транзакции, скрипты |
| [`script`](/ru/docs/stdlib/script) | Хост-программа компилирует и выполняет скрипты Verum в том же процессе |
| [`search`](/ru/docs/stdlib/search) | Протокол `SearchIndex` + адаптеры (на сегодня MeiliSearch) |
| [`shell`](/ru/docs/stdlib/shell) | Литералы `sh#"…"`, типизированные конвейеры, DSL команд Git / Docker |
| [`storage`](/ru/docs/stdlib/storage) | Протокол `ObjectStore` + адаптеры (на сегодня S3-совместимый) |
| [`tracing`](/ru/docs/stdlib/tracing) | Спаны, сэмплеры, обработчики, экспортёры, W3C Trace Context |
| [`types`](/ru/docs/stdlib/types) | Полиморфные роды (kinds), QTT, 2LTT — словарь, на котором строится верификатор |
| [`verify`](/ru/docs/stdlib/verify) | Верификация как первоклассный API для пользовательского кода |


Таблица связывает модули библиотеки со справочниками по их API. `core/target`
содержит артефакты сборки, а не библиотечный модуль.

## Семантически честные типы — шпаргалка {#semantic-honest-types-the-cheat-sheet}

| Используйте это | Вместо этого (в других языках) |
|-----------------|--------------------------------|
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K,V>` | `HashMap<K,V>`, `dict`, `std.map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K,V>` | `TreeMap<K,V>`, `std.map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (атомарный подсчёт ссылок; отслеживается CBGR) |
| `Cow<T>` | `Cow<T>` (заимствование с копированием при записи, владение при мутации) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Соглашения об именовании {#naming-conventions}

- Типы: `UpperCamelCase` (`List`, `MutexGuard`).
- Протоколы: `UpperCamelCase`, отглагольные или характеризующие (`Clone`, `Display`, `Iterator`).
- Функции: `snake_case`.
- Константы: `UPPER_SNAKE_CASE`.
- Модули: `lower_snake_case`.

## Среда выполнения и внешние зависимости {#zero-ffi}

Исходный код стандартной библиотеки написан на Verum, но её интринсикам всё ещё требуются
реализации в интерпретаторе или нативном бэкенде. Сгенерированные AOT-программы должны использовать
прямые системные вызовы в Linux/FreeBSD, libSystem в macOS и kernel32/ntdll в
Windows. Некоторые генерируемые пути среды выполнения всё ещё нарушают эту границу без libc.
Хостовый CLI и интерпретатор могут использовать libc и другие базовые системные
библиотеки, но должны запускаться на чистой поддерживаемой ОС без отдельно
устанавливаемых сторонних зависимостей. Написание API на Verum само по себе не
определяет зависимости ни одного из этих артефактов.

См. [статус AOT без libc и требование совместимости с хостом](/ru/docs/architecture/no-libc-architecture)
и [требования к кросс-компиляции](/ru/docs/tooling/build-system#cross-compilation).
Инструменты сборки компилятора, зависимости развёртывания на хосте, входные файлы компоновки AOT и
явно запрошенные внешние библиотеки должны учитываться отдельно.

## `core` и `std` — граница аллокатора {#core-vs-std-the-allocator-boundary}

Стандартная библиотека делится на две части по **границе аллокатора**:

- **`core`** (это *корневой* `cog`) работает **без аллокатора**. В нём нет
  `Heap<T>`, `Shared<T>`, динамического `List<T>` и `Text` в куче.
  Всё размещается на стеке или в статической памяти. `core` —
  это библиотека, которую можно слинковать под bare-metal цель с бюджетом
  образа в 16 КиБ.
- **`std`** (также записываемый как `core.*` в импортах) — это всё остальное:
  аллокатор CBGR, `List`, `Map`, `Set`, `Text`, асинхронная среда выполнения, ввод-вывод,
  сеть, TUI, тензоры. `std` зависит от `core`; `core` не зависит ни от
  чего, кроме интринсиков компилятора.

| Возможность | В `core` | В `std` |
|-------------|----------|---------|
| Примитивы (`Int`, `Float`, …) | ✓ | — |
| `Maybe<T>`, `Result<T, E>`, `Ordering` | ✓ | — |
| `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Drop`, `Send`, `Sync`, `Sized` | ✓ | — |
| Протоколы операторов (`Add`, `Sub`, …, `Try`) | ✓ | — |
| `MaybeUninit<T>`, `@intrinsic("...")` | ✓ | — |
| Обработка паники (через аварийное завершение) | ✓ | — |
| `Heap<T>`, `Shared<T>`, `Weak<T>` | — | ✓ |
| `List<T>`, `Text`, `Map<K,V>`, `Set<T>` | — | ✓ |
| Асинхронная среда выполнения, каналы, таймеры | — | ✓ |
| Ввод-вывод, сеть, TLS, DNS | — | ✓ |
| `math`, `simd`, `tensor`, `gpu` | — | ✓ |

Встраиваемые цели и цели `no_heap` автоматически компилируются только с `core`;
попытка выполнить `mount` модуля, доступного только в `std`, вызывает
ошибку времени компиляции с указанием несоответствия профиля вместо
загадочной ошибки компоновщика.

## Доступность по уровням {#tier-specific-availability}

Некоторые возможности stdlib требуют среды выполнения, которая их поддерживает:

| Тип среды выполнения | Async | Куча | Потоки |
|----------------------|-------|------|--------|
| `full` | ✓ | ✓ | ✓ |
| `single_thread` | ✓ | ✓ | 1 |
| `no_async` | компилируется в синхронный код | ✓ | опционально |
| `embedded` | нет | только стек | 1 |
| `no_runtime` | заглушки | нет | 1 |

Настраивается через `verum.toml`:

```toml
[runtime]
kind = "full"
```

## Просмотр стандартной библиотеки {#browsing-the-stdlib}

```bash
$ verum doc --open core                # сгенерировать и открыть документацию
$ verum doc --format json              # машиночитаемый вывод
$ verum doc --search "Iterator"        # НЕ РЕАЛИЗОВАНО — см. примечание ниже
$ verum api --signature "fn map"       # НЕ РЕАЛИЗОВАНО — см. примечание ниже
```

:::warning{title="`verum api` не существует"}
Проверено: `verum api --help` отвечает `error: unrecognized
subcommand`, а `verum doc --search` отвечает `error: unexpected
argument '--search' found`. Поиска любого рода
нет. `verum doc` генерирует документацию — `--open`,
`--format`, `--no-deps`, `--document-private-items` — и это ближайшее
из того, что реально поставляется.
:::

Исходный код находится в `core/`.

## Система значков статуса stdlib {#stdlib-status-badge-system}

Панель статуса модуля кратко отражает покрытие проверками соответствия. Читайте
статус вместе со сведениями об API, бэкендах и известными ограничениями.
Результат в интерпретаторе не доказывает паритета с нативным бэкендом, а успешный
конструктор не доказывает корректность очистки ресурсов или жизненного цикла.

### Ключевые слова статуса {#status-keywords}

[Соглашение о статусах](/ru/docs/stdlib/status-convention#status-keywords)
определяет каждую метку. `unaudited` означает, что оценка соответствия для этой
поверхности не опубликована; в реестре соответствия это называется `undocumented`.
`unverified` означает, что не утверждается ни успешный, ни неуспешный результат.

### Сведения о покрытии {#coverage-details}

Панель может описывать покрытые API и перечислять конкретные ограничения по
областям. Основной текст модуля и связанный с ним аудит соответствия задают
область воспроизведения и выполнения. Таблицы модулей различают объявления жизненного
цикла, покрытие бэкендами и наличие набора тестов; это отдельные факты.

### Обновление статуса {#updating-status}

Для изменения статуса покрытия требуются подтверждающие данные в аудите соответствия модуля, за которыми
следуют обновления реестра и настоящего справочника. Одна лишь метка не устанавливает нового
поведения. См. [процедуру обновления](/ru/docs/stdlib/status-convention#update-procedure).
