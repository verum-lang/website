---
sidebar_position: 8
title: Обработчики литералов
description: 'Тегированные литералы (sql#"...", rx#"...", json#"...", sh#"..."), парсеры LiteralRegistry, тегированная интерполяция (${expr}), @tagged_literal и @interpolation_handler.'
locale: "ru"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/ru/docs/language/meta/literal-handlers"
---

# Обработчики литералов {#literal-handlers}

Архитектура обработчиков литералов в Verum отделяет предметно-ориентированные
литералы — SQL-запросы, регулярные выражения, даты, URI, документы JSON и
команды оболочки — от нетипизированных строк `Text` с помощью номинальных
предметных типов и парсеров времени компиляции в `LiteralRegistry`.

Грамматика (`grammar/verum.ebnf`) поддерживает:

- **Тегированные литералы** — `tag#"content"` (обычная строка с
  escape-последовательностями) и `tag#"""content"""` (сырая многострочная
  строка).
- **Тегированные интерполированные литералы** — `tag#"prefix ${expr} suffix"` и
  `tag#"""... ${expr} ..."""`, сочетающие предметные теги с интерполяцией
  `${expr}`.
- **Форматные строки и обработчики безопасной интерполяции** — встроенные
  `f"..."` / `fmt"..."` и пользовательские обработчики, объявленные с помощью
  `@interpolation_handler("name")`.

:::warning{title="Область действия конвейера: MacroExpansionPhase против CLI по умолчанию"}

Полноценный разбор во время компиляции через `LiteralRegistry::parse_literal`
выполняется в фазе `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`)
при обработке узлов `LiteralKind::Tagged`.

Конвейер `CompilationPipeline` CLI по умолчанию (`verum check`, `verum run`,
`verum build`) в настоящее время **не** вызывает `LiteralRegistry::parse_literal`:
он выполняет базовые структурные проверки на этапе разбора для `json#` и `sh#`
(`verum_fast_parser`), назначает номинальные типы тегов в `verum_types` и
понижает `sh#` напрямую в `core.shell.command.ShellCommand.new(...)` с
экранированием POSIX (`Escaper.posix`), не проверяя содержимое других тегов.
Полную таблицу типов CLI по умолчанию и описание поведения понижения см. в
**[Тегированных литералах](/ru/docs/language/tagged-literals)**.

:::

## Быстрый старт {#quick-start}

Используйте встроенные форматные литералы (`f"..."`) и типизированные
целочисленные литералы (`0xFF_u8`), проверяемые непосредственно компилятором:

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## Зачем нужны обработчики литералов {#why-literal-handlers}

```verum
// Обычный Text — без предметного типа:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Тегированные литералы — номинальные предметные типы с парсерами LiteralRegistry:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Когда `MacroExpansionPhase` вызывает `LiteralRegistry::parse_literal`,
синтаксические ошибки внутри поддерживаемого тегированного литерала сообщаются
во время компиляции с указанием точного диапазона исходного кода литерала.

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
обратных слешей; вложенные `"` и `""` считаются литеральными, а последовательность
из `N >= 3` кавычек подряд закрывает литерал с `N - 3` завершающими
литеральными кавычками), при этом в тегированных интерполированных литералах
по-прежнему допускается интерполяция `${expr}`:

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

### Встроенные тегированные литералы в `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`)
предварительно регистрирует следующие встроенные парсеры тегированных
литералов для `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`):

| Тег(и) | Вариант `ParsedLiteral` | Описание |
|--------|-------------------------|----------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix-метка времени) | Дата / дата и время по ISO 8601 (например, `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (наносекунды) | Литерал длительности (например, `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Валидатор регулярных выражений |
| `interval#` | `Interval` | Числовой интервал с включёнными/исключёнными границами (например, `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Матрица чисел с плавающей запятой в строчном порядке (например, `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Парсер URI / URL согласно RFC 3986 |
| `email#` | `Email` | Парсер адресов электронной почты |
| `uuid#`, `guid#` | `Uuid` | Парсер нормализованных UUID |
| `json#` | `Json` | Парсер JSON (также структурно проверяется на этапе разбора в CLI по умолчанию) |
| `xml#` | `Xml` | Парсер документов XML |
| `yaml#`, `yml#` | `Yaml` | Парсер документов YAML |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Парсер SQL с тегом диалекта, слотами параметров `${expr}` и 64-битным отпечатком выражения |

Два дополнительных тега обрабатываются вне `LiteralRegistry::register_builtin_handlers()`:

- **`sh#`**: не регистрируется заранее в таблице обработчиков `LiteralRegistry` (несмотря на наличие варианта `ParsedLiteral::ShellCmd`); в кодогенерации VBC (`verum_vbc`) понижается напрямую в `core.shell.command.ShellCommand.new(...)` с автоматическим экранированием `${expr}` через `core.shell.escape.Escaper.posix` (`$unsafe{...}` обходит экранирование).
- **`contract#"..."`**: распознаётся грамматикой для аннотаций контрактов формальной верификации.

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

:::note{title="Текущая диспетчеризация встроенных и пользовательских обработчиков @tagged_literal"}

В `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`)
перечисленные выше встроенные теги запускают свои парсеры времени компиляции
в `LiteralRegistry` для узлов `LiteralKind::Tagged`, тогда как пользовательские
обработчики `@tagged_literal("tag")` валидируются и регистрируются на проходе 1
и в настоящее время формируют `ParsedLiteral::Custom`, а не выполняют тело
пользовательской функции Verum встроенно.

В конвейере `CompilationPipeline` CLI по умолчанию (`verum check`,
`verum run`, `verum build`) функция `LiteralRegistry::parse_literal` не
вызывается: тегированные литералы получают номинальные типы в `verum_types`,
для `json#` и `sh#` выполняются базовые структурные проверки на этапе разбора,
а `sh#` понижается напрямую в `ShellCommand.new(...)`. См.
**[Тегированные литералы](/ru/docs/language/tagged-literals)**.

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

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

В исполняемом коде в конвейере CLI по умолчанию `sh#"ls -la ${dir}"`
понижается напрямую в `ShellCommand.new(...)` с автоматическим экранированием
POSIX для `${expr}` как на Уровне 0, так и на Уровне 1 AOT; разбор слотов
параметров для `sql#"SELECT * FROM users WHERE id = ${id}"` выполняется в
`LiteralRegistry` внутри `MacroExpansionPhase` (вне `MacroExpansionPhase`
используйте параметризованные API запросов из `core.database` при выполнении
запросов во время выполнения).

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
