---
sidebar_position: 2
title: Система збирання
description: "Документація Verum: Система збирання."
locale: "uk"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/uk/docs/tooling/build-system"
---

# Система збирання {#build-system}

`verum build` запускає повний конвеєр компіляції (див. [архітектуру](/uk/docs/architecture/compilation-pipeline)) з інкрементальним і паралельним виконанням.

## Швидкий старт {#quick-start}

Перевірте мінімальний автономний модуль із константами часу компіляції (`const`)
та метаданими вихідного коду (`@file()`) через `verum run --interp` або `verum build`:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Профілі {#profiles}

Три вбудовані профілі:

- **`dev`** (за замовчуванням) — швидка компіляція, налагоджувальна інформація, CBGR увімкнено, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (типово), опційне LTO (`--lto` / `[linker].lto`), CBGR із підвищенням за аналізом втечі (`--cbgr` / `[cbgr]`).
- **`bench`** — оптимізації release зі збереженням налагоджувальних символів для профілювання.

### Порівняння профілів {#profile-comparison}

| Профіль | Виклик | Оптимізації | Налагоджувальна інформація | CBGR і верифікація за замовчуванням |
|---|---|---|---|---|
| `dev` | `verum build` | Швидка компіляція (`opt_level = 0`) | Увімкнено | Повні перевірки CBGR, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (типово) + `--lto` / `[linker].lto` | Вимкнено | CBGR із підвищенням за аналізом втечі |
| `bench` | `verum bench` | `-O3` | Увімкнено (для профілювальників) | Оптимізації release із таблицями символів |

Навіть за `opt_level = 0` команда `verum build --release` використовує `[profile.release.linker]` і записує виконуваний файл у `target/release/`. Для профілю `dev` використовуються `[profile.dev.linker]` і `target/debug/`.

Повну схему маніфесту (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`) див. у **[довіднику `verum.toml`](/uk/docs/reference/verum-toml)**.

Налаштування у `verum.toml` (поля `[profile.<name>]` із `Profile`):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # примусове чисте збирання після кожної зміни

[profile.release.linker]
lto           = "thin"         # none | thin | fat (активне керування LTO)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` також розбирає `lto`, `codegen_units` і `cbgr_checks` для
сумісності маніфесту, хоча ці три ключі рівня профілю ще не підключені
до `NewCompilerOptions` — налаштовуйте LTO через `--lto` або `[linker].lto` /
`[profile.release.linker].lto`, а режим CBGR — через `--cbgr` або `[cbgr]`.

## Інкрементальна компіляція {#incremental-compilation}

Кеші компіляції розташовані в окремих каталогах у `target/` та `.verum/`:

- `target/.verum-cache/core/` — кеш попередньо скомпільованого архіву стандартної бібліотеки core.
- `target/.verum-check-cache/v1.bin` — кеш інкрементальної перевірки, прив’язаний
  до дайджестів вихідного коду та залежностей.
- `target/aot-object-cache/` — кешовані об’єктні файли AOT.
- `.verum/verify-cache` — кешовані вердикти SMT-верифікації.

Точні правила інвалідації див. у розділі **[Архітектура → інкрементальна компіляція](/uk/docs/architecture/incremental-compilation)**.

## Паралелізм {#parallelism}

- **Виведення типів**: паралельно по модулях через `rayon`.
- **Кодогенерація VBC та LLVM**: паралельне пониження та проходи бекенду LLVM
  по модулях і функціях.
- **SMT-верифікація**: паралельно по зобов’язаннях зі спільним кешем.

`verum build -j 16` задає рівень паралелізму явно.

## Крос-компіляція {#cross-compilation}

`--target <triple>` задає цільову платформу для генерації коду й має пріоритет над `[llvm].target_triple` у `Verum.toml`. Самого `[linker].target` недостатньо для зміни цільової платформи генератора коду. Типово використовується платформа хоста. Для створення виконуваного файлу додатково потрібна підтримка компонування. Щоб дослідити код або передати об’єктний файл компонувальнику виробника плати, завершіть збирання до цього етапу.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

Для статичного образу прошивки ELF за командою `verum build --target thumbv7em-none-eabi` вкажіть у `Verum.toml` обидва файли плати. Відносні шляхи відлічуються від каталогу маніфесту.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` описує карту пам’яті. Переміщуваний об’єктний файл `startup.o` має відповідати цільовій платформі, експортувати обробник скидання й посилатися на `verum_main` з виконуваної секції. Задайте ім’я обробника в `entry_point` або вкажіть `ENTRY(Reset_Handler)` у скрипті. Для Thumb молодший біт адреси входу має дорівнювати одиниці.

Використовуйте вбудований компонувальник ELF LLD і приберіть змінну середовища `VERUM_USE_SYSTEM_LINKER`. Виключіть бібліотеки, шляхи їх пошуку, експорт символів, `extra_flags`, LTO під час компонування й `--strip`. Під час компонування перевіряється структура ELF. Запуск та ініціалізацію пам’яті перевіряйте на платі.

[Встановлення → Крос-компіляція програм Verum](/uk/docs/getting-started/installation#cross-compiling-verum-programs)

## Скрипти збирання — їх немає навмисно {#build-scripts-there-are-none-on-purpose}

У Verum немає `build.vr` і немає фази скриптів збирання. Скрипт збирання — це друга програма, яку перевіряч типів не бачить і яка спілкується зі збіркою через домовленості у stdout; натомість дві задачі, для яких його зазвичай використовують, тут є конструкціями мови першого класу.

**Нативні бібліотеки** оголошуються там, де використовуються, і рядок компонування виводиться з оголошення:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Читання ресурсів і генерація коду під час компіляції** виконуються через `meta`-функції, які запускаються під час компіляції та проходять перевірку типів як будь-яка інша функція. `BuildAssets` працює лише для читання й обмежений каталогом проєкту; `CompileDiag` перетворює відсутній вхідний файл на повноцінне діагностичне повідомлення замість аварійного завершення процесу:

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

Див. [meta/staging](/uk/docs/language/meta/staging), щоб дізнатися, коли виконуються `meta`-функції, і [meta/token-api](/uk/docs/language/meta/token-api) — для генерації коду замість читання даних.

## Можливості (Features) {#features}

Прапорці можливостей у стилі Cargo:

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

## Компонування (Linking) {#linking}

Прапорці CLI охоплюють типові сценарії; секція `[linker]` у маніфесті відповідає за перевизначення для конкретних платформ.

**Швидкі перемикачі** (відповідають прапорцям CLI 1-до-1):

```bash
verum build --lto thin            # оптимізація на етапі компонування (LTO)
verum build --lto full            # максимальний ефект, довше компонування
verum build --static-link         # запитати статичне компонування; перевірте результат
verum build --strip               # видалити всі символи
verum build --strip-debug         # видалити лише налагоджувальну інформацію, зберегти імена
```

**Секція маніфесту**:

```toml
[linker]
# Глобальні значення за замовчуванням
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Перевизначення для платформ — об’єднуються з глобальними значеннями за замовчуванням
# на відповідній цільовій платформі.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Явно запитані зовнішні бібліотеки залишаються залежностями програми. Ані `--static-link`, ані статичне включення зовнішньої бібліотеки не доводить [відповідності архітектурі без libc](/uk/docs/architecture/no-libc-architecture).

Перевизначення на рівні профілю (оптимізації для продакшну діють лише в `release`):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Пріоритет для конкретного збирання: `прапорець CLI > [profile.<active>.linker] > [linker.<os>] > [linker] > замовчування`.

## Виведення проміжних артефактів {#emitting-intermediate-artefacts}

Коли потрібно покроково перевірити виведення компілятора:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll      (LLVM IR, людиночитаний)
verum build --emit-bc       # → *.bc      (біткод LLVM для зовнішнього LTO)
verum build --emit-types    # → поруч із джерелом *.vtyp (обмежений знімок типів)
verum build --emit-vbc      # → *.vbc.txt (дизасембліювання VBC)
verum build --keep-temps    # не видаляти тимчасові файли після збирання
```

Без `-o` або `--output` файл `.o` чи `.s` з’явиться поруч з окремим вихідним файлом. Для проєкту `--emit-obj` створює `target/debug/<cog>.o` чи `target/release/<cog>.o`, а `--emit-asm` створює `src.s` поруч із каталогом `src/`.

`--emit-obj` і `--emit-asm` завершують збирання до компонування. Запускайте `--emit-obj` окремо від `--emit-asm`, `--emit-llvm`, `--emit-bc` і `--emit-vbc`. З `--emit-llvm` або `--emit-bc` збирання може дійти до компонування.

`--emit-types` експортує необов’язковий знімок `.vtyp` поруч із вхідним вихідним файлом. Його екстрактор із вихідного коду підтримує обмежений набір явних анотацій типів. Він повідомляє про помилку для контрактів, які не може зберегти, включно з узагальненими або залежними від контексту оголошеннями, виведеними типами повернення та ідентифікаторами імпортованих оголошень. Неявна прелюдія також є імпортом, тому звичайні модулі, що її використовують, цим експортером ще не підтримуються. Помилку експорту не можна вважати успішним знімком. Архів VBC стандартної бібліотеки та його метадані для перевірки типів використовують окремі формати.

## Деградація є помилкою збирання {#degradation-is-a-build-error}

Коли компілятор не може виконати роботу належним чином, він зупиняється, замість того щоб створювати щось, що скомпонується, а потім поводитиметься дивно. Два приклади: невдала мономорфізація залишає узагальнені точки виклику прив’язаними до стертого тіла, а колізія сигнатур залишає функцію оголошеною без тіла — бінарний файл компонується, а виклик потрапляє на сміття. Обидва випадки зривають збирання, і повідомлення вказує конкретне місце.

Якщо вам потрібна старіша поблажлива поведінка — наприклад, під час бісекції зовнішньої зміни або випуску збірки, де один деградований фрагмент зрозумілий і прийнятний — запитайте її явно:

```bash
verum build --lenient          # деградовані місця видають попередження замість помилки
```

Цей прапорець діє на весь процес і є свідомим винятком: краще виправити вказане місце, а `--lenient` залишити лише для випадків, коли ви вирішили, що цього разу деградація прийнятна.

## Результат збирання {#output}

```
target/
├── debug/
│   ├── myprog                     # виконуваний файл
│   └── deps/                      # артефакти залежностей
├── release/
│   └── myprog                     # оптимізований нативний бінарний файл
├── bench/drivers/                 # драйвери, синтезовані командою `verum bench --aot`
├── test/
│   └── pbt-regressions.json       # база даних регресій PBT
├── aot-object-cache/              # кеш об’єктних файлів AOT
├── .verum-cache/core/             # кеш попередньо скомпільованої стандартної бібліотеки core
└── .verum-check-cache/v1.bin      # кеш інкрементальної перевірки
```

`verum test --coverage` збирає лічильники гілок і рядків у пам’яті через
`__verum_coverage_counters`, а не записує файли LLVM `.profraw` / `.profdata`
у каталог `target/test/coverage/`.

## Робочий простір у стилі `cargo` {#cargo-like-workspace}

```toml
# verum.toml у корені робочого простору
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig` (`verum workspace`) наразі зчитує `members` і `exclude`.
Такі ключі, як `default-members` і `[workspace.dependencies]`, ще не підключені
до `Config::load`. Учасники робочого простору спільно використовують файл блокування.

## Див. також {#see-also}

- **[Пакети Cog](/uk/docs/tooling/cog-packages)** — дистрибуція.
- **[Довідник verum.toml](/uk/docs/reference/verum-toml)** — схема маніфесту.
- **[Архітектура → конвеєр компіляції](/uk/docs/architecture/compilation-pipeline)** — що саме виконує `verum build`.
