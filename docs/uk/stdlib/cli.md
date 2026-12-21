---
sidebar_position: 30
title: "core.cli — декларативний фреймворк CLI"
description: "Створення інструментів командного рядка у стилі Verum: типізовані протоколи аргументів (FromArg / ValueEnum), плавний конструктор AppBuilder.new, парсер на основі комбінаторів, діагностика з підказками, коди виходу за стандартом sysexits і декларативний синтаксис @command."
status: regression-only
slug: "/uk/docs/stdlib/cli"
locale: "uk"
canonicalId: "stdlib/cli"
canonicalSha256: "d8f296fb2ace661d"
---

# `core.cli` — декларативний фреймворк CLI {#core-cli-declarative-cli-framework}

`core.cli` — це першокласний інструментарій Verum для створення утиліт
командного рядка. Він трактує CLI як типізований інтерфейс — кожен прапорець,
аргумент і підкоманда є декларативною специфікацією, яку середовище виконання
розв'язує в розібране значення зі структурованою діагностикою — і залишає
ситуативний розбір у стилі Rust через `args.next()` у кутку компіляторних тестів,
де йому й місце.

> **Однорядкова точка входу.** `mount core.cli.*;` імпортує все,
> що потрібно скрипту: типи, конструктор, середовище виконання, модель помилок,
> рендерер довідки. Без другого cog-пакета і без танців із процедурними макросами.

## 1. Ментальна модель {#1-the-mental-model}

Програма CLI — це дерево команд. Кожна команда несе:

- **Прапорці** — довгі (`--verbose`) та/або короткі (`-v`) опції,
  які можуть приймати значення (`--output FILE`).
- **Позиційні аргументи** — обов'язкові або необов'язкові, з
  необов'язковою **арністю** (одиночний, повторюваний, усі-решта).
- **Підкоманди** — дочірні команди, у які парсер спускається рекурсивно.
- **Обробник** — функція Verum, яка отримує розібраний
  запис аргументів і контекст та повертає `ExitCode`.

Усе інше (текст довідки, автодоповнення, сторінки man, опис JSON-схеми,
режим пробного запуску dry-run) виводиться з цієї специфікації
середовищем виконання.

### Читання аргументів у `main` {#read-arguments-in-main}

В інтерпретаторі та нативних виконуваних файлах macOS функція `fn main()` може
читати `core.base.env.args()`. Першим її елементом є ім'я програми.

В обох середовищах `fn main(args: List<Text>) -> Int` отримує власний список
аргументів користувача по порядку. Першим аргументом користувача є `args[0]`.
Передача без аргументів дає порожній список. Порожній рядок усе одно рахується
як один аргумент. Повернуте ціле число задає код виходу.

Нативний виконуваний файл macOS відхиляє некоректний UTF-8 ще до виклику цієї
точки входу. Нативні збірки Windows відхиляють цю сигнатуру, оскільки код запуску
не може передати список аргументів. Використовуйте `fn main()` для цієї цільової платформи.

### Верифікація дерева команд {#verify-a-command-tree}

`core.cli.verify.verify(&command)` перевіряє корінь і кожну підкоманду в
порядку оголошення. `VerificationReport.is_clean()` повідомляє, чи знайдено
помилку. `to_text()` містить повний шлях команди, наприклад:
`error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` відвідує те саме
дерево. `Property.RequiredReachable` перевіряє, чи може кожен обов'язковий
прапорець брати участь у коректному виклику.

Діагностика для дубльованого довгого прапорця включає шлях команди та
повторене ім'я прапорця. На macOS нативне виконання вкладеного клієнта
верифікації може зупинитися до повернення звіту.

### Запити до булевих обмежень {#query-a-boolean-constraint}

