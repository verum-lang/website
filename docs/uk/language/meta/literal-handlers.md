---
sidebar_position: 8
title: Обробники літералів
description: Теговані літерали часу компіляції (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`), тегована інтерполяція (`${expr}`), `@tagged_literal` та `@interpolation_handler`.
locale: "uk"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/uk/docs/language/meta/literal-handlers"
---

# Обробники літералів {#literal-handlers}

Verum перевіряє предметно-орієнтовані літерали під час компіляції, а не залишає
SQL-запити, регулярні вирази, дати, URI, документи JSON або команди оболонки
як неперевірені рядки `Text`.

Граматика (`grammar/verum.ebnf`) підтримує:

- **Теговані літерали** — `tag#"content"` (звичайний рядок з escape-послідовностями) та
  `tag#"""content"""` (сирий багаторядковий рядок).
- **Теговані інтерпольовані літерали** — `tag#"prefix ${expr} suffix"` та
  `tag#"""... ${expr} ..."""`, що поєднують предметний розбір часу компіляції з
  безпечною інтерполяцією `${expr}`.
- **Форматні рядки та безпечні обробники інтерполяції** — вбудовані `f"..."` /
  `fmt"..."` та користувацькі обробники, оголошені через `@interpolation_handler("name")`.

## Навіщо потрібні обробники літералів {#why-literal-handlers}

```verum
// Без тегованих літералів — звичайний Text, помилки проявляються лише під час виконання:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Із тегованими літералами — розбір і валідація виконуються під час компіляції:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Синтаксичні помилки всередині тегованого літерала повідомляються під час компіляції з
позицією (span) цього літерала в початковому коді.

## Теговані літерали {#tagged-literals}

Синтаксис (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Багаторядкова форма {#multi-line-form}

Потрійні лапки `"""..."""` утворюють сирі багаторядкові рядки (без обробки
escape-послідовностей із зворотною похилою рискою; для буквальних потрійних лапок пишіть
`""""`), водночас дозволяючи інтерполяцію `${expr}` у тегованих інтерпольованих літералах:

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

### Вбудовані теговані літерали, що постачаються з компілятором {#built-in-tagged-literals-shipped-with-the-compiler}

Компілятор попередньо реєструє такі вбудовані парсери тегованих літералів у
`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`):

| Тег(и) | Розібране подання | Опис |
|--------|-------------------|------|
| `d#`, `date#`, `datetime#` | `DateTime` (позначка часу Unix) | Дата / дата й час ISO 8601 (наприклад, `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (наносекунди) | Літерал тривалості (наприклад, `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Регулярний вираз, перевірений під час компіляції |
| `interval#` | `Interval` | Числовий інтервал із включними/виключними межами (наприклад, `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Матриця чисел із рухомою комою за рядками (наприклад, `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | URI / URL, перевірений згідно з RFC 3986 |
| `email#` | `Email` | Перевірена адреса електронної пошти |
| `uuid#`, `guid#` | `Uuid` | Перевірений, нормалізований UUID |
| `json#` | `Json` | Значення JSON, перевірене під час компіляції |
| `xml#` | `Xml` | Документ XML, перевірений під час компіляції |
| `yaml#`, `yml#` | `Yaml` | Документ YAML, перевірений під час компіляції |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL, перевірений під час компіляції, із тегом діалекту, слотами параметрів `${expr}` та 64-бітним відбитком інструкції |
| `sh#` | `ShellCmd` | Шаблон команди оболонки, що знижується до `core.shell.exec.sh()` з автоматичним екрануванням `${expr}` через `core.shell.escape.Escaper.posix` (`$unsafe{...}` обходить екранування всередині `unsafe`) |

Крім того, граматика розпізнає `contract#"..."` для анотацій контрактів
формальної верифікації.

### Реєстрація користувацького обробника `@tagged_literal` {#registering-a-custom-taggedliteral-handler}

Користувацькі обробники тегованих літералів реєструються на Проході 1 (`MetaRegistryPhase`)
через прикріплення `@tagged_literal("tag")` до `meta fn`. Фаза реєстрації
перевіряє, що обробник:

1. Оголошений як `meta fn`.
2. Приймає **рівно один параметр** (текст літерала).
3. Оголошує явний тип повернення.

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

:::note{title="Поточна диспетчеризація для користувацьких обробників `@tagged_literal`"}

Перелічені вище вбудовані теги запускають повноцінні парсери часу компіляції в
`LiteralRegistry`. Визначені користувачем обробники `@tagged_literal("tag")`
валідуються та реєструються в `LiteralRegistry` під час Проходу 1, тоді як
виклик довільних користувацьких функцій-обробників на Verum під час компіляції наразі
породжує `ParsedLiteral::Custom` замість вбудованого виконання тіла функції користувача.

:::

## Обробники інтерполяції {#interpolation-handlers}

Вбудована інтерполяція рядків використовує `f"Hello {name}"` (або `fmt"..."`), форматуючи
кожне `{expr}` через `Display` із необов’язковими специфікаторами формату (`{val:.2}`).

Для предметно-орієнтованої безпечної інтерполяції (наприклад, параметризованих запитів або
автоматично екранованої розмітки) Прохід 1 (`MetaRegistryPhase`) підтримує
`@interpolation_handler("name")` для `meta fn` із двома параметрами:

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

Для шаблонів SQL і команд оболонки у звичайному коді сьогодні варто надавати перевагу вбудованим тегованим
інтерпольованим формам `sql#"SELECT * FROM users WHERE id = ${id}"` та
`sh#"ls -la ${dir}"`, які виконують розбір часу компіляції, параметризацію та
POSIX-екранування безпосередньо в компіляторі.

## Анотації безпеки лінтера (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

Металінтер (`crates/verum_compiler/src/meta/linter/`) аналізує обробники `meta fn` —
включно з обробниками інтерполяції — на наявність загроз ін’єкцій та безпеки
(SQL-ін’єкції, ін’єкції команд, обхід шляхів, неекранована конкатенація рядків
або форматування зовнішніх вхідних даних):

- `@safe` засвідчує, що обробник проходить усі перевірки безпеки металінтера; якщо
  виявлено небезпечний шаблон, лінтер видає жорстку помилку.
- `@unsafe` позначає обробник, який навмисно формує неекранований ввід; у
  місцях виклику видаються попередження.
- Неанотований обробник із виявленими небезпечними шаблонами отримує попередження й
  автоматично позначається як `@unsafe`.

## Складені та контекстно-адаптивні літерали {#composite-and-context-adaptive-literals}

Граматика (`grammar/verum.ebnf` §1.5.4) також визначає синтаксичні продукції
для складених літералів (`ident#"..."`, `ident#(...)`, `ident#[...]`,
`ident#{...}`) та голих контекстно-адаптивних літералів (шістнадцяткові літерали
кольорів `#RRGGBB` / `#RRGGBBAA`, `@ident`, `$ident`). Користувацькі атрибути реєстрації, такі як
`@suffixed_literal` або `@context_adaptive_literal`, не входять до
реєстру атрибутів компілятора; для предметних одиниць використовуйте наведені вище вбудовані
теговані літерали або звичайні типізовані конструктори (`Duration.from_millis(500)`, `Money.from_cents(...)`).

## Див. також {#see-also}

- **[Теговані літерали (сторінка мови)](/uk/docs/language/tagged-literals)** —
  посібник користувача щодо синтаксису літералів у Verum.
- **[Види макросів](./macro-kinds)** — місце обробників літералів серед чотирьох
  форм макросів.
- **[API потоку токенів](./token-api)** — `TokenStream`, `Literal`, `MetaSpan`
  та `CompileDiag`.
- **[Модель компіляції](./compilation-model)** — реєстрація на Проході 1 та
  правила пісочниці.
- **[Діагностика](./error-codes)** — коди метапомилок і рекомендації лінтера.
