---
sidebar_position: 6
title: Структура проекта
description: Устройство проекта Verum — файлы, модули, видимость и рабочие пространства.
locale: "ru"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/ru/docs/getting-started/project-structure"
---

# Структура проекта {#project-structure}

Проект Verum называется **cog** (пакет). На этой странице описаны структура
каталогов, манифест, система модулей и их взаимодействие.

## Устройство cog {#anatomy-of-a-cog}

После выполнения `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # манифест пакета (также поддерживается Verum.toml)
├── README.md             # сгенерированный шаблон
├── .gitignore            # сгенерированный шаблон
├── src/
│   └── main.vr           # точка входа
├── tests/
│   └── main_test.vr      # интеграционные тесты
├── benches/              # встроенные бенчмарки (verum bench)
└── examples/             # исполняемые примеры
```

По мере роста проекта вы организуете `src/` в модули — файлы `.vr`
и каталоги с `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # необязательный корень библиотеки
├── config.vr             # модуль: my_project.config
├── handlers/             # каталог-модуль: my_project.handlers
│   ├── mod.vr            #   корень модуля
│   ├── user.vr           #   подмодуль: my_project.handlers.user
│   └── order.vr          #   подмодуль: my_project.handlers.order
└── protocols.vr          # модуль: my_project.protocols
```

Необязательные поддеревья уровня проекта, которые распознаёт система сборки:

| Каталог       | Назначение                                          |
|---------------|-----------------------------------------------------|
| `tests/`      | Интеграционные тесты — по одному бинарному файлу на файл |
| `benches/`    | Встроенные статистические бенчмарки, запускаемые через `verum bench` |
| `examples/`   | Исполняемые примеры, запускаемые через `verum run examples/<name>.vr` |
| `proofs/`     | Необязательный каталог для сертификатов теорем (`verum elaborate-proof` по умолчанию сохраняет в `<source-dir>/elaborated/*.vproof`; путь можно переопределить флагом `--output-dir`; общий экспорт доказательств в сторонние проекты недоступен) |
| `target/`     | Артефакты сборки (в `.gitignore`): `debug/`, `release/`, `doc/`, а также `target/.verum_cache/closure-hashes/` при использовании `--closure-cache`. Кэш верификации по умолчанию располагается в `.verum/verify-cache` (настраивается через `[verify].cache_dir`). |
| `verum.lock`  | Файл блокировки зависимостей (имя `Verum.lock` с заглавной буквы также распознаётся) |

Обязательны только три элемента: `verum.toml`, `src/` и либо
`main.vr`, либо `lib.vr` внутри `src/`.

## `verum.toml` — манифест {#verum-toml-the-manifest}

Манифест описывает метаданные и зависимости cog. CLI
сначала проверяет наличие `Verum.toml`, а при его отсутствии обращается к `verum.toml` (который
сейчас создаёт `verum new`). Храните по одному манифесту на проект.

:::info{title="Стандартная библиотека core и внешние зависимости"}
`core` (стандартная библиотека Verum) предварительно скомпилирована и встроена в инструментарий `verum` — вы можете использовать `mount core.*` без загрузки внешних пакетов. Шаблоны вроде `verum new` могут по-прежнему указывать `stdlib = "0.1"` в `[dependencies]` как маркер совместимости, тогда как сторонние cog разрешаются через версии из реестра, локальные записи `path` или координаты `git`.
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
# `strict_codegen` и `windows_subsystem` активны в кодогенерации;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units` и `panic`
# перспективны на будущее (активные элементы управления: [llvm].target_triple / --target,
# [profile.*] и [linker].lto).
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
async_worker_threads = 0         # 0 = число ядер CPU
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

Этот пример соответствует типичному `verum.toml` после `verum new --profile
application`, сокращённому для удобства чтения. Полная схема включает
дополнительные секции `[codegen]`, `[meta]`, `[protocols]`,
`[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]`
и `[verify.modules]`.