`BoolFormula` володіє своїми операндами. Використовуйте `iff` для еквівалентності
та `imply_` для імплікації. Обчислювач запозичує формулу, тому ви можете
ставити кілька запитань щодо того самого дерева. За часткового присвоювання
`evaluate` повертає `EvalResult.Unknown`, коли будь-яка сторона
еквівалентності залишається невизначеною.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` повертає задовольняюче присвоювання, якщо воно існує.
`is_valid(&formula)` шукає контрприклад і повертає `true`,
коли кожне присвоювання задовольняє обмеження.

## 2. Декларативний API — виведення `@command` (Фаза 1) {#2-declarative-api-command-derive-phase-1}

:::caution{title="Декларативний синтаксис"}
Компілятор не генерує парсер команд із `@command`.
Наведений нижче приклад ілюструє синтаксис. Обробник, що приймає власний
запис `Args`, не може слугувати точкою входу програми.

Оголошення в `core/cli/derive_example.vr` використовує `=` для аргументів
атрибутів та іменований обробник, що приймає `&HandlerContext`.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Кого привітати.
    @arg(positional, required) name: Text,

    /// Повторити привітання N разів.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Придушити завершальний перенос рядка.
    @flag(long: "no-newline")
    no_newline: Bool,
};

fn main(args: Args) -> ExitCode {
    for _ in 0 .. args.count {
        if args.no_newline {
            print(&f"hello, {args.name}");
        } else {
            print(&f"hello, {args.name}\n");
        }
    }
    ExitCode.Ok
}
```

Атрибут `@command` ілюструє плановану декларативну поверхню, що відповідає
ланцюжку `AppBuilder`, який створює `CommandSpec` і `App` для
`core.cli.runtime`.

## 3. Builder API — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Коли потрібен повний контроль — програмна генерація специфікацій, динамічна
реєстрація підкоманд, власна логіка автодоповнення — будуйте дерево команд
безпосередньо за допомогою `AppBuilder`:

Конструктором є `AppBuilder`, і він приймає ім'я ТА однорядковий
опис разом — кроку `.about(…)` немає. Природа прапорця («зі значенням» або
«перемикач») обирається його КОНСТРУКТОРОМ (`FlagSpec.value` проти
`FlagSpec.switch`), а не методом `.takes_value()`, і кожен конструктор
специфікації приймає текст довідки другим аргументом.

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec);
```

`AppBuilder.build()` повертає **`CommandSpec`** — опис
команди — а `App.from_spec` перетворює його на виконуваний `App`.
`App` не є узагальненим: це `{ spec, registry, style }`, а обробники
приєднуються через `.register(name, handler)`.

Поаргументними конструкторами є `ArgBuilder` та `FlagBuilder`; кожен закінчується
викликом `.build()` і видає відповідну специфікацію. Використовуйте конструктори
`ArgSpec` / `FlagSpec` безпосередньо, коли додаткові кроки не потрібні:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

`App` можна викликати кількома способами:

```verum
// Стандартний: розібрати argv з `env`, диспетчеризувати й завершити процес.
// `run_or_exit` повертає `!` — він не повертається. Усередині він
// читає `env.args()`, викликає `try_run` і передає `code.code()` до
// `env.exit`.
app.run_or_exit();

// Тестовий режим: розібрати штучний вектор argv і отримати код виходу
// замість завершення процесу. Використовується в `@test` та golden-тестах.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Експорт JSON-схеми: специфікація серіалізується в стабільну схему для
// редакторів / оболонок / рушіїв автодоповнення. Це вільна функція над
// СПЕЦИФІКАЦІЄЮ, а не метод на застосунку —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Довгий прапорець, що приймає значення, приймає як `--mode value`, так і `--mode=value`.
Лише перший знак рівності відокремлює ім'я від значення. Наприклад,
`--mode=λ=x` передає `λ=x`, а `--mode=` передає порожнє значення.
Парсер команд і комбінатор прапорців використовують те саме правило.

