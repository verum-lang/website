---
sidebar_position: 4
title: Структура проєкту
description: Анатомія проєкту Verum — файли, модулі, видимість і робочі простори.
locale: "uk"
canonicalId: "getting-started/project-structure"
canonicalSha256: "1d8e98cf1df28025"
slug: "/uk/docs/getting-started/project-structure"
---

# Структура проєкту {#project-structure}

Проєкт у Verum називається **ког (`cog`)**. На цій сторінці описано його
компонування, маніфест, систему модулів і те, як усе це взаємодіє.

## Анатомія кога {#anatomy-of-a-cog}

Після `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # маніфест пакунка (також приймається Verum.toml)
├── README.md             # створено з шаблону
├── .gitignore            # створено з шаблону
├── src/
│   └── main.vr           # точка входу
├── tests/
│   └── main_test.vr      # інтеграційні тести
├── benches/              # бенчмарки в стилі criterion
└── examples/             # виконувані приклади
```

У міру зростання проєкту ви організовуєте `src/` у модулі — `.vr`-файли
та каталоги з `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # необов'язковий корінь бібліотеки
├── config.vr             # модуль: my_project.config
├── handlers/             # модульний каталог: my_project.handlers
│   ├── mod.vr            #   корінь модуля
│   ├── user.vr           #   підмодуль: my_project.handlers.user
│   └── order.vr          #   підмодуль: my_project.handlers.order
└── protocols.vr          # модуль: my_project.protocols
```

Необов'язкові піддерева рівня проєкту, які система збирання підхоплює автоматично:

| Каталог       | Призначення                                         |
|---------------|-----------------------------------------------------|
| `tests/`      | Інтеграційні тести — по одному файлу на бінарний артефакт |
| `benches/`    | Бенчмарки в стилі Criterion                         |
| `examples/`   | Виконувані приклади, що запускаються через `verum run --example <name>` |
| `proofs/`     | Експортовані пакети `.verum-cert` (створювані за допомогою `@verify(certified)`) |
| `target/`     | Артефакти збирання (у `.gitignore`). `debug/`, `release/`, а також `target/smt-cache/` — контентно-адресований кеш результатів SMT. |
| `verum.lock`  | Файл блокування залежностей (lock file)             |

Обов'язковими є лише три речі: `verum.toml`, `src/` і `main.vr` або
`lib.vr` усередині `src/`.

## `verum.toml` — маніфест {#verum-toml-the-manifest}

Маніфест описує ідентичність кога та його залежності. Канонічна назва
файлу — `verum.toml` (у нижньому регістрі — саме її генерує `verum new`);
компілятор також приймає історичне написання `Verum.toml` для зворотної
сумісності, але новим проєктам варто дотримуватися нижнього регістру.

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
target       = ""              # "" = хост
opt_level    = 0               # 0..3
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
cbgr_mode            = "mixed"   # all | mixed | optimized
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

Це відповідає типовому `verum.toml` після `verum new --profile application`,
скороченому для зручності читання. Повна схема охоплює додаткові секції
`[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`,
`[debug]`, `[lsp]`, `[registry]` та `[verify.modules]`.

Усі дев'ять назв `verify_strategy` — `runtime`, `static`, `formal`,
`proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize` —
приймаються у `default_strategy`. Див.
[поступову верифікацію](/uk/docs/verification/gradual-verification), щоб
дізнатися про призначення кожної стратегії.

Див. [reference/verum-toml](/uk/docs/reference/verum-toml), щоб переглянути
повну схему та кожне поле конфігурації.

### Профілі {#profiles}

`[cog].profile` обирає типові налаштування верифікації та збирання для
проєкту:

| Профіль        | Типова стратегія | Оптимізація збирання | Типове застосування           |
|----------------|------------------|----------------------|-------------------------------|
| `application`  | `static`         | `balanced`           | Сервіси, CLI-утиліти.         |
| `systems`      | `formal`         | `aggressive`         | Системний код (ОС, мережа).   |
| `research`     | `thorough`       | `balanced`           | Дослідження з інтенсивними доведеннями. |

Будь-яке окреме налаштування можна перевизначити в секціях `[verify]` / `[build]`.

## Система модулів {#the-module-system}

### Файли модулів {#module-files}

Назва кога в маніфесті визначає першу частину кожного шляху модуля. Для
кога з назвою `my-project` компілятор реєструє `src/main.vr` як
`my_project.main`, а `src/model.vr` як `my_project.model`. Перейменування
каталогу з кодом залишає обидва шляхи незмінними. Вкладений файл додає
сегмент для кожного каталогу. Наприклад, `src/handlers/mod.vr` володіє
`my_project.handlers`.

