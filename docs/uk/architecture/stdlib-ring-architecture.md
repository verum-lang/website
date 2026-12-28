---
sidebar_position: 21
title: Кільцева архітектура стандартної бібліотеки
description: "Дев’ятикільцева ациклічна архітектура залежностей core/ у Verum, когезійні кільця, профілі середовища виконання та попередньо скомпільований архів .vbca."
locale: "uk"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/uk/docs/architecture/stdlib-ring-architecture"
---

# Кільцева архітектура стандартної бібліотеки {#standard-library-ring-architecture}

Стандартна бібліотека Verum розміщена в єдиному багатошаровому дереві — `core/`, — яке підпорядковується машинно-перевірюваному закону залежностей у `core/rings.toml` і завчасно запікається у вбудований архів байткоду (`runtime.vbca`) разом із супровідним файлом метаданих із завантаженням за вимогою (`runtime.core_metadata`).

Кожен модуль у `core/` належить до одного з **дев’яти впорядкованих кілець** — від примітивного словника мови в кільці `0` до клієнтів інтеграції з віддаленими сервісами в кільці `5.5`. Керівний закон простий:

> **Модуль у кільці `N` може залежати лише від кілець `< N` або ациклічно в межах кільця `N`. Висхідні ребра ніколи не існують, а внутрішньокільцеві цикли заборонені поза явно оголошеними когезійними кільцями.**

```verum
// Явні вибіркові імпорти (mount) зберігають чистоту залежностей нижніх кілець:
// імпорт визначального підмодуля цілить у кільце 0, а не в парасольку кільця 2.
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

## Швидкий старт {#quick-start}

Поєднайте примітиви Кільця 0 (`core.base`, `core.collections.list`,
`core.text.text`) із попередньо скомпільованого архіву `core/` в одному виконуваному
скрипті (Кільце 1 містить шар `platform` — `sys`, `mem`, `target`,
`sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — а
Кільце 2 надає парасольки `core.collections` та `core.text`):

