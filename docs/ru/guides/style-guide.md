---
sidebar_position: 2
title: Руководство по стилю
description: Именование, форматирование, импорты, идиомы — соглашения, которым следует стандартная библиотека.
locale: "ru"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/ru/docs/guides/style-guide"
---

# Руководство по стилю {#style-guide}

Соглашения, применяемые в `core/` и самом компиляторе. Применяются утилитой
`verum fmt`; контролируются (с возможностью переопределения) через `verum lint`.

## Быстрый старт {#quick-start}

Эталонный фрагмент, соблюдающий все правила именования и форматирования из
этого руководства (константы в `SCREAMING_SNAKE_CASE`, типы и варианты в
`UpperCamelCase`, функции в `snake_case` и квалифицированное сопоставление
вариантов):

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

## Краткая шпаргалка {#style-cheat-sheet}

| Элемент | Соглашение | Пример |
|---|---|---|
| Типы, записи, варианты сумм, протоколы | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Функции, методы, локальные переменные, поля, модули | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Константы и статики | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Видимость | `public`, `public(cog)`, `public(super)`, по умолчанию приватная | `public fn open(...)` |
| Форматирование (`verum.toml` `[fmt]`) | 4 пробела, `max_width = 100`, завершающие запятые, отсортированные `mount` | `verum fmt --check` |
| Тесты | Верхнеуровневые `@test` / `@property` в `tests/*.vr` | `verum test` |

## Именование {#naming}

### Типы {#types}