Вкладений ког має власне дерево вихідного коду. Коли ви збираєте або
запускаєте проєкт, компілятор починає з розв'язаного вхідного файлу і
припиняє збирати сусідні модулі, щойно натрапляє на каталог із власним
`verum.toml` або `Verum.toml`. Ви можете тримати там другий проєкт, не
додаючи його функції чи його `main` до батьківського кога.

### Підключення модулів {#mounting-modules}

Почніть із цього маніфесту в порожньому каталозі.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

У `src/model.vr` надайте іншим модулям цього кога доступ до значення показника.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

У `src/main.vr` підключіть функцію через `mount`. Тип `reading` виводиться з
її сигнатури повернення, тож викликач може користуватися полем без окремого
підключення `Reading`.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Із каталогу, що містить маніфест, запустіть `verum check`, а потім
`verum run --tier interpret`. Програма виведе `42`. Приберіть `public(cog)`
з оголошення поля й перевірте знову. Компілятор повідомить про `E202` у місці
доступу до поля, оскільки `value` тепер є приватним для `my_project.model`.

### Шляхи {#paths}

| Корінь | Значення |
|--------|----------|
| `cog` | Кореневий модуль поточного кога |
| `self` | Поточний модуль |
| `super` | Батьківський модуль |

:::note{title="`crate` наразі теж розбирається"}
`crate` лексично перетворюється на той самий токен, що й `cog`, тому
`crate.types.User` і `public(crate)` приймаються. Канонічною назвою є `cog`:
саме так називається ця одиниця, саме це виводить діагностика і саме це
визначає граматика. Пишіть `cog`.
:::

### Видимість {#visibility}

Видимість належить кожному оголошенню. `public` та `pub` еквівалентні;
оголошення без модифікатора є приватним.

Перевіряльник доступу до модулів використовує ці правила, коли елемент
досягає його:

| Модифікатор | Доступно з |
|-------------|------------|
| `pub` | Будь-якого модуля. |
| `pub(cog)` або `pub(crate)` | Модулів того самого кога. |
| `pub(super)` | Лише безпосереднього батьківського модуля. |
| `pub(in net)` | Названого модуля та його піддерева. |
| `private` або без модифікатора | Лише модуля, де визначено. |
| `internal` або `protected` | У поточному перевіряльнику — лише модуля, де визначено. |

