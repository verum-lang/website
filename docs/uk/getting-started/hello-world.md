---
sidebar_position: 2
title: Hello, World
description: Ваша перша програма на Verum — канонічний вивід, тип-уточнення та SMT у дії.
locale: "uk"
canonicalId: "getting-started/hello-world"
canonicalSha256: "c3433ac50fb8608c"
slug: "/uk/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

Це п'ятихвилинна вправа. Наприкінці ви:

- Створите проєкт.
- Запустите програму на Verum.
- Побачите типи-уточнення та SMT-розв'язувач у дії.
- Зрозумієте структуру типового файлу Verum.

**Передумова:** [Установлення](/uk/docs/getting-started/installation) —
потрібно, щоб команда `verum --version` працювала.

## Створення проєкту {#create-a-project}

`verum new` запитує, який мовний профіль використовувати — Verum має три
профілі (`application`, `systems`, `research`), які обирають різні стандартні
налаштування верифікації та безпеки. Передайте `--profile`, щоб відповісти
одразу:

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

Шаблон створює для вас:

- **`verum.toml`** — маніфест пакунка (також приймається як
  `Verum.toml`). Назва кога (`cog`), версія, залежності, типові параметри
  верифікації, профілі збирання, налаштування середовища виконання.
- **`src/main.vr`** — точка входу (для бінарних програм) або
  `src/lib.vr` (для бібліотек).
- **`tests/`**, **`benches/`**, **`examples/`** — стандартні піддерева,
  які система збирання підхоплює автоматично.

Оберіть профіль, що відповідає проєкту:

| Профіль        | Типові налаштування                                   |
|----------------|-------------------------------------------------------|
| `application`  | без `@unsafe`, уточнення + перевірки часу виконання, безпека за замовчуванням (рекомендовано) |
| `systems`      | `@unsafe` дозволено, ручне керування пам'яттю, FFI увімкнено |
| `research`     | залежні типи + формальні доведення + SMT-верифікація  |

Див. [Структура проєкту](/uk/docs/getting-started/project-structure), щоб
ознайомитися з повною схемою маніфесту.

## Типова програма {#the-default-program}

`src/main.vr` (згенерований профілем `application`):

```verum
// hello — застосунок Verum
// Профіль: application (безпечний за замовчуванням, без @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Семантичні типи: List (не Vec), Text (не String), Maybe (не Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

Варто звернути увагу на дві речі:

1. **`print` — це функція**, а не макрос. Жодного `!`, жодного `println!`.
   Стандартний вивід належить до невеликого набору вбудованих операцій, які
   не потребують явного контексту — повний перелік див. у
   [reference/builtins](/uk/docs/reference/builtins).
2. **Залежності від контекстів є явними.** Коли вашій функції потрібна
   база даних, логер, годинник чи щось інше поза межами вбудованих засобів,
   ви декларуєте це: `fn handle(...) using [Database, Logger, Clock]`.
   Жодних глобальних змінних, жодного `@Autowired`. Розділ
   [система контекстів](/uk/docs/language/context-system) висвітлює
   повні правила поширення контекстів.

## Збирання та запуск {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` компілює код у байткод VBC і виконує його без компонування
нативного виконуваного файлу. CLI також звітує про час виконання, який залежить
від вашої машини та програми.

Без явного режиму виконання проєкту слідує значенню `[codegen].tier`
у маніфесті; типово це `"aot"`. Використовуйте `verum run --aot`, щоб
скомпілювати й виконати нативний бінарний файл, або зберіть його для
подальшого запуску:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Профіль release вмикає оптимізацію та типово вимикає налагоджувальні твердження
(debug assertions). Щоб видалити символи з виконуваного файлу, запросіть
очищення (stripping) явно:

```bash
verum build --release --strip
```

Розмір бінарного файлу та час виконання залежать від вашої програми, цільової
платформи та конфігурації збирання. Вимірюйте саме ті робочі навантаження, які
плануєте розгортати.

## Робота з форматними рядками {#play-with-a-format-string}

Форматні рядки використовують `f"..."`:

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Вивід:

```
Hello, Verum v1!
```

Підстановка всередині `f"..."` виконує перевірку типів для кожного виразу;
і `{name}`, і `{version}` виводяться автоматично та перетворюються за допомогою
їхніх реалізацій `Display`. Див.
[language/tagged-literals](/uk/docs/language/tagged-literals), щоб переглянути
повну граматику форматних літералів, включно зі специфікаторами форматування
на кшталт `{value:04}`.

## Додавання типу-уточнення {#adding-a-refinement-type}

Типи-уточнення прикріплюють предикат до типу. Кожне значення має йому
відповідати — і це перевіряється під час компіляції.

Оновіть `src/main.vr`:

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