Комбінатор парсера читає спільний зріз токенів argv. Викликайте
`parser.parse(tokens, at)` із позицією 0 для списку, переданого в
`main(args: List<Text>)`, або з позицією 1, щоб пропустити ім'я програми в
`env.args()`. Результатом є
`core.cli.parser.ParseStep<A>` із трьома варіантами.

| Результат | Значення |
| --- | --- |
| `Matched { value, next }` | Парсер сформував значення. Продовжуйте з позиції `next`, яка може дорівнювати довжині зрізу. Значення може запозичувати дані з входу. |
| `Mismatch(error)` | Парсер відхилив вхід у початковій позиції. Інший парсер може спробувати цю позицію. |
| `Failed(error)` | Парсер повідомляє про зафіксовану помилку, наприклад про відповідний довгий прапорець без значення. |

Наприклад, `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
збирає послідовні значення `--mode` і зупиняється на першому відмінному
токені. Кожне успішне повторення має просуватися в межах зрізу. Некоректна
позиція або збіг без просування дає `Failed`.

Використовуйте `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`,
щоб прочитати щонайбільше одне входження. Коли прапорець відсутній, результат
містить `Maybe.None` та вихідну позицію. Наявний прапорець із відсутнім
значенням повідомляє про свою помилку через обидва комбінатори.

## 4. Модель помилок {#4-the-error-model}

`App.try_run` повертає `ParseError`, коли розбір аргументів зазнає невдачі.
Використовуйте `message()`, щоб запозичити його зведення, і `diagnostics()`, щоб
запозичити впорядкований зріз підказок. Кожна підказка може відрендерити себе
через `to_text()`. Вид помилки визначає статус виходу через `exit_code()`.
Наприклад, невідомий прапорець відображається на `ExitCode.Usage`, числовий код якого — 2.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(error.message());
    for hint in error.diagnostics() {
        print(hint.to_text());
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

## 5. Шаруваті модулі {#5-layered-modules}

Коли ви хочете імпортувати лише те, що потрібно, фреймворк надає
кожен компонент як підмодуль `core.cli`:

| Модуль | Призначення |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | протоколи `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | парсер argv на основі комбінаторів (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | адаптивний рендерер довідки (використовує `core.term.style`) |
| `core.cli.builder`      | плавний ланцюжок `AppBuilder.new(…)` |
| `core.cli.runtime`      | середовище виконання `App` + диспетчер `HandlerContext` |
| `core.cli.derive`       | підтримка метаданих виведення `@command` |
| `core.cli.completion`   | генерація скриптів автодоповнення оболонки (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | рендерер формату `man(1)` |
| `core.cli.config`       | розв'язання конфігураційних файлів у стилі XDG |
| `core.cli.frontmatter`  | парсер блоків метаданих `//! ---` (підмножина TOML) для бібліотечних CLI |
| `core.cli.permissions`  | крупнозернисті перевірки команд `Permission` / `PermissionPolicy` |
| `core.cli.repl`         | інтерактивний хост REPL |
| `core.cli.plugin`       | явна модель `PluginManifest` / `PluginRegistry` |
| `core.cli.json_schema`  | експорт JSON-схеми будь-якої специфікації `CommandSpec` |
| `core.cli.refinement`   | валідатори аргументів із типами-уточненнями (`Int { self > 0 }`, тощо) |
| `core.cli.testing`      | допоміжні засоби розбору, фазингу та знімків для `@test` |

## 6. Дисципліна кодів виходу {#6-exit-code-discipline}

Інтерфейси командного рядка Verum дотримуються сімейства BSD `sysexits.h`.
`ExitCode` містить канонічний перелік:

| Варіант | Код | Коли |
|---|---:|---|
| `Ok` | 0 | успіх |
| `GenericError` | 1 | загальна помилка |
| `Usage` | 2 | некоректний argv / помилка розбору |
| `DataErr` | 65 | некоректні вхідні дані |
| `NoInput` | 66 | вхідний файл нечитабельний |
| `NoUser` | 67 | невідомий адресат |
| `NoHost` | 68 | невідомий хост |
| `Unavailable` | 69 | сервіс недоступний |
| `Software` | 70 | внутрішня програмна помилка |
| `OsErr` | 71 | помилка рівня ОС |
| `CantCreate` | 73 | неможливо створити вихідний файл |
| `IoErr` | 74 | загальний збій вводу-виводу |
| `TempFail` | 75 | тимчасовий збій (спробуйте ще раз) |
| `NoPerm` | 77 | відмовлено в доступі |
| `ConfigErr` | 78 | помилка конфігурації |
| `SigInt` | 130 | перервано (Ctrl-C) |
| `SigTerm` | 143 | завершено сигналом |
| `Custom(Int)` | *n* | будь-який код, якого немає в наведеному переліку |

`ExitCode` перетворюється лише в один бік: `code(&self) -> Int` повертає
число POSIX (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). Зворотної функції
`from_raw` немає; щоб завершити роботу з числом, якого немає в переліченні,
викликайте `env.exit(n)` безпосередньо.

## 7. Інтеграція з дозволами {#7-permissions-integration}

`core.cli.permissions` визначає крупнозернисті повноваження `Permission`
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), контейнер
`PermissionPolicy` (`unrestricted()`, `empty()`, `grant(...)`, `allows(...)`)
та `check_command(&spec, &required, &policy)`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` повертає `Result.Err(ParseError)` із назвою першого відсутнього
повноваження; застосунки, що відображають відмови безпосередньо на код виходу
процесу, використовують `ExitCode.NoPerm` (`77`). Для прапорців ізоляції
скриптів `--allow=<scope>[=<targets>]` і `--deny-all`, які примусово виконує
CLI, див. [Дозволи режиму скрипту](../getting-started/script-mode.md).

## 8. Тестування {#8-testing}

`core.cli.testing` надає внутрішньопроцесні допоміжні засоби розбору argv,
фазингу та перевірки знімків (`try_parse`, `argv_of`, `fuzz_one`,
`snapshot_help`, `snapshot_text`, `SimResult`):

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.ArgSpec;
mount core.cli.testing.{try_parse, argv_of, fuzz_one};

@test
fn parses_count_flag() {
    let spec = AppBuilder.new("wave", "Greet")
        .arg(ArgSpec.required("name", "Who to greet"))
        .flag(FlagBuilder.value("count", "Repeat count").short('n').default("1").build())
        .build();
    let argv = argv_of(List.from(["Maxim", "--count", "3"]));
    assert(try_parse(&spec, argv.clone()).is_ok());
    let sim = fuzz_one(&spec, argv);
    assert(sim.ok());
}
```

Використовуйте `snapshot_help(&spec, &expected)` або
`snapshot_text(&actual, &expected, &label)`, щоб порівняти згенеровану довідку,
автодоповнення чи man-сторінку з очікуваним текстом.

## 9. Виявлення плагінів {#9-plugin-discovery}

Стандартна бібліотека надає явний реєстр плагінів для застосунків,
які самостійно формують свою поверхню команд.

`core.cli.plugin` моделює плагіни, а не шукає їх:
`PluginManifest.new(name, version)` і `PluginRegistry`, у який ви встановлюєте
через `install`, запитуєте кількість через `count` і приєднуєте до `CommandSpec`
через `attach_to`. Перелік того, що фактично є в `PATH`, до нього не входить —
функції `discover()` немає, а реєстр заповнюється стороною виклику.

## 10. Див. також {#10-see-also}

- [Режим скрипту](../getting-started/script-mode.md) — дружній до shebang
  однофайловий режим Verum, що всередині використовує `core.cli`.
- [`core.term`](./term.md) — стилізація термінала, основа для
  рендерингу `core.cli.help`.
- [Книга рецептів: створення CLI-інструмента](../cookbook/cli-tool.md) —
  повний розібраний приклад.
