---
sidebar_position: 2
title: "Hello, World"
description: "Ваша первая программа на Verum — канонический вывод, тип-уточнение и SMT в действии."
locale: "ru"
canonicalId: "getting-started/hello-world"
canonicalSha256: "c3433ac50fb8608c"
slug: "/ru/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

Это пятиминутное упражнение. К концу вы:

- Создадите проект.
- Запустите программу на Verum.
- Увидите типы-уточнения и работу SMT-солвера в действии.
- Поймёте структуру типичного файла Verum.

**Предварительное требование:** [Установка](/ru/docs/getting-started/installation) — команда `verum --version` должна работать.

## Создание проекта {#create-a-project}

Команда `verum new` запрашивает языковой профиль — в Verum их три (`application`, `systems`, `research`), и они задают разные настройки верификации и безопасности по умолчанию. Передайте `--profile`, чтобы указать профиль сразу:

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

Созданный каркас включает:

- **`verum.toml`** — манифест пакета (также принимается имя `Verum.toml`). Имя кога (cog), версия, зависимости, настройки верификации по умолчанию, профили сборки и параметры среды выполнения.
- **`src/main.vr`** — точка входа (для исполняемых файлов) или `src/lib.vr` (для библиотек).
- **`tests/`**, **`benches/`**, **`examples/`** — стандартные подкаталоги, которые система сборки подхватывает автоматически.

Выберите профиль, подходящий для проекта:

| Профиль        | Настройки по умолчанию                                                 |
|----------------|------------------------------------------------------------------------|
| `application`  | без `@unsafe`, уточнения + проверки во время выполнения, безопасность по умолчанию (рекомендуется) |
| `systems`      | `@unsafe` разрешён, ручное управление памятью, включён FFI             |
| `research`     | зависимые типы + формальные доказательства + SMT-верификация           |

Полную схему манифеста смотрите в разделе [«Структура проекта»](/ru/docs/getting-started/project-structure).

## Программа по умолчанию {#the-default-program}

`src/main.vr` (сгенерированный для профиля `application`):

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

На две вещи стоит обратить внимание:

1. **`print` — это функция**, а не макрос. Никаких `!`, никакого `println!`.
   Стандартный вывод входит в небольшой набор встроенных операций, которым не нужен явный контекст — полный список смотрите в разделе
   [reference/builtins](/ru/docs/reference/builtins).
2. **Зависимости от контекста задаются явно.** Когда вашей функции нужна база данных, логгер, часы или что-либо помимо встроенных операций, вы объявляете это: `fn handle(...) using [Database, Logger, Clock]`.
   Никаких глобальных переменных, никакого `@Autowired`. Полные правила распространения контекстов изложены в главе
   [«Система контекстов»](/ru/docs/language/context-system).

## Сборка и запуск {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

Флаг `--interp` компилирует программу в байткод VBC (байткод Verum) и выполняет его без компоновки нативного исполняемого файла. CLI также сообщает время выполнения, которое зависит от вашей машины и программы.

Без явного режима выполнение проекта следует настройке `[codegen].tier` в манифесте; по умолчанию её значение — `"aot"`. Используйте `verum run --aot`, чтобы скомпилировать и запустить нативный бинарный файл, или соберите его для последующего запуска:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Профиль release по умолчанию включает оптимизацию и отключает отладочные проверки (`debug assertions`). Чтобы удалить отладочные символы из исполняемого файла, запросите очистку явно:

```bash
verum build --release --strip
```

Размер бинарного файла и время выполнения зависят от вашей программы, целевой платформы и конфигурации сборки. Измеряйте те рабочие нагрузки, которые собираетесь развёртывать.

## Работа с форматными строками {#play-with-a-format-string}

Форматные строки записываются как `f"..."`:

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

Подстановка выражений внутри `f"..."` проверяется системой типов для каждого выражения; типы `{name}` и `{version}` выводятся автоматически и преобразуются с помощью их реализаций `Display`. Полную грамматику форматных литералов, включая спецификаторы формата в стиле `{value:04}`, смотрите в разделе
[language/tagged-literals](/ru/docs/language/tagged-literals).

## Добавление типа-уточнения {#adding-a-refinement-type}

Типы-уточнения (refinement types) прикрепляют предикат к типу. Каждое значение должно ему удовлетворять — это проверяется на этапе компиляции.