`internal` відрізняється від `pub(cog)`. `protected` не надає доступу типам,
які реалізують протокол, чи підмодулям через цю перевірку. Видобування експортів
вихідного коду може відхиляти обмежені оголошення ще до перевірки їхньої області
видимості; завантаження проєктів і кваліфікований доступ також мають обмеження.
Див. [Модулі → видимість](/uk/docs/language/modules#visibility), перш ніж
покладатися на модифікатор для встановлення межі імпорту.

## Точки входу {#entry-points}

Коли ви передаєте файл вихідного коду до `verum run --tier interpret`,
інтерпретатор шукає `main` у модулі цього файлу. Сусідній файл може надавати
оголошення для програми, не перебираючи роль її точки входу. Для звичайного
модуля без `main` команда повідомляє про помилку. Виконувані скрипти й далі
можуть використовувати інструкції верхнього рівня.

- **Застосунки** (`profile = "application"`): компілюють `src/main.vr` у
  виконуваний файл. Точкою входу є `fn main()`, яка може бути `async`.
- **Бібліотеки** (`profile = "systems"` або `"research"`): компілюють
  `src/lib.vr` у дистрибутивний ког.
- **Обидва**: проєкт може мати обидва файли — `verum build` створює
  обидва артефакти.

Мінімальний `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

Мінімальний `lib.vr`:

```verum
pub type UserId is (Int) { self > 0 };

pub fn create_user(name: Text) -> User { ... }
```

## Тести {#tests}

Тести зберігаються в `tests/`. Три стилі, усі виявляються автоматично:

```verum
// tests/arith.vr

// Звичайний модульний тест — проходить, якщо не сталося паніки.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Тест на основі властивостей — тестовий рушій обирає 100 випадкових пар (Int, Int) і
// звужує будь-яку невдачу до мінімального контрприкладу.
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

Кожен файл компілюється як окрема програма верхнього рівня; вони поділяють
залежності проєкту, але запускаються незалежно. Файл із `fn main()` і без
атрибутів трактується як один тест на весь файл (код виходу 0 означає успіх).

Див. **[Інструментарій → Тестування](/uk/docs/tooling/testing)** для повного
посібника або **[Інструментарій → Тестування властивостей](/uk/docs/tooling/property-testing)**
для детального опису `@property`.

Запуск тестів:

```bash
verum test
verum test --filter "addition"             # за назвою
verum test --tier integration              # лише integration/
verum test --tier aot                      # запустити набір на Рівні 1
```

## Бенчмарки {#benchmarks}

Бенчмарки зберігаються в `benches/`:

```verum
@bench
fn sort_1000_random() using [Benchmark] {
    // Контекст — `Benchmark`; `Bencher` — це те, що він вам надає.
    let xs = random_ints(1000);
    let mut b = Benchmark.new("sort_1000_random");
    b.iter(|| xs.clone().sort());
}
```

Запуск:

```bash
verum bench
verum bench --filter "sort"
verum bench --baseline baseline
```

## Приклади {#examples}

Виконувані приклади зберігаються в `examples/`:

```
examples/
├── quickstart.vr       # verum run --example quickstart
└── http_server.vr      # verum run --example http_server
```

Кожен приклад є повноцінною програмою Verum (має власну `fn main`).

## Робочі простори {#workspaces}

Багатокогові робочі простори спільно використовують файл блокування та
каталог збирання:

```
my-workspace/
├── verum.toml                 # корінь робочого простору
├── Verum.lock                 # спільне блокування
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

[workspace.dependencies]
# Спільні версії залежностей
serde = "1.4"
http  = "0.8"
```

Окремі маніфести учасників можуть успадковувати залежності:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[dependencies]
core  = { path = "../core" }
serde = { workspace = true }       # успадкувати з робочого простору
http  = { workspace = true }
```

Див. [tooling/build-system](/uk/docs/tooling/build-system), щоб дізнатися про
семантику збирання робочих просторів, і [tooling/cog-packages](/uk/docs/tooling/cog-packages)
щодо публікації.

## Робота під час компіляції — скрипту збирання немає {#compile-time-work-there-is-no-build-script}

У Verum **немає `build.vr`**, а дві задачі, які зазвичай виконує скрипт
збирання, натомість вирішуються у звичайному вихідному коді. Це свідома
відмінність від Cargo: скрипт збирання — це друга програма другою мовою
умовних домовленостей, вивід якої перевіряльник типів не бачить. Обидві
наведені нижче заміни перевіряються тим самим компілятором, який перевіряє
решту кога.

**Компонування нативної бібліотеки** є декларативним — `@ffi` називає
бібліотеку, `extern` оголошує її символи, а рядок компонувальника
виводиться з того, що модуль справді використовує:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Читання ресурсу під час компіляції** — це `meta`-функція. Вона
виконується під час компіляції з контекстом `BuildAssets`, який доступний
лише для читання — `load`, `load_text`, `exists`, `list_dir`, `metadata`,
`project_root`, `asset_dirs` — і звітує через `CompileDiag`, тож відсутній
ресурс стає помилкою компіляції з прив'язкою до позиції в коді, а не
повідомленням у stderr:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{Span};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", Span.call_site());
            ""
        }
    }
}
```

`BuildAssets` не може записувати й не може читати поза межами проєкту:
шляхи, що містять `..`, відхиляються. `meta`-функція, якій потрібно
згенерувати код, повертає `TokenStream` — див.
[meta/overview](/uk/docs/language/meta/overview).

## Каталог `target/` {#the-target-directory}

`target/` зберігає всі артефакти збирання. Структура:

```
target/
├── debug/              # вивід `verum build`
│   ├── my-project      # бінарний файл (або my-project.cog для бібліотек)
│   └── deps/           # об'єктні файли для кожного кога
├── release/            # вивід `verum build --release`
├── doc/                # вивід `verum doc` (HTML-документація)
├── proof-cache/        # мемоїзовані результати SMT-розв'язувача (прискорюють повторну верифікацію)
└── expand/             # вивід `verum expand` (розгортання макросів)
```

`target/` можна безпечно видаляти; він створюється наново з нуля.
`proof-cache/` варто зберігати — він містить кешовані результати SMT, які
прискорюють подальші верифікації.

## Шаблони ігнорування {#ignore-patterns}

Мінімальний `.gitignore`:

```
target/
Verum.lock              # застосунки: комітьте  |  бібліотеки: не комітьте
```

Комітьте `Verum.lock` для застосунків (відтворювані збирання); не додавайте
його для бібліотек (викликачі самі обирають версії залежностей).

## Мінімальний `verum.toml` {#verum-toml-minimum}

Абсолютний мінімум — чотири рядки:

```toml
[cog]
name = "hello"
version = "0.1.0"
edition = "2026"
```

Немає `src/main.vr`? `verum new hello` згенерує обидва файли.

## Далі {#next}

- **[Hello, World](/uk/docs/getting-started/hello-world)** — зберіть
  працюючу програму.
- **[Огляд мови](/uk/docs/getting-started/tour)** — пройдіться
  можливостями мови за 10 хвилин.
- **[tooling/build-system](/uk/docs/tooling/build-system)** — як працює
  `verum build`, профілі, цілі.
- **[tooling/cog-packages](/uk/docs/tooling/cog-packages)** — публікація
  та використання когів (`cog`).
- **[reference/verum-toml](/uk/docs/reference/verum-toml)** — кожне
  поле маніфесту.
- **[language/modules](/uk/docs/language/modules)** — повний опис
  модулів і видимості.
