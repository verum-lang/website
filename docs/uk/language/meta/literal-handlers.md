---
sidebar_position: 8
title: Обробники літералів
description: 'Теговані літерали (sql#"..."), суфіксні літерали (42_px), обробники інтерполяції та реєстрація власних обробників.'
locale: "uk"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "341511ea5ef1738e"
slug: "/uk/docs/language/meta/literal-handlers"
---

# Обробники літералів {#literal-handlers}

Обробник літералів — це метафункція, яка отримує сирий текст літерала
й повертає `TokenStream`. Система літералів Verum повністю побудована
на цьому примітиві. Не існує жорстко зашитого списку «особливих»
форм літералів — `sql#"..."`, `json#"..."`, `rx#"..."`, `42_px`,
`3.14_ft` та все інше є розширюваними для користувача й реалізуються
звичайними метафункціями, до яких компілятор виконує диспетчеризацію.

Ця сторінка є повним довідником для трьох категорій обробників
літералів: **тегованих літералів**, **суфіксних літералів** та
**обробників інтерполяції**. Четверта форма — контекстно-адаптивні
літерали — є композицією перших трьох і розглядається наприкінці.

## Навіщо потрібні обробники літералів {#why-literal-handlers}

Мотивація: предметно-орієнтовані дані у вихідному коді програми
виглядають неприродно у вигляді непрозорих рядків.

```verum
// Без обробників — усе має тип Text, кожна помилка виникає під час виконання:
let q: Text = "SELECT * FROM users WHERE id = ?";
let re: Text = r"^[a-z]+@[a-z]+\.[a-z]+$";
let width: Int = 120;   // це пікселі, відсотки чи стовпці?

// З обробниками — типізовано й провалідовано під час компіляції:
let q = sql#"SELECT * FROM users WHERE id = :id";   // SqlQuery<[id: Int]>
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";             // CompiledRegex
let width = 120_px;                                 // Pixels
```

Текст літерала розбирається під час компіляції, точно типізується,
а будь-яка синтаксична помилка проявляється як помилка компіляції,
що вказує всередину літерала. Під час виконання зберігається вже
розібране представлення, а не рядок.

## Теговані літерали {#tagged-literals}

Форма: `tag#"content"` (однорядкова) або `tag#"""content"""` (багаторядкова).
Тег — це ідентифікатор, що називає зареєстрований обробник; вміст —
це текст між роздільниками.

### Реєстрація обробника {#registering-a-handler}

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

### Використання {#usage}

```verum
let q = sql#"SELECT id, name FROM users WHERE id = :id AND active = :active";
// q має тип SqlQuery<[id: Int, active: Bool]>
// Помилки часу компіляції:
//   - Некоректний SQL
//   - Стовпця/таблиці немає у схемі (якщо доступний контекст Schema)
//   - Параметр прив'язки без відповідного зв'язування Verum
```

### Багаторядкова форма {#multi-line-form}

```verum
let html = html#"""
    <div class="card">
      <h2>{title}</h2>
      <p>{body}</p>
    </div>
"""
```

Обробник отримує сирий вміст із видаленими початковими відступами
до мінімального спільного відступу, що відповідає очікуванням
більшості засобів форматування.

### Стандартні теговані літерали, що постачаються з компілятором {#standard-tagged-literals-shipped-with-the-compiler}

| Тег       | Як розбирається                   | Джерело обробника     |
|-----------|-----------------------------------|-----------------------|
| `sql#`    | `SqlQuery<Params>`                | `core.tagged.sql`     |
| `rx#`     | `CompiledRegex`                   | `core.tagged.regex`   |
| `json#`   | `JsonValue` (провалідований)      | `core.tagged.json`    |
| `uri#`    | `Uri` (перевірений за RFC 3986)   | `core.tagged.uri`     |
| `time#`   | `Instant` / `Duration` (RFC 3339) | `core.tagged.time`    |
| `html#`   | `HtmlFragment`                    | `core.tagged.html`    |
| `css#`    | `CssRule`                         | `core.tagged.css`     |
| `shell#`  | `ShellCommand` (з екрануванням)   | `core.tagged.shell`   |
| `path#`   | `Path` (провалідований, без `..`) | `core.tagged.path`    |
| `email#`  | `EmailAddress` (RFC 5322-lite)    | `core.tagged.email`   |
| `uuid#`   | `Uuid`                            | `core.tagged.uuid`    |
| `ipv4#`   | `Ipv4Addr`                        | `core.tagged.net`     |
| `ipv6#`   | `Ipv6Addr`                        | `core.tagged.net`     |
| `cidr#`   | `CidrBlock`                       | `core.tagged.net`     |
| `hex#`    | `Bytes` (декодований із hex)      | `core.tagged.bytes`   |
| `base64#` | `Bytes` (декодований із b64)      | `core.tagged.bytes`   |

