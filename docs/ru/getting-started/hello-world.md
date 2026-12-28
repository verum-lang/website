---
sidebar_position: 4
title: Привет, мир
description: "Ваша первая программа на Verum — канонический вывод, тип-уточнение и SMT в действии."
locale: "ru"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4b4991a949d42ad1"
slug: "/ru/docs/getting-started/hello-world"
---

# Привет, мир {#hello-world}

Это пятиминутное упражнение. К концу вы:

- Создадите проект.
- Запустите программу на Verum.
- Увидите типы-уточнения и SMT-решатель в действии.
- Поймёте структуру типичного файла на Verum.

**Предварительное требование:** [Установка](/ru/docs/getting-started/installation) —
необходимо, чтобы работала команда `verum --version`.

## Создание проекта {#create-a-project}

Команда `verum new` спрашивает, какой профиль языка использовать — в Verum их три
(`application`, `systems`, `research`), и они задают разные настройки верификации и
безопасности по умолчанию. Передайте `--profile`, чтобы ответить заранее:

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

Созданный каркас содержит:

- **`verum.toml`** — манифест пакета (допускается также
  `Verum.toml`). Имя cog-пакета, версия, зависимости, параметры верификации по умолчанию,
  профили сборки, настройки среды выполнения.
- **`src/main.vr`** — точка входа (для исполняемых файлов) или
  `src/lib.vr` (для библиотек).
- **`tests/`**, **`benches/`**, **`examples/`** — стандартные подкаталоги,
  которые система сборки подхватывает автоматически.

Выберите профиль, подходящий для вашего проекта:

| Профиль        | Настройки по умолчанию                                |
|----------------|-------------------------------------------------------|
| `application`  | без блоков `unsafe`, типы-уточнения + проверки времени выполнения, безопасность по умолчанию (рекомендуется) |
| `systems`      | разрешены блоки `unsafe` и `&unsafe T`, ручное управление памятью, включён FFI |
| `research`     | зависимые типы + формальные доказательства + SMT-верификация |

Полную схему манифеста см. в разделе [Структура проекта](/ru/docs/getting-started/project-structure).

## Программа по умолчанию {#the-default-program}

`src/main.vr` (созданный для профиля `application`):

```verum
// hello — приложение на Verum
// Профиль: application (безопасность по умолчанию, без @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Семантические типы: List (не Vec), Text (не String), Maybe (не Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

Стоит обратить внимание на две вещи:

1. **`print` — это функция**, а не макрос. Никаких `!`, никакого `println!`.
   Стандартный вывод относится к небольшому набору встроенных операций, которым не
   требуется явный контекст — полный список см. в
   [reference/builtins](/ru/docs/reference/builtins).
2. **Зависимости от контекстов явные.** Когда вашей функции нужна
   база данных, логгер, часы или что-то ещё помимо встроенных операций,
   вы объявляете это явно: `fn handle(...) using [Database, Logger, Clock]`.
   Никаких глобальных переменных, никакого `@Autowired`. Глава
   [система контекстов](/ru/docs/language/context-system) описывает
   полные правила распространения контекстов.

## Сборка и запуск {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

Флаг `--interp` (сокращение от `--tier interpret`) компилирует программу в
байткод VBC и выполняет его немедленно без компоновки нативного исполняемого
файла. Хотя `verum new` указывает `verum build` и `verum run` в качестве
следующих шагов, старт с `--interp` позволяет пропустить начальную
AOT-компиляцию LLVM, когда нужна только быстрая обратная связь. CLI также
выводит время выполнения, которое зависит от вашей машины и программы.

Без явного указания режима выполнение проекта следует настройке `[codegen].tier`
в манифесте; по умолчанию это `"aot"`. Используйте `verum run --aot`, чтобы
скомпилировать и запустить нативный бинарный файл, или соберите его для последующего запуска:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Профиль release по умолчанию включает оптимизацию и отключает отладочные
утверждения (debug assertions). Чтобы удалить отладочные символы из исполняемого файла,
явно запросите stripping:

```bash
verum build --release --strip
```

Размер бинарного файла и время выполнения зависят от вашей программы, целевой платформы и
конфигурации сборки. Измеряйте производительность на тех рабочих нагрузках, которые планируете разворачивать.

## Эксперимент с форматной строкой {#play-with-a-format-string}

Форматные строки записываются через `f"..."`:

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Вывод:

```
Hello, Verum v1!
```

Подстановка внутри `f"..."` выполняет проверку типов для каждого выражения;
`{name}` и `{version}` выводятся по типам и преобразуются с помощью их
реализаций `Display`. Полную грамматику форматных литералов, включая
спецификаторы формата вида `{value:04}`, см. в
[language/tagged-literals](/ru/docs/language/tagged-literals).

## Добавление типа-уточнения {#adding-a-refinement-type}

Типы-уточнения прикрепляют к типу предикат. Каждое значение должно
удовлетворять ему — это проверяется на этапе компиляции.

Обновите `src/main.vr`:

```verum
type Port is Int { self >= 1 && self <= 65535 };

fn format_endpoint(host: Text, port: Port) -> Text {
    let addr = f"{host}:{port}";
    print(addr);
    addr
}

