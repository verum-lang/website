---
sidebar_position: 21
title: Кольцевая архитектура стандартной библиотеки
description: Девятикольцевая ациклическая архитектура зависимостей Verum core/, когезивные кольца, профили среды выполнения и предварительно скомпилированный архив .vbca.
locale: "ru"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/ru/docs/architecture/stdlib-ring-architecture"
---

# Кольцевая архитектура стандартной библиотеки {#standard-library-ring-architecture}

Стандартная библиотека Verum расположена в едином многослойном дереве — `core/` — которое подчиняется машинно проверяемому закону зависимостей в `core/rings.toml` и предварительно компилируется во встроенный архив байткода VBC (байткод Verum) (`runtime.vbca`) с загружаемым по требованию сопутствующим индексом метаданных (`runtime.core_metadata`).

Каждый модуль в `core/` принадлежит одному из **девяти упорядоченных колец** — от примитивного словаря языка в кольце `0` до клиентов интеграции с удалёнными сервисами в кольце `5.5`. Управляющий закон прост:

> **Модуль в кольце `N` может зависеть только от колец `< N` либо ациклически внутри кольца `N`. Восходящие рёбра запрещены, а циклы внутри одного кольца недопустимы за пределами явно объявленных когезивных колец.**

```verum
// Явные выборочные импорты сохраняют чистоту зависимостей нижних колец:
// импорт определяющего подмодуля обращается к кольцу 0, а не к зонтичному модулю кольца 2.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Быстрый старт {#quick-start}

Объедините примитивы Кольца 0 (`core.base`, `core.collections.list`,
`core.text.text`) из предварительно скомпилированного архива `core/` в одном запускаемом
скрипте (Кольцо 1 содержит слой `platform` — `sys`, `mem`, `target`,
`sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — а
Кольцо 2 предоставляет зонтичные модули `core.collections` и `core.text`):

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Почему единая слоистая библиотека `core/` {#single-layered-core}

### Ментальная модель {#mental-model}

Вместо разделения стандартной библиотеки на отдельные пакеты `core`, `alloc` и `std`, при котором одинаковые протоколы и адаптеры приходится дублировать на границах пакетов, Verum организует всю библиотеку как **единый ког `core/`**, компилируемый в `runtime.vbca`. Целевые подмножества возможностей выбираются во время компиляции с помощью профилей `@cfg(runtime = ...)`, а не переключением библиотечных пакетов.

### Профили среды выполнения (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Профиль | Селектор `@cfg` | Конфигурация среды выполнения (`core.runtime`) | Возможности и целевой сценарий |
|---|---|---|---|
| Full | `@cfg(runtime = "full")` | `FullRuntime` | Асинхронный исполнитель с захватом задач (work-stealing), аллокатор кучи CBGR (ссылки с поколениями и полномочиями), потоки ОС, нативный драйвер ввода-вывода (`io_uring` / `kqueue` / `IOCP`) |
| Single-thread | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Однопоточный цикл асинхронных событий для WASM и ограниченных сред |
| No-async | `@cfg(runtime = "no_async")` | `SyncRuntime` | Синхронный блокирующий ввод-вывод и потоки без асинхронного планировщика |
| No-heap | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Стековый, аренный и пуловый аллокаторы фиксированного размера (`core.runtime.stack_alloc`) без динамической кучи |
| Embedded | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Минимальные базовые интринсики, статические кольцевые буферы и обработчик паники на «голом железе» для микроконтроллеров |
| No-runtime | `@cfg(runtime = "none")` (также режим `no_runtime`) | `core.sys.no_runtime` | Синхронные заглушки (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) с нулевой инициализацией среды выполнения |

При стандартной предварительной компиляции архива `crates/verum_compiler/src/module_utils.rs` исключает файловые подмодули, ограниченные урезанными средами выполнения (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — в частности, `core/sys/embedded.vr` и `core/sys/no_runtime.vr`), чтобы заглушки урезанных сред выполнения никогда не конфликтовали с типами полной среды выполнения в `runtime.vbca`. Фильтры целевой ОС и архитектуры (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) остаются в графе модулей, поэтому кросс-целевая компиляция всегда видит все платформенные объявления.

### Строгая дисциплина прелюдии {#curated-prelude-discipline}

Файл `core/mod.vr` обеспечивает строгий закон включения в `core.prelude`: **имя попадает в прелюдию только в том случае, если грамматика языка, система проверки типов или `@derive` требуют, чтобы оно было в области видимости повсюду**.

- Прелюдия явно реэкспортирует отобранные подмодули `base` (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, базовые протоколы `iterator` и конструкторы диапазонов, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, ориентированные на компилятор форматеры отладочного вывода (`text.format.{format_debug, format_debug_text}`), а также `List`, `Map` и `Set`, импортируемые напрямую из их определяющих подмодулей кольца `0` (`collections.{list,map,set}`).
- Предметно-ориентированные утилиты, примитивы синхронизации, математические функции и стандартные сервисы `context` (`Database`, `Logger`, `Clock`, `FileSystem`) никогда не экспортируются неявно — код подключает их с помощью явного `mount`, соблюдая принцип явных зависимостей Verum.

---

## 2. Девятикольцевой закон зависимостей (`core/rings.toml`) {#nine-ring-dependency-law}

Многослойная структура `core/` декларативно описана в `core/rings.toml`. Кольца используют числовые индексы — включая дробные (`0.5`, `1.5`, `5.5`), — поскольку закон зависимостей сравнивает только числовой порядок (`ring(src) < ring(dst)`). Добавление промежуточной семантической границы стоит одной секции TOML и не требует перенумерации существующих колец.

```mermaid
flowchart BT
    R0["Кольцо 0 · primitive (когезивное)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Кольцо 0.5 · contract<br/>context.random, base.serde"]
    R1["Кольцо 1 · platform (когезивное)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Кольцо 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Кольцо 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Кольцо 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Кольцо 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Кольцо 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Кольцо 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Полный реестр колец {#complete-ring-roster}

Все модули стандартной библиотеки и переопределения подмодулей, объявленные в `core/rings.toml`:

| Кольцо | Имя | Когезивное | Объявленные модули (`core/rings.toml`) | Архитектурная роль |
|---|---|---|---|---|
| `0` | `primitive` | Да (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Языковой словарь, используемый грамматикой, проверкой типов, `@derive` и прелюдией |
| `0.5` | `contract` | Нет | `context.random`, `base.serde` | Чистые контракты протоколов и `context`, зависящие только от кольца `0`, без платформенной реализации и ввода-вывода |
| `1` | `platform` | Да | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Граница аппаратуры, метаданных целевой платформы, SIMD-примитивов, системных вызовов, аллокатора CBGR, упорядочивания памяти, окружения процесса и сетевых адресов |
| `1.5` | `byte-primitive` | Нет | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Чистые вычисления над байтами: дайджесты, ключевые MAC, энтропия, операции с постоянным временем, эллиптические кривые, KDF, шифры и AEAD |
| `2` | `data` | Нет | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Контейнеры, форматирование, сериализация, алгебраическая математика, байтовые вспомогательные средства SIMD, разбор URL, вспомогательные средства прерываний, синхронный ввод-вывод, настенные/монотонные часы, блокировки и алгоритмы значений |
| `3` | `runtime` | Нет | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Сервисы исполнения: асинхронные исполнители, задачи, каналы, структурированное наблюдение, области видимости DI-контекстов, наблюдатели сигналов, наблюдаемость и математика с поддержкой среды выполнения |
| `4` | `language-services` | Нет | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Метапрограммирование времени компиляции, манифесты и подпись пакетов, мосты к ядру доказательств, API верификации, встроенный скриптинг и диагностика |
| `5` | `domain` | Нет | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Полноценные прикладные подсистемы: клиенты SQLite/Postgres/MySQL, сеть HTTP/TLS/QUIC, безопасность X.509/политик, TUI, DSL для CLI и оболочки, адаптеры |
| `5.5` | `integration-client` | Нет | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Клиенты сетевой интеграции, расположенные строго выше `net` (кольцо `5`) |

:::tip{title="Размещение определяется гарантией, а не темой"}
Имена каталогов отражают пользовательские предметные области, тогда как размещение по кольцам отражает **гарантии зависимостей**. Например, `security.cipher`, `security.aead`, `security.ecc` и `security.kdf.{hkdf,pbkdf2}` находятся в `core/security/`, поскольку это криптографические алгоритмы, однако они размещены в кольце `1.5`, чтобы TLS и QUIC в `net` (кольцо `5`) могли шифровать пакеты без возникновения цикла `net <-> security`. Напротив, `security.x509.crl_client` и `ocsp_client` выполняют HTTP-запросы и располагаются в кольце `5.5` выше `net`, в то время как офлайн-разбор сертификатов остаётся в кольце `5`.
:::

---

## 3. Когезивные кольца, `inherited_budget` и объявленные исключения {#cohesive-rings-and-enforcement}

### Автоматическая проверка в CI {#mechanical-enforcement-in-ci}

Скрипт `scripts/ci/check_core_rings.py` (запускаемый через `make check-rings`) разбирает каждое выражение `mount` во всех файлах `core/**/*.vr` и проверяет четыре инварианта:

```bash
# Проверка закона колец (ненулевой код возврата при неразмещённом модуле, восходящем ребре, цикле или превышении бюджета)
python3 scripts/ci/check_core_rings.py

# Печать полной переписи межмодульных зависимостей
python3 scripts/ci/check_core_rings.py --census
```

1. **Полнота**: каждый файл `.vr` внутри `core/` должен разрешаться в кольцо по длиннейшему объявленному префиксу в `core/rings.toml`. Добавление нового модуля верхнего уровня без назначения ему кольца приводит к провалу проверки.
2. **Запрет восходящих рёбер**: любой `mount` из кольца `rs` в кольцо `rd` при `rd > rs` завершается ошибкой, если только не указан явно в разделе `[exceptions]`.
3. **Ацикличность внутри кольца**: рёбра между двумя разными модулями *одного и того же* кольца (`text -> collections`, `io -> time`) являются допустимой горизонтальной структурой, однако любой цикл между двумя отдельно размещёнными единицами в некогезивном кольце приводит к провалу проверки.
4. **Полная видимость импортов**:
   - **Корневые импорты (`mount core.*;` / `mount core.{...};`)** разворачиваются в точные определяющие подмодули, реэкспортируемые в `core/mod.vr`, не позволяя корневому реэкспорту незаметно протащить восходящую зависимость в сотни файлов.
   - **Относительные импорты `super.`** разрешаются относительно файловой системы, поэтому межмодульные подъёмы (например, `mount super.super.mem.allocator.{...};`) проверяются так же, как абсолютные импорты.
   - **Регистрозависимое сопоставление путей** гарантирует, что macOS и Linux вычисляют одинаковые модульные рёбра, когда имя символа отличается от имени файла только регистром (например, `collections.List` и `collections/list.vr`).

### Почему кольцо `0` и кольцо `1` когезивны {#why-ring-0-and-ring-1-are-cohesive}

Кольцо получает `cohesive = true` только тогда, когда его участники взаимно зависимы по математической или системной необходимости и разрыв цикла потребовал бы искусственного дублирования кода:

- **Кольцо `0` (`primitive`)**: `Maybe.ok_or` преобразуется в `Result`, а `Result.ok` преобразуется обратно в `Maybe`; `base` и `intrinsics` взаимно опираются друг на друга; `base` использует `List`, `Map`, `Set` и `Text` в базовых сигнатурах, в то время как `collections.list` опирается на `base.{coercion,memory,ordering}`.
- **Кольцо `1` (`platform`)**: блокирующие атомики в `sync.atomic` вызывают системные вызовы `futex` ОС в `sys.{linux,darwin,windows}.thread`, а `sys.windows.winsock2` требует `AtomicInt` для защиты инициализации Winsock; `intrinsics.lowlevel` читает `sys.linux.auxv` для определения возможностей CPU, тогда как `sys` строится поверх низкоуровневых интринсиков; `mem` напрямую вызывает системные вызовы виртуальной памяти из `sys`.

Проверка на циклы пропускает *только* кольца, явно помеченные как `cohesive = true`. Во всех остальных кольцах (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) действует строгий порядок DAG между размещёнными в них единицами.

### Разрешение по длиннейшему префиксу и точечные переопределения подмодулей {#longest-prefix-resolution-narrow-submodule-overrides}

Кольцо файла определяется по **длиннейшему объявленному префиксу** в `core/rings.toml`. Это позволяет одному пользовательскому каталогу аккуратно охватывать несколько колец:

- **Понижающие переопределения**: `collections.{list,map,set,slice}` и `text.{text,char,binary64}` опускаются в кольцо `0`, тогда как специализированные контейнеры (`deque`, `btree`, `bloom`), регулярные выражения и форматирование остаются в кольце `2`; `sync.atomic` и `net.addr` опускаются в кольцо `1`, тогда как мьютексы остаются в кольце `2`, а разрешение DNS (`net.resolve`) — в кольце `5`; `net.url` опускается в кольцо `2`.
- **Повышающие переопределения**: `base.serde` поднимается в кольцо `0.5` (протоколы сериализации, не используемые кольцом `0`), `base.env` поднимается в кольцо `1` (запросы к окружению ОС), `simd.bytes`, `sys.interrupt` и алгоритмы значений (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) поднимаются в кольцо `2`, а `sys.signal` поднимается в кольцо `3` наряду с `signal`.

Поскольку разрешение по префиксу видит зонтичные модули на их собственном кольце, файлы кольца `0` обязаны импортировать определяющие подмодули (`mount core.collections.list.List;`), а не зонтичный модуль кольца `2` (`mount core.collections.List;`), который внёс бы восходящую зависимость.

### Порог `inherited_budget` для кольца `0` {#the-ring-0-inheritedbudget-ratchet}

Наследование по длиннейшему префиксу означает, что новый файл, созданный внутри `core/base/` или `core/intrinsics/`, по умолчанию попадает в кольцо `0`, если не задано явное переопределение. Чтобы предотвратить разрастание фундамента без необходимости заводить шаблонные записи для каждого примитивного файла, `[ring.0]` объявляет:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` подсчитывает каждый модуль, который попадает в кольцо `0` исключительно за счёт наследования родительского префикса (исключая записи, явно перечисленные в `ring.0.modules`). Это число может свободно уменьшаться (и скрипт проверки предлагает понизить бюджет, чтобы зафиксировать сокращение); превышение `inherited_budget` проваливает CI и требует либо перенести новый файл в его истинное кольцо, либо обосновать увеличение бюджета в `core/rings.toml`.

### Объявленные исключения (`[exceptions]`) {#declared-exceptions-exceptions}

Когда перенос ребра в любую сторону ухудшил бы архитектуру, `core/rings.toml` допускает узко ограниченную запись в `[exceptions]`. Каждое исключение **явно выводится при каждом запуске проверки** (никогда не скрывается) и обязано документировать как причины, по которым альтернативы хуже, так и архитектурное изменение, которое позволит его устранить:

| Объявленное исключение | Причина | Путь устранения |
|---|---|---|
| `base.memory -> mem` | Проверкам ссылок CBGR в кольце `0` требуются `AllocationHeader`, `HEADER_SIZE` и `cbgr_alloc`/`cbgr_dealloc`, тогда как `mem` зависит от системных вызовов `mmap` ОС в кольце `1`. | Вынести свободный от системных вызовов `mem/header.vr` в кольцо `0` и привязать выделение памяти напрямую через интринсики CBGR (либо отделить чистую валидацию ссылок от вспомогательных функций аллокации). |
| `random.deterministic -> math.constants` | Нормальное распределение Бокса — Мюллера в кольце `1.5` требует `PI`; повышение `random.deterministic` ломает `math.{tensor,simple}` в кольце `2`, а понижение `math.constants` расширяет кольцо `1` ради одного потребителя. | Вынести трансцендентные сэмплеры либо предоставить самодостаточную константу, если кольцо `1.5` когда-либо будет сужено только до равномерных ГПСЧ. |
| `random.deterministic -> math.elementary` | Трансцендентные распределения (`normal_01`, `exponential`, `gamma`) требуют скалярных `sqrt`, `log`, `cos`, `sin`, `exp`, `abs` и `floor`. | Связано с `math.constants` выше. |

---

## 4. Предварительно скомпилированный архив (`.vbca` v1.2) и метаданные (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Компиляция всех 53 модулей верхнего уровня `core/` из исходного кода при каждом запуске `verum check` или `verum build` вносила бы неприемлемую задержку холодного старта. Вместо этого Verum предварительно компилирует `core/` один раз во время сборки инструментария с помощью отдельного бинарного файла `verum_stdlib_precompiler` (`crates/verum_stdlib_precompiler/src/main.rs`) и встраивает верифицированные результаты непосредственно в бинарный файл компилятора.

### Конвейер сборки и строгая политика публикации {#build-pipeline-strict-publication-policy}

Исполняемый файл `verum_stdlib_precompiler` намеренно не содержит встроенного архива (разрывая цикл взаимной зависимости при начальной загрузке). Работая на обычном рабочем стеке ОС под управлением `verum_common::memory_budget::BudgetedAllocator`, функция `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) выполняет пять атомарных этапов:

1. **Снимок исходников и верификация запроса**: создаёт снимок `core/` в изолированном промежуточном каталоге, чтобы параллельные правки рабочей области не могли повредить сборку архива.
2. **Начальная компиляция в VBC**: запускает `CompilationPipeline::compile_core` для всех 53 модулей верхнего уровня (плюс встроенная `prelude`), используя необязательный постоянный кэш модулей `.vbcm` с ключом по дайджесту компилятора, целевой платформе, режиму валидации и AST модуля. Любая ошибка компиляции прерывает публикацию (`!result.errors.is_empty()` завершает сборку архива с ошибкой).
3. **Обратное чтение архива и генерация сопутствующих индексов**: считывает и валидирует подготовленный `runtime.vbca`, затем порождает `runtime.core_metadata` (`VRMETA2\0` v51) и `runtime.symbol_graph` (предварительно просканированный индекс функций и символов для быстрого ленивого поиска в архиве).
4. **Подпись квитанции и атомарная публикация**: записывает дайджест содержимого BLAKE3 в квитанцию сборки, атомарно переименовывает все подготовленные выходные файлы на их постоянное место и проверяет опубликованный архив по квитанции.
5. **Встраивание в компилятор**: `crates/verum_compiler/build.rs` встраивает `runtime.vbca`, `runtime.core_metadata` и `runtime.symbol_graph` в сегмент данных только для чтения (`.rodata`) исполняемого файла `verum`.

### Бинарный формат: `runtime.vbca` (VBCA v1.2) и `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — Архив VBC v1.2 (crates/verum_vbc/src/archive.rs)         │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 байта)                                                       │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ КАДРЫ МОДУЛЕЙ И КОМПАКТНЫЕ ОБЩИЕ СТРАНИЦЫ (ArchiveFlags::SHARED_BASE)   │
│   FRAME    (тег 0): независимый базовый VbcModule, сжатый zstd          │
│   PAGE     (тег 1): anchor_id + таблица строк + патчи zstd + BLAKE3(32B)│
│                     (VBCA 1.2 добавляет обратимый 8-байтовый дельта-пр.)│
│   FOLLOWER (тег 2): 4-байтовый индекс страницы-владельца (нерекурсивно) │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (по смещению index_offset)                                        │
│   На модуль: name, data_offset, data_size, content_hash, dep indices    │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 байта, zero-copy в .rodata)                                  │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (чтение за O(1) без декодирования)             │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ КОМПАКТНЫЙ КАТАЛОГ (MetadataDirectory в zstd, декодируется < 2 мс)      │
│   Оглавление шардов (offset, lengths, дайджест BLAKE3) + индексы        │
│   типов/протоколов/функций + маркеры приведений + конструкторы          │
│   вариантов + публичные константы + объявления контекстов               │
├─────────────────────────────────────────────────────────────────────────┤
│ ШАРДЫ МОДУЛЕЙ (непрерывные кадры ModuleMetadataShard в zstd)            │
│   Проверка BLAKE3, ограниченная распаковка, lock-free кэш (OnceLock)    │
└─────────────────────────────────────────────────────────────────────────┘
```

Ключевые характеристики эффективности обоих форматов:

- **Общие страницы VBCA v1.2 (`crates/verum_vbc/src/archive/compact.rs`)**: несколько сериализованных модулей стандартной библиотеки разделяют протяжённые участки пулов констант, дескрипторов типов и коррелированных таблиц `(FunctionId, StringId)`. Кадр `PAGE` заимствует неизменённые диапазоны байтов из одного обычного опорного кадра `FRAME` (ссылки никогда не бывают рекурсивными), проверяет целостность по завершающему 32-байтовому отпечатку страницы BLAKE3 и применяет обратимый дельта-предиктор с шагом 8 байт к длинным коррелированным сериям литералов без необходимости разбирать таблицы VBC. Потокобезопасный `PageCache` на уровне архива кэширует декодированные базовые кадры и страницы, чтобы при обходе архива одна и та же страница никогда не распаковывалась дважды.
- **Загружаемая по требованию схема `VRMETA2\0` v51 (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: при запуске встроенный сопутствующий индекс открывается без копирования (zero-copy) из `.rodata`, за константное время считывает 32-байтовый `content_hash` и декодирует **только** `MetadataDirectory` (бюджет менее 2 мс, ни один шард модуля не материализуется). При проверке типов отдельные кадры `ModuleMetadataShard` декодируются по требованию — с проверкой дайджеста BLAKE3 каждого шарда и ограничением вывода zstd (предел 32 МиБ на шард и 16 МиБ на каталог), — что устраняет избыточный разбор `core/` при каждом вызове компилятора.

---

## 5. Границы платформенных поддеревьев и профилей среды выполнения {#platform-and-runtime-boundaries}

Платформенно-зависимые интерфейсы ОС, архитектурно-зависимые интринсики `@llvm_only` и заглушки урезанной среды выполнения изолированы за явными модульными ограничениями `@cfg`, чтобы переносимые верхние кольца никогда не пропускали зависимости от конкретной ОС:

| Поддерево | Ограничение `@cfg` | Ответственность границы |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Принадлежащие процессу асинхронные наблюдатели сигналов поверх `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | Прямой ABI ядра через `syscall` / `svc #0`, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | Поддерживаемый ABI `libSystem.B.dylib`, `kqueue`, Darwin `errno`, потоки Mach / `ulock` |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, примитивы синхронизации Windows |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Стековый аллокатор для «голого железа», статический кольцевой буфер, обработчик паники abort/halt |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` и `@cfg(runtime = "embedded")` | Синхронные заглушки без среды выполнения (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, портовый ввод-вывод, привилегированные регистры (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, системные регистры, барьеры памяти, операции с кэшем (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Сырой режим терминала POSIX `termios` (`[Byte; 72]` на Darwin LP64 / `[Byte; 36]` на Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Режимы ввода/вывода Windows Console API и ожидания дескрипторов |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Общие очереди задач с захватом работы (work-stealing) / локальные очереди для асинхронных исполнителей |

Над этими ограниченными поддеревьями располагаются переносимые фасады, позволяющие вызывающему коду выбирать аппаратные или системные возможности через единый унифицированный API:

```verum
// Шаблон, используемый в core/intrinsics/lowlevel/mod.vr и core/term/raw/mod.vr:
// платформенные поддеревья закрыты @cfg, а переносимые точки входа диспетчеризуются чисто.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