Повний вихідний код обробника для кожного з них постачається в `core.tagged.*`.
Проєкт може замінити тегований обробник, визначивши обробник із тим
самим тегом у вищому за пріоритетом просторі видимості; див.
**Вирішення пріоритетів** нижче.

### Вимоги до контекстів {#context-requirements}

Тегованим обробникам можуть бути потрібні додаткові контексти:

- Чиста валідація тексту (`rx#`, `email#`, `uuid#`) потребує лише
  `AstAccess` + `CompileDiag`.
- Обробники, обізнані зі схемою (`sql#` відносно типізованої схеми,
  `json#` відносно JSON-схеми), потребують `Schema`.
- Обробники, які читають зовнішні ресурси (наприклад, обробник `import#"..."`,
  що завантажує схему з диска), потребують `BuildAssets`.

Клауза `using [...]` обробника оголошує ці залежності так само, як
і в будь-якій іншій метафункції.

## Суфіксні літерали {#suffixed-literals}

Форма: `value_suffix` — числовий літерал, безпосередньо за яким іде
підкреслення та ідентифікатор. Суфікс називає зареєстрований обробник.

### Реєстрація обробника {#registering-a-handler-1}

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

### Використання {#usage-1}

```verum
let width: Pixels = 120_px;       // → Pixels(120)
let height: Pixels = 1080_px;     // → Pixels(1080)
let scale: Pixels = 1.5_px;       // помилка компіляції — не ціле число
```

### Стандартні суфіксні літерали {#standard-suffixed-literals}

Літерали одиниць вимірювання постачаються в `core.units`:

| Сімейство суфіксів   | Приклади                                         | Тип                       |
|----------------------|--------------------------------------------------|---------------------------|
| Довжина              | `120_px`, `2_cm`, `100_mm`, `10_m`, `2.4_km`     | `Length<UnitKind>`        |
| Час                  | `500_ms`, `30_s`, `5_min`, `2_h`, `7_days`       | `Duration<UnitKind>`      |
| Розмір даних         | `1024_B`, `128_KiB`, `2_MiB`, `4_GiB`            | `DataSize<UnitKind>`      |
| Частота              | `100_Hz`, `2_kHz`, `5_MHz`, `3_GHz`              | `Frequency<UnitKind>`     |
| Кут                  | `90_deg`, `3.14_rad`, `100_gon`                  | `Angle<UnitKind>`         |
| Відсоток / відношення| `50_pct`, `0.5_ratio`                            | `Percent` / `Ratio`       |
| Валюта               | `100_usd`, `99.99_eur`, `150_gbp`                | `Money<Currency>`         |

Арифметика одиниць перевіряється системою типів: `2_km + 500_m` є
коректним виразом, а `2_km + 500_ms` — помилкою типізації. Повний
протокол одиниць вимірювання міститься в розділі `core.units` стандартної бібліотеки.

### Суфіксні обробники з урахуванням типів-уточнень {#refinement-aware-suffix-handlers}

Суфіксний обробник може породити тип-уточнення:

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

// Використання:
let p = 8080_port;        // Port { 1 <= self && self <= 65535 }
let bad = 70000_port;     // помилка компіляції: поза діапазоном
```

## Обробники інтерполяції {#interpolation-handlers}

Форматований літерал — записаний із префіксом `f"..."` або префіксом
обробника інтерполяції — може бути розібраний обробником, а не
стандартним форматувальником. Саме так `log.info(level"message {x}")`
або `assert(invariant"x > 0 && x < n")` набувають предметно-орієнтованої
семантики.

### Реєстрація обробника {#registering-a-handler-2}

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

### Використання {#usage-2}

```verum
let id = 42;
let user = sql"SELECT * FROM users WHERE id = {id} AND active = true";
// Компілюється в підготовлений запит, де id прив'язано як перший
// параметр. SQL-ін'єкція неможлива за самою конструкцією.
```

### `InterpPart` {#interppart}

Обробник отримує список частин:

```verum
type InterpPart is
    | Literal(Text)           // послідовність звичайного тексту між фігурними дужками
    | Interpolated(ExprAst);  // вміст однієї групи {expr}
