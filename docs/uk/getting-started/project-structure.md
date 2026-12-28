---
sidebar_position: 6
title: Структура проєкту
description: Анатомія проєкту Verum — файли, модулі, видимість і робочі простори.
locale: "uk"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/uk/docs/getting-started/project-structure"
---

# Структура проєкту {#project-structure}

Проєкт Verum називається **cog** (шестерня / пакунок). На цій сторінці описано структуру каталогів, маніфест, систему модулів і те, як усе це взаємодіє.

## Анатомія cog {#anatomy-of-a-cog}

Після виконання `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # маніфест пакунка (також приймається Verum.toml)
├── README.md             # створено шаблоном
├── .gitignore            # створено шаблоном
├── src/
│   └── main.vr           # точка входу
├── tests/
│   └── main_test.vr      # інтеграційні тести
├── benches/              # вбудовані бенчмарки (verum bench)
└── examples/             # виконувані приклади
```

У міру зростання проєкту ви організовуєте `src/` у модулі — файли `.vr` і каталоги з `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # необов'язковий корінь бібліотеки
├── config.vr             # модуль: my_project.config
├── handlers/             # модуль-каталог: my_project.handlers
│   ├── mod.vr            #   корінь модуля
│   ├── user.vr           #   підмодуль: my_project.handlers.user
│   └── order.vr          #   підмодуль: my_project.handlers.order
└── protocols.vr          # модуль: my_project.protocols
```

Необов'язкові піддерева на рівні проєкту, які підхоплює система збирання:

| Каталог       | Призначення                                         |
|---------------|-----------------------------------------------------|
| `tests/`      | Інтеграційні тести — по одному файлу на виконуваний модуль |
| `benches/`    | Вбудовані статистичні бенчмарки, що запускаються командою `verum bench` |
| `examples/`   | Виконувані приклади, що запускаються командою `verum run examples/<name>.vr` |
| `proofs/`     | Необов'язковий каталог для сертифікатів теорем (`verum elaborate-proof` типово зберігає у `<source-dir>/elaborated/*.vproof`; перевизначається через `--output-dir`; загальний експорт доведень зовнішніх проєктів недоступний) |
| `target/`     | Артефакти збирання (ігнорується в Git): `debug/`, `release/`, `doc/`, а також `target/.verum_cache/closure-hashes/`, коли використовується `--closure-cache`. Типовий кеш верифікації міститься в `.verum/verify-cache` (налаштовується через `[verify].cache_dir`). |
| `verum.lock`  | Файл блокування залежностей (`Verum.lock` з великої літери також розпізнається) |

Обов'язковими є лише три речі: `verum.toml`, `src/` і або `main.vr`, або `lib.vr` усередині `src/`.

## `verum.toml` — маніфест {#verum-toml-the-manifest}

Маніфест описує ідентифікацію та залежності cog. CLI спочатку перевіряє `Verum.toml`, а за його відсутності переходить до `verum.toml` (саме його зараз створює `verum new`). Тримайте один маніфест на проєкт.

:::info{title="Стандартна бібліотека core та зовнішні залежності"}
`core` (стандартна бібліотека Verum) попередньо скомпільована й постачається в складі інструментарію `verum` — ви можете використовувати `mount core.*` без завантаження зовнішніх пакунків. Шаблони на кшталт `verum new` усе ще можуть записувати `stdlib = "0.1"` у `[dependencies]` як маркер сумісності, тоді як сторонні cog-и розв'язуються через версії з реєстру, локальні записи `path` або координати `git`.
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` і `windows_subsystem` активні в кодогенерації;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units` і `panic` —
# перспективні (активні налаштування: [llvm].target_triple / --target,
# [profile.*] і [linker].lto).
target       = "native"        # "native" = хост
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = кількість ядер CPU
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

Це відображає типовий `verum.toml` після `verum new --profile application`, скорочений для зручності читання. Повна схема охоплює додаткові секції для `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]` та `[verify.modules]`.

