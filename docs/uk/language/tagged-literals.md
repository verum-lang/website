---
sidebar_position: 25
title: Теговані літерали
description: Доменно типізовані літерали — sql#, json#, rx#, url#, d#, sh# та інші.
locale: "uk"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/uk/docs/language/tagged-literals"
---

# Теговані літерали {#tagged-literals}

Теговані літерали Verum приєднують доменний тег до рядкового вмісту, завдяки
чому компілятор призначає доменний тип (`SqlQuery`, `Regex`, `Uri`, `Json`,
`ShellCommand`, …) замість звичайного `Text`. Граматика дозволяє використовувати
будь-який ідентифікатор як тег, і близько сорока вбудованих тегів
розпізнаються компілятором «із коробки».

Запис завжди однаковий:

```verum
tag#"content"          // однорядковий — екранування обробляється
tag#"""content"""      // сирий, багаторядковий — без екранування
```

:::warning{title="Поточна область валідації та пониження в конвеєрах"}
Обробка тегованих літералів різниться між типовим конвеєром CLI та
окремим конвеєром розгортання макросів:

- **Типовий `CompilationPipeline` у CLI (`verum check`, `verum run`, `verum build`)**:
  - **Структурні перевірки під час розбору (`verum_fast_parser`)** виконуються
    лише для `json#` (коректний початковий JSON-токен і збалансовані `{}` /
    `[]` / лапки) та `sh#` (збалансовані лапки й відсутність кінцевого
    зворотного слеша поза `${...}`). Усі інші теги (`url#`, `ip#`, `d#`,
    `ver#`, `rx#`, `sql#`, …) приймаються без валідації вмісту.
  - **Перевірка типів (`verum_types`)** призначає кожному розпізнаному тегу
    його номінальний тип (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`,
    `SqlQuery`, `ShellCommand`, …), тому невідповідності типів відхиляються:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    Некоректні тіла в тегах, відмінних від `json#` і `sh#`, не відхиляються
    командою `verum check`:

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

  - **Генерація коду (`verum_vbc`)**: **`sh#"..."`** понижується безпосередньо
    в `core.shell.command.ShellCommand.new(...)` з автоматичним
    POSIX-екрануванням у `${expr}` через `core.shell.escape.Escaper.posix` і
    явними вставками `$unsafe{expr}` як на Рівні 0, так і на Рівні 1 AOT.
    Інші теговані літерали наразі понижуються до звичайних рядкових констант
    під час виконання.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  Повні парсери вмісту часу компіляції для вбудованих тегів (`d#`, `dur#`,
  `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`, `uuid#`/`guid#`,
  `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + діалектні теги й `sh#`) містяться
  в `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) і
  запускаються, коли `MacroExpansionPhase` обробляє вузли
  `LiteralKind::Tagged`. Див.
  **[Обробники літералів](/uk/docs/language/meta/literal-handlers)** щодо API
  `LiteralRegistry` та архітектури проходів.

Окрім `sh#"..."`, конструюйте доменні об'єкти часу виконання через власний
конструктор відповідного типу стандартної бібліотеки (наприклад, `Regex.new`,
`Url.parse` або `Uuid.parse`), коли в рантаймі потрібні валідація та доменні
методи.
:::

## Навіщо теговані літерали? {#why-tagged-literals}

Звичайний `Text` нічого не говорить компілятору про предметну область байтів,
які він містить. Теговані літерали приєднують **доменний тег**, **номінальний
тип результату** і (через `LiteralRegistry`) **парсер часу компіляції**:

| Ви пишете                              | Номінальний тип (`verum_types`) | Парсер `LiteralRegistry`       |
|----------------------------------------|---------------------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                          | парсер JSON (+ структурна перевірка під час розбору) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                      | парсер діалектів SQL           |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                         | валідатор регулярних виразів   |
| `url#"https://example.com/path"`       | `Uri`                           | парсер URI (RFC 3986)          |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                      | парсер ISO-8601                |
| `ip#"2001:db8::1"`                     | `IpAddr`                        | *(лише тип; без вбудованого парсера)* |
| `ver#"1.2.3-rc.4"`                     | `Version`                       | *(лише тип; без вбудованого парсера)* |

Призначення окремих номінальних типів відокремлює доменні літерали від
нетипізованого `Text` під час перевірки типів, тоді як `LiteralRegistry`
надає парсери часу компіляції, що використовуються у `MacroExpansionPhase`.

## Повний реєстр тегів {#the-full-tag-registry}

Парсер понижує кожен вихідний літерал `tag#"..."` / `tag#"""..."""`
(крім `contract#`, який використовує `LiteralKind::Contract`) у
`LiteralKind::Composite`, і `verum_types` призначає наведені нижче номінальні
типи (`crates/verum_types/src/infer/env.rs`). Нерозпізнані теги відкочуються
до `Text`, якщо їх не обробляє користувацьке оголошення `@tagged_literal`.

### Обмін даними {#data-interchange}

```verum
json#"..."     → Json            // базова структурна перевірка під час розбору
json5#"..."    → Text            // не зіставляється у типізації Composite; відкочується до Text
yaml#"..."     → Yaml            // псевдонім: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` перевіряє базову структуру JSON під час розбору (коректний початковий
JSON-токен і збалансовані фігурні дужки, квадратні дужки та лапки) і розбирає
повний JSON у `LiteralRegistry`:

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

`json5#` розпізнається граматикою тегів лексера, але таблиця типізації
`Composite` у парсері не призначає йому окремий номінальний тип, тому він
відкочується до `Text`. Віддавайте перевагу `json#`, коли потрібні номінальна
типізація та структурні перевірки під час розбору.

### Мови запитів {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // псевдонім: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` наразі призначає непараметризований номінальний тип `SqlQuery`
літералам `sql#`. У `LiteralRegistry` парсер SQL (`sql#`, `sql.postgres#`,
`pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#`) валідує
синтаксис діалекту, підраховує позиції параметрів `${expr}` та обчислює
64-бітний відбиток оператора.

### Зіставлення за шаблоном {#pattern-matching}

```verum
rx#"..."       → Regex           // псевдоніми: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // псевдонім: jsonpath#
```

`LiteralRegistry` містить валідатор регулярних виразів часу компіляції для
`rx#` і `regex#` (виконується в `MacroExpansionPhase`). У типовому конвеєрі CLI
`rx#"..."` призначає тип `Regex` без валідації чи компіляції шаблону у значення
`Regex` часу виконання — див.
[Книга рецептів → Регулярні вирази](/uk/docs/cookbook/regex) та
[`text/regex`](/uk/docs/stdlib/text), щоб дізнатися, як конструювати виконувані
шаблони за допомогою `Regex.new(...)`.

:::danger{title="Номінальні типи тегів проти конкретних оголошень у core/"}

Кілька типів тегів, які призначає `verum_types`, є символьними номінальними
іменами без відповідного конкретного оголошення `type` у `core/`:

- **Оголошені в `core/`**: `Regex`, `GlobPattern`, `JsonPath`,
  `JsonValue`, `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`,
  `Duration`, `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer` і
  `ShellCommand` (зверніть увагу, що `core.net.http.Version` — це перелік
  версій протоколу HTTP, а не тип семантичної версії).
- **Лише номінальні (без конкретного оголошення типу в `core/`)**: `CsvData`,
  `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`,
  `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`,
  `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`,
  `Base64`, `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`,
  `GeoCoord`, `ChemicalFormula` та `MusicNotation`.

Крім того, перевіряльник типів має дві окремі таблиці тегів: вихідні літерали,
розібрані як `LiteralKind::Composite` (`crates/verum_types/src/infer/env.rs`),
використовують `Uri`, `Json`, `Yaml`, `Xml`, `HtmlTemplate`, `CssStyles`,
`Hostname`, `ChemicalFormula`, `MusicNotation` і `GeoCoord`, тоді як
`infer_tagged_literal_type` для `LiteralKind::Tagged`
(`crates/verum_types/src/infer/modules.rs`) зіставляє ці теги з `Url`,
`JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`, `CssStylesheet`,
`Host`, `Chemical`, `Musical` і `GeoPoint` (а також зіставляє `json5#` із
`JsonValue` та `ratio#` із `Ratio`). Оскільки вихідний `url#"..."` проходить
шляхом `Composite`, він отримує тип `Uri`, а не `core.net.url.Url`.

На відміну від інших тегів — які наразі понижуються до звичайних рядкових
констант під час виконання — **`sh#"..."` понижується безпосередньо в
`core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) з автоматичним
POSIX-екрануванням у `${expr}` через `Escaper.posix` і явними неекранованими
вставками `$unsafe{expr}` як на Рівні 0, так і на Рівні 1 AOT (див.
[Скриптовий режим → літерали `sh#`](/uk/docs/getting-started/script-mode#top-level-statements)).
Для інших доменів у виконуваному коді конструюйте значення через власний
конструктор відповідного типу стандартної бібліотеки (`Regex.new`, `Url.parse`,
`Uuid.parse` тощо).
:::

### Ідентифікатори {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` у infer_tagged_literal_type)
uri#"..."      → Uri             // узагальнений URI (`Url` у infer_tagged_literal_type)
email#"..."    → Email           // псевдонім: mail#
path#"..."     → PathBuf         // шлях у файловій системі
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // псевдонім: guid#
urn#"..."      → Urn
```

### Часові {#temporal}

```verum
d#"2026-04-17"                → DateTime   // псевдоніми: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // псевдонім: duration#
tz#"Europe/Warsaw"            → Timezone   // псевдонім: timezone#
```

Усі літерали `d#`, `date#`, `datetime#` і `dt#` призначають номінальний тип
`DateTime`; використовуйте `time#` для `Time`, `dur#`/`duration#` для
`Duration` і `tz#`/`timezone#` для `Timezone`.

### Мережа {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 або v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` у infer_tagged_literal_type
```

### Версіонування та кодування {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // псевдоніми: semver#, version#
b64#"SGVsbG8="                → Base64     // псевдонім: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // псевдонім: percent#
```

### Структуровані дані {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // псевдонім: matrix#
vec#"1, 2, 3"                 → Vector     // псевдонім: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` у infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Код і сценарії {#code-script}

```verum
sh#"..."                      → ShellCommand  // псевдоніми: shell#, bash#; POSIX-екранований `${expr}` + `$unsafe{expr}`
css#"..."                     → CssStyles     // псевдонім: style# (`CssStylesheet` у infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // літерал формальної специфікації (`LiteralKind::Contract`)
```

### Наукові {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // псевдоніми: chemical#, formula#
music#"C major"               → MusicNotation    // псевдоніми: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` у infer_tagged_literal_type
```

## Інтерполяція: `${expr}` усередині тегованих літералів {#interpolation-expr-inside-tagged-literals}

Теговані літерали підтримують інтерполяцію виразів через `${expr}` —
одиночний символ `$` є буквальним.

У `sh#"..."` генератор коду VBC понижує вставки `${expr}` безпосередньо як на
Рівні 0, так і на Рівні 1 AOT, екрануючи кожне інтерпольоване значення через
`core.shell.escape.Escaper.posix` (тоді як `$unsafe{expr}` явно вставляє
неекранований текст):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

У `sql#` і `json#` конструкція `${expr}` позначає позиції вставок параметрів
або значень для доменного парсера:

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

Зверніть увагу, що видобування позицій параметрів `sql#` виконується в
`LiteralRegistry` (`MacroExpansionPhase`), тоді як у типовому конвеєрі CLI
лише `sh#` наразі здійснює повне пониження `${expr}` для часу виконання.

## Одинарні та потрійні лапки {#single-vs-triple-quotes}

| Форма                | Екранування? | Багаторядковий? | Правило закривальних лапок |
|----------------------|--------------|-----------------|----------------------------|
| `tag#"..."`          | так          | ні              | `"` закриває літерал; внутрішні лапки екрануються як `\"` |
| `tag#"""..."""`      | ні           | так             | вбудовані `"` і `""` є буквальними; `N >= 3` підряд `"` закривають літерал із `N - 3` буквальними кінцевими лапками |

Вміст у потрійних лапках є **сирим** — жодних `\n`, жодних `\t`. Одиночні `"`
і подвійні `""` усередині тіла не потребують екранування; послідовність із
трьох або більше підряд `"` закриває літерал, зберігаючи `N - 3` лапок наприкінці
вмісту:

```verum
let quoted = rx#""""bar"""";    // шаблон — "bar" (4 закривальні лапки -> 1 буквальна " + """)
```

Інтерполяція (`${expr}`) працює як в одинарній, так і в потрійній формах.

## Користувацькі теги {#custom-tags}

Користувацькі обробники тегованих літералів оголошуються шляхом прикріплення
`@tagged_literal("tag")` до однопараметрової функції `meta fn` з явним типом
повернення:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // розібрати KDL під час компіляції та згенерувати токени, що конструюють KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Правила, які забезпечуються під час Проходу 1 (`MetaRegistryPhase`):

1. Обробник **повинен** мати `@tagged_literal("tag")` на `meta fn`.
2. Він **повинен** приймати рівно один параметр (вміст літерала) та оголошувати
   явний тип повернення.
3. Помилки валідації повідомляються через `CompileDiag.emit_error(...)` (або
   `@error(...)` у позиції виразу).

Див. **[Обробники літералів](/uk/docs/language/meta/literal-handlers)** щодо
повного статусу реєстрації та диспетчеризації (`ParsedLiteral::Custom` проти
вбудованих парсерів `LiteralRegistry`).

## Теговані літерали в системі типів {#tagged-literals-in-the-type-system}

Номінальний тип тегованого літерала поєднується з типами-уточненнями та
оголошеннями `const`:

```verum
// Уточнене значення:
let even: Int { self % 2 == 0 } = 42;

// Тегований літерал зі своїм номінальним типом:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Взаємодія з `@verify` {#interaction-with-verify}

Під час верифікації коду, що виконує зіставлення з регулярними виразами,
сконструюйте скомпільований `Regex` за допомогою `Regex.new(...)` і викличте
`.is_match(text)` (`Text.matches` є ітератором підрядків, а не предикатом
регулярного виразу):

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

## Граматика {#grammar}

Із [довідника граматики](/uk/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Див. також {#see-also}

- **[Синтаксис](/uk/docs/language/syntax#tagged-literals)** — лексична поверхня.
- **[Обробники літералів](/uk/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal` та `@interpolation_handler`.
- **[Метапрограмування](/uk/docs/language/meta/overview)** — програмування часу компіляції та багатопрохідна реєстрація.
- **[`text/regex`](/uk/docs/stdlib/text)** — API `Regex`.
- **[Безпека](/uk/docs/guides/security)** — безпечна інтерполяція та захист від ін'єкцій.