`[verify].default_strategy` принимает девять значений: `runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified` и `synthesize` (любое другое значение не пройдёт валидацию манифеста). `[profile.*].verification` принимает `none`, эти же девять стратегий и написания в нижнем регистре без подчёркиваний: `complexitytyped`, `coherentstatic`, `coherentruntime` и `coherent` (уровня профиля `assume` не существует). Все тринадцать стратегий — включая написания с подчёркиваниями `complexity_typed`, `coherent_static`, `coherent_runtime` и `coherent` — плюс отслеживаемый аудитом обходной путь `assume` доступны в атрибутах `@verify(...)` / `@assume(...)` на уровне исходного кода. (Для политики CBGR `[runtime].cbgr_mode` принимает `managed`, `checked`, `mixed` или `unsafe`, тогда как `[profile.*].cbgr_checks` принимает `all`, `optimized`, `proven` или `audit-points`.) Подробнее о назначении каждой стратегии см. в разделе
[Постепенная верификация](/ru/docs/verification/gradual-verification).

Полную схему и описание каждого настраиваемого поля см. в разделе
[reference/verum-toml](/ru/docs/reference/verum-toml).

### Профили {#profiles}

Поле `[language].profile` выбирает возможности языка и настройки
верификации по умолчанию для проекта:

| Профиль | Блоки `unsafe` | Верификация по умолчанию (`dev` / `release`) | Типичное применение |
|---------|----------------|----------------------------------------------|---------------------|
| `application` (по умолчанию) | Запрещены | `runtime` / `runtime` | Сервисы, CLI, веб-API (безопасность по умолчанию). |
| `systems` | Разрешены | `runtime` / `runtime` | Аллокаторы, драйверы, FFI, код ОС и низкоуровневый код. |
| `research` | Запрещены | `formal` / `certified` | Зависимые типы, формальные доказательства, задачи с активным использованием SMT. |

Любую отдельную настройку можно переопределить в `[verify]`, `[safety]`, `[llvm]`,
`[linker]` или `[profile.*]`.

## Система модулей {#the-module-system}

### Файлы модулей {#module-files}

Имя cog в манифесте определяет первую часть пути каждого модуля.
Для cog с именем `my-project` компилятор регистрирует `src/main.vr` как
`my_project.main`, а `src/model.vr` — как `my_project.model`. Переименование
каталога с рабочей копией оставляет оба пути неизменными. Вложенный файл добавляет сегмент для
каждого каталога. Например, `src/handlers/mod.vr` соответствует `my_project.handlers`.

Вложенный cog имеет собственное дерево исходного кода. При сборке или запуске проекта
компилятор начинает с разрешённого входного файла и прекращает собирать
соседние модули, когда встречает каталог с собственным файлом `verum.toml` или
`Verum.toml`. Там можно держать второй проект, не добавляя его
функции или его `main` в родительский cog.

### Подключение модулей {#mounting-modules}

Начните с такого манифеста в пустом каталоге.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

В `src/model.vr` откройте другим модулям этого cog доступ к значению показания.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

В `src/main.vr` подключите функцию. Тип `reading` выводится из её
возвращаемой сигнатуры, поэтому вызывающий код может использовать поле без отдельного
подключения `Reading`.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Из каталога с манифестом выполните `verum check`, а затем
`verum run --tier interpret`. Программа выведет `42`. Удалите `public(cog)`
из объявления поля и запустите проверку снова. Компилятор сообщит об ошибке `E202` в месте
обращения к полю, так как `value` теперь приватно для `my_project.model`.

### Пути {#paths}

| Корень | Значение |
|--------|----------|
| `cog` | Корневой модуль текущего cog |
| `self` | Текущий модуль |
| `super` | Родительский модуль |

:::note{title="crate пока тоже принимается парсером"}
`crate` преобразуется лексером в тот же токен, что и `cog`, поэтому `crate.types.User` и
`public(crate)` принимаются. Каноническое имя — `cog`: именно так
называется эта единица, именно его выводят диагностики и именно его задаёт
грамматика. Пишите `cog`.
:::

### Видимость {#visibility}

Видимость задаётся для каждого объявления. Каноническое ключевое слово — `public`
(`pub` принимается как синоним); объявление без модификатора считается
приватным.