`[verify].default_strategy` приймає дев'ять значень: `runtime`, `static`, `formal`,
`proof`, `fast`, `thorough`, `reliable`, `certified` і `synthesize` (будь-яке інше
значення не пройде валідацію маніфесту). `[profile.*].verification` приймає `none`,
ті самі дев'ять стратегій та написання в нижньому регістрі без підкреслень
`complexitytyped`, `coherentstatic`, `coherentruntime` і `coherent` (рівня профілю
`assume` не існує). Усі тринадцять стратегій — включно з написаннями з підкресленням
`complexity_typed`, `coherent_static`, `coherent_runtime` і `coherent` — а також
відстежуваний аудитом аварійний вихід `assume` доступні в атрибутах рівня вихідного
коду `@verify(...)` / `@assume(...)`. (Для політики CBGR `[runtime].cbgr_mode` приймає
`managed`, `checked`, `mixed` або `unsafe`, тоді як `[profile.*].cbgr_checks`
приймає `all`, `optimized`, `proven` або `audit-points`.) Докладніше про призначення
кожної стратегії див. у розділі [поступова верифікація](/uk/docs/verification/gradual-verification).

Повну схему та опис кожного налаштовуваного поля див. у [reference/verum-toml](/uk/docs/reference/verum-toml).

### Профілі {#profiles}

`[language].profile` вибирає типові можливості мови та налаштування верифікації для проєкту:

| Профіль | Блоки `unsafe` | Типова верифікація (`dev` / `release`) | Типове застосування |
|---------|----------------|----------------------------------------|---------------------|
| `application` (типово) | Заборонено | `runtime` / `runtime` | Сервіси, CLI, веб-API (безпечні типово). |
| `systems` | Дозволено | `runtime` / `runtime` | Алокатори, драйвери, FFI, код ОС і низькорівневий код. |
| `research` | Заборонено | `formal` / `certified` | Залежні типи, формальні доведення, задачі з інтенсивним SMT. |

Перевизначайте будь-яке окреме налаштування у секціях `[verify]`, `[safety]`, `[llvm]`, `[linker]` або `[profile.*]`.

## Система модулів {#the-module-system}

### Файли модулів {#module-files}

Назва cog у маніфесті визначає першу частину кожного шляху модуля. Для cog із назвою `my-project` компілятор реєструє `src/main.vr` як `my_project.main`, а `src/model.vr` — як `my_project.model`. Перейменування каталогу робочої копії не змінює жоден із цих шляхів. Вкладений файл додає сегмент для кожного каталогу. Наприклад, `src/handlers/mod.vr` відповідає `my_project.handlers`.

Вкладений cog має власне дерево сирців. Коли ви збираєте або запускаєте проєкт, компілятор починає з визначеного вхідного файлу й припиняє збирати сусідні модулі, щойно досягає каталогу з власним `verum.toml` або `Verum.toml`. Там можна тримати другий проєкт, не додаючи його функції або його `main` до батьківського cog.

### Підключення модулів {#mounting-modules}

Почніть із такого маніфесту в порожньому каталозі.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

У `src/model.vr` надайте іншим модулям цього cog доступ до значення зчитування.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

У `src/main.vr` підключіть функцію через `mount`. Тип `reading` виводиться з сигнатури повернення, тому викликач може звертатися до поля без окремого підключення `Reading`.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

З каталогу, що містить маніфест, запустіть `verum check`, а потім `verum run --tier interpret`. Програма виведе `42`. Приберіть `public(cog)` з оголошення поля й перевірте ще раз. Компілятор повідомить про помилку `E202` у місці доступу до поля, оскільки `value` тепер є приватним для `my_project.model`.

### Шляхи {#paths}

| Корінь | Значення |
|--------|----------|
| `cog` | Кореневий модуль поточного cog |
| `self` | Поточний модуль |
| `super` | Батьківський модуль |

:::note{title="crate наразі також розбирається"}
`crate` лексично перетворюється на той самий токен, що й `cog`, тому `crate.types.User` і `public(crate)` приймаються. Канонічною назвою є `cog`: саме так називається одиниця компіляції, це виводиться в діагностиці та зазначено в граматиці. Пишіть `cog`.
:::

### Видимість {#visibility}

Видимість належить кожному оголошенню. `public` є канонічним ключовим словом (`pub` приймається як синонім); непозначене оголошення є приватним.

