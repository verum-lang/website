---
sidebar_position: 8
title: Обробники літералів
description: Теговані літерали (sql#"...", rx#"...", json#"...", sh#"..."), парсери LiteralRegistry, тегована інтерполяція (${expr}), @tagged_literal та @interpolation_handler.
locale: "uk"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/uk/docs/language/meta/literal-handlers"
---

# Обробники літералів {#literal-handlers}

Архітектура обробників літералів Verum відокремлює предметно-орієнтовані
літерали — SQL-запити, регулярні вирази, дати, URI, документи JSON та команди
оболонки — від нетипізованих рядків `Text` за допомогою номінальних доменних
типів і парсерів часу компіляції в `LiteralRegistry`.

Граматика (`grammar/verum.ebnf`) підтримує:

- **Теговані літерали** — `tag#"content"` (звичайний рядок з escape-послідовностями) та
  `tag#"""content"""` (сирий багаторядковий рядок).
- **Теговані інтерпольовані літерали** — `tag#"prefix ${expr} suffix"` та
  `tag#"""... ${expr} ..."""`, що поєднують предметні теги з інтерполяцією `${expr}`.
- **Форматні рядки та безпечні обробники інтерполяції** — вбудовані `f"..."` /
  `fmt"..."` та користувацькі обробники, оголошені через `@interpolation_handler("name")`.

:::warning{title="Межа конвеєра: MacroExpansionPhase проти типового CLI"}

Повноцінний розбір часу компіляції через `LiteralRegistry::parse_literal`
виконується у `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`)
під час обробки вузлів `LiteralKind::Tagged`.

Типовий CLI `CompilationPipeline` (`verum check`, `verum run`, `verum build`)
наразі **не** викликає `LiteralRegistry::parse_literal`: він виконує базові
структурні перевірки під час розбору для `json#` та `sh#` (`verum_fast_parser`),
призначає номінальні типи тегів у `verum_types` і знижує `sh#` безпосередньо до
`core.shell.command.ShellCommand.new(...)` з POSIX-екрануванням (`Escaper.posix`),
не валідуючи вміст інших тегів. Повну таблицю типів типового CLI та поведінку
зниження див. у розділі **[Теговані літерали](/uk/docs/language/tagged-literals)**.

:::

## Швидкий старт {#quick-start}

Використовуйте вбудовані форматні літерали (`f"..."`) та типізовані цілі
літерали (`0xFF_u8`), які перевіряє безпосередньо компілятор:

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

## Навіщо потрібні обробники літералів {#why-literal-handlers}

```verum
// Звичайний Text — без доменного типу:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Теговані літерали — номінальні доменні типи з парсерами LiteralRegistry:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Коли `MacroExpansionPhase` викликає `LiteralRegistry::parse_literal`, синтаксичні
помилки всередині підтримуваного тегованого літерала повідомляються під час
компіляції з позицією (span) цього літерала в початковому коді.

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
escape-послідовностей із зворотною похилою рискою; вбудовані `"` і `""` є
буквальними, а послідовність із `N >= 3` підряд лапок закриває літерал із `N - 3`
кінцевими буквальними лапками), водночас дозволяючи інтерполяцію `${expr}` у
тегованих інтерпольованих літералах:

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

### Вбудовані теговані літерали в `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) попередньо
реєструє такі вбудовані парсери тегованих літералів для `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`):

| Тег(и) | Варіант `ParsedLiteral` | Опис |
|--------|-------------------------|------|
| `d#`, `date#`, `datetime#` | `DateTime` (позначка часу Unix) | Дата / дата й час ISO 8601 (наприклад, `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (наносекунди) | Літерал тривалості (наприклад, `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Валідатор регулярних виразів |
| `interval#` | `Interval` | Числовий інтервал із включними/виключними межами (наприклад, `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Матриця чисел із рухомою комою за рядками (наприклад, `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Парсер URI / URL за RFC 3986 |
| `email#` | `Email` | Парсер електронних адрес |
| `uuid#`, `guid#` | `Uuid` | Нормалізований парсер UUID |
| `json#` | `Json` | Парсер JSON (також структурно перевіряється під час розбору в типовому CLI) |
| `xml#` | `Xml` | Парсер документів XML |
| `yaml#`, `yml#` | `Yaml` | Парсер документів YAML |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Парсер SQL із тегом діалекту, слотами параметрів `${expr}` та 64-бітним відбитком інструкції |

Два додаткові теги обробляються поза `LiteralRegistry::register_builtin_handlers()`:

- **`sh#`**: не реєструється попередньо в таблиці обробників `LiteralRegistry` (попри наявність варіанта `ParsedLiteral::ShellCmd`); у кодогенерації VBC (`verum_vbc`) знижується безпосередньо до `core.shell.command.ShellCommand.new(...)` з автоматичним екрануванням `${expr}` через `core.shell.escape.Escaper.posix` (`$unsafe{...}` обходить екранування).
- **`contract#"..."`**: розпізнається в граматиці для анотацій контрактів формальної верифікації.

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

:::note{title="Поточна диспетчеризація для вбудованих і користувацьких обробників @tagged_literal"}

У `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`) перелічені
вище вбудовані теги запускають свої парсери часу компіляції в `LiteralRegistry`
для вузлів `LiteralKind::Tagged`, тоді як визначені користувачем обробники
`@tagged_literal("tag")` валідуються та реєструються під час Проходу 1 і наразі
породжують `ParsedLiteral::Custom` замість вбудованого виконання тіла функції
користувача на Verum.

У типовому CLI `CompilationPipeline` (`verum check`, `verum run`, `verum build`)
`LiteralRegistry::parse_literal` не викликається: теговані літерали отримують
номінальні типи у `verum_types`, для `json#` і `sh#` виконуються базові
структурні перевірки під час розбору, а `sh#` знижується безпосередньо до
`ShellCommand.new(...)`. Див. **[Теговані літерали](/uk/docs/language/tagged-literals)**.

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

У виконуваному коді в типовому конвеєрі CLI `sh#"ls -la ${dir}"` знижується
безпосередньо до `ShellCommand.new(...)` з автоматичним POSIX-екрануванням
`${expr}` як на Рівні 0, так і на Рівні 1 AOT; розбір слотів параметрів для
`sql#"SELECT * FROM users WHERE id = ${id}"` виконується в `LiteralRegistry` у
межах `MacroExpansionPhase` (поза `MacroExpansionPhase` для виконання запитів під
час виконання використовуйте параметризовані API запитів у `core.database`).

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