Обратите внимание, что `core.runtime.stack_alloc` (стековый, аренный и пуловый аллокаторы фиксированного размера) намеренно **не** ограничен атрибутом `@cfg`: его аллокаторы с фиксированным буфером не имеют никаких зависимостей от ОС и одинаково пригодны как в областях с детерминированной задержкой в профиле среды выполнения `full`, так и на целевых платформах `no_heap` и `embedded`.

---

## См. также {#see-also}

- [Обзор стандартной библиотеки](/ru/docs/stdlib/overview) — пользовательский каталог модулей, шпаргалка по семантическим типам и соглашения об именовании.
- [Соглашение о статусе модулей стандартной библиотеки](/ru/docs/stdlib/status-convention) — метки соответствия (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) и правила подтверждения аудита.
- [Контракты интринсиков, копирования значений и ABI](/ru/docs/architecture/intrinsic-and-abi-contracts) — диспетчеризация интринсиков VBC, возвращаемые ссылки, копирование значений, байтовые буферы FFI и понижение по target-triple.
- [Архитектура без libc](/ru/docs/architecture/no-libc-architecture) — строгие границы целевых платформ для генерируемых AOT-программ и инспекция артефактов.
- [Байткод VBC](/ru/docs/architecture/vbc-bytecode) — семейства опкодов VBC и кодирование инструкций.
- [Система модулей](/ru/docs/architecture/module-system) — разрешение `mount`, модификаторы видимости и структура кога.
