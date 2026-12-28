---
sidebar_position: 4
title: "Привіт, світе"
description: "Ваша перша програма на Verum — канонічний print, тип-уточнення та SMT у дії."
locale: "uk"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4b4991a949d42ad1"
slug: "/uk/docs/getting-started/hello-world"
---

# Привіт, світе {#hello-world}

Це п’ятихвилинна вправа. Наприкінці ви:

- Створите проєкт.
- Запустите програму на Verum.
- Побачите типи-уточнення та SMT-розв’язувач у дії.
- Зрозумієте структуру типового файлу Verum.

**Передумова:** [Установлення](/uk/docs/getting-started/installation) —
команда `verum --version` має працювати.

## Створення проєкту {#create-a-project}

Команда `verum new` запитує, який мовний профіль використовувати — у Verum їх три
(`application`, `systems`, `research`), і вони задають різні типові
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

Згенерований каркас містить:

- **`verum.toml`** — маніфест пакета (також приймається як
  `Verum.toml`). Назва cog, версія, залежності, типові параметри верифікації,
  профілі збирання, налаштування середовища виконання.
- **`src/main.vr`** — точка входу (для виконуваних програм) або
  `src/lib.vr` (для бібліотек).
- **`tests/`**, **`benches/`**, **`examples/`** — стандартні піддерева,
  які система збирання підхоплює автоматично.

Оберіть профіль, що підходить для проєкту:

| Профіль        | Типові параметри                                      |
|----------------|-------------------------------------------------------|
| `application`  | без блоків `unsafe`, уточнення + перевірки під час виконання, безпека за замовчуванням (рекомендовано) |
| `systems`      | дозволено блоки `unsafe` та `&unsafe T`, ручне керування пам’яттю, увімкнений FFI |
| `research`     | залежні типи + формальні доведення + SMT-верифікація  |

Див. [Структура проєкту](/uk/docs/getting-started/project-structure), щоб
ознайомитися з повною схемою маніфесту.

## Типова програма {#the-default-program}

`src/main.vr` (як згенеровано профілем `application`):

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

1. **`print` — це функція**, а не макрос. Без `!`, без `println!`.
   Стандартний вивід належить до невеликого набору вбудованих операцій, які не
   потребують явного контексту — див.
   [reference/builtins](/uk/docs/reference/builtins) для повного переліку.
2. **Контекстні залежності явні.** Коли вашій функції потрібна база
   даних, логер, годинник або будь-що інше поза межами вбудованих засобів,
   ви оголошуєте це: `fn handle(...) using [Database, Logger, Clock]`.
   Жодних глобальних змінних, жодного `@Autowired`. Розділ
   [система контекстів](/uk/docs/language/context-system) охоплює
   повні правила поширення.

## Збирання та запуск {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` (скорочення від `--tier interpret`) компілює програму у байткод VBC
і виконує його негайно без компонування нативного виконуваного файлу. Хоча
`verum new` наводить `verum build` і `verum run` як наступні кроки, старт із
`--interp` пропускає початкову компіляцію LLVM AOT, коли потрібен лише швидкий
зворотний зв'язок. CLI також виводить час виконання, який залежить від вашої
машини та програми.

Без явного режиму виконання проєкту дотримується `[codegen].tier`
у маніфесті; типовим значенням є `"aot"`. Використовуйте `verum run --aot`,
щоб скомпілювати й виконати нативний бінарний файл, або зберіть його для
подальшого запуску:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Релізний профіль за замовчуванням вмикає оптимізацію та вимикає
налагоджувальні твердження. Щоб прибрати символи з виконуваного файлу,
явно запросіть видалення символів:

```bash
verum build --release --strip
```

Розмір бінарного файлу та час виконання залежать від вашої програми, цільової
платформи та конфігурації збирання. Вимірюйте навантаження, які ви
плануєте розгортати.

## Робота з форматними рядками {#play-with-a-format-string}

Форматні рядки використовують синтаксис `f"..."`:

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

Підстановка всередині `f"..."` запускає перевірку типів для кожного виразу;
типи `{name}` і `{version}` виводяться автоматично та перетворюються за
допомогою їхніх реалізацій `Display`. Див.
[language/tagged-literals](/uk/docs/language/tagged-literals), щоб дізнатися
повну граматику форматних літералів, зокрема специфікатори формату на кшталт `{value:04}`.

## Додавання типу-уточнення {#adding-a-refinement-type}

Типи-уточнення прикріплюють предикат до типу. Кожне значення має
йому задовольняти — це перевіряється під час компіляції.

Оновіть `src/main.vr`:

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

`Port` — це `Int`, обмежений предикатом уточнення
`self >= 1 && self <= 65535`. Оскільки `8080` і `443` задовольняють межі
статично, SMT-бекенд знімає обидва зобов’язання в місцях виклику під час
компіляції (`verum verify` доводить `format_endpoint` за мілісекунди), і
**перевірка під час виконання не генерується**. У профілі `application`
будь-яке зобов’язання уточнення, яке розв’язувач не може довести статично,
переходить у твердження часу виконання.

