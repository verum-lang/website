---
sidebar_position: 8
title: Обработчики литералов
description: 'Тегированные литералы времени компиляции (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`), тегированная интерполяция (`${expr}`), `@tagged_literal` и `@interpolation_handler`.'
locale: "ru"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/ru/docs/language/meta/literal-handlers"
---

# Обработчики литералов {#literal-handlers}

Verum проверяет предметно-ориентированные литералы на этапе компиляции, вместо
того чтобы оставлять SQL-запросы, регулярные выражения, даты, URI, документы
JSON или команды оболочки в виде непроверенных строк `Text`.

Грамматика (`grammar/verum.ebnf`) поддерживает:

- **Тегированные литералы** — `tag#"content"` (обычная строка с
  escape-последовательностями) и `tag#"""content"""` (сырая многострочная
  строка).
- **Тегированные интерполированные литералы** — `tag#"prefix ${expr} suffix"` и
  `tag#"""... ${expr} ..."""`, сочетающие предметно-ориентированный разбор во
  время компиляции с безопасной интерполяцией `${expr}`.
- **Форматные строки и обработчики безопасной интерполяции** — встроенные
  `f"..."` / `fmt"..."` и пользовательские обработчики, объявленные с помощью
  `@interpolation_handler("name")`.

## Зачем нужны обработчики литералов {#why-literal-handlers}

