---
sidebar_position: 4
title: Структура проекта
description: "Анатомия проекта Verum — файлы, модули, видимость и рабочие области."
locale: "ru"
canonicalId: "getting-started/project-structure"
canonicalSha256: "1d8e98cf1df28025"
slug: "/ru/docs/getting-started/project-structure"
---

# Структура проекта {#project-structure}

Проект на Verum называется **когом (cog)**. На этой странице рассматриваются структура каталогов, манифест, система модулей и то, как всё это взаимодействует.

## Анатомия кога {#anatomy-of-a-cog}

После выполнения `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # манифест пакета (также допускается Verum.toml)
├── README.md             # сгенерированный шаблон
├── .gitignore            # сгенерированный шаблон
├── src/
│   └── main.vr           # точка входа
├── tests/
│   └── main_test.vr      # интеграционные тесты
├── benches/              # бенчмарки в стиле criterion
└── examples/             # исполняемые примеры
```

По мере роста проекта вы организуете `src/` в модули — файлы `.vr` и каталоги с `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # опциональный корень библиотеки
├── config.vr             # модуль: my_project.config
├── handlers/             # модульный каталог: my_project.handlers
│   ├── mod.vr            #   корень модуля
│   ├── user.vr           #   подмодуль: my_project.handlers.user
│   └── order.vr          #   подмодуль: my_project.handlers.order
└── protocols.vr          # модуль: my_project.protocols
```

Опциональные поддеревья уровня проекта, подхватываемые системой сборки:

| Каталог       | Назначение                                           |
|---------------|------------------------------------------------------|
| `tests/`      | Интеграционные тесты — по одному файлу на бинарный файл |
| `benches/`    | Бенчмарки в стиле Criterion                          |
| `examples/`   | Исполняемые примеры, запускаемые через `verum run --example <name>` |
| `proofs/`     | Экспортированные пакеты `.verum-cert` (создаются при `@verify(certified)`) |
| `target/`     | Артефакты сборки (в `.gitignore`). `debug/`, `release/`, а также `target/smt-cache/` — кэш результатов SMT с адресацией по содержимому. |
| `verum.lock`  | Файл блокировки зависимостей                         |

Обязательны только три элемента: `verum.toml`, `src/` и либо `main.vr`, либо `lib.vr` внутри `src/`.

## `verum.toml` — манифест {#verum-toml-the-manifest}

Манифест описывает идентификационные данные кога и его зависимости. Каноническое имя файла — `verum.toml` (в нижнем регистре — именно его генерирует `verum new`); компилятор также принимает историческое написание `Verum.toml` для обратной совместимости, но новым проектам следует придерживаться нижнего регистра.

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
target       = ""              # "" = host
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
async_worker_threads = 0         # 0 = число CPU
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

Этот пример соответствует типичному `verum.toml` после выполнения `verum new --profile application`, сокращённому для удобства чтения. Полная схема включает дополнительные секции для `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]` и `[verify.modules]`.

Все девять имён `verify_strategy` — `runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize` — принимаются в `default_strategy`. Подробности работы каждой стратегии смотрите в разделе
[«Постепенная верификация»](/ru/docs/verification/gradual-verification).

Полную схему и описание каждого настраиваемого поля смотрите в разделе [reference/verum-toml](/ru/docs/reference/verum-toml).

### Профили {#profiles}

Поле `[cog].profile` задаёт настройки верификации и сборки проекта по умолчанию:

| Профиль        | Стратегия по умолчанию | Оптимизация сборки | Типичное применение                |
|----------------|------------------------|--------------------|------------------------------------|
| `application`  | `static`               | `balanced`         | Сервисы, CLI-утилиты.              |
| `systems`      | `formal`               | `aggressive`       | Системный код (ОС, сети).          |
| `research`     | `thorough`             | `balanced`         | Проекты с высокой долей доказательств. |

Любой отдельный параметр можно переопределить в секциях `[verify]` / `[build]`.

## Система модулей {#the-module-system}

### Файлы модулей {#module-files}

Имя кога в манифесте определяет первую часть каждого пути модуля. Для кога с именем `my-project` компилятор регистрирует `src/main.vr` как `my_project.main`, а `src/model.vr` — как `my_project.model`. Переименование каталога проекта не изменяет оба эти пути. Вложенный файл добавляет по одному сегменту для каждого каталога. Например, `src/handlers/mod.vr` владеет модулем `my_project.handlers`.

У вложенного кога собственное дерево исходников. Когда вы собираете или запускаете проект, компилятор начинает с разрешённого входного файла и прекращает сбор соседних модулей, когда встречает каталог с собственным `verum.toml` или `Verum.toml`. Вы можете держать там второй проект, не добавляя его функции или его `main` в родительский ког.