fn main() {
    format_endpoint("localhost", 8080);
    format_endpoint("verum-lang.org", 443);
}
```

`Port` — это `Int`, ограниченный предикатом уточнения
`self >= 1 && self <= 65535`. Поскольку `8080` и `443` удовлетворяют
границам статически, SMT-бэкенд снимает оба обязательства в местах вызова
на этапе компиляции (`verum verify` доказывает `format_endpoint` за
миллисекунды) и **проверка времени выполнения не генерируется**. В профиле
`application` любое обязательство уточнения, которое решатель не может
доказать статически, переходит в проверку времени выполнения.

## Как компилятор отклоняет невыполнимое уточнение {#seeing-the-compiler-reject-an-impossible-refinement}

Используйте `verum verify`, чтобы доказывать обязательства по типам-уточнениям через SMT-бэкенд.
Попробуйте уточнение, которое компилятор может однозначно опровергнуть:

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // ОШИБКА КОМПИЛЯЦИИ: 0 не удовлетворяет {self > 0}
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

Команда `verum build` в профиле `application` переходит к проверкам времени выполнения
для уточнений, которые не удаётся доказать статически. Отдельная точка входа
`verum verify` запускает специализированный конвейер SMT-верификации,
выбирая адаптер или портфолио решателей в соответствии с конфигурацией
`[verify]` / `[verify.solver]` и набором теорий каждого предиката. Уточнения,
доказанные решателем, стираются во время выполнения; уточнения, которые он не
может доказать, в профиле `application` превращаются в проверки времени выполнения.

Для уточнений над неограниченными входными данными (например, ограничение сверху длины
f-строки, сформированной из произвольного параметра `Text`) возможности SMT
зависят от того, укладывается ли предикат в разрешимый фрагмент выбранного решателя.
Полную матрицу решений см. в
[verification/gradual-verification](/ru/docs/verification/gradual-verification).

## Добавление теста {#adding-a-test}

Перед запуском тестов восстановите `src/main.vr` до проходящей версии с `Port` /
`format_endpoint`, приведённой выше. Команда `verum new` уже создала файл
`tests/main_test.vr` с двумя стартовыми тестами (`test_example`,
`test_semantic_types`) — они запускаются вместе с теми, что вы добавите сейчас,
поэтому не удивляйтесь, увидев четыре теста вместо двух. Создайте файл
`tests/endpoint_test.vr`. Тестовому файлу не нужен `mount` для cog-пакета,
к которому он принадлежит; `format_endpoint` находится в области видимости,
поскольку тест является частью того же cog-пакета:

```verum
@test
fn endpoint_returns_non_empty() {
    let result = format_endpoint("localhost", 8080);
    assert(!result.is_empty());
    assert(result.len() < 100);
    assert_eq(result, "localhost:8080");
}

@test
fn endpoint_includes_host() {
    let result = format_endpoint("verum-lang.org", 443);
    assert(result.contains("verum-lang.org"));
}
```

Запустите тесты:

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test endpoint_test::endpoint_returns_non_empty ... ok (…)
test endpoint_test::endpoint_includes_host ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

Команда `verum test` собирает и запускает каждый тест как нативный бинарный файл — об этом
говорит `tier=aot` в заголовке — поэтому при первом запуске тратится время на AOT-компиляцию
каждого теста (передайте `--interp` для мгновенного выполнения в интерпретаторе). Длительность
здесь опущена, так как она определяется временем этой компиляции и характеристиками вашей машины.

Атрибут `@test` помечает функцию как тест. По умолчанию тесты выполняются параллельно;
фильтрацию и параметры тестов см. в [tooling/cli](/ru/docs/tooling/cli).

## Что вы только что сделали {#what-you-just-did}

Вы:

- Создали проект командой `verum new`.
- Вызвали встроенную функцию компилятора `print` (которой не требуется предложение `using [...]`)
  и увидели, как зависимости времени выполнения, такие как `FileSystem`,
  `Logger` или пользовательский контекст `IO`, объявляются явно с помощью
  `using [...]`, когда они нужны функции.
- Написали функцию с параметром уточнённого типа `Port`
  (`Int { self >= 1 && self <= 65535 }`), аргументы которой в местах вызова
  проверяются статически.
- Увидели, как `verum verify` отклоняет невыполнимое уточнение с ошибкой
  этапа компиляции.
- Написали и запустили тесты.

Такова вся структура повседневной работы на Verum. Каждая программа:

1. Сохраняет встроенные операции вроде `print` лаконичными, при этом явно
   объявляя внешние зависимости времени выполнения через контексты `using [...]`
   (отдельно от выводимых на этапе компиляции вычислительных свойств, таких как `IO` или `Pure`).
2. Прикрепляет инварианты к типам (уточнения) и к функциям
   (`requires` / `ensures`).
3. Позволяет компилятору проверять то, что может доказать статический анализатор;
   остальное доказывает SMT.
4. Переходит к проверкам времени выполнения только там, где доказательства ещё не написаны.

## Дальше {#next}

- **[Ментальная модель и Розеттский камень](/ru/docs/getting-started/mental-model)** —
  сопоставительная карта синтаксиса для Rust, TypeScript, Go и C++, а также пять
  ключевых сдвигов парадигмы.
- **[Тур по языку](/ru/docs/getting-started/tour)** — остальная часть языка за десять минут.
- **[Структура проекта](/ru/docs/getting-started/project-structure)** —
  `verum.toml`, модули, пакеты cog, структура рабочего пространства.
- **[Руководство по созданию типизированной CLI-утилиты](/ru/docs/tutorials/cli-tool)** —
  создание небольшой реальной программы с нуля (30 мин).
- **[Инженерные принципы](/ru/docs/foundations/principles)** — десять
  инженерных принципов, определяющих каждое решение в Verum.
