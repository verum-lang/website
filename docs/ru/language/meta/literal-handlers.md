---
sidebar_position: 8
title: "Обработчики литералов"
description: "Тегированные литералы (sql#\"...\"), суффиксные литералы (42_px), обработчики интерполяции и регистрация собственных обработчиков."
locale: "ru"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "341511ea5ef1738e"
slug: "/ru/docs/language/meta/literal-handlers"
---

# Обработчики литералов {#literal-handlers}

Обработчик литералов — это метафункция, которая принимает исходный текст
литерала и возвращает `TokenStream`. Система литералов Verum полностью
построена на этом примитиве. Жёстко заданного списка «особых» форм литералов
не существует — `sql#"..."`, `json#"..."`, `rx#"..."`, `42_px`, `3.14_ft`
и всё остальное расширяется пользователем и реализуется обычными
метафункциями, на которые компилятор выполняет диспетчеризацию.

Эта страница представляет собой полный справочник по трём категориям
обработчиков литералов: **тегированным литералам**, **суффиксным литералам**
и **обработчикам интерполяции**. Четвёртая форма — контекстно-адаптивные
литералы — является композицией первых трёх и рассмотрена в конце.

## Зачем нужны обработчики литералов {#why-literal-handlers}

Мотивация проста: предметно-ориентированные данные в исходном коде программы
не должны выглядеть как непрозрачные строки.

```verum
// Без обработчиков — всё является Text, любая ошибка проявляется во время выполнения:
let q: Text = "SELECT * FROM users WHERE id = ?";
let re: Text = r"^[a-z]+@[a-z]+\.[a-z]+$";
let width: Int = 120;   // это пиксели, проценты или столбцы?

// С обработчиками — типизация и проверка на этапе компиляции:
let q = sql#"SELECT * FROM users WHERE id = :id";   // SqlQuery<[id: Int]>
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";             // CompiledRegex
let width = 120_px;                                 // Pixels
```

Текст литерала разбирается на этапе компиляции, точно типизируется, а любая
синтаксическая ошибка выводится как ошибка компиляции с указанием места
внутри литерала. Во время выполнения передаётся уже разобранное
представление, а не строка.

## Тегированные литералы {#tagged-literals}

Форма: `tag#"content"` (однострочная) или `tag#"""content"""` (многострочная).
Тег — это идентификатор, указывающий на зарегистрированный обработчик;
содержимое — текст между разделителями.

### Регистрация обработчика {#registering-a-handler}

```verum
@tagged_literal("sql")
pub meta fn sql_literal(content: Text, span: Span) -> TokenStream
    using [AstAccess, CompileDiag]
{
    let parsed = match SqlParser.parse(&content) {
        Result.Ok(ast) => ast,
        Result.Err(e) => {
            CompileDiag.emit_error(&f"sql: {e.message}", e.span_within(span));
            return TokenStream.empty();
        }
    };

    let param_names = parsed.bind_params.iter().map(|p| p.name).collect();
    let param_types = parsed.infer_param_types();

    quote {
        SqlQuery<[${lift(param_types)}]>.from_parsed(
            ${lift(parsed.to_canonical())},
            ${lift(param_names)}
        )
    }
}
```

### Использование {#usage}

```verum
let q = sql#"SELECT id, name FROM users WHERE id = :id AND active = :active";
// q имеет тип SqlQuery<[id: Int, active: Bool]>
// Ошибки этапа компиляции:
//   - Некорректный SQL
//   - Столбец или таблица отсутствуют в схеме (если доступен контекст Schema)
//   - Параметр привязки без соответствующего связывания в Verum
```

### Многострочная форма {#multi-line-form}

```verum
let html = html#"""
    <div class="card">
      <h2>{title}</h2>
      <p>{body}</p>
    </div>
"""
```

Обработчик получает исходное содержимое с удалёнными начальными отступами
до минимального общего отступа, что соответствует ожиданиям большинства
инструментов форматирования.

### Стандартные тегированные литералы из поставки компилятора {#standard-tagged-literals-shipped-with-the-compiler}