```verum
/// Модулі кільця 0 (`core.base`, `core.collections.list`, `core.text.text`) працюють разом в одному скрипті.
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

## 1. Чому єдина багатошарова бібліотека `core/` {#single-layered-core}

### Ментальна модель {#mental-model}

Замість розділення стандартної бібліотеки на окремі пакети `core`, `alloc` і `std` — де ідентичні протоколи та адаптери доводиться дублювати між межами пакетів — Verum організовує всю бібліотеку як **єдиний уніфікований `cog` `core/`**, скомпільований у `runtime.vbca`. Залежні від цільової платформи підмножини можливостей вибираються під час компіляції через профілі `@cfg(runtime = ...)` замість перемикання бібліотечних пакетів.

### Профілі середовища виконання (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Профіль | Селектор `@cfg` | Конфігурація середовища виконання (`core.runtime`) | Можливості та цільовий сценарій використання |
|---|---|---|---|
| Повний (Full) | `@cfg(runtime = "full")` | `FullRuntime` | Асинхронний виконавець із перехопленням задач (work-stealing), алокатор купи CBGR, потоки ОС, нативний драйвер вводу-виводу (`io_uring` / `kqueue` / `IOCP`) |
| Однопотоковий (Single-thread) | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Однопотоковий цикл асинхронних подій для WASM та обмежених середовищ |
| Без асинхронності (No-async) | `@cfg(runtime = "no_async")` | `SyncRuntime` | Синхронний блокувальний ввід-вивід і потоки без асинхронного планувальника |
| Без купи (No-heap) | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Алокатори на стеку, аренах і фіксованих пулах (`core.runtime.stack_alloc`) без динамічної купи |
| Вбудований (Embedded) | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Мінімальні базові інтринсики, статичні кільцеві буфери та обробник паніки на голому залізі для мікроконтролерів |
| Без середовища виконання (No-runtime) | `@cfg(runtime = "none")` (також режим `no_runtime`) | `core.sys.no_runtime` | Синхронні заглушки (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) з нульовою ініціалізацією середовища виконання |

Під час стандартної попередньої компіляції архіву `crates/verum_compiler/src/module_utils.rs` виключає файлові підмодулі, обмежені спрощеними середовищами виконання (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — зокрема `core/sys/embedded.vr` та `core/sys/no_runtime.vr`), щоб заглушки спрощеного середовища ніколи не конфліктували з типами повного середовища в `runtime.vbca`. Фільтри цільової ОС і цільової архітектури (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) залишаються в графі модулів, завдяки чому крос-цільова компіляція завжди бачить кожне платформне оголошення.

### Дисципліна курованого прелюду {#curated-prelude-discipline}

`core/mod.vr` забезпечує суворий закон включення до `core.prelude`: **ім’я потрапляє до прелюду лише тоді, коли граматика мови, перевіряльник типів або `@derive` вимагають його присутності в області видимості всюди**.

- Прелюд явно реекспортує куровані підмодулі `base` (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, базові протоколи `iterator` та конструктори діапазонів, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, націлені компілятором засоби налагоджувального форматування (`text.format.{format_debug, format_debug_text}`), а також `List`, `Map`, `Set`, змонтовані безпосередньо з їхніх визначальних підмодулів кільця `0` (`collections.{list,map,set}`).
- Доменні утиліти, примітиви синхронізації, математичні функції та стандартні сервіси `context` (`Database`, `Logger`, `Clock`, `FileSystem`) ніколи не експортуються неявно — код імпортує їх явно, дотримуючись принципу явних залежностей Verum.

---

## 2. Закон залежностей дев’яти кілець (`core/rings.toml`) {#nine-ring-dependency-law}

Шарування `core/` описано декларативно у вигляді даних у `core/rings.toml`. Кільця використовують числові індекси — включно з дробовими (`0.5`, `1.5`, `5.5`), — оскільки закон залежностей порівнює лише числовий порядок (`ring(src) < ring(dst)`). Вставка проміжної семантичної межі коштує одну секцію TOML без перенумерації наявних кілець.

```mermaid
flowchart BT
    R0["Кільце 0 · primitive (когезійне)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Кільце 0.5 · contract<br/>context.random, base.serde"]
    R1["Кільце 1 · platform (когезійне)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Кільце 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Кільце 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Кільце 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Кільце 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Кільце 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Кільце 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Повний реєстр кілець {#complete-ring-roster}

Усі модулі стандартної бібліотеки та перевизначення підмодулів, задекларовані в `core/rings.toml`:

| Кільце | Назва | Когезійне | Задекларовані модулі (`core/rings.toml`) | Архітектурна роль |
|---|---|---|---|---|
| `0` | `primitive` | Так (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Словник мови, на який посилаються граматика, перевіряльник типів, `@derive` та прелюд |
| `0.5` | `contract` | Ні | `context.random`, `base.serde` | Чисті контракти протоколів і `context`, що залежать лише від кільця `0`, без платформної чи I/O-реалізації |
| `1` | `platform` | Так | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Межа апаратного забезпечення, метаданих цільової платформи, примітивів SIMD, системних викликів, алокатора CBGR, впорядкування пам’яті, середовища процесу та значень адрес |
| `1.5` | `byte-primitive` | Ні | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Чисті обчислення над байтами: дайджести, ключові MAC, ентропія, операції сталого часу, еліптичні криві, KDF, шифри та AEAD |
| `2` | `data` | Ні | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Контейнери, форматування, серіалізація, алгебраїчна математика, байтові допоміжні засоби SIMD, розбір URL, допоміжні засоби переривань, синхронний ввід-вивід, настінні/монотонні годинники, блокування та алгоритми над значеннями |
| `3` | `runtime` | Ні | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Сервіси виконання: асинхронні виконавці, задачі, канали, структуроване спостереження (supervision), області видимості контексту DI, відстеження сигналів, спостережуваність і математика з підтримкою середовища виконання |
| `4` | `language-services` | Ні | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Метапрограмування часу компіляції, маніфести/підпис пакетів, мости до ядра доведень, API верифікації, вбудовані сценарії та діагностика |
| `5` | `domain` | Ні | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Повні прикладні підсистеми: клієнти SQLite/Postgres/MySQL, мережеві стеки HTTP/TLS/QUIC, безпека X.509/політик, TUI, DSL для CLI/оболонки, адаптери |
| `5.5` | `integration-client` | Ні | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Клієнти інтеграції з мережевими викликами, розташовані строго вище `net` (кільце `5`) |

:::tip{title="Розміщення визначається гарантією, а не темою"}
Назви каталогів відображають орієнтовані на користувача теми, тоді як розміщення в кільці відображає **гарантії залежностей**. Наприклад, `security.cipher`, `security.aead`, `security.ecc` та `security.kdf.{hkdf,pbkdf2}` містяться в `core/security/`, бо це криптографічні алгоритми, проте розташовані в кільці `1.5`, щоб TLS і QUIC у `net` (кільце `5`) могли шифрувати пакети без утворення циклу `net <-> security`. Натомість `security.x509.crl_client` та `ocsp_client` виконують HTTP-запити й розташовані в кільці `5.5` вище `net`, тоді як офлайн-розбір сертифікатів залишається в кільці `5`.
:::

---

## 3. Когезійні кільця, `inherited_budget` і задекларовані винятки {#cohesive-rings-and-enforcement}

### Механічне забезпечення в CI {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py` (викликається через `make check-rings`) розбирає кожен оператор `mount` у `core/**/*.vr` і примусово перевіряє чотири інваріанти:

```bash
# Забезпечення закону кілець (ненульовий код виходу при нерозміщеному модулі, висхідному ребрі, циклі чи перевищенні бюджету)
python3 scripts/ci/check_core_rings.py

# Виведення повного перепису міжмодульних залежностей
python3 scripts/ci/check_core_rings.py --census
```

1. **Повнота**: кожен файл `.vr` у `core/` має розв’язуватися до певного кільця за найдовшим задекларованим префіксом у `core/rings.toml`. Додавання нового модуля верхнього рівня без призначення йому кільця провалює перевірку.
2. **Заборона висхідних ребер**: будь-який `mount` із кільця `rs` у кільце `rd` за умови `rd > rs` завершується помилкою, якщо його явно не зазначено в `[exceptions]`.
3. **Внутрішньокільцева ациклічність**: ребра між двома різними модулями *одного й того самого* кільця (`text -> collections`, `io -> time`) є законною латеральною структурою, але будь-який цикл між двома окремо розміщеними одиницями в некогезійному кільці провалює перевірку.
4. **Повна видимість `mount`**:
   - **Кореневі імпорти (`mount core.*;` / `mount core.{...};`)** розгортаються до точних визначальних підмодулів, реекспортованих через `core/mod.vr`, що не дає кореневому реекспорту пронести висхідне ребро до сотень файлів.
   - **Відносні імпорти `super.`** розв’язуються відносно файлової системи, тож міжмодульні підйоми (як-от `mount super.super.mem.allocator.{...};`) перевіряються так само, як і абсолютні.
   - **Регістрочутливе зіставлення шляхів** гарантує, що macOS і Linux обчислюють ідентичні ребра модулів, коли ім’я символу відрізняється від імені файлу лише регістром (наприклад, `collections.List` проти `collections/list.vr`).

### Чому кільця `0` та `1` є когезійними {#why-ring-0-and-ring-1-are-cohesive}

Кільце встановлює `cohesive = true` лише тоді, коли його учасники взаємно залежні з математичної або системної необхідності, так що розрив циклу змусив би до штучного дублювання коду:

- **Кільце `0` (`primitive`)**: `Maybe.ok_or` перетворюється на `Result`, тоді як `Result.ok` перетворюється назад на `Maybe`; `base` та `intrinsics` взаємно спираються одне на одне; `base` використовує `List`, `Map`, `Set` і `Text` у базових сигнатурах, тоді як `collections.list` спирається на `base.{coercion,memory,ordering}`.
- **Кільце `1` (`platform`)**: блокувальні атомарні операції в `sync.atomic` викликають системні виклики futex ОС у `sys.{linux,darwin,windows}.thread`, тоді як `sys.windows.winsock2` потребує `AtomicInt` для захисту ініціалізації Winsock; `intrinsics.lowlevel` читає `sys.linux.auxv` для виявлення можливостей CPU, тоді як `sys` будується поверх низькорівневих інтринсиків; `mem` безпосередньо викликає системні виклики віртуальної пам’яті з `sys`.

Перевірка циклів пропускає *лише* кільця, явно позначені `cohesive = true`. Кожне інше кільце (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) примусово забезпечує суворий порядок DAG між своїми розміщеними одиницями.

### Розв’язання за найдовшим префіксом і вузькі перевизначення підмодулів {#longest-prefix-resolution-narrow-submodule-overrides}

Кільце файлу визначається за **найдовшим задекларованим префіксом** у `core/rings.toml`. Це дає змогу одному орієнтованому на користувача каталогу чисто охоплювати кілька кілець:

- **Знижені перевизначення**: `collections.{list,map,set,slice}` і `text.{text,char,binary64}` спускаються до кільця `0`, тоді як спеціалізовані контейнери (`deque`, `btree`, `bloom`) та регулярні вирази/форматування залишаються в кільці `2`; `sync.atomic` і `net.addr` спускаються до кільця `1`, тоді як м’ютекси залишаються в кільці `2`, а DNS-розв’язання (`net.resolve`) залишається в кільці `5`; `net.url` спускається до кільця `2`.
- **Підняті перевизначення**: `base.serde` підіймається до кільця `0.5` (протоколи серіалізації, не використовувані кільцем `0`), `base.env` підіймається до кільця `1` (запити до середовища ОС), `simd.bytes`, `sys.interrupt` та алгоритми над значеннями (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) підіймаються до кільця `2`, а `sys.signal` підіймається до кільця `3` поряд із `signal`.

Оскільки розв’язання за префіксом бачить парасолькові модулі в їхньому власному кільці, файли кільця `0` мають імпортувати визначальні підмодулі (`mount core.collections.list.List;`), а не парасольку кільця `2` (`mount core.collections.List;`), яка внесла б висхідну залежність.

### Храповик `inherited_budget` для кільця `0` {#the-ring-0-inheritedbudget-ratchet}

Успадкування за найдовшим префіксом означає, що новий файл, створений усередині `core/base/` або `core/intrinsics/`, непомітно потрапляє до кільця `0`, якщо йому не задано явного перевизначення. Щоб запобігти роздуванню фундаменту без вимоги шаблонних записів для кожного примітивного файлу, `[ring.0]` декларує:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` підраховує кожен модуль, що потрапляє до кільця `0` виключно через успадкування батьківського префікса (без урахування записів, явно перелічених у `ring.0.modules`). Кількість може вільно зменшуватися (і перевіряльник пропонує знизити бюджет, щоб зафіксувати скорочення); перевищення `inherited_budget` провалює CI та вимагає або розміщення нового файлу в його справжньому кільці, або обґрунтування збільшення бюджету в `core/rings.toml`.

### Задекларовані винятки (`[exceptions]`) {#declared-exceptions-exceptions}

Коли перенесення ребра в будь-який бік погіршило б архітектуру, `core/rings.toml` дозволяє вузько обмежений запис у секції `[exceptions]`. Кожен виняток **помітно друкується під час кожного запуску перевіряльника** (ніколи не приховується) і має документувати як те, чому альтернативи гірші, так і те, яка архітектурна зміна його усуне:

| Задекларований виняток | Причина | Шлях усунення |
|---|---|---|
| `base.memory -> mem` | Перевірки посилань CBGR у кільці `0` потребують `AllocationHeader`, `HEADER_SIZE` та `cbgr_alloc`/`cbgr_dealloc`, тоді як `mem` залежить від системних викликів `mmap` ОС у кільці `1`. | Виділити вільний від системних викликів `mem/header.vr` у кільце `0` та прив’язати алокацію безпосередньо через інтринсики CBGR (або відокремити чисту валідацію посилань від допоміжних функцій алокації). |
| `random.deterministic -> math.constants` | Нормальне семплування Бокса—Мюллера в кільці `1.5` вимагає `PI`; підняття `random.deterministic` ламає `math.{tensor,simple}` у кільці `2`, тоді як зниження `math.constants` розширює кільце `1` заради одного споживача. | Винести трансцендентні семплери або надати автономну константу, якщо кільце `1.5` коли-небудь звузять лише до рівномірних ГПВЧ. |
| `random.deterministic -> math.elementary` | Трансцендентні розподіли (`normal_01`, `exponential`, `gamma`) вимагають скалярних `sqrt`, `log`, `cos`, `sin`, `exp`, `abs` і `floor`. | У парі з `math.constants` вище. |

---

## 4. Попередньо скомпільований архів (`.vbca` v1.2) і метадані (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Компіляція всіх 53 модулів верхнього рівня `core/` із вихідного коду під час кожного `verum check` або `verum build` додавала б неприйнятну затримку холодного старту. Натомість Verum попередньо компілює `core/` один раз під час збирання інструментарію за допомогою автономного виконуваного файлу `verum_stdlib_precompiler` (`crates/verum_stdlib_precompiler/src/main.rs`) і вбудовує верифіковані результати безпосередньо у виконуваний файл компілятора.

### Конвеєр збирання та сувора політика публікації {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` навмисно не містить вбудованого архіву (розриваючи початковий цикл «курка та яйце»). Виконуючись на звичайному стеку робочого потоку ОС під керуванням `verum_common::memory_budget::BudgetedAllocator`, функція `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) проходить п’ять атомарних етапів:

1. **Знімок вихідних кодів і верифікація запиту**: створює знімок `core/` в ізольованому проміжному каталозі, щоб паралельні редагування робочої області не могли пошкодити запікання.
2. **Початкова компіляція у VBC**: запускає `CompilationPipeline::compile_core` для всіх 53 модулів верхнього рівня (плюс вбудований `prelude`), використовуючи опційний персистентний поокремий кеш модулів `.vbcm`, індексований за дайджестом компілятора, цільовою платформою, режимом валідації та AST модуля. Будь-яка помилка компіляції перериває публікацію (`!result.errors.is_empty()` провалює запікання).
3. **Зворотне зчитування архіву та генерація супровідних файлів**: зчитує назад і валідує підготовлений `runtime.vbca`, після чого формує `runtime.core_metadata` (`VRMETA2\0` v51) та `runtime.symbol_graph` (попередньо просканований індекс функцій/символів для швидкого лінивого пошуку в архіві).
4. **Підписання квитанції та атомарна публікація**: записує дайджест вмісту BLAKE3 у квитанцію запікання, атомарно перейменовує всі підготовлені вихідні файли на їхні цільові місця та верифікує опублікований архів за квитанцією.
5. **Вбудовування в компілятор**: `crates/verum_compiler/build.rs` вбудовує `runtime.vbca`, `runtime.core_metadata` та `runtime.symbol_graph` у сегмент даних лише для читання (`.rodata`) виконуваного файлу `verum`.

### Бінарна розмітка: `runtime.vbca` (VBCA v1.2) і `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — Архів VBC v1.2 (crates/verum_vbc/src/archive.rs)         │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 байти)                                                       │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ КАДРИ МОДУЛІВ І КОМПАКТНІ СПІЛЬНІ СТОРІНКИ (ArchiveFlags::SHARED_BASE)   │
│   FRAME    (тег 0): незалежний базовий VbcModule, стиснений zstd        │
│   PAGE     (тег 1): anchor_id + таблиця рядків + латки zstd + BLAKE3    │
│                     (32B; VBCA 1.2 додає оборотний 8-байтовий предиктор │
│                     дельт)                                              │
│   FOLLOWER (тег 2): 4-байтовий індекс сторінки-власника (нерекурсивний) │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (за зміщенням index_offset)                                       │
│   На модуль: ім’я, data_offset, data_size, content_hash, індекси залежн.│
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 байти, zero-copy у .rodata)                                  │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (читається за O(1) без декодування)            │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ КОМПАКТНИЙ КАТАЛОГ (MetadataDirectory у zstd, декодування < 2 мс)       │
│   Зміст шардів (зміщення, довжини, дайджест BLAKE3) + індекси           │
│   типів/протоколів/функцій + маркери приведень (coercion) + конструктори│
│   варіантів + публічні константи + оголошення context                   │
├─────────────────────────────────────────────────────────────────────────┤
│ ПОМОДУЛЬНІ ШАРДИ (неперервні кадри ModuleMetadataShard у zstd)          │
│   Перевіряються BLAKE3, розпаковуються з обмеженням, кешуються без      │
│   блокувань (OnceLock)                                                  │
└─────────────────────────────────────────────────────────────────────────┘
```

Ключові властивості ефективності обох форматів:

- **Спільні сторінки VBCA v1.2 (`crates/verum_vbc/src/archive/compact.rs`)**: кілька серіалізованих модулів stdlib поділяють великі ділянки пулів констант, дескрипторів типів і скорельованих таблиць `(FunctionId, StringId)`. Кадр `PAGE` запозичує незмінні діапазони байтів із єдиного звичайного якоря `FRAME` (посилання ніколи не бувають рекурсивними), перевіряє цілісність за допомогою кінцевого 32-байтового відбитка сторінки BLAKE3 та застосовує оборотний предиктор дельт із 8-байтовим кроком на довгих скорельованих послідовностях літералів без потреби розбирати таблиці VBC. Потокобезпечний `PageCache` на рівні архіву кешує декодовані бази та сторінки, тому обхід архіву ніколи не розпаковує одну й ту саму сторінку двічі.
- **Схема `VRMETA2\0` v51 із завантаженням за вимогою (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: під час запуску вбудований супровідний файл відкривається без копіювання (zero-copy) із `.rodata`, за сталий час зчитує 32-байтовий `content_hash` і декодує **лише** `MetadataDirectory` (бюджет до 2 мс, нуль матеріалізованих шардів модулів). Перевірка типів декодує окремі кадри `ModuleMetadataShard` за вимогою — перевіряючи дайджест BLAKE3 кожного шарду та обмежуючи вивід zstd (стеля 32 МіБ на шард, стеля 16 МіБ на каталог), — усуваючи зайвий розбір `core/` під час кожного виклику компілятора.

---

## 5. Межі платформних і середовищних піддерев {#platform-and-runtime-boundaries}

Платформно-залежні інтерфейси ОС, архітектурно-залежні інтринсики `@llvm_only` і заглушки спрощеного середовища виконання ізольовані за явними модульними фільтрами `@cfg`, щоб переносні верхні кільця ніколи не пропускали залежності конкретних ОС:

| Піддерево | Фільтр `@cfg` | Відповідальність межі |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Асинхронне відстеження сигналів процесу на базі `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | Прямий ABI ядра `syscall` / `svc #0`, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | Підтримуваний ABI `libSystem.B.dylib`, `kqueue`, `errno` Darwin, потоковість Mach / `ulock` |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, примітиви синхронізації Windows |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Стековий алокатор для голого заліза, статичний кільцевий буфер, обробник паніки abort/halt |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` і `@cfg(runtime = "embedded")` | Синхронні заглушки без середовища виконання (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, портовий ввід-вивід, привілейовані регістри (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, системні регістри, бар’єри пам’яті, операції з кешем (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Сирий режим термінала POSIX `termios` (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Режими вводу/виводу Windows Console API та очікування на дескрипторах |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Спільні черги задач із перехопленням (work-stealing) / локальні черги для асинхронних виконавців |

Переносні фасади розташовуються безпосередньо над цими фільтрованими піддеревами, щоб викликачі вибирали апаратні або ОС-можливості через єдиний уніфікований API:

```verum
// Шаблон, що використовується в core/intrinsics/lowlevel/mod.vr і core/term/raw/mod.vr:
// платформні піддерева обмежені через @cfg, тоді як переносні точки входу диспетчеризуються чисто.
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

