---
sidebar_position: 2
title: "Посібник зі стилю"
description: "Іменування, форматування, імпорти, ідіоми — конвенції, яких дотримується стандартна бібліотека."
locale: "uk"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/uk/docs/guides/style-guide"
---

# Посібник зі стилю {#style-guide}

Конвенції, які використовують `core/` та сам компілятор. Застосовуються через
`verum fmt`; контролюються (з перевизначеннями) через `verum lint`.

## Швидкий старт {#quick-start}

Еталонний фрагмент, що дотримується всіх правил іменування та форматування з
цього посібника (константи `SCREAMING_SNAKE_CASE`, типи й варіанти
`UpperCamelCase`, функції `snake_case` та кваліфіковане зіставлення варіантів):

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Швидка шпаргалка {#style-cheat-sheet}

| Елемент | Конвенція | Приклад |
|---|---|---|
| Типи, записи, варіанти сум, протоколи | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Функції, методи, локальні змінні, поля, модулі | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Константи та статики | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Видимість | `public`, `public(cog)`, `public(super)`, типово приватна | `public fn open(...)` |
| Форматування (`verum.toml` `[fmt]`) | 4 пробіли, `max_width = 100`, кінцеві коми, відсортовані `mount` | `verum fmt --check` |
| Тести | Функції верхнього рівня `@test` / `@property` у `tests/*.vr` | `verum test` |

## Іменування {#naming}

### Типи {#types}

`UpperCamelCase`. Конструктори типів (варіанти) — у тому самому регістрі.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Протоколи {#protocols}

`UpperCamelCase`, зазвичай дієслово або прикметник.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Функції, методи, змінні {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Константи та статики {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Модулі {#modules}

`lower_snake_case`: однина для концепцій, множина — коли модуль
збирає набір екземплярів.

```
core.net.tcp           // концепція
core.collections       // колекція типів
core.math.linalg       // підгалузь
```

### Узагальнені параметри {#generic-parameters}

Одна літера, велика, змістовна там, де це можливо. Використовуйте `T` для одного
параметра типу, `K`/`V` для ключів/значень, `E` для помилок, `F` для
функцій, `S` для стану, `I` для ітераторів.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Часи життя {#lifetimes}

Verum не вимагає анотацій часу життя в сигнатурах — безпекою посилань
керують CBGR та аналіз втечі (escape analysis). Парсер приймає токени
часу життя (`'a`, `'b`) для читабельності або міграції з інших мов, але
вони відкидаються і не накладають обмежень запозичення. В ідіоматичному
коді Verum їх варто опускати.

## Форматування {#formatting}

Головним арбітром є `verum fmt`. Ключові правила, яких він вимагає:

- **Відступ у 4 пробіли.** Жодних табуляцій.
- **Ширина рядка — 100 символів.** Винятки для URL та довгих
  літералів.
- **Кінцеві коми** у багаторядкових списках / кортежах / записах.
- **Одна інструкція на рядок.** Виняток: однорядкове керування потоком
  (`if x { foo() } else { bar() }`) до 80 символів.
- **Анотації типів пишуться при прив’язці**: `let x: Int = 42;`, а не
  `let x = 42 : Int;`.

### Фігурні дужки {#braces}

Відкривальна дужка на тому самому рядку, що й оголошення:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Ніколи так:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Ініціалізатори полів {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

`..other` для оновлення запису ставиться останнім, без кінцевої коми:

```verum
let v2 = User { name: "Bob", ..user };
```

## Імпорти {#imports}

### Порядок {#ordering}

1. Стандартна бібліотека (`mount core.*`).
2. Зовнішні cog-пакети.
3. Поточний cog-пакет (`mount self.*`, `mount super.*`, `mount cog.*` або відносний дочірній `mount .submod.*`).

Один порожній рядок між групами. Усередині групи — за алфавітом.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Ілюстративні зовнішні cog-пакети
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Глоб-імпорти {#glob-imports}

Дозволені для модулів у стилі прелюдії (`mount core.*`). В інших місцях уникайте;
явно перелічуйте те, що імпортуєте.

## Видимість {#visibility}

- За замовчуванням — приватна. Використовуйте `public` (`pub` — прийнятний синонім)
  для експортованого API.
- Використовуйте `public(cog)` (або `pub(cog)`), щоб виразити доступ у межах cog-пакета.
  `internal` є окремим модифікатором і в перевіряльнику доступу лишається обмеженим
  модулем визначення.
- Перегляньте [обмеження видимості імпортів](/uk/docs/language/modules#visibility),
  перш ніж покладатися на обмежений доступ: імпорт із вихідного коду може відхиляти такі елементи,
  а деякі шляхи завантаження проєктів не зберігають їхні обмеження.
- Задокументовані публічні елементи отримують документувальні коментарі `///`.

## Документація {#documentation}

- Документувальні коментарі `///` прикріплюються до наступного елемента.
- Внутрішні документувальні коментарі `//!` прикріплюються до навколишнього модуля.
- Віддавайте перевагу документувальним коментарям із багатьма прикладами; стандартна бібліотека активно це практикує.

```verum
/// Double the value, saturating at `Int.MAX`.
///
/// # Examples
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Помилки {#errors}

- Для нетривіальних функцій надавайте перевагу типізованому сумарному типу помилок перед текстовими помилками:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Залиште `core.base.Error` (текстовий універсальний тип) для швидких
  скриптів і найглибшої обгортки.
- Реалізовуйте `Display` (та `Debug`, де це корисно) явно для ваших типів
  помилок, щоб ланцюжки помилок відображалися чітко, а для структурної рівності
  й клонування використовуйте `@derive(Clone, Eq)` (уникайте
  `@derive(Debug, Display, Error)` у звичайному шляху вихідного коду, що видає
  попередження `W0507`).

## Конвенції щодо типів-уточнень {#refinement-conventions}

- Тримайте типи-уточнення короткими й розв’язними. Довгим місце в чистих
  допоміжних функціях з іменованим предикатом.

  ```verum
  // Добре
  type Positive is Int { self > 0 };

  // Варто рефакторити
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Не додавайте уточнення «для краси». Якщо жоден викликувач чи викликана функція не має з нього користі,
  приберіть уточнення.

## Посилання {#references}

- За замовчуванням використовуйте `&T`. Дозвольте аналізу втечі (escape analysis) підвищувати рівень.
- Використовуйте `&checked T`, коли потрібна гарантія часу компіляції, що перевірку
  усунуто (критичні гарячі шляхи).
- Використовуйте `&unsafe T` лише з коментарем `// SAFETY: ...`, який пояснює
  зобов’язання.

## Умови контекстів {#context-clauses}

- Перелічуйте впроваджені залежності в логічному порядку: спершу ресурси даних,
  далі контексти журналювання або сповіщень, потім інструментування/метрики.
  (Контексти оголошують впровадження залежностей часу виконання через `using [...]`;
  обчислювальні властивості, які виводить компілятор — такі як `Pure`, `IO`,
  `Async` або `Mutates` — відстежуються окремо й ніколи не з'являються в
  `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Оголошуйте рівно те, що використовуєте — не додавайте контекст «про всяк випадок».
  Статичний аналізатор позначить невикористані контексти.

## Асинхронність {#async}

- Називайте асинхронні футури за задачею, а не за станом: `fetch_user`, а не
  `user_future`.
- Короткі ланцюжки `.await` кращі за глибоко вкладений `match` по `Poll`.
- Віддавайте перевагу `nursery { }` над вільним `spawn` для конкурентної роботи,
  яка має завершитися до повернення з функції-ініціатора.

## Тести {#tests}

- Тримайте тести в каталозі `tests/`, окремо від `src/` — `verum test`
  рекурсивно знаходить файли `.vr` у `tests/`.
- Використовуйте `@test` для модульних та інтеграційних тестів, `@test_case(...)` для
  параметризованих тестів і `@property` для тестування властивостей.
- Називайте тести `fn test_<what>_<circumstance>()` або `fn <what>_should_<outcome>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Повідомлення комітів (конвенція для всього cog) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - нова можливість
fix(area): ...        - виправлення помилки
perf(area): ...       - покращення продуктивності
refactor(area): ...   - без функціональних змін
docs(area): ...       - лише документація
test(area): ...       - лише тести
build(area): ...      - система збірки
```

## Налаштування форматера {#formatter-configuration}

Налаштовуйте `verum fmt` у `verum.toml` (або `.verum.toml`):

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

Використовуйте `verum fmt --check` у CI та `verum fmt --stdin` для інтеграцій
форматування під час збереження в редакторі. Вбудовані коментарі-маркери на кшталт
`fmt: off` не розпізнаються `verum fmt`; перевизначайте обробку помилок розбору
для окремого запуску через `--on-parse-error fallback|skip|error`.

## Дивіться також {#see-also}

- **[Найкращі практики](/uk/docs/guides/best-practices)** — ширші
  архітектурні патерни.
- **[Часті запитання](/uk/docs/guides/faq)** — швидкі відповіді на типові запитання.