| Тег       | Разбирается как                   | Источник обработчика  |
|-----------|-----------------------------------|-----------------------|
| `sql#`    | `SqlQuery<Params>`                | `core.tagged.sql`     |
| `rx#`     | `CompiledRegex`                   | `core.tagged.regex`   |
| `json#`   | `JsonValue` (проверенный)         | `core.tagged.json`    |
| `uri#`    | `Uri` (проверенный по RFC 3986)   | `core.tagged.uri`     |
| `time#`   | `Instant` / `Duration` (RFC 3339) | `core.tagged.time`    |
| `html#`   | `HtmlFragment`                    | `core.tagged.html`    |
| `css#`    | `CssRule`                         | `core.tagged.css`     |
| `shell#`  | `ShellCommand` (с экранированием) | `core.tagged.shell`   |
| `path#`   | `Path` (проверенный, без `..`)    | `core.tagged.path`    |
| `email#`  | `EmailAddress` (RFC 5322-lite)    | `core.tagged.email`   |
| `uuid#`   | `Uuid`                            | `core.tagged.uuid`    |
| `ipv4#`   | `Ipv4Addr`                        | `core.tagged.net`     |
| `ipv6#`   | `Ipv6Addr`                        | `core.tagged.net`     |
| `cidr#`   | `CidrBlock`                       | `core.tagged.net`     |
| `hex#`    | `Bytes` (декодированный из hex)   | `core.tagged.bytes`   |
| `base64#` | `Bytes` (декодированный из b64)   | `core.tagged.bytes`   |

Полный исходный код каждого обработчика поставляется в `core.tagged.*`.
Проект может заменить тегированный обработчик, определив обработчик с тем же
тегом в области видимости с более высоким приоритетом; см. раздел
**Разрешение приоритетов** ниже.

### Требования к контекстам {#context-requirements}

Тегированным обработчикам могут требоваться дополнительные контексты:

- Чистой проверке текста (`rx#`, `email#`, `uuid#`) нужны только
  `AstAccess` + `CompileDiag`.
- Обработчикам, учитывающим схему (`sql#` с типизированной схемой, `json#`
  с JSON-схемой), требуется `Schema`.
- Обработчикам, читающим внешние ресурсы (например, обработчику
  `import#"..."`, загружающему схему с диска), требуется `BuildAssets`.

Список `using [...]` обработчика объявляет эти зависимости так же, как
для любой другой метафункции.

## Суффиксные литералы {#suffixed-literals}

Форма: `value_suffix` — числовой литерал, за которым сразу следуют знак
подчёркивания и идентификатор. Суффикс указывает на зарегистрированный
обработчик.

### Регистрация обработчика {#registering-a-handler-1}

```verum
@suffixed_literal("px")
pub meta fn pixels(value: Literal, span: Span) -> TokenStream
    using [CompileDiag]
{
    match value {
        Literal.Int(n, _) => quote { Pixels(${lift(n)}) },
        Literal.Float(n, _) => {
            CompileDiag.emit_error(
                "pixels must be integral — use `.round() as Int` if necessary",
                span
            );
            TokenStream.empty()
        }
        _ => {
            CompileDiag.emit_error("px suffix requires a numeric literal", span);
            TokenStream.empty()
        }
    }
}
```

### Использование {#usage-1}

```verum
let width: Pixels = 120_px;       // → Pixels(120)
let height: Pixels = 1080_px;     // → Pixels(1080)
let scale: Pixels = 1.5_px;       // ошибка компиляции — не целое число
```

### Стандартные суффиксные литералы {#standard-suffixed-literals}

Литералы единиц измерения поставляются в `core.units`:

| Семейство суффиксов | Примеры                                             | Тип                        |
|---------------------|-----------------------------------------------------|----------------------------|
| Длина               | `120_px`, `2_cm`, `100_mm`, `10_m`, `2.4_km`        | `Length<UnitKind>`         |
| Время               | `500_ms`, `30_s`, `5_min`, `2_h`, `7_days`          | `Duration<UnitKind>`       |
| Объём данных        | `1024_B`, `128_KiB`, `2_MiB`, `4_GiB`               | `DataSize<UnitKind>`       |
| Частота памяти      | `100_Hz`, `2_kHz`, `5_MHz`, `3_GHz`                 | `Frequency<UnitKind>`      |
| Угол                | `90_deg`, `3.14_rad`, `100_gon`                     | `Angle<UnitKind>`          |
| Процент / отношение | `50_pct`, `0.5_ratio`                               | `Percent` / `Ratio`        |
| Валюта              | `100_usd`, `99.99_eur`, `150_gbp`                   | `Money<Currency>`          |

