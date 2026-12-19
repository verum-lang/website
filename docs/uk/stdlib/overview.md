---
sidebar_position: 1
title: Огляд стандартної бібліотеки
description: "Документація Verum: огляд стандартної бібліотеки."
locale: "uk"
canonicalId: "stdlib/overview"
canonicalSha256: "7d6498031071e8fe"
slug: "/uk/docs/stdlib/overview"
---

# Огляд стандартної бібліотеки {#standard-library-overview}

Стандартна бібліотека Verum — `core` — написана на Verum. Вона надає
семантично чесні типи, примітиви конкурентності, ввід/вивід (I/O), мережу,
математику та чисту математичну бібліотеку на Verum (що замінює `libm` із libc).

## Шарувата архітектура {#layered-architecture}

Шарування — це не просто опис, це **дані, які примусово перевіряються**.
Файл `core/rings.toml` декларує, до якого кільця належить кожен модуль, а
`scripts/ci/check_core_rings.py` вимірює фактичний граф `mount` відносно нього
на кожному PR.

Використовуйте перевірку кілець для валідації робочої копії:

```sh
python3 scripts/ci/check_core_rings.py
```

Кореневий `mount` враховується як залежність від усього набору реекспортів у
`core/mod.vr`. Використовуйте вибіркові `mount` модулів у нижчих кільцях,
коли кореневий `mount` спричинив би висхідну залежність. Наведені нижче
декларації кілець визначають дозволений напрямок залежностей.

```
Ring 5.5  integration-client  КЛІЄНТСЬКІ частини: sigstore, tuf, oidc,
                              spiffe.workload_api, клієнти відкликання x509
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
Ring 1    platform            sys, mem, target  (зв'язне)
Ring 0    primitive           base, types, intrinsics,
                              collections.{list, map, set}, text.text  (зв'язне)
```

**Закон:** модуль у кільці N залежить лише від кілець нижче N. Кільце,
позначене як *зв'язне* (*cohesive*), — це один шар, елементи якого є взаємно
залежними за задумом: `Maybe.ok_or → Result` та `Result.ok → Maybe` є парними
перетвореннями; атомарна операція, що блокує, — це системний виклик, а шар
системних викликів не може ініціалізуватися без атомарної операції. Розрив
будь-якого з цих ребер призвів би до дублювання однієї зі сторін і нічого б не
покращив, тому зв'язність задекларовано явно, і перевірка циклів пропускає
лише ці кільця.

**Розміщення визначається вимірюванням, а не тематикою.** Читач помітить два
наслідки:

* `List`, `Map`, `Set` та `Text` розташовані в кільці 0, а не разом із
  `collections` і `text`. Вони складають словник МОВИ — `base` використовує їх
  у 384 місцях, а `collections/list.vr` залежить від `base`, що створює справжню
  взаємну залежність. Решта `collections` (`btree`, `deque`, `lru`, `bloom`) та
  `text` (`regex`, `formatter`) належить до кільця 2.
* Дайджести, MAC-и, ентропія, операції зі сталим часом, а також шифри, AEAD,
  криві та KDF розташовані в кільці 1.5, нижче за `security`. Це обчислення над
  байтами: фільтру Блума потрібен хеш, а не залежність від криптографічного
  стеку, а TLS не може зашифрувати пакет без AEAD.

Підмодулі можуть мати власне кільце, якщо кільце батьківського модуля їм не
підходить: `runtime.{thread, pool}` належать до кільця 2, оскільки `async`
ПОБУДОВАНО НА них, тоді як `runtime.{spawn, supervisor}` належать до кільця 3,
оскільки побудовані на `async`.

## Модулі верхнього рівня {#top-level-modules}