`UpperCamelCase`. Конструкторы типов (варианты) — в том же регистре.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Протоколы {#protocols}

`UpperCamelCase`, обычно глагол или прилагательное.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Функции, методы, переменные {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Константы и статики {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Модули {#modules}

`lower_snake_case`, в единственном числе для концепций и во множественном,
когда модуль собирает экземпляры.

```
core.net.tcp           // концепция
core.collections       // коллекция типов
core.math.linalg       // подраздел
```

### Параметры обобщений {#generic-parameters}

Одна заглавная буква, осмысленная по возможности. Используйте `T` для одиночного
параметра типа, `K`/`V` для ключей/значений, `E` для ошибок, `F` для функций,
`S` для состояния, `I` для итераторов.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Времена жизни {#lifetimes}

Verum не требует аннотаций времён жизни в сигнатурах — безопасность ссылок
обеспечивают CBGR и анализ ускользания. Токены времён жизни (`'a`, `'b`)
принимаются парсером для читаемости или при переносе кода из других языков, но
отбрасываются и не накладывают ограничений заимствования. Опускайте их в
идиоматичном коде на Verum.

## Форматирование {#formatting}

Арбитром выступает `verum fmt`. Основные правила:

- **Отступ в 4 пробела.** Никаких табуляций.
- **Ширина строки — 100 символов.** Исключения для URL и длинных литералов.
- **Завершающие запятые** в многострочных списках / кортежах / записях.
- **Один оператор на строку.** Исключение: однострочный поток управления
  (`if x { foo() } else { bar() }`) длиной до 80 символов.
- **Аннотации типов пишутся у связывания**: `let x: Int = 42;`, а не
  `let x = 42 : Int;`.

### Фигурные скобки {#braces}

Открывающая фигурная скобка ставится на той же строке, что и объявление:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Никогда не пишите так:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Инициализаторы полей {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

Конструкция обновления записи `..other` ставится последней, без завершающей запятой:

```verum
let v2 = User { name: "Bob", ..user };
```

## Импорты {#imports}

### Порядок {#ordering}

1. Стандартная библиотека (`mount core.*`).
2. Внешние коги.
3. Текущий ког (`mount self.*`, `mount super.*`, `mount cog.*` или дочерний относительный `mount .submod.*`).

Одна пустая строка между группами. Внутри группы — в алфавитном порядке.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Иллюстративные внешние коги
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Глобальные импорты (`*`) {#glob-imports}

Разрешены для модулей в стиле прелюдии (`mount core.*`). В остальных местах
избегайте их; явно указывайте, что именно импортируете.

## Видимость {#visibility}

- По умолчанию — приватная. Используйте `public` (`pub` — допустимый синоним)
  для экспортируемого API.
- Используйте `public(cog)` (или `pub(cog)`) для доступа в пределах кога.
  `internal` является отдельным модификатором и в проверщике доступа остаётся
  ограниченным определяющим модулем.
- Ознакомьтесь с [ограничениями видимости при импорте](/ru/docs/language/modules#visibility),
  прежде чем полагаться на ограниченный доступ: импорты из исходников могут отклонять
  такие элементы, а некоторые пути загрузки проекта не сохраняют их ограничения.
- Документированные публичные элементы получают doc-комментарии `///`.

## Документация {#documentation}

- Doc-комментарии `///` прикрепляются к следующему элементу.
- Внутренние doc-комментарии `//!` относятся к объемлющему модулю.
- Предпочитайте doc-комментарии с примерами; стандартная библиотека активно это использует.

```verum
/// Удваивает значение с насыщением на `Int.MAX`.
///
/// # Examples
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Ошибки {#errors}

- Для нетривиальных функций предпочитайте типизированный тип-сумму ошибок
  текстовым ошибкам:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Оставьте `core.base.Error` (универсальный текстовый тип) для быстрых скриптов
  и самой внутренней обёртки.
- Реализуйте `Display` (и `Debug`, где это полезно) явно для ваших типов ошибок,
  чтобы цепочки ошибок отображались наглядно, и используйте `@derive(Clone, Eq)`
  для структурного равенства и клонирования (избегайте `@derive(Debug, Display, Error)`
  на обычном пути исходного кода, так как это вызывает предупреждение `W0507`).

## Соглашения по уточнениям {#refinement-conventions}

- Держите уточнения короткими и разрешимыми. Длинные выносите в чистые
  вспомогательные функции с именованным предикатом.

  ```verum
  // Хорошо
  type Positive is Int { self > 0 };

  // Рефакторинг
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Не добавляйте уточнения ради красоты. Если ни вызывающий, ни вызываемый не
  получают от него пользы, уберите уточнение.

## Ссылки {#references}

- По умолчанию используйте `&T`. Пусть анализ ускользания сам выполняет продвижение.
- Используйте `&checked T`, когда вам нужна гарантия времени компиляции, что
  проверка устранена (критические горячие пути).
- Используйте `&unsafe T` только с комментарием `// SAFETY: ...`, объясняющим
  обязательство безопасности.

## Условия контекста {#context-clauses}

- Перечисляйте внедряемые зависимости в логическом порядке: сначала ресурсы
  данных, затем контексты журналирования или уведомлений, в конце
  инструментарий и метрики. (Контексты объявляют внедрение зависимостей времени
  выполнения через `using [...]`; выводимые компилятором вычислительные
  свойства, такие как `Pure`, `IO`, `Async` или `Mutates`, отслеживаются отдельно
  и никогда не указываются в `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Объявляйте ровно то, что используете — не добавляйте контексты «на всякий случай».
  Статический анализатор укажет на неиспользуемые.

## Асинхронность {#async}

- Называйте асинхронные футуры по задаче, а не по состоянию: `fetch_user`,
  а не `user_future`.
- Короткие цепочки `.await` предпочтительнее глубоко вложенного `match` по `Poll`.
- Предпочитайте `nursery { }` отдельно стоящему `spawn` для конкурентной работы,
  которая должна завершиться до возврата из вызывающей функции.

## Тесты {#tests}

- Размещайте тесты в каталоге `tests/`, отдельно от `src/` — `verum test`
  рекурсивно обнаруживает файлы `.vr` в `tests/`.
- Используйте `@test` для модульных и интеграционных тестов, `@test_case(...)`
  для параметризованных тестов и `@property` для тестирования на основе свойств.
- Называйте тесты `fn test_<что>_<условие>()` или `fn <что>_should_<результат>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Сообщения коммитов (общее соглашение для когов) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - новая возможность
fix(area): ...        - исправление ошибки
perf(area): ...       - повышение производительности
refactor(area): ...   - без изменения функциональности
docs(area): ...       - только документация
test(area): ...       - только тесты
build(area): ...      - система сборки
```

## Конфигурация форматтера {#formatter-configuration}

Настройте `verum fmt` в файле `verum.toml` (или `.verum.toml`):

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

Используйте `verum fmt --check` в CI и `verum fmt --stdin` для интеграции
форматирования при сохранении в редакторах. Встроенные комментарии-маркеры вроде
`fmt: off` не распознаются `verum fmt`; поведение при ошибках разбора для
конкретного запуска переопределяется флагом
`--on-parse-error fallback|skip|error`.

## См. также {#see-also}

- **[Лучшие практики](/ru/docs/guides/best-practices)** — более общие паттерны.
- **[FAQ](/ru/docs/guides/faq)** — быстрые ответы на частые вопросы.