Обновите `src/main.vr`:

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` — это `Text`, ограниченный предикатом уточнения. Функция `greet` обязана возвращать `Greeting` — компилятор должен доказать, что каждый путь возврата удовлетворяет условию
`!self.is_empty() && self.len() < 100`.

В этом случае — литерал `"Hello, "`, соединённый с любым коротким именем, — SMT-солвер тривиально снимает обязательство, и **никакая проверка во время выполнения не генерируется**.

## Наблюдаем, как компилятор отклоняет невозможное уточнение {#seeing-the-compiler-reject-an-impossible-refinement}

Используйте `verum verify`, чтобы снимать обязательства уточнений через бэкенд SMT. Попробуйте уточнение, которое компилятор может однозначно опровергнуть:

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

Команда `verum build` в профиле `application` переходит к проверкам во время выполнения для тех уточнений, с которыми не может справиться статическая проверка. Отдельная точка входа `verum verify` запускает специализированный конвейер SMT — маршрутизируемый через `verum_smt.BackendSwitcher`, который выбирает адаптер или портфель солверов на основе набора теорий в предикате. Уточнения, доказанные солвером, стираются во время выполнения; уточнения, которые он не может доказать, превращаются в проверки времени выполнения в профиле `application`.

Для уточнений над неограниченными входными данными (например, ограничение сверху длины f-строки, составленной из произвольного параметра `Text`) возможности SMT зависят от того, попадает ли предикат в разрешимый фрагмент выбранного солвера. Полную матрицу решений смотрите в разделе
[verification/gradual-verification](/ru/docs/verification/gradual-verification).

## Добавление теста {#adding-a-test}

Команда `verum new` уже создала файл `tests/main_test.vr` с двумя стартовыми тестами (`test_example`, `test_semantic_types`) — они запускаются вместе с тестами, которые вы добавите сейчас, поэтому не удивляйтесь, увидев четыре теста вместо двух. Создайте `tests/greet_test.vr`. Тестовому файлу не нужен `mount` для своего кога; функция `greet` находится в области видимости, поскольку тест является частью того же кога:

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

Запустите тесты:

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` собирает и запускает каждый тест как нативный бинарный файл — об этом говорит `tier=aot` в заголовке, — поэтому первый запуск тратит время на AOT-компиляцию каждого теста. Длительности здесь опущены, так как они определяются этой компиляцией и вашей машиной.

:::note{title="Почему во втором тесте указано `let result: Text`"}

Функция `greet` возвращает `Greeting`, уточнение типа `Text`. Вызов `.contains` для этого значения проходит через диспетчеризацию методов AOT, которая в настоящее время теряет базовый тип и завершает работу сбоем — `verum test` по умолчанию работает на `tier=aot`, поэтому тест упал бы там, хотя успешно проходил бы в интерпретаторе. Привязка через базовый тип обходит эту проблему. Методы `.len()` и `.is_empty()` на том же значении не затронуты, поэтому первый тест не требует аннотации типа.

:::

Атрибут `@test` помечает функцию как тест. По умолчанию тесты выполняются параллельно; параметры фильтрации и настройки запуска смотрите в разделе [tooling/cli](/ru/docs/tooling/cli).

## Что вы только что сделали {#what-you-just-did}

Вы:

- Создали проект с помощью `verum new`.
- Вызвали функцию с явным контекстом `IO`.
- Написали функцию, проверяемую типами-уточнениями.
- Увидели, как SMT-солвер находит контрпример.
- Написали и запустили тесты.

Именно так устроена повседневная работа на Verum. Каждая программа:

1. Объявляeт нужные ей контексты в сигнатурах функций.
2. Прикрепляет инварианты к типам (уточнения) и к функциям (`requires` / `ensures`).
3. Позволяет компилятору верифицировать то, что может доказать статический анализатор; SMT снимает остальные обязательства.
4. Переходит к проверкам времени выполнения только там, где доказательства ещё не написаны.

## Дальше {#next}

- **[Обзор языка](/ru/docs/getting-started/tour)** — остальная часть языка за десять минут.
- **[Структура проекта](/ru/docs/getting-started/project-structure)** — `verum.toml`, модули, пакеты cog и структура рабочей области.
- **[Руководство по типизированной CLI-утилите](/ru/docs/tutorials/cli-tool)** — создайте небольшую реальную программу с нуля (30 мин).
- **[Философия](/ru/docs/foundations/principles)** — шесть принципов проектирования, определяющих каждое решение в Verum.
