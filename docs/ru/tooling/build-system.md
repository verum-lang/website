---
sidebar_position: 2
title: Система сборки
description: "Документация Verum: система сборки."
locale: "ru"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/ru/docs/tooling/build-system"
---

# Система сборки {#build-system}

`verum build` запускает полный конвейер компиляции (см. [архитектуру](/ru/docs/architecture/compilation-pipeline)) с инкрементальным и параллельным выполнением.

## Быстрый старт {#quick-start}

Проверьте минимальный автономный модуль с константами времени компиляции (`const`)
и метаданными исходного файла (`@file()`) с помощью `verum run --interp` или
`verum build`:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Профили {#profiles}

Три встроенных профиля:

- **`dev`** (по умолчанию) — быстрая компиляция, отладочная информация, CBGR (ссылки с поколениями и возможностями) включён, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (по умолчанию), опциональная LTO (`--lto` / `[linker].lto`), CBGR с повышением по анализу ускользания (`--cbgr` / `[cbgr]`).
- **`bench`** — оптимизации `release` с сохранением отладочных символов для профилирования.

### Сравнение профилей {#profile-comparison}

| Профиль | Вызов | Оптимизации | Отладочная информация | CBGR и верификация по умолчанию |
|---|---|---|---|---|
| `dev` | `verum build` | Быстрая компиляция (`opt_level = 0`) | Включена | Полные проверки CBGR, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (по умолчанию) + `--lto` / `[linker].lto` | Отключена | CBGR с повышением по анализу ускользания |
| `bench` | `verum bench` | `-O3` | Включена (для профилировщиков) | Оптимизации `release` с таблицами символов |

Даже при `opt_level = 0` команда `verum build --release` использует `[profile.release.linker]` и записывает исполняемый файл в `target/release/`. Для профиля `dev` используются `[profile.dev.linker]` и `target/debug/`.

Полную схему манифеста (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`) см. в **[справочнике `verum.toml`](/ru/docs/reference/verum-toml)**.

Настройка в `verum.toml` (поля `[profile.<name>]` из `Profile`):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # принудительная чистая сборка при каждом изменении

[profile.release.linker]
lto           = "thin"         # none | thin | fat (активное управление LTO)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` также разбирает `lto`, `codegen_units` и `cbgr_checks` для
совместимости манифеста, однако эти три ключа уровня профиля пока не подключены
к `NewCompilerOptions` — настраивайте LTO через `--lto` или `[linker].lto` /
`[profile.release.linker].lto`, а режим CBGR — через `--cbgr` или `[cbgr]`.

## Инкрементальная компиляция {#incremental-compilation}

Кэши компиляции размещаются в выделенных каталогах внутри `target/` и
`.verum/`:

- `target/.verum-cache/core/` — кэш предкомпилированного архива ядра стандартной библиотеки.
- `target/.verum-check-cache/v1.bin` — кэш инкрементальной проверки, привязанный к
  дайджестам исходного кода и зависимостей.
- `target/aot-object-cache/` — кэшированные объектные файлы AOT.
- `.verum/verify-cache` — кэшированные вердикты SMT-верификации.

Точные правила инвалидации см. в разделе **[Архитектура → инкрементальная компиляция](/ru/docs/architecture/incremental-compilation)**.

## Параллелизм {#parallelism}

- **Вывод типов**: параллельно по модулям через `rayon`.
- **Кодогенерация VBC и LLVM**: параллельное понижение и проходы бэкенда LLVM по
  модулям и функциям.
- **SMT-верификация**: параллельно по обязательствам, с общим кэшем.

`verum build -j 16` задаёт уровень параллелизма явно.

## Кросс-компиляция {#cross-compilation}

`--target <triple>` задаёт целевую платформу для генерации кода и имеет приоритет над `[llvm].target_triple` в `Verum.toml`. Одного `[linker].target` недостаточно для смены целевой платформы генератора кода. По умолчанию используется платформа хоста. Для сборки исполняемого файла дополнительно нужна поддержка компоновки. Чтобы изучить код или передать объектный файл компоновщику производителя платы, остановите сборку до этого этапа.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

Для сборки статической прошивки ELF командой `verum build --target thumbv7em-none-eabi` укажите в `Verum.toml` оба файла платы. Относительные пути отсчитываются от каталога манифеста.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` описывает карту памяти. Перемещаемый объектный файл `startup.o` должен соответствовать целевой платформе, экспортировать обработчик сброса и ссылаться на `verum_main` из исполняемой секции. Задайте имя обработчика в `entry_point` или укажите `ENTRY(Reset_Handler)` в скрипте. Для Thumb младший бит адреса входа должен быть равен единице.

Используйте встроенный ELF-компоновщик LLD и удалите переменную окружения `VERUM_USE_SYSTEM_LINKER`. Исключите библиотеки, пути их поиска, экспорт символов, `extra_flags`, LTO при компоновке и `--strip`. При компоновке проверяется структура ELF. Запуск и инициализацию памяти проверяйте на плате.

[Установка → Кросс-компиляция программ на Verum](/ru/docs/getting-started/installation#cross-compiling-verum-programs)

## Скрипты сборки — их нет намеренно {#build-scripts-there-are-none-on-purpose}

В Verum нет файла `build.vr` и нет фазы скрипта сборки. Скрипт сборки — это вторая программа, которую не видит проверщик типов, общающаяся со сборкой через соглашения о stdout; две задачи, для которых он обычно используется, здесь реализованы как конструкции языка первого класса.

**Нативные библиотеки** объявляются там, где они используются, и строка линковки выводится из объявления:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Чтение ресурсов на этапе компиляции и генерация кода** выполняются функциями `meta`, которые запускаются во время компиляции и проверяются системой типов так же, как и любая другая функция. `BuildAssets` предоставляет доступ только на чтение и ограничен каталогом проекта; `CompileDiag` превращает отсутствующий входной файл в полноценную диагностику вместо сбоя процесса:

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

См. [meta/staging](/ru/docs/language/meta/staging) о том, когда выполняется функция `meta`, и [meta/token-api](/ru/docs/language/meta/token-api) о генерации кода вместо чтения данных.

## Возможности (features) {#features}

Флаги возможностей в стиле Cargo:

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Линковка {#linking}

Флаги CLI охватывают типовые случаи; секция манифеста `[linker]` задаёт переопределения для конкретных платформ.

**Быстрые переключатели** (соответствуют флагам CLI 1 к 1):

```bash
verum build --lto thin            # оптимизация времени линковки (LTO)
verum build --lto full            # максимальный выигрыш, дольше линковка
verum build --static-link         # запросить статическую линковку; проверьте результат
verum build --strip               # удалить все символы
verum build --strip-debug         # удалить только отладочную информацию, сохранив имена
```

**Секция манифеста**:

```toml
[linker]
# Глобальные настройки по умолчанию
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Поплатформенные переопределения — объединяются с глобальными настройками
# по умолчанию на соответствующей целевой платформе.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Явно запрошенные внешние библиотеки остаются зависимостями программы. Ни `--static-link`, ни статическое включение внешней библиотеки не доказывают [соответствие требованиям без libc (no-libc)](/ru/docs/architecture/no-libc-architecture).

Переопределения на уровне профиля (продакшн-настройки применяются только в `release`):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Приоритет для конкретной сборки: `флаг CLI > [profile.<active>.linker] > [linker.<os>] > [linker] > по умолчанию`.

## Выдача промежуточных артефактов {#emitting-intermediate-artefacts}

Когда нужно пошагово проинспектировать вывод компилятора:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll      (человекочитаемый LLVM IR)
verum build --emit-bc       # → *.bc      (байткод LLVM для внешнего LTO)
verum build --emit-types    # → *.vtyp рядом с исходником (ограниченный снимок типов)
verum build --emit-vbc      # → *.vbc.txt (дизассемблированный VBC)
verum build --keep-temps    # не удалять временные файлы после сборки
```

Без `-o` или `--output` файл `.o` или `.s` появится рядом с одиночным исходником. Для проекта `--emit-obj` создаёт `target/debug/<cog>.o` или `target/release/<cog>.o`, а `--emit-asm` создаёт `src.s` рядом с каталогом `src/`.

`--emit-obj` и `--emit-asm` завершают сборку до компоновки. Запускайте `--emit-obj` отдельно от `--emit-asm`, `--emit-llvm`, `--emit-bc` и `--emit-vbc`. С `--emit-llvm` или `--emit-bc` сборка может дойти до компоновки.

Флаг `--emit-types` экспортирует необязательный снимок `.vtyp` рядом с входным исходным файлом. Его экстрактор исходников поддерживает ограниченный набор явных аннотаций типов. Он сообщает об ошибке для контрактов, которые не может сохранить, включая обобщённые или контекстно-зависимые объявления, выведенные типы возврата и идентификаторы импортированных объявлений. Неявная прелюдия также является импортом, поэтому обычные модули, использующие её, этим экспортером пока не поддерживаются. Ошибку экспорта нельзя считать успешным снимком. VBC-архивы стандартной библиотеки и их метаданные проверки типов используют отдельные форматы.

## Деградация — это ошибка сборки {#degradation-is-a-build-error}

Когда компилятор не может выполнить задачу корректно, он останавливается, а не производит артефакт, который слинкуется и затем поведёт себя странно. Два примера: сбой мономорфизации оставляет обобщённые точки вызова ссылающимися на стёртое тело, а коллизия сигнатур оставляет функцию объявленной без тела — бинарник линкуется, а вызов находит мусор. В обоих случаях сборка завершается с ошибкой, и сообщение указывает точное место.

Если вам нужно прежнее мягкое поведение — например, при бисекции изменений или выпуске сборки, где один деградировавший участок понятен и приемлем — запросите его явно:

```bash
verum build --lenient          # деградировавшие участки выдают предупреждение вместо ошибки
```

Этот флаг действует на весь процесс и применяется осознанно: предпочтительнее исправить указанное место, а `--lenient` оставлять для случаев, когда вы решили, что на этот раз деградация допустима.

## Выходные артефакты {#output}

```
target/
├── debug/
│   ├── myprog                     # исполняемый файл
│   └── deps/                      # артефакты зависимостей
├── release/
│   └── myprog                     # оптимизированный нативный бинарник
├── bench/drivers/                 # драйверы, синтезированные `verum bench --aot`
├── test/
│   └── pbt-regressions.json       # база регрессий PBT
├── aot-object-cache/              # кэш объектных файлов AOT
├── .verum-cache/core/             # кэш предкомпилированного ядра стандартной библиотеки
└── .verum-check-cache/v1.bin      # кэш инкрементальной проверки
```

`verum test --coverage` собирает счётчики ветвлений и строк в памяти через
`__verum_coverage_counters`, а не записывает файлы LLVM `.profraw` / `.profdata`
в `target/test/coverage/`.

## Рабочее пространство в стиле `cargo` {#cargo-like-workspace}

```toml
# verum.toml в корне рабочего пространства
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig` (`verum workspace`) в настоящее время считывает `members` и
`exclude`. Такие ключи, как `default-members` и `[workspace.dependencies]`, пока
не подключены к `Config::load`. Участники рабочего пространства разделяют общий
lock-файл.

## См. также {#see-also}

- **[Пакеты cog](/ru/docs/tooling/cog-packages)** — распространение пакетов.
- **[Справочник verum.toml](/ru/docs/reference/verum-toml)** — схема манифеста.
- **[Архитектура → конвейер компиляции](/ru/docs/architecture/compilation-pipeline)** — что именно делает `verum build`.