Перевірка доступу між модулями застосовує такі правила, коли елемент доходить до неї:

| Модифікатор | Доступно з |
|-------------|------------|
| `public` | Будь-якого модуля. |
| `public(cog)` | Модулів у тому самому cog. |
| `public(super)` | Лише безпосереднього батьківського модуля. |
| `public(in net)` | Названого модуля та його піддерева. |
| `private` або без модифікатора | Лише модуля, де його визначено. |
| `internal` або `protected` | Лише модуля, де його визначено, у поточній перевірці. |

`internal` відрізняється від `public(cog)`. `protected` не надає доступу типам-реалізаціям або підмодулям через цю перевірку. Експорт із вихідного коду може відхиляти обмежені оголошення ще до перевірки їхньої області видимості; завантаження проєктів і кваліфікований доступ також мають обмеження. Перш ніж покладатися на модифікатор для встановлення межі імпорту, див. [Модулі → видимість](/uk/docs/language/modules#visibility).

## Точки входу {#entry-points}

Коли ви передаєте файл із вихідним кодом до `verum run --tier interpret`, інтерпретатор шукає `main` у модулі цього файлу. Сусідній файл може надавати оголошення для програми, не перехоплюючи роль її точки входу. Для звичайного модуля без `main` команда повідомляє про помилку. Виконувані скрипти все одно можуть використовувати інструкції верхнього рівня.

- **Виконувані програми** (`verum new my-app`, типово `--template binary`):
  компілюють `src/main.vr` у виконуваний файл. Точкою входу є `fn main()`, яка може бути `async`.
- **Бібліотеки** (`verum new my-lib --lib` або `--template library`):
  компілюють `src/lib.vr` у багаторазовий cog.
- **Обидва варіанти**: cog може містити одночасно і `src/main.vr`, і `src/lib.vr`.
- **Мовний профіль** (`[language].profile`: `application`, `systems` або `research`) є ортогональним до структури виконуваної програми чи бібліотеки.

Мінімальний `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

Мінімальний `lib.vr`:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Тести {#tests}

Тести зберігаються в `tests/`. Усі три стилі виявляються автоматично:

```verum
// tests/arith.vr

// Звичайний модульний тест — проходить тоді й лише тоді, коли немає паніки.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Тест на основі властивостей (property-based) — тестова обв'язка типово генерує
// 256 випадкових вхідних значень List<Int> і звужує будь-який збій до мінімального контрприкладу.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Параметризований табличний тест — розгортається в add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Кожен файл компілюється як окрема програма верхнього рівня; вони спільно використовують залежності проєкту, але запускаються незалежно. Файл із `fn main()` без атрибутів розглядається як один тест на весь файл (код завершення 0 означає успіх).

Повний посібник див. у **[Інструментарій → Тестування](/uk/docs/tooling/testing)**, а докладний опис обв'язки `@property` — у **[Інструментарій → Тестування властивостей](/uk/docs/tooling/property-testing)**.

Запуск тестів:

```bash
verum test
verum test --filter "addition"             # пошук підрядка за назвою
verum test --interp                        # інтерпретатор Рівня 0 (--tier interpret)
verum test --aot                           # нативний AOT Рівня 1 (--tier aot, типово)
```

## Бенчмарки {#benchmarks}

Verum містить вбудовану систему статистичного бенчмаркінгу (`verum bench`) із бюджетами прогріву, адаптивним семплуванням, звітами про викиди та збереженими базовими лініями. Бенчмарки розміщуються в `benches/`:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` виявляє функції `@bench` без аргументів і вимірює їхній час
виконання безпосередньо (у тому самому процесі на Рівні 0 із `--interp` або через
синтезований виконуваний файл драйвера в AOT Рівня 1 за замовчуванням).

Запуск:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # внутрішньопроцесний Рівень 0 (--tier interpret)
```

## Приклади {#examples}

Виконувані приклади розміщуються в `examples/`:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Кожен приклад є повноцінною програмою Verum (має власну `fn main`).

## Робочі простори {#workspaces}

Багатопакетні (multi-cog) робочі простори спільно використовують файл блокування та цільовий каталог збирання:

```
my-workspace/
├── verum.toml                 # корінь робочого простору
├── verum.lock                 # спільний файл блокування (Verum.lock також розпізнається)
├── target/                    # спільний каталог збирання
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Маніфест робочого простору:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

Маніфести окремих учасників посилаються на сусідні локальні cogs через `path` і явно оголошують зовнішні версії:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

Семантику збирання робочих просторів див. у [tooling/build-system](/uk/docs/tooling/build-system), а публікацію — у [tooling/cog-packages](/uk/docs/tooling/cog-packages).

## Робота під час компіляції — скрипта збирання немає {#compile-time-work-there-is-no-build-script}

У Verum **немає `build.vr`**, і дві задачі, які зазвичай виконує скрипт збирання, вирішуються безпосередньо у звичайному вихідному коді. Це принципова відмінність від Cargo: скрипт збирання — це друга програма на другій мові домовленостей, вивід якої не бачить перевірка типів. Обидві наведені нижче заміни перевіряються тим самим компілятором, що й решта cog.

**Компонування нативної бібліотеки** є декларативним — `@ffi` задає назву бібліотеки, `extern` оголошує її символи, а рядок лінкувальника виводиться з того, що реально використовує модуль:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Читання ресурсу під час компіляції** — це `meta`-функція. Вона виконується під час компіляції з контекстом `BuildAssets`, який доступний лише для читання (`load`, `load_text`, `exists`, `list_dir`, `metadata`, `project_root`, `asset_dirs`), і звітує через `CompileDiag`, тож відсутній ресурс стає помилкою компіляції з точною позицією у коді, а не повідомленням у stderr:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` не може записувати й не може читати поза межами проєкту: шляхи, що містять `..`, відхиляються. `meta`-функція, якій потрібно згенерувати код, повертає `TokenStream` — див. [meta/overview](/uk/docs/language/meta/overview).

## Каталог `target/` {#the-target-directory}

`target/` містить усі артефакти збирання. Структура:

```
target/
├── debug/                      # результат `verum build`
│   ├── my-project              # скомпільований бінарний файл (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # об'єктні файли для кожного cog
├── release/                    # результат `verum build --release`
├── cog-vbca/                   # архіви `verum cog precompile` (`.vbca`)
├── doc/                        # результат `verum doc` (HTML-документація)
└── .verum_cache/
    └── closure-hashes/         # інкрементальний кеш `verum verify --closure-cache`
```

`target/` можна безпечно видалити; він створюється заново з нуля. Типовий
дисковий кеш верифікації міститься поза `target/` у `.verum/verify-cache`
(налаштовується через `[verify].cache_dir`) — його збереження прискорює
наступні верифікації.

## Шаблони ігнорування {#ignore-patterns}

Мінімальний `.gitignore`:

```
target/
verum.lock              # застосунки: комітити  |  бібліотеки: не комітити
```

Комітьте `verum.lock` (або `Verum.lock`) для застосунків, щоб збирання залишалося відтворюваним; не додавайте його для бібліотек, щоб споживачі самі розв'язували версії залежностей. CLI спочатку перевіряє `Verum.lock`, а потім переходить до `verum.lock`.

## Мінімальний verum.toml {#verum-toml-minimum}

Мінімальний маніфест проєкту оголошує ідентифікацію cog та мовний профіль:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

Немає `src/main.vr`? `verum new hello` згенерує обидва файли.

## Далі {#next}

- **[Hello, World](/uk/docs/getting-started/hello-world)** — зберіть працюючу програму.
- **[Огляд мови](/uk/docs/getting-started/tour)** — ознайомтеся з можливостями мови за 10 хвилин.
- **[tooling/build-system](/uk/docs/tooling/build-system)** — як працює `verum build`, профілі, цільові платформи.
- **[tooling/cog-packages](/uk/docs/tooling/cog-packages)** — публікація та використання cogs.
- **[reference/verum-toml](/uk/docs/reference/verum-toml)** — кожне поле маніфесту.
- **[language/modules](/uk/docs/language/modules)** — повний розбір модулів і видимості.