Арифметика единиц проверяется системой типов: `2_km + 500_m` допустимо, а
`2_km + 500_ms` вызывает ошибку типов. Полный протокол единиц измерения
находится в разделе `core.units` стандартной библиотеки.

### Обработчики суффиксов с поддержкой типов-уточнений {#refinement-aware-suffix-handlers}

Обработчик суффиксов может порождать тип-уточнение:

```verum
@suffixed_literal("port")
pub meta fn port_literal(v: Literal, span: Span) -> TokenStream
    using [CompileDiag]
{
    match v {
        Literal.Int(n, _) if n >= 1 && n <= 65535 => {
            quote { Port<{1..=65535}>.unchecked(${lift(n)}) }
        }
        Literal.Int(n, _) => {
            CompileDiag.emit_error(
                &f"port number {n} out of range [1, 65535]",
                span
            );
            TokenStream.empty()
        }
        _ => {
            CompileDiag.emit_error("port suffix requires an integer", span);
            TokenStream.empty()
        }
    }
}

// Использование:
let p = 8080_port;        // Port { 1 <= self && self <= 65535 }
let bad = 70000_port;     // ошибка компиляции: выход за пределы диапазона
```

## Обработчики интерполяции {#interpolation-handlers}

Форматный литерал — записанный с префиксом `f"..."` или с префиксом
обработчика интерполяции — может разбираться обработчиком, а не
форматтером по умолчанию. Именно так `log.info(level"message {x}")` или
`assert(invariant"x > 0 && x < n")` получают предметно-ориентированную
семантику.

### Регистрация обработчика {#registering-a-handler-2}

```verum
@interpolation_handler("sql")
pub meta fn sql_interpolation(parts: List<InterpPart>, span: Span)
    -> TokenStream
    using [AstAccess, CompileDiag]
{
    let mut sql_text = Text.new();
    let mut bind_exprs = List.new();

    for part in parts.iter() {
        match part {
            InterpPart.Literal(s) => sql_text.push_str(&s),
            InterpPart.Interpolated(expr) => {
                sql_text.push_str(&f" ?{bind_exprs.len()+1} ");
                bind_exprs.push(expr.clone());
            }
        }
    }

    let parsed = SqlParser.parse(&sql_text)?;
    quote {
        Database.execute_prepared(
            ${lift(parsed.to_canonical())},
            &[$[for e in bind_exprs { ${e}, }]]
        )
    }
}
```

### Использование {#usage-2}

```verum
let id = 42;
let user = sql"SELECT * FROM users WHERE id = {id} AND active = true";
// Компилируется в подготовленный запрос (prepared statement) с привязкой id
// в качестве первого параметра. SQL-инъекция невозможна по построению.
```

### `InterpPart` {#interppart}

Обработчик получает список частей:

```verum
type InterpPart is
    | Literal(Text)           // участок обычного текста между фигурными скобками
    | Interpolated(ExprAst);  // содержимое одной группы {expr}
```

Стандартный обработчик `f"..."` объединяет части через протокол `Display`;
пользовательский обработчик может делать с этими фрагментами что угодно.

### Распространённые обработчики интерполяции {#common-interpolation-handlers}

| Префикс     | Назначение                                                    | Источник обработчика |
|-------------|---------------------------------------------------------------|----------------------|
| `f"..."`    | Форматтер по умолчанию — `Display` для каждой части           | `core.fmt`           |
| `sql"..."`  | Подготовленный SQL; интерполируемые значения как параметры    | `core.tagged.sql`    |
| `html"..."` | HTML; интерполируемые значения экранируются для HTML          | `core.tagged.html`   |
| `shell"..."`| Команда оболочки; интерполируемые значения экранируются       | `core.tagged.shell`  |
| `log"..."`  | Структурированная запись лога с извлечёнными полями           | `core.tagged.log`    |
| `path"..."` | Путь; интерполируемые значения экранируются для путей         | `core.tagged.path`   |