`Greeting` — це `Text`, обмежений предикатом уточнення. Функція `greet`
зобов'язана повертати `Greeting` — компілятор має довести, що кожен шлях
повернення задовольняє `!self.is_empty() && self.len() < 100`.

Для цього випадку — літерала `"Hello, "`, з'єднаного з будь-яким коротким
ім'ям — SMT-розв'язувач тривіально закриває це зобов'язання, і
**жодної перевірки часу виконання не генерується**.

## Як компілятор відхиляє неможливе уточнення {#seeing-the-compiler-reject-an-impossible-refinement}

Використовуйте `verum verify`, щоб закривати зобов'язання уточнень через
бекенд SMT. Спробуйте уточнення, яке компілятор може однозначно спростувати:

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // ПОМИЛКА КОМПІЛЯЦІЇ: 0 не задовольняє {self > 0}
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

`verum build` у профілі `application` відступає до перевірок часу виконання
для тих уточнень, які статична перевірка не може опрацювати. Окрема точка
входу `verum verify` запускає спеціалізований конвеєр SMT — маршрутизований
через `verum_smt.BackendSwitcher`, який обирає адаптер або портфоліо
розв'язувачів на основі поєднання теорій у предикаті. Уточнення, які
розв'язувач доводить, стираються в часі виконання; уточнення, які він не може
закрити, переходять до тверджень часу виконання в профілі `application`.

Для уточнень над необмеженими вхідними даними (наприклад, обмеження зверху
довжини f-рядка, утвореного з довільного параметра `Text`) можливості SMT
залежать від того, чи потрапляє предикат у розв'язний фрагмент обраного
розв'язувача. Повну матрицю рішень див. у
[verification/gradual-verification](/uk/docs/verification/gradual-verification).

## Додавання тесту {#adding-a-test}

`verum new` уже створив шаблонний файл `tests/main_test.vr` із двома
початковими тестами (`test_example`, `test_semantic_types`) — вони запускаються
разом із тими, які ви додасте зараз, тож не дивуйтеся, побачивши чотири тести
замість двох. Створіть `tests/greet_test.vr`. Тестовий файл не потребує
`mount` для кога, до якого належить; `greet` перебуває в області видимості,
оскільки тест є частиною того самого кога:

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

Запустіть тести:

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

`verum test` збирає й запускає кожен тест як нативний бінарний файл — на це
вказує `tier=aot` у заголовку, — тому перший запуск витрачає час на AOT-компіляцію
кожного тесту. Тривалість тут опущено, оскільки її визначають саме ця компіляція
та параметри вашої машини.

:::note{title="Чому `let result: Text` у другому тесті"}

`greet` повертає `Greeting`, уточнення типу `Text`. Виклик `.contains` на
цьому значенні проходить через диспетчеризацію методів AOT, яка наразі втрачає
базовий тип і аварійно завершується — `verum test` типово запускається на
`tier=aot`, тож тест там впаде, хоча під інтерпретатором пройде успішно.
Зв'язування через базовий тип дає змогу цього уникнути. Методи `.len()` та
`.is_empty()` на тому самому значенні не зазнають цього впливу, тому перший
тест не потребує анотації.

:::

`@test` позначає функцію як тест. Типово тести виконуються паралельно; див.
[tooling/cli](/uk/docs/tooling/cli) щодо фільтрації тестів та параметрів запуску.

## Що ви щойно зробили {#what-you-just-did}

Ви:

- Створили проєкт за допомогою `verum new`.
- Викликали функцію з явним контекстом `IO`.
- Написали функцію з перевіркою через тип-уточнення.
- Побачили, як SMT-розв'язувач знаходить контрприклад.
- Написали й запустили тести.

Саме так виглядає повсякденна робота з Verum. Кожна програма:

1. Декларує потрібні їй контексти в сигнатурах функцій.
2. Прикріплює інваріанти до типів (уточнення) та до функцій
   (`requires` / `ensures`).
3. Дозволяє компілятору верифікувати те, що може довести статичний перевіряльник;
   решту закриває SMT.
4. Переходить до перевірок часу виконання лише там, де доведення ще не
   написано.

## Далі {#next}

- **[Огляд мови](/uk/docs/getting-started/tour)** — решта мови за
  десять хвилин.
- **[Структура проєкту](/uk/docs/getting-started/project-structure)** —
  `verum.toml`, модулі, пакунки когів (`cog`), компонування робочого простору.
- **[Посібник із типізованого CLI-інструмента](/uk/docs/tutorials/cli-tool)** —
  створіть невелику реальну програму з нуля (30 хв).
- **[Філософія](/uk/docs/foundations/principles)** — шість принципів проєктування,
  які визначають кожне рішення у Verum.