```verum
// Без тегированных литералов — обычный Text, ошибки проявляются только во время выполнения:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// С тегированными литералами — разбор и проверка на этапе компиляции:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Синтаксические ошибки внутри тегированного литерала сообщаются во время
компиляции с указанием точного диапазона исходного кода литерала.

## Тегированные литералы {#tagged-literals}

Синтаксис (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Многострочная форма {#multi-line-form}

Тройные кавычки `"""..."""` задают сырую многострочную строку (без обработки
обратных слешей; для литеральной тройной кавычки пишите `""""`), при этом в
тегированных интерполированных литералах по-прежнему допускается интерполяция
`${expr}`:

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### Встроенные тегированные литералы, поставляемые с компилятором {#built-in-tagged-literals-shipped-with-the-compiler}

Компилятор предварительно регистрирует следующие встроенные парсеры
тегированных литералов в `LiteralRegistry`
(`crates/verum_compiler/src/literal_registry.rs`):

| Тег(и) | Разобранное представление | Описание |
|--------|---------------------------|----------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix-метка времени) | Дата / дата и время по ISO 8601 (например, `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (наносекунды) | Литерал длительности (например, `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Регулярное выражение, проверяемое на этапе компиляции |
| `interval#` | `Interval` | Числовой интервал с включёнными/исключёнными границами (например, `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Матрица чисел с плавающей запятой в строчном порядке (например, `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Проверенный URI / URL согласно RFC 3986 |
| `email#` | `Email` | Проверенный адрес электронной почты |
| `uuid#`, `guid#` | `Uuid` | Проверенный нормализованный UUID |
| `json#` | `Json` | Значение JSON, проверяемое на этапе компиляции |
| `xml#` | `Xml` | Документ XML, проверяемый на этапе компиляции |
| `yaml#`, `yml#` | `Yaml` | Документ YAML, проверяемый на этапе компиляции |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL, проверяемый на этапе компиляции, с тегом диалекта, слотами параметров `${expr}` и 64-битным отпечатком выражения |
| `sh#` | `ShellCmd` | Шаблон команды оболочки, понижаемый до `core.shell.exec.sh()` с автоматическим экранированием `${expr}` через `core.shell.escape.Escaper.posix` (`$unsafe{...}` обходит экранирование внутри `unsafe`) |

Кроме того, грамматика распознаёт `contract#"..."` для аннотаций контрактов
формальной верификации.

### Регистрация пользовательского обработчика `@tagged_literal` {#registering-a-custom-taggedliteral-handler}

Пользовательские обработчики тегированных литералов регистрируются на проходе 1
(`MetaRegistryPhase`) путём присоединения `@tagged_literal("tag")` к `meta fn`.
Фаза регистрации проверяет, что обработчик:

1. Объявлен как `meta fn`.
2. Принимает **ровно один параметр** (текст литерала).
3. Объявляeт явный тип возвращаемого значения.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="Текущая диспетчеризация пользовательских обработчиков `@tagged_literal`"}

Перечисленные выше встроенные теги запускают полноценные парсеры времени
компиляции в `LiteralRegistry`. Пользовательские обработчики
`@tagged_literal("tag")` валидируются и регистрируются в `LiteralRegistry` на
проходе 1, тогда как вызов произвольных пользовательских функций-обработчиков на
Verum во время компиляции в настоящее время формирует `ParsedLiteral::Custom`,
а не выполняет тело пользовательской функции встроенно.

:::

## Обработчики интерполяции {#interpolation-handlers}

Встроенная строковая интерполяция использует `f"Hello {name}"` (или `fmt"..."`),
форматируя каждое выражение `{expr}` через `Display` с необязательными
спецификаторами формата (`{val:.2}`).

Для предметно-ориентированной безопасной интерполяции (например,
параметризованных запросов или разметки с автоматическим экранированием)
проход 1 (`MetaRegistryPhase`) поддерживает `@interpolation_handler("name")` на
`meta fn` с двумя параметрами:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

Для шаблонов SQL и оболочки в обычном коде сегодня предпочтительнее
использовать встроенные тегированные интерполированные формы
`sql#"SELECT * FROM users WHERE id = ${id}"` и `sh#"ls -la ${dir}"`, которые
выполняют разбор во время компиляции, параметризацию и экранирование POSIX
непосредственно в компиляторе.

## Аннотации безопасности линтера (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

Металинтер (`crates/verum_compiler/src/meta/linter/`) анализирует обработчики
`meta fn` — включая обработчики интерполяции — на предмет угроз инъекций и
нарушений безопасности (SQL-инъекции, инъекции команд, обход пути,
неэкранированная конкатенация строк или форматирование внешних входных данных):

- `@safe` утверждает, что обработчик проходит все проверки безопасности
  металинтера; если обнаружен небезопасный шаблон, линтер выдаёт жёсткую ошибку.
- `@unsafe` помечает обработчик, который намеренно порождает неэкранированный
  ввод; в местах вызова выдаются предупреждения.
- Неаннотированный обработчик с обнаруженными небезопасными шаблонами получает
  предупреждение и автоматически помечается как `@unsafe`.

## Составные и контекстно-адаптивные литералы {#composite-and-context-adaptive-literals}

Грамматика (`grammar/verum.ebnf` §1.5.4) также определяет синтаксические
продукции для составных литералов (`ident#"..."`, `ident#(...)`, `ident#[...]`,
`ident#{...}`) и голых контекстно-адаптивных литералов (шестнадцатеричные
литералы цвета `#RRGGBB` / `#RRGGBBAA`, `@ident`, `$ident`). Пользовательские
атрибуты регистрации вроде `@suffixed_literal` или `@context_adaptive_literal`
не входят в реестр атрибутов компилятора; для предметных единиц измерения
используйте приведённые выше встроенные тегированные литералы или обычные
типизированные конструкторы (`Duration.from_millis(500)`,
`Money.from_cents(...)`).

## См. также {#see-also}

- **[Тегированные литералы (страница языка)](/ru/docs/language/tagged-literals)** —
  руководство пользователя по синтаксису литералов Verum.
- **[Виды макросов](./macro-kinds)** — место обработчиков литералов среди
  четырёх форм макросов.
- **[API потоков токенов](./token-api)** — `TokenStream`, `Literal`, `MetaSpan`
  и `CompileDiag`.
- **[Модель компиляции](./compilation-model)** — регистрация на проходе 1 и
  правила песочницы.
- **[Диагностика](./error-codes)** — коды ошибок метапрограммирования и
  предупреждения линтера.