Зверніть увагу, що `core.runtime.stack_alloc` (алокатори на стеку, аренах і фіксованих пулах) навмисно **не** обмежений фільтром `@cfg`: його алокатори з фіксованим буфером не мають жодних залежностей від ОС і залишаються однаково придатними як в областях із детермінованою затримкою під профілем середовища `full`, так і на цільових платформах `no_heap` та `embedded`.

---

## Див. також {#see-also}

- [Огляд стандартної бібліотеки](/uk/docs/stdlib/overview) — каталог модулів для користувача, шпаргалка семантичних типів та домовленості щодо іменування.
- [Угода щодо статусів модулів Stdlib](/uk/docs/stdlib/status-convention) — мітки відповідності (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) та правила аудиторських свідчень.
- [Контракти інтринсиків, копіювання значень та ABI](/uk/docs/architecture/intrinsic-and-abi-contracts) — диспетчеризація інтринсиків VBC, повернені посилання, копіювання значень, байтові буфери FFI та зниження під target-triple.
- [Архітектура без libc](/uk/docs/architecture/no-libc-architecture) — суворі платформні межі згенерованих AOT-програм та інспекція артефактів.
- [Байткод VBC](/uk/docs/architecture/vbc-bytecode) — сімейства опкодів VBC та кодування інструкцій.
- [Система модулів](/uk/docs/architecture/module-system) — розв’язання `mount`, модифікатори видимості та структура `cog`.