## Як компілятор відхиляє неможливе уточнення {#seeing-the-compiler-reject-an-impossible-refinement}

Використовуйте `verum verify`, щоб зняти зобов’язання уточнень через
SMT-бекенд. Спробуйте уточнення, яке компілятор може однозначно спростувати:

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

Команда `verum build` у профілі `application` відкочується до перевірок під
час виконання для уточнень, які статична перевірка не може опрацювати. Окрема
точка входу `verum verify` запускає спеціалізований конвеєр SMT-верифікації,
обираючи адаптер або портфель адаптерів відповідно до конфігурації
`[verify]` / `[verify.solver]` та комбінації теорій кожного предиката. Уточнення, які розв’язувач доводить,
стираються під час виконання; уточнення, які він не може довести, переходять
у твердження часу виконання у профілі `application`.

Для уточнень над необмеженими входами (наприклад, обмеження зверху довжини
f-рядка, сформованого з довільного параметра `Text`) можливості SMT залежать
від того, чи вкладається предикат у розв’язний фрагмент обраного розв’язувача.
Див. [verification/gradual-verification](/uk/docs/verification/gradual-verification),
щоб переглянути повну матрицю рішень.

## Додавання тесту {#adding-a-test}

Перед запуском тестів поверніть `src/main.vr` до робочої версії з `Port` /
`format_endpoint`, наведеної вище. Команда `verum new` уже згенерувала
`tests/main_test.vr` із двома стартовими тестами (`test_example`,
`test_semantic_types`) — вони запускаються разом із тими, які ви додасте
зараз, тож не дивуйтеся, побачивши чотири тести замість двох. Створіть
`tests/endpoint_test.vr`. Тестовий файл не потребує `mount` для cog, до
якого він належить; `format_endpoint` перебуває в області видимості, бо тест
є частиною того самого cog:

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

Запустіть тести:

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

`verum test` збирає та запускає кожен тест як нативний бінарний файл —
на що вказує `tier=aot` у заголовку — тож перший запуск потребує AOT-компіляції
для кожного тесту (передайте `--interp` для миттєвого виконання в інтерпретаторі).
Тривалість тут опущено, оскільки вона визначається цією компіляцією та вашою
машиною.

Атрибут `@test` позначає функцію як тест. Тести за замовчуванням
виконуються паралельно; див. [tooling/cli](/uk/docs/tooling/cli) для
фільтрації тестів та параметрів запуску.

## Що ви щойно зробили {#what-you-just-did}

Ви:

- Створили проєкт за допомогою `verum new`.
- Викликали вбудовану функцію компілятора `print` (яка не потребує конструкції
  `using [...]`) і побачили, як залежності часу виконання, такі як
  `FileSystem`, `Logger` або власний контекст `IO`, явно оголошуються через
  `using [...]`, коли вони потрібні функції.
- Написали функцію, що приймає параметр уточненого типу `Port`
  (`Int { self >= 1 && self <= 65535 }`), аргументи якої в місцях виклику
  перевіряються статично.
- Побачили, як `verum verify` відхиляє нездійсненне уточнення з помилкою
  під час компіляції.
- Написали й запустили тести.

Такою є вся структура повсякденної роботи на Verum. Кожна програма:

1. Зберігає вбудовані засоби на кшталт `print` лаконічними, водночас явно
   оголошуючи зовнішні залежності часу виконання через контексти `using [...]`
   (окремо від виведених під час компіляції обчислювальних властивостей, таких
   як `IO` або `Pure`).
2. Прикріплює інваріанти до типів (уточнення) та до функцій
   (`requires` / `ensures`).
3. Дозволяє компілятору верифікувати те, що може довести статичний перевіряльник;
   решту знімає SMT.
4. Переходить до тверджень часу виконання лише там, де доведення ще не
   написані.

## Далі {#next}

- **[Ментальна модель і Розеттський камінь](/uk/docs/getting-started/mental-model)** —
  порівняльна таблиця синтаксису з Rust, TypeScript, Go та C++ і
  п’ять ключових парадигмальних зсувів.
- **[Огляд мови](/uk/docs/getting-started/tour)** — решта мови за десять
  хвилин.
- **[Структура проєкту](/uk/docs/getting-started/project-structure)** —
  `verum.toml`, модулі, пакети cog, компонування робочого простору.
- **[Посібник зі створення типізованого CLI-інструмента](/uk/docs/tutorials/cli-tool)** —
  створіть невелику реальну програму з нуля (30 хв).
- **[Інженерні принципи](/uk/docs/foundations/principles)** — десять інженерних
  принципів, що визначають кожне рішення у Verum.