Средство проверки доступа к модулям применяет следующие правила, когда элемент до него доходит:

| Модификатор | Откуда доступен |
|-------------|-----------------|
| `public` | Любой модуль. |
| `public(cog)` | Модули в том же cog. |
| `public(super)` | Только непосредственный родительский модуль. |
| `public(in net)` | Указанный модуль и его поддерево. |
| `private` или без модификатора | Только модуль, в котором дано объявление. |
| `internal` или `protected` | В текущей реализации проверки — только модуль, в котором дано объявление. |

`internal` отличается от `public(cog)`. `protected` не даёт доступа
реализующим типам или подмодулям через эту проверку. Извлечение экспорта исходников
может отклонить ограниченные объявления ещё до проверки их области действия; при загрузке проекта
и квалифицированном доступе также есть ограничения. Прежде чем полагаться на модификатор
для установки границы импорта, изучите [Модули → видимость](/ru/docs/language/modules#visibility).

## Точки входа {#entry-points}

Когда вы передаёте файл исходного кода в `verum run --tier interpret`,
интерпретатор ищет `main` в модуле этого файла. Соседний файл может
предоставлять объявления для программы, не перехватывая роль её
точки входа. Для обычного модуля без `main` команда сообщает
об ошибке. Исполняемые скрипты по-прежнему могут использовать операторы верхнего уровня.

- **Исполняемые файлы** (`verum new my-app`, по умолчанию `--template binary`):
  компиляция `src/main.vr` в исполняемый файл. Точка входа — `fn main()`,
  которая может быть `async`.
- **Библиотеки** (`verum new my-lib --lib` или `--template library`):
  компиляция `src/lib.vr` в переиспользуемый cog.
- **Оба варианта**: один cog может содержать как `src/main.vr`, так и `src/lib.vr`.
- **Профиль языка** (`[language].profile`: `application`, `systems`
  или `research`) ортогонален структуре бинарного файла или библиотеки.

Минимальный `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

Минимальный `lib.vr`:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Тесты {#tests}

Тесты располагаются в `tests/`. Поддерживаются три стиля, все обнаруживаются автоматически:

```verum
// tests/arith.vr

// Обычный модульный тест — проходит, если не было паники.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Тест на основе свойств — обвязка по умолчанию генерирует 256 случайных
// входных значений List<Int> и сжимает любой сбой до минимального контрпримера.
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

Каждый файл компилируется как отдельная программа верхнего уровня; файлы разделяют
зависимости проекта, но запускаются независимо. Файл с `fn main()`
без атрибутов рассматривается как один тест на весь файл (код выхода 0 означает успех).

Полное руководство см. в разделе **[Инструменты → Тестирование](/ru/docs/tooling/testing)**,
а подробное описание `@property`-тестирования — в разделе **[Инструменты → Тестирование свойств](/ru/docs/tooling/property-testing)**.

Запуск тестов:

```bash
verum test
verum test --filter "addition"             # поиск по подстроке в имени
verum test --interp                        # интерпретатор Уровня 0 (--tier interpret)
verum test --aot                           # нативный AOT Уровня 1 (--tier aot, по умолчанию)
```

## Бенчмарки {#benchmarks}

В Verum встроена система статистического бенчмаркинга (`verum bench`)
с бюджетами прогрева, адаптивным сэмплированием, отчётами о выбросах и сохранёнными
базовыми линиями. Бенчмарки располагаются в `benches/`:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` обнаруживает функции `@bench` без аргументов и напрямую измеряет время их выполнения (в том же процессе на Уровне 0 с флагом `--interp` или через синтезированный бинарный драйвер на нативном AOT Уровня 1 по умолчанию).

Запуск:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # внутрипроцессный режим Уровня 0 (--tier interpret)
```

## Примеры {#examples}

Запускаемые примеры располагаются в `examples/`:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Каждый пример является полноценной программой Verum (содержит собственный `fn main`).

## Рабочие пространства {#workspaces}

Рабочие пространства из нескольких cog разделяют общий файл блокировки и общий каталог сборки:

```
my-workspace/
├── verum.toml                 # корень рабочего пространства
├── verum.lock                 # общий файл блокировки (Verum.lock тоже распознаётся)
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

Манифест рабочего пространства:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

Манифесты отдельных участников ссылаются на соседние локальные cog через `path` и
явно объявляют версии внешних зависимостей:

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

См. [tooling/build-system](/ru/docs/tooling/build-system) о семантике сборки
рабочих пространств и [tooling/cog-packages](/ru/docs/tooling/cog-packages)
о публикации.

## Работа во время компиляции — скрипта сборки нет {#compile-time-work-there-is-no-build-script}

В Verum **нет `build.vr`**, а две задачи, которые обычно решает скрипт сборки,
выполняются прямо в обычном исходном коде. Это сознательное отличие
от Cargo: скрипт сборки — это вторая программа на втором языке соглашений,
результат работы которой не видит система проверки типов. Оба механизма ниже проверяются
тем же компилятором, который проверяет остальной код cog.

**Линковка нативной библиотеки** выполняется декларативно — `@ffi` указывает имя
библиотеки, `extern` объявляет её символы, а строка параметров линковщика
выводится из того, что модуль реально использует:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Чтение ресурса во время компиляции** оформляется как функция `meta`. Она выполняется
во время компиляции с контекстом `BuildAssets`, который доступен только для чтения —
`load`, `load_text`, `exists`, `list_dir`, `metadata`,
`project_root`, `asset_dirs` — и сообщает об ошибках через `CompileDiag`,
так что отсутствующий ресурс становится ошибкой компиляции с привязкой к позиции в коде, а не
сообщением в stderr:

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

`BuildAssets` не может записывать файлы и не может читать за пределами границ
проекта: пути, содержащие `..`, отклоняются. Функция `meta`, которой
нужно сгенерировать код, возвращает `TokenStream` — см.
[meta/overview](/ru/docs/language/meta/overview).

## Каталог `target/` {#the-target-directory}

В `target/` хранятся все артефакты сборки. Структура каталога:

```
target/
├── debug/                      # результат `verum build`
│   ├── my-project              # скомпилированный бинарный файл (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # объектные файлы для каждого cog
├── release/                    # результат `verum build --release`
├── cog-vbca/                   # архивы `verum cog precompile` (`.vbca`)
├── doc/                        # результат `verum doc` (HTML-документация)
└── .verum_cache/
    └── closure-hashes/         # инкрементальный кэш `verum verify --closure-cache`
```

`target/` можно безопасно удалить; каталог будет воссоздан с нуля. Дисковый кэш верификации по умолчанию располагается за пределами `target/` по пути `.verum/verify-cache` (настраивается через `[verify].cache_dir`) — его сохранение ускоряет последующие проверки.

## Шаблоны игнорирования {#ignore-patterns}

Минимальный `.gitignore`:

```
target/
verum.lock              # приложения: коммитить  |  библиотеки: не коммитить
```

Коммитьте `verum.lock` (или `Verum.lock`) для приложений, чтобы сборки оставались
воспроизводимыми; не добавляйте его для библиотек, чтобы потребители сами разрешали
версии зависимостей. CLI сначала проверяет `Verum.lock`, а затем переходит к
`verum.lock`.

## Минимальный verum.toml {#verum-toml-minimum}

Минимальный манифест проекта объявляет идентификатор cog и профиль
языка:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

Нет `src/main.vr`? Команда `verum new hello` создаст и его, и манифест.

## Далее {#next}

- **[Hello, World](/ru/docs/getting-started/hello-world)** — соберите
  работающую программу.
- **[Обзор языка](/ru/docs/getting-started/tour)** — пройдите обзор
  возможностей языка за 10 минут.
- **[tooling/build-system](/ru/docs/tooling/build-system)** — как
  работает `verum build`, профили, целевые платформы.
- **[tooling/cog-packages](/ru/docs/tooling/cog-packages)** — публикация
  и использование cog.
- **[reference/verum-toml](/ru/docs/reference/verum-toml)** — каждое
  поле манифеста.
- **[language/modules](/ru/docs/language/modules)** — полное описание модулей
  и видимости.