```

Стандартний обробник `f"..."` об'єднує частини через протокол
`Display`; власний обробник може робити з цими фрагментами будь-що.

### Поширені обробники інтерполяції {#common-interpolation-handlers}

| Префікс     | Призначення                                              | Джерело обробника        |
|-------------|----------------------------------------------------------|--------------------------|
| `f"..."`    | Стандартний форматувальник — `Display` для кожної частини| `core.fmt`               |
| `sql"..."`  | Підготовлений SQL; інтерпольовані значення стають параметрами | `core.tagged.sql`   |
| `html"..."` | HTML; інтерпольовані значення HTML-екрановані            | `core.tagged.html`       |
| `shell"..."`| Команда оболонки; інтерпольовані значення екрановані для shell | `core.tagged.shell`|
| `log"..."`  | Структурований запис журналу з видобутими полями         | `core.tagged.log`        |
| `path"..."` | Шлях; інтерпольовані значення екрановані для шляхів      | `core.tagged.path`       |

Критичні до безпеки обробники (`sql`, `html`, `shell`, `path`)
виконують екранування автоматично під час компіляції. Саме тому
існують обробники інтерполяції — вони закривають цілий клас
вразливостей ін'єкцій на рівні конструкції мови.

## Контекстно-адаптивні літерали {#context-adaptive-literals}

Композиція тегованих та інтерпольованих літералів з обізнаністю про
схему або контекст. Приклад: `color#"red"` розв'язується по-різному
в контексті `@ColorTheme(Dark)` та в контексті `@ColorTheme(Light)`,
обираючи відповідний темі відтінок.

```verum
@context_adaptive_literal("color")
pub meta fn color(content: Text, span: Span)
    -> TokenStream
    using [ProjectInfo, AstAccess, CompileDiag]
{
    // Прапорці можливостей є БУЛЕВИМИ в ProjectInfo — `is_feature_enabled`,
    // `enabled_features`, `default_features`. Пошуку ключ-значення немає,
    // тож тема — це прапорець, і його відсутність є усталеним значенням,
    // а не помилкою, про яку слід повідомляти.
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

## Вирішення пріоритетів {#priority-resolution}

Кілька пакунків (`cog`) у графі залежностей можуть визначати обробники
для одного й того самого тегу чи суфікса. Компілятор розв'язує
конфлікти з детермінованим пріоритетом:

1. **Обробники поточного `cog`** мають перевагу над імпортованими обробниками.
2. Серед імпортів **явні імпорти** (`mount core.tagged.sql;`)
   мають перевагу над транзитивними реекспортами.
3. Рівні за пріоритетом випадки розв'язуються за алфавітним порядком
   назви `cog`, при цьому конфлікт фіксується як попередження лінтера,
   яке називає обох претендентів.

Проєкт може зробити обробник усталеним для всього `cog`,
реекспортувавши його під `core.tagged.*` або перелічивши його у
`[meta.tagged_literals]` у файлі `verum.toml`.

## Атрибути безпеки {#safety-attributes}

Обробники інтерполяції, які приймають контрольовані користувачем
вхідні дані, мають документувати свій клас безпеки. Загальноприйняті
атрибути:

| Атрибут   | Значення                                                            |
|-----------|---------------------------------------------------------------------|
| `@safe`   | Усталено. Обробник екранує або відхиляє небезпечні вхідні дані.     |
| `@unsafe` | Обробник може вставляти вхідні дані дослівно. Попередження при використанні. |

Обробник без атрибута безпеки зазвичай трактується як `@safe`, якщо
він сам виконує суто рядкове екранування, та як `@unsafe`, якщо він
дослівно вставляє будь-яке інтерпольоване значення. Критичні до безпеки
проєкти можуть підвищити попередження про відсутність гарантій безпеки
до рівня помилки в `verum.toml` у секції `[lint]`.

## Налагодження літералів {#debugging-literals}

:::note{title="Не реалізовано"}

`--show-expansions` наразі не є прапорцем, який приймає `verum build`
або `verum check` — обидві команди відповідають `error: unexpected argument
'--show-expansions' found`. Розділ нижче описує запланований інструмент.

:::

Передавання `--show-expansions` до `verum build` (або `verum check`)
виводить вигляд кожного тегованого й інтерпольованого літерала у збірці
після розгортання, тож ви можете точно побачити, що саме згенерував
обробник.

## Див. також {#see-also}

- **[Теговані літерали (сторінка мови)](/uk/docs/language/tagged-literals)**
  — користувацька документація стандартного набору.
- **[Види макросів](./macro-kinds)** — як обробники літералів
  вписуються серед чотирьох форм макросів.
- **[API потоку токенів](./token-api)** — `InterpPart`, `Literal`,
  `Span`.
- **[Модель компіляції](./compilation-model)** — коли виконується
  розгортання літералів.
- **[Діагностика](./error-codes)** — як структуровані діагностичні
  повідомлення обробників літералів.
