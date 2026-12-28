---
sidebar_position: 25
title: Тегированные литералы
description: "Литералы с доменной типизацией — sql#, json#, rx#, url#, d#, sh# и другие."
locale: "ru"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/ru/docs/language/tagged-literals"
---

# Тегированные литералы {#tagged-literals}

Тегированные литералы Verum прикрепляют доменный тег к содержимому строки, чтобы компилятор назначал доменный тип (`SqlQuery`, `Regex`, `Uri`, `Json`, `ShellCommand`, …) вместо обычного `Text`. Грамматика допускает любой идентификатор в качестве тега, а около сорока встроенных тегов распознаются компилятором «из коробки».

Форма записи всегда одинакова:

```verum
tag#"content"          // однострочный — escape-последовательности обрабатываются
tag#"""content"""      // сырой, многострочный — без escape-последовательностей
```

:::warning{title="Текущая область валидации и понижения по конвейерам"}
Обработка тегированных литералов различается между конвейером CLI по умолчанию и автономным конвейером раскрытия макросов:

- **Конвейер CLI `CompilationPipeline` по умолчанию (`verum check`, `verum run`, `verum build`)**:
  - **Структурные проверки во время разбора (`verum_fast_parser`)** выполняются только для `json#` (корректный начальный токен JSON и сбалансированные `{}` / `[]` / кавычки) и `sh#` (сбалансированные кавычки и отсутствие висящей обратной косой черты вне `${...}`). Все остальные теги (`url#`, `ip#`, `d#`, `ver#`, `rx#`, `sql#`, …) принимаются без валидации содержимого.
  - **Проверка типов (`verum_types`)** назначает каждому распознанному тегу его номинальный тип (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`, `SqlQuery`, `ShellCommand`, …), поэтому несоответствия типов отклоняются:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    Некорректно сформированное содержимое в тегах, отличных от `json#` и `sh#`, не отклоняется командой `verum check`:

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **Генерация кода (`verum_vbc`)**: **`sh#"..."`** понижается напрямую в `core.shell.command.ShellCommand.new(...)` с автоматическим POSIX-экранированием выражений `${expr}` через `core.shell.escape.Escaper.posix` и явной подстановкой `$unsafe{expr}` на Уровне 0 и Уровне 1 AOT. Остальные тегированные литералы в настоящее время понижаются во время выполнения в обычные строковые константы.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  Полноценные парсеры содержимого времени компиляции для встроенных тегов (`d#`, `dur#`, `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`, `uuid#`/`guid#`, `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + теги диалектов и `sh#`) находятся в `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) и запускаются, когда `MacroExpansionPhase` обрабатывает узлы `LiteralKind::Tagged`. Подробнее об API `LiteralRegistry` и архитектуре проходов см. в разделе **[Обработчики литералов](/ru/docs/language/meta/literal-handlers)**.

За пределами `sh#"..."` конструируйте доменные объекты времени выполнения через конструктор соответствующего типа стандартной библиотеки (например, `Regex.new`, `Url.parse` или `Uuid.parse`), когда требуются валидация и доменные методы во время выполнения.
:::

## Зачем нужны тегированные литералы? {#why-tagged-literals}

Обычный `Text` ничего не сообщает компилятору о предметной области хранимых байтов. Тегированные литералы привязывают **доменный тег**, **номинальный результирующий тип** и (через `LiteralRegistry`) **парсер времени компиляции**:

| Вы пишете                              | Номинальный тип (`verum_types`) | Парсер `LiteralRegistry`       |
|----------------------------------------|---------------------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                          | Парсер JSON (+ структурная проверка при разборе) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                      | Парсер диалектов SQL           |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                         | Валидатор регулярных выражений |
| `url#"https://example.com/path"`       | `Uri`                           | Парсер URI (RFC 3986)          |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                      | Парсер ISO-8601                |
| `ip#"2001:db8::1"`                     | `IpAddr`                        | *(только тип; без встроенного парсера)* |
| `ver#"1.2.3-rc.4"`                     | `Version`                       | *(только тип; без встроенного парсера)* |

Назначение отдельных номинальных типов отделяет доменные литералы от нетипизированного `Text` на этапе проверки типов, а `LiteralRegistry` предоставляет парсеры времени компиляции, используемые в `MacroExpansionPhase`.

## Полный реестр тегов {#the-full-tag-registry}

Парсер понижает каждый литерал вида `tag#"..."` / `tag#"""..."""` в исходном коде (за исключением `contract#`, который использует `LiteralKind::Contract`) в `LiteralKind::Composite`, а `verum_types` назначает номинальные типы, перечисленные ниже (`crates/verum_types/src/infer/env.rs`). Нераспознанные теги откатываются к `Text`, если не обрабатываются пользовательским объявлением `@tagged_literal`.

### Обмен данными {#data-interchange}

```verum
json#"..."     → Json            // базовая структурная проверка на этапе разбора
json5#"..."    → Text            // не сопоставляется при типизации Composite; откатывается к Text
yaml#"..."     → Yaml            // псевдоним: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` проверяет базовую структуру JSON на этапе разбора (корректный начальный токен JSON и сбалансированные фигурные скобки, квадратные скобки и кавычки) и полностью разбирает JSON в `LiteralRegistry`:

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#` распознаётся грамматикой тегов лексера, но таблица типизации `Composite` в парсере не назначает ему отдельный номинальный тип, поэтому он откатывается к `Text`. Используйте `json#`, когда нужна номинальная типизация и структурные проверки при разборе.

### Языки запросов {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // псевдоним: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` в настоящее время назначает литералам `sql#` непараметризованный номинальный тип `SqlQuery`. В `LiteralRegistry` парсер SQL (`sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#`) валидирует синтаксис диалекта, подсчитывает слоты параметров `${expr}` и вычисляет 64-битный отпечаток оператора.

### Сопоставление с образцом {#pattern-matching}

```verum
rx#"..."       → Regex           // псевдонимы: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // псевдоним: jsonpath#
```

`LiteralRegistry` включает валидатор регулярных выражений времени компиляции для `rx#` и `regex#` (выполняется в `MacroExpansionPhase`). В конвейере CLI по умолчанию `rx#"..."` назначает тип `Regex` без валидации и компиляции шаблона в значение `Regex` времени выполнения — см. [Книга рецептов → Regex](/ru/docs/cookbook/regex) и [`text/regex`](/ru/docs/stdlib/text) о конструировании исполняемых шаблонов с помощью `Regex.new(...)`.

:::danger{title="Номинальные типы тегов и конкретные объявления в core/"}

Несколько типов тегов, назначаемых `verum_types`, являются символьными номинальными именами без соответствующего конкретного объявления `type` в `core/`:

- **Объявлены в `core/`**: `Regex`, `GlobPattern`, `JsonPath`, `JsonValue`, `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`, `Duration`, `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer` и `ShellCommand` (отметим, что `core.net.http.Version` — это перечисление версий протокола HTTP, а не тип семантического версионирования).
- **Только номинальные (без конкретного объявления типа в `core/`)**: `CsvData`, `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`, `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`, `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`, `Base64`, `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`, `GeoCoord`, `ChemicalFormula` и `MusicNotation`.

Кроме того, проверщик типов содержит две отдельные таблицы тегов: литералы исходного кода, разобранные как `LiteralKind::Composite` (`crates/verum_types/src/infer/env.rs`), используют `Uri`, `Json`, `Yaml`, `Xml`, `HtmlTemplate`, `CssStyles`, `Hostname`, `ChemicalFormula`, `MusicNotation` и `GeoCoord`, тогда как `infer_tagged_literal_type` для `LiteralKind::Tagged` (`crates/verum_types/src/infer/modules.rs`) отображает эти теги в `Url`, `JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`, `CssStylesheet`, `Host`, `Chemical`, `Musical` и `GeoPoint` (а также отображает `json5#` в `JsonValue` и `ratio#` в `Ratio`). Поскольку `url#"..."` из исходного кода идёт по пути `Composite`, он типизируется как `Uri`, а не как `core.net.url.Url`.

В отличие от остальных тегов, которые в настоящее время понижаются во время выполнения в обычные строковые константы, **`sh#"..."` напрямую понижается в `core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) с автоматическим POSIX-экранированием выражений `${expr}` через `Escaper.posix` и явной неэкранированной подстановкой `$unsafe{expr}` на обоих уровнях (Уровень 0 и Уровень 1 AOT; см. [Режим сценариев → литералы `sh#`](/ru/docs/getting-started/script-mode#top-level-statements)). Для других предметных областей в исполняемом коде конструируйте значения через собственный конструктор соответствующего типа стандартной библиотеки (`Regex.new`, `Url.parse`, `Uuid.parse` и т. д.).
:::

### Идентификаторы {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` в infer_tagged_literal_type)
uri#"..."      → Uri             // общий URI (`Url` в infer_tagged_literal_type)
email#"..."    → Email           // псевдоним: mail#
path#"..."     → PathBuf         // путь в файловой системе
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // псевдоним: guid#
urn#"..."      → Urn
```

### Дата и время {#temporal}

```verum
d#"2026-04-17"                → DateTime   // псевдонимы: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // псевдоним: duration#
tz#"Europe/Warsaw"            → Timezone   // псевдоним: timezone#
```

Все литералы `d#`, `date#`, `datetime#` и `dt#` назначают номинальный тип `DateTime`; используйте `time#` для `Time`, `dur#`/`duration#` для `Duration` и `tz#`/`timezone#` для `Timezone`.

### Сеть {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 или v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` в infer_tagged_literal_type
```

### Версионирование и кодирование {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // псевдонимы: semver#, version#
b64#"SGVsbG8="                → Base64     // псевдоним: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // псевдоним: percent#
```

### Структурированные данные {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // псевдоним: matrix#
vec#"1, 2, 3"                 → Vector     // псевдоним: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` в infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Код и сценарии {#code-script}

```verum
sh#"..."                      → ShellCommand  // псевдонимы: shell#, bash#; POSIX-экранированное `${expr}` + `$unsafe{expr}`
css#"..."                     → CssStyles     // псевдоним: style# (`CssStylesheet` в infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // литерал формальной спецификации (`LiteralKind::Contract`)
```

### Научные литералы {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // псевдонимы: chemical#, formula#
music#"C major"               → MusicNotation    // псевдонимы: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` в infer_tagged_literal_type
```

## Интерполяция: `${expr}` внутри тегированных литералов {#interpolation-expr-inside-tagged-literals}

Тегированные литералы поддерживают интерполяцию выражений через `${expr}` — одиночный символ `$` трактуется буквально.

В `sh#"..."` генератор кода VBC напрямую понижает вставки `${expr}` как на Уровне 0, так и на Уровне 1 AOT, экранируя каждое интерполированное значение через `core.shell.escape.Escaper.posix` (тогда как `$unsafe{expr}` явно подставляет неэкранированный текст):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

В `sql#` и `json#` запись `${expr}` обозначает позиции подстановки параметров или значений для доменного парсера:

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

Учитывайте, что извлечение слотов параметров для `sql#` выполняется в `LiteralRegistry` (`MacroExpansionPhase`), тогда как в конвейере CLI по умолчанию полную подстановку `${expr}` во время выполнения в настоящее время производит только `sh#`.

## Одинарные и тройные кавычки {#single-vs-triple-quotes}

| Форма                | Escape-последовательности? | Многострочный? | Правило закрывающих кавычек |
|----------------------|----------------------------|----------------|-----------------------------|
| `tag#"..."`          | да                         | нет            | `"` закрывает литерал; внутренние кавычки экранируются через `\"` |
| `tag#"""..."""`      | нет                        | да             | вложенные `"` и `""` буквальны; `N >= 3` подряд идущих `"` закрывают литерал с `N - 3` буквальными кавычками на конце |

Содержимое в тройных кавычках является **сырым** — без `\n` и `\t`. Одиночные `"` и двойные `""` внутри тела не требуют экранирования; последовательность из трёх или более `"` закрывает литерал, оставляя `N - 3` кавычек в конце содержимого:

```verum
let quoted = rx#""""bar"""";    // шаблон — "bar" (4 закрывающие кавычки -> 1 буквальная " + """)
```

Интерполяция (`${expr}`) работает как в одинарных, так и в тройных кавычках.

## Пользовательские теги {#custom-tags}

Пользовательские обработчики тегированных литералов объявляются путём добавления `@tagged_literal("tag")` к функции `meta fn` с одним параметром и явным типом возврата:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // разбор KDL на этапе компиляции и порождение токенов, конструирующих KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Правила, проверяемые на Проходе 1 (`MetaRegistryPhase`):

1. Обработчик **обязан** иметь атрибут `@tagged_literal("tag")` на `meta fn`.
2. Он **обязан** принимать ровно один параметр (содержимое литерала) и объявлять явный тип возврата.
3. Ошибки валидации сообщаются через `CompileDiag.emit_error(...)` (или `@error(...)` в позиции выражения).

Полный статус регистрации и диспетчеризации (`ParsedLiteral::Custom` против встроенных парсеров `LiteralRegistry`) см. в разделе **[Обработчики литералов](/ru/docs/language/meta/literal-handlers)**.

## Тегированные литералы в системе типов {#tagged-literals-in-the-type-system}

Номинальный тип тегированного литерала комбинируется с уточнениями и объявлениями `const`:

```verum
// Уточнённое значение:
let even: Int { self % 2 == 0 } = 42;

// Тегированный литерал со своим номинальным типом:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Взаимодействие с `@verify` {#interaction-with-verify}

При верификации кода, сопоставляющего строки с регулярными выражениями, конструируйте скомпилированный `Regex` с помощью `Regex.new(...)` и вызывайте `.is_match(text)` (`Text.matches` — это итератор подстрок, а не предикат регулярного выражения):

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

## Грамматика {#grammar}

Из [справочника грамматики](/ru/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## См. также {#see-also}

- **[Синтаксис](/ru/docs/language/syntax#tagged-literals)** — лексическая поверхность.
- **[Обработчики литералов](/ru/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal` и `@interpolation_handler`.
- **[Метапрограммирование](/ru/docs/language/meta/overview)** — программирование времени компиляции и многопроходная регистрация.
- **[`text/regex`](/ru/docs/stdlib/text)** — API типа `Regex`.
- **[Безопасность](/ru/docs/guides/security)** — безопасная интерполяция и защита от инъекций.