| Модуль | Призначення |
|--------|-------------|
| [`base`](/uk/docs/stdlib/base) | `Maybe`, `Result`, `Iterator`, протоколи операторів, panic, середовище |
| [`collections`](/uk/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| [`text`](/uk/docs/stdlib/text) | `Text`, `Char`, форматування, регулярні вирази, теговані літерали |
| [`mem`](/uk/docs/stdlib/mem) | алокатор CBGR (посилання з поколіннями та повноваженнями), `Heap`, `Shared`, примітиви посилань |
| [`intrinsics`](/uk/docs/stdlib/intrinsics) | інтринсики компілятора (SIMD, атомарні операції, пам'ять, CPU) |
| [`hash`](/uk/docs/stdlib/hash) | дайджести, згруповані за ГАРАНТІЯМИ: `checksum` / `fast` / `crypto` / `legacy` |
| [`mac`](/uk/docs/stdlib/mac) | автентифікація з ключем — HMAC, Poly1305 |
| [`random`](/uk/docs/stdlib/random) | `secure` (платформний CSPRNG) та `deterministic` (відтворюваний) |
| [`subtle`](/uk/docs/stdlib/subtle) | порівняння за сталий час, занулення пам'яті, що зберігається після оптимізації |
| [`id`](/uk/docs/stdlib/id) | унікальні ідентифікатори — UUID, ULID, NanoID, Snowflake |
| [`io`](/uk/docs/stdlib/io) | файли, шляхи, stdio, процеси, протоколи `Read`/`Write` |
| [`time`](/uk/docs/stdlib/time) | `Duration`, `Instant`, `SystemTime`, таймери |
| [`sys`](/uk/docs/stdlib/sys) | початкове завантаження ядра V-LLSI (прямі системні виклики) |
| [`term`](/uk/docs/stdlib/term) | 7-рівневий фреймворк TUI |
| [`async`](/uk/docs/stdlib/async) | `Future`, `Task`, `Channel`, виконавці, генератори |
| [`sync`](/uk/docs/stdlib/sync) | атомарні операції, м'ютекс, rwlock, condvar, бар'єри |
| [`runtime`](/uk/docs/stdlib/runtime) | конфігурації середовища виконання, дерева нагляду |
| [`net`](/uk/docs/stdlib/net) | TCP, UDP, HTTP, TLS, DNS |
| [`math`](/uk/docs/stdlib/math) | чиста математика на Verum (заміна libm), лінійна алгебра, автодиференціювання, тензори, нейронні мережі |
| [`simd`](/uk/docs/stdlib/simd) | переносимі типи та операції SIMD |
| [`meta`](/uk/docs/stdlib/meta) | програмування часу компіляції (токени, AST, quote, рефлексія) |
| [`proof`](/uk/docs/stdlib/proof) | код із доведенням (proof-carrying code), протокол рефлексії |
| [`theory_interop`](/uk/docs/stdlib/theory-interop) | реєстр теорій, трансляція, аудит когерентності, протокол обміну JSON-RPC |
| [`context`](/uk/docs/stdlib/context) | область видимості, провайдери, шари контекстів |
| [`security`](/uk/docs/stdlib/security) | мітки безпеки, регіони |
| [`database`](/uk/docs/stdlib/database) | SQLite («loom» — чиста реалізація на Verum), адаптери Postgres, MySQL; афінний `Transaction`, онлайн-резервування, хуки, типізовані прагми, BLOB I/O, `LISTEN/NOTIFY`, COPY |
| [`action`](/uk/docs/stdlib/action) | двоїстість AC/OC — артикуляції, втілення, ε-примітиви, монади, людика |
| [`architecture`](/uk/docs/stdlib/architecture) | архітектурна система типів ATS-V — канонічні типи, антипатерни, MTAC |
| [`archive`](/uk/docs/stdlib/archive) | tar / zip / ar / cpio під одним функтором пакування; компонується з `compress` |
| [`cache`](/uk/docs/stdlib/cache) | протокол `CacheBackend` + адаптери (наразі Redis) |
| [`cli`](/uk/docs/stdlib/cli) | типізовані протоколи аргументів, `AppBuilder`, комбінаторний парсер, коди sysexits |
| [`cog`](/uk/docs/stdlib/cog) | парсинг маніфестів, читання `.vbca`, підпис Ed25519, розв'язання залежностей |
| [`compress`](/uk/docs/stdlib/compress) | єдиний `Codec` для gzip / deflate / zlib / brotli / zstd / lz4 |
| [`concurrency`](/uk/docs/stdlib/concurrency) | процеси π-числення та сесійні типи |
| [`configuration`](/uk/docs/stdlib/configuration) | парсинг / валідація / конвертація / злиття для TOML, YAML, JSON, INI, env |
| [`control`](/uk/docs/stdlib/control) | обмежені продовження — `shift` / `reset` |
| [`encoding`](/uk/docs/stdlib/encoding) | JSON, CBOR, MessagePack, Base64, hex, PEM, JCS, varint, DER |
| [`eval`](/uk/docs/stdlib/eval) | алгебра термів call-by-push-value |
| [`logic`](/uk/docs/stdlib/logic) | модальна (Кріпке) та лінійна логіка — метатеорія, що лежить в основі сесійних типів |
| [`mesh`](/uk/docs/stdlib/mesh) | сервісна мережа (service mesh) — Envoy xDS, Kubernetes Gateway API |
| [`metrics`](/uk/docs/stdlib/metrics) | неблокувальні лічильники / вимірювачі / гістограми, текстовий формат Prometheus |
| [`money`](/uk/docs/stdlib/money) | мінімальні грошові одиниці ISO 4217, коректна валютна арифметика, справедливий поділ |
| [`protobuf`](/uk/docs/stdlib/protobuf) | канонічний дротовий формат Protocol Buffers, потоковий читач |
| [`redis`](/uk/docs/stdlib/redis) | клієнт RESP3, команди, pub/sub, потоки, транзакції, скриптинг |
| [`script`](/uk/docs/stdlib/script) | хост-програма компілює та виконує скрипти Verum у межах процесу |
| [`search`](/uk/docs/stdlib/search) | протокол `SearchIndex` + адаптери (наразі MeiliSearch) |
| [`shell`](/uk/docs/stdlib/shell) | літерали `sh#"…"`, типізовані конвеєри, DSL команд Git / Docker |
| [`storage`](/uk/docs/stdlib/storage) | протокол `ObjectStore` + адаптери (наразі S3-сумісні) |
| [`tracing`](/uk/docs/stdlib/tracing) | спани, семплери, процесори, експортери, W3C Trace Context |
| [`types`](/uk/docs/stdlib/types) | поліморфні роди, QTT, 2LTT — словник, на якому будується верифікатор |
| [`verify`](/uk/docs/stdlib/verify) | верифікація як API першого класу для коду користувача |


Таблиця пов'язує модулі бібліотеки з їхніми довідниками API. `core/target`
містить артефакти збірки, а не модуль бібліотеки.

## Семантично чесні типи — шпаргалка {#semantic-honest-types-the-cheat-sheet}

| Використовуйте це | Замість цього (в інших мовах) |
|-------------------|-------------------------------|
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K,V>` | `HashMap<K,V>`, `dict`, `std.map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K,V>` | `TreeMap<K,V>`, `std.map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (атомарний підрахунок посилань; відстежується CBGR) |
| `Cow<T>` | `Cow<T>` (позичання з копіюванням при записі, володіння при мутації) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Угоди про іменування {#naming-conventions}

- Типи: `UpperCamelCase` (`List`, `MutexGuard`).
- Протоколи: `UpperCamelCase`, дієслівного типу (`Clone`, `Display`, `Iterator`).
- Функції: `snake_case`.
- Константи: `UPPER_SNAKE_CASE`.
- Модулі: `lower_snake_case`.

## Середовище виконання та зовнішні залежності {#zero-ffi}

Сирцевий код стандартної бібліотеки написано на Verum, але її інтринсикам
усе одно потрібні реалізації в інтерпретаторі або нативному бекенді.
Згенеровані AOT-програми повинні використовувати прямі системні виклики на
Linux/FreeBSD, libSystem на macOS та kernel32/ntdll на Windows. Деякі шляхи
емітованого середовища виконання все ще порушують цю межу без libc (zero-libc).
Хостовий CLI та інтерпретатор можуть використовувати libc й інші базові
системні бібліотеки, але повинні працювати на чистій підтримуваній ОС без
окремо встановлених сторонніх залежностей. Написання API на Verum саме по собі
не гарантує дотримання вимог до залежностей жодного з цих артефактів.

Див. [статус AOT без libc та вимоги до сумісності з хостом](/uk/docs/architecture/no-libc-architecture)
і [вимоги до кроскомпіляції](/uk/docs/tooling/build-system#cross-compilation).
Інструменти збірки компілятора, залежності розгортання на хості, вхідні дані
лінкування AOT та явно запитані зовнішні бібліотеки необхідно обліковувати окремо.

## `core` та `std` — межа алокатора {#core-vs-std-the-allocator-boundary}

Стандартна бібліотека ділиться надвоє по **лінії алокатора**:

- **`core`** (це *кореневий* cog) — **без алокатора**. У ньому немає
  `Heap<T>`, немає `Shared<T>`, немає динамічного `List<T>`, немає `Text` у купі.
  Усе розміщується на стеку або в статичній пам'яті. `core` — це бібліотека,
  яку можна скомпонувати для bare-metal таргету з бюджетом образу 16 KiB.
- **`std`** (також позначається як `core.*` в імпортах) — це все інше:
  алокатор CBGR, `List`, `Map`, `Set`, `Text`, асинхронний рантайм, I/O,
  мережа, TUI, тензори. `std` залежить від `core`; `core` не залежить ні від
  чого, окрім інтринсиків компілятора.

| Можливість | У `core` | У `std` |
|------------|----------|---------|
| Примітиви (`Int`, `Float`, …) | ✓ | — |
| `Maybe<T>`, `Result<T, E>`, `Ordering` | ✓ | — |
| `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Drop`, `Send`, `Sync`, `Sized` | ✓ | — |
| Протоколи операторів (`Add`, `Sub`, …, `Try`) | ✓ | — |
| `MaybeUninit<T>`, `@intrinsic("...")` | ✓ | — |
| Обробка panic (на основі аварійного завершення) | ✓ | — |
| `Heap<T>`, `Shared<T>`, `Weak<T>` | — | ✓ |
| `List<T>`, `Text`, `Map<K,V>`, `Set<T>` | — | ✓ |
| Асинхронне середовище виконання, канали, таймери | — | ✓ |
| I/O, мережа, TLS, DNS | — | ✓ |
| `math`, `simd`, `tensor`, `gpu` | — | ✓ |

Вбудовані таргет-платформи та `no_heap` автоматично компілюються лише з `core`;
спроба виконати `mount` модуля, доступного тільки в `std`, спричиняє помилку
часу компіляції, яка прямо вказує на невідповідність профілю замість
незрозумілої помилки лінкування.

## Доступність залежно від рівня виконання {#tier-specific-availability}

Деякі можливості стандартної бібліотеки потребують відповідної підтримки від
середовища виконання:

| Тип середовища виконання | Async | Купа (Heap) | Потоки |
|--------------------------|-------|-------------|--------|
| `full` | ✓ | ✓ | ✓ |
| `single_thread` | ✓ | ✓ | 1 |
| `no_async` | компілюється в синхронний | ✓ | опційно |
| `embedded` | ні | лише стек | 1 |
| `no_runtime` | заглушки | ні | 1 |

Налаштування через `verum.toml`:

```toml
[runtime]
kind = "full"
```

## Перегляд стандартної бібліотеки {#browsing-the-stdlib}

```bash
$ verum doc --open core                # згенерувати + відкрити документацію
$ verum doc --format json              # машиночитний вивід
$ verum doc --search "Iterator"        # НЕ РЕАЛІЗОВАНО — див. примітку нижче
$ verum api --signature "fn map"       # НЕ РЕАЛІЗОВАНО — див. примітку нижче
```

:::warning{title="`verum api` не існує"}
Перевірено: `verum api --help` відповідає `error: unrecognized
subcommand`, а `verum doc --search` відповідає `error: unexpected
argument '--search' found`. Пошуку жодного виду немає.
`verum doc` генерує документацію — `--open`,
`--format`, `--no-deps`, `--document-private-items` — і це найближчий
доступний інструмент.
:::

Сирцевий код розміщено в `core/`.

## Система значків статусу стандартної бібліотеки {#stdlib-status-badge-system}

Панель статусу модуля підсумовує покриття його тестами відповідності. Читайте
статус разом із деталями API, бекендів та відомими обмеженнями. Результат
інтерпретатора не доводить паритету з нативним бекендом, а успішний
конструктор не доводить коректності очищення чи життєвого циклу.

### Ключові слова статусу {#status-keywords}

[Угода про статуси](/uk/docs/stdlib/status-convention#status-keywords)
визначає кожну мітку. `unaudited` означає, що для цієї поверхні не опубліковано
оцінки відповідності; у реєстрі відповідності це називається `undocumented`.
`unverified` означає, що не стверджується ані успішний, ані неуспішний результат.

### Деталі покриття {#coverage-details}

Панель може описувати охоплені API та перелічувати конкретні обмеження за
областями. Основний текст модуля та пов'язаний аудит відповідності містять
умови відтворення та межі виконання. Таблиці модулів розрізняють декларації
життєвого циклу, покриття бекендів і наявність набору тестів — це окремі факти.

### Оновлення статусу {#updating-status}

Зміна покриття потребує доказів в аудиті відповідності модуля, після чого
оновлюється реєстр і цей довідник. Сама лише мітка не встановлює нової
поведінки. Див. [процедуру оновлення](/uk/docs/stdlib/status-convention#update-procedure).