Критичные к безопасности обработчики (`sql`, `html`, `shell`, `path`)
выполняют экранирование автоматически на этапе компиляции. Это главная
причина существования обработчиков интерполяции — они закрывают целый
класс уязвимостей инъекций по построению.

## Контекстно-адаптивные литералы {#context-adaptive-literals}

Композиция тегированных и интерполированных литералов с учётом схемы и
контекста. Например, `color#"red"` разрешается по-разному в контексте
`@ColorTheme(Dark)` и в контексте `@ColorTheme(Light)`, выбирая оттенок,
подходящий к теме.

```verum
@context_adaptive_literal("color")
pub meta fn color(content: Text, span: Span)
    -> TokenStream
    using [ProjectInfo, AstAccess, CompileDiag]
{
    // Флаги возможностей (features) в ProjectInfo имеют тип BOOLEAN —
    // `is_feature_enabled`, `enabled_features`, `default_features`. Поиска по
    // ключу-значению нет, поэтому тема является флагом, а её отсутствие —
    // значением по умолчанию, а не ошибкой.
    let dark = ProjectInfo.is_feature_enabled("dark_theme");
    let table = if dark { dark_palette() } else { light_palette() };

    match table.get(&content) {
        Maybe.Some(rgb) => quote { Color.new(${lift(rgb)}) },
        Maybe.None => {
            CompileDiag.emit_error(&f"no colour named `{content}` in theme", span);
            TokenStream.empty()
        }
    }
}
```

## Разрешение приоритетов {#priority-resolution}

Несколько когов (`cog`) в графе зависимостей могут определять обработчики
для одного и того же тега или суффикса. Компилятор разрешает конфликт с
детерминированным приоритетом:

1. **Обработчики текущего кога** побеждают импортированные обработчики.
2. Среди импортов **явные импорты** (`mount core.tagged.sql;`)
   побеждают транзитивные реэкспорты.
3. Совпадения разрешаются по имени кога в алфавитном порядке, при этом
   конфликт регистрируется в виде предупреждения линтера с указанием обоих
   кандидатов.

Проект может сделать обработчик доступным по умолчанию для всего кога,
реэкспортировав его под `core.tagged.*` или перечислив в секции
`[meta.tagged_literals]` в `verum.toml`.

## Атрибуты безопасности {#safety-attributes}

Обработчики интерполяции, принимающие ввод от пользователя, должны
документировать свой класс безопасности. Стандартные атрибуты:

| Атрибут   | Значение                                                      |
|-----------|---------------------------------------------------------------|
| `@safe`   | По умолчанию. Обработчик экранирует или отклоняет небезопасный ввод. |
| `@unsafe` | Обработчик может вставлять ввод дословно. Выдаёт предупреждение при использовании. |

Обработчик без атрибута безопасности обычно считается `@safe`, если сам
по себе выполняет только строковое экранирование, и `@unsafe`, если
вставляет какое-либо интерполируемое значение дословно. Проекты с
повышенными требованиями к безопасности могут повысить уровень
предупреждения об отсутствии аннотации безопасности до ошибки в `verum.toml`
в секции `[lint]`.

## Отладка литералов {#debugging-literals}

:::note{title="Не реализовано"}

`--show-expansions` в настоящий момент не является флагом, который принимают
`verum build` или `verum check` — обе команды отвечают `error: unexpected
argument '--show-expansions' found`. Раздел ниже описывает планируемый
инструмент.

:::

Передача `--show-expansions` в `verum build` (или `verum check`) выводит
раскрытую форму каждого тегированного и интерполированного литерала в
сборке, позволяя увидеть, что именно сгенерировал обработчик.

## См. также {#see-also}

- **[Тегированные литералы (раздел языка)](/ru/docs/language/tagged-literals)**
  — пользовательская документация по стандартному набору.
- **[Виды макросов](./macro-kinds)** — место обработчиков литералов среди
  четырёх форм макросов.
- **[API потоков токенов](./token-api)** — `InterpPart`, `Literal`,
  `Span`.
- **[Модель компиляции](./compilation-model)** — на каком этапе выполняется
  раскрытие литералов.
- **[Диагностика](./error-codes)** — структура диагностических сообщений
  обработчиков литералов.