### Подключение модулей {#mounting-modules}

Начните со следующего манифеста в пустом каталоге.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

В файле `src/model.vr` откройте другим модулям этого кога доступ к значению показания:

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

В файле `src/main.vr` подключите функцию. Тип `reading` выводится из её сигнатуры возвращаемого значения, поэтому вызывающий код может обращаться к полю без отдельного подключения `Reading`.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Из каталога с манифестом выполните `verum check`, затем `verum run --tier interpret`. Программа выведет `42`. Удалите `public(cog)` из объявления поля и проверьте снова. Компилятор сообщит об ошибке `E202` в месте доступа к полю, поскольку `value` теперь приватно в `my_project.model`.

### Пути {#paths}

| Корень  | Значение                  |
|---------|---------------------------|
| `cog`   | Корневой модуль текущего кога |
| `self`  | Текущий модуль            |
| `super` | Родительский модуль       |

:::note{title="Слово `crate` сейчас тоже распознаётся парсером"}
`crate` лексически сводится к тому же токену, что и `cog`, поэтому конструкции `crate.types.User` и `public(crate)` принимаются. Однако каноническим именем является `cog`: именно так называется эта единица, это имя выводится в диагностике и указано в грамматике. Пишите `cog`.
:::

### Видимость {#visibility}

Видимость относится к каждому объявлению. `public` и `pub` эквивалентны; объявление без модификатора является приватным.

Средство проверки доступа к модулям применяет следующие правила, когда элемент до него доходит:

| Модификатор             | Откуда доступен                        |
|-------------------------|----------------------------------------|
| `pub`                   | Любой модуль.                          |
| `pub(cog)` или `pub(crate)` | Модули внутри того же кога.        |
| `pub(super)`            | Только непосредственный родительский модуль. |
| `pub(in net)`           | Указанный модуль и его поддерево.      |
| `private` или без модификатора | Только модуль объявления.        |
| `internal` или `protected` | В текущей проверке — только модуль объявления. |

Модификатор `internal` отличается от `pub(cog)`. `protected` в рамках данной проверки не открывает доступ реализующим типам или подмодулям. Извлечение экспортов исходного кода может отклонять ограниченные объявления ещё до проверки их области видимости; загрузка проектов и квалифицированный доступ также имеют ограничения. Прежде чем полагаться на модификатор для создания границы импорта, изучите раздел
[«Модули → видимость»](/ru/docs/language/modules#visibility).

## Точки входа {#entry-points}

Когда вы передаёте исходный файл команде `verum run --tier interpret`, интерпретатор ищет `main` в модуле этого файла. Соседний файл может предоставлять объявления для программы, не перехватывая роль точки входа. Для обычного модуля без `main` команда сообщает об ошибке. Исполняемые скрипты по-прежнему могут использовать инструкции верхнего уровня.

- **Приложения** (`profile = "application"`): компиляция `src/main.vr` в исполняемый файл. Точка входа — `fn main()`, которая может быть `async`.
- **Библиотеки** (`profile = "systems"` или `"research"`): компиляция `src/lib.vr` в распространяемый ког.
- **Оба варианта**: проект может содержать оба файла — `verum build` соберёт оба артефакта.

Минимальный `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

Минимальный `lib.vr`:

```verum
pub type UserId is (Int) { self > 0 };

pub fn create_user(name: Text) -> User { ... }
```

## Тесты {#tests}

Тесты располагаются в каталоге `tests/`. Поддерживаются три стиля, все они обнаруживаются автоматически:

```verum
// tests/arith.vr

// Обычный модульный тест — проходит, если нет паники.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Тестирование свойств — обвязка выбирает 100 случайных пар (Int, Int) и
// сжимает любой сбой до минимального контрпримера.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Параметризованный табличный тест — разворачивается в add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Каждый файл компилируется как отдельная программа верхнего уровня; тесты разделяют зависимости проекта, но выполняются независимо. Файл с `fn main()` без атрибутов рассматривается как один цельный тест (код выхода 0 означает успех).

Полное руководство смотрите в разделе **[Инструментарий → Тестирование](/ru/docs/tooling/testing)**, а подробное описание обвязки `@property` — в **[Инструментарий → Тестирование свойств](/ru/docs/tooling/property-testing)**.

Запуск тестов:

```bash
verum test
verum test --filter "addition"             # по имени
verum test --tier integration              # только integration/
verum test --tier aot                      # запустить набор на уровне 1
```

## Бенчмарки {#benchmarks}

Бенчмарки располагаются в каталоге `benches/`:

```verum
@bench
fn sort_1000_random() using [Benchmark] {
    // Контекст — `Benchmark`; он предоставляет `Bencher`.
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

## Примеры {#examples}

Исполняемые примеры располагаются в каталоге `examples/`:

```
examples/
├── quickstart.vr       # verum run --example quickstart
└── http_server.vr      # verum run --example http_server
```

Каждый пример представляет собой полноценную программу на Verum (со своей `fn main`).

## Рабочие области {#workspaces}

Рабочие области с несколькими когами разделяют общий файл блокировки и общий каталог сборки:

```
my-workspace/
├── verum.toml                 # корень рабочей области
├── Verum.lock                 # общий файл блокировки
├── target/                    # общий каталог сборки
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

Манифест рабочей области:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]

[workspace.dependencies]
# Общие версии зависимостей
serde = "1.4"
http  = "0.8"
```

Манифесты отдельных участников могут наследовать настройки:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[dependencies]
core  = { path = "../core" }
serde = { workspace = true }       # наследование из рабочей области
http  = { workspace = true }
```

Семантику сборки рабочих областей смотрите в разделе [tooling/build-system](/ru/docs/tooling/build-system), а публикацию пакетов — в [tooling/cog-packages](/ru/docs/tooling/cog-packages).

## Работа на этапе компиляции — сборочных скриптов нет {#compile-time-work-there-is-no-build-script}

В Verum **нет `build.vr`**, а две задачи, которые обычно выполняет сборочный скрипт, решаются непосредственно в обычном исходном коде. Это осознанное отличие от Cargo: сборочный скрипт — это вторая программа, написанная на втором языке соглашений, результат которой невидим для системы проверки типов. Оба приведённых ниже механизма проверяются тем же компилятором, который проверяет остальной ког.

**Компоновка нативной библиотеки** выполняется декларативно — `@ffi` указывает библиотеку, `extern` объявляет её символы, а строка параметров компоновщика выводится из того, что модуль реально использует:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Чтение ресурса на этапе компиляции** выполняется через функцию `meta`. Она запускается во время компиляции с контекстом `BuildAssets`, который работает только на чтение — `load`, `load_text`, `exists`, `list_dir`, `metadata`, `project_root`, `asset_dirs` — и сообщает об ошибках через `CompileDiag`, благодаря чему отсутствующий ресурс становится ошибкой компиляции с привязкой к позиции в коде, а не просто сообщением в stderr:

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

`BuildAssets` не может записывать и не может читать за пределами проекта: пути, содержащие `..`, отклоняются. Функция `meta`, которой нужно сгенерировать код, возвращает `TokenStream` — смотрите [meta/overview](/ru/docs/language/meta/overview).

## Каталог `target/` {#the-target-directory}

Каталог `target/` хранит все артефакты сборки. Структура:

```
target/
├── debug/              # вывод `verum build`
│   ├── my-project      # бинарный файл (или my-project.cog для библиотек)
│   └── deps/           # объектные файлы по когам
├── release/            # вывод `verum build --release`
├── doc/                # вывод `verum doc` (HTML-документация)
├── proof-cache/        # мемоизация SMT-солвера (ускоряет повторную верификацию)
└── expand/             # вывод `verum expand` (раскрытие макросов)
```

`target/` можно безопасно удалять; он пересоздаётся с нуля.
Каталог `proof-cache/` стоит сохранять — он хранит кэшированные результаты SMT, ускоряющие последующие проверки.

## Шаблоны игнорирования {#ignore-patterns}

Минимальный `.gitignore`:

```
target/
Verum.lock              # приложения: коммитить  |  библиотеки: не коммитить
```

Коммитьте `Verum.lock` для приложений (воспроизводимые сборки); не добавляйте его в репозиторий для библиотек (вызывающий код сам выбирает версии зависимостей).

## Минимальный verum.toml {#verum-toml-minimum}

Абсолютный минимум — четыре строки:

```toml
[cog]
name = "hello"
version = "0.1.0"
edition = "2026"
```

Нет `src/main.vr`? `verum new hello` создаст оба файла.

## Дальше {#next}

- **[Hello, World](/ru/docs/getting-started/hello-world)** — соберите работающую программу.
- **[Обзор языка](/ru/docs/getting-started/tour)** — пройдите основные возможности языка за 10 минут.
- **[tooling/build-system](/ru/docs/tooling/build-system)** — как работает `verum build`, профили и целевые платформы.
- **[tooling/cog-packages](/ru/docs/tooling/cog-packages)** — публикация и использование когов.
- **[reference/verum-toml](/ru/docs/reference/verum-toml)** — все поля манифеста.
- **[language/modules](/ru/docs/language/modules)** — полное описание модулей и правил видимости.
