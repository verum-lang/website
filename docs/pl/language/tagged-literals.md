---
sidebar_position: 25
title: "Literały znakowane"
description: "Literały typowane domenowo — sql#, json#, rx#, url#, d#, sh# i inne."
locale: "pl"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/pl/docs/language/tagged-literals"
---

# Literały znakowane {#tagged-literals}

Literały znakowane w Verum dołączają znacznik domeny do treści napisu, dzięki
czemu kompilator przypisuje mu typ domenowy (`SqlQuery`, `Regex`, `Uri`, `Json`,
`ShellCommand`, …) zamiast zwykłego `Text`. Gramatyka dopuszcza dowolny
identyfikator jako znacznik, a około czterdziestu wbudowanych znaczników jest
rozpoznawanych przez kompilator od razu.

Zapis jest zawsze taki sam:

```verum
tag#"content"          // jednowierszowy — sekwencje ucieczki są przetwarzane
tag#"""content"""      // surowy, wielowierszowy — bez sekwencji ucieczki
```

:::warning{title="Obecny zakres walidacji i obniżania w poszczególnych potokach"}
Obsługa literałów znakowanych różni się między domyślnym potokiem CLI a
samodzielnym potokiem rozwijania makr:

- **Domyślny `CompilationPipeline` CLI (`verum check`, `verum run`, `verum build`)**:
  - **Sprawdzenia strukturalne w czasie parsowania (`verum_fast_parser`)**
    uruchamiają się wyłącznie dla `json#` (poprawny początkowy token JSON oraz
    zrównoważone nawiasy `{}` / `[]` / cudzysłowy) i `sh#` (zrównoważone
    cudzysłowy oraz brak końcowego ukośnika wstecznego poza `${...}`).
    Wszystkie pozostałe znaczniki (`url#`, `ip#`, `d#`, `ver#`, `rx#`, `sql#`, …)
    są akceptowane bez walidacji zawartości.
  - **Kontrola typów (`verum_types`)** przypisuje każdemu rozpoznanemu
    znacznikowi jego typ nominalny (`Uri`, `IpAddr`, `DateTime`, `Version`,
    `Regex`, `SqlQuery`, `ShellCommand`, …), dzięki czemu niezgodności typów
    są odrzucane:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    Niepoprawnie sformułowane ciała dla znaczników innych niż `json#` i `sh#`
    nie są odrzucane przez `verum check`:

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

  - **Generowanie kodu (`verum_vbc`)**: **`sh#"..."`** obniża się bezpośrednio
    do `core.shell.command.ShellCommand.new(...)` z automatycznym
    eskejpowaniem POSIX dla `${expr}` poprzez `core.shell.escape.Escaper.posix`
    oraz jawnymi wstawkami `$unsafe{expr}` w Poziomie 0 i Poziomie 1 AOT.
    Pozostałe literały znakowane obniżają się obecnie w czasie wykonania do
    zwykłych stałych napisowych.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  Pełne parsery zawartości czasu kompilacji dla wbudowanych znaczników (`d#`,
  `dur#`, `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`, `uuid#`/`guid#`,
  `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + znaczniki dialektów oraz `sh#`)
  znajdują się w `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`)
  i uruchamiają się, gdy `MacroExpansionPhase` przetwarza węzły
  `LiteralKind::Tagged`. Zobacz **[Procedury obsługi literałów](/pl/docs/language/meta/literal-handlers)**,
  aby poznać API `LiteralRegistry` oraz architekturę przebiegów.

Poza `sh#"..."` konstruuj obiekty domenowe w czasie wykonania za pomocą
konstruktora właściwego typu z biblioteki standardowej (na przykład
`Regex.new`, `Url.parse` lub `Uuid.parse`), gdy w czasie wykonania wymagana
jest walidacja oraz metody domenowe.
:::

## Dlaczego literały znakowane? {#why-tagged-literals}

Zwykły `Text` nie mówi kompilatorowi nic o domenie przenoszonych bajtów.
Literały znakowane dołączają **znacznik domeny**, **nominalny typ wynikowy**
oraz (poprzez `LiteralRegistry`) **parser czasu kompilacji**:

| Zapis                                  | Typ nominalny (`verum_types`) | Parser `LiteralRegistry`        |
|----------------------------------------|-------------------------------|---------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                        | Parser JSON (+ sprawdzenie strukturalne przy parsowaniu) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                    | Parser dialektu SQL             |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                       | Walidator wyrażeń regularnych   |
| `url#"https://example.com/path"`       | `Uri`                         | Parser URI (RFC 3986)           |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                    | Parser ISO-8601                 |
| `ip#"2001:db8::1"`                     | `IpAddr`                      | *(wyłącznie typ; brak wbudowanego parsera)* |
| `ver#"1.2.3-rc.4"`                     | `Version`                     | *(wyłącznie typ; brak wbudowanego parsera)* |

Przypisywanie odrębnych typów nominalnych oddziela literały domenowe od
nietypowanego `Text` podczas kontroli typów, natomiast `LiteralRegistry`
udostępnia parsery czasu kompilacji używane w `MacroExpansionPhase`.

## Pełny rejestr znaczników {#the-full-tag-registry}

Parser obniża każdy literał źródłowy `tag#"..."` / `tag#"""..."""` (z
wyjątkiem `contract#`, który używa `LiteralKind::Contract`) do
`LiteralKind::Composite`, a `verum_types` przypisuje pokazane poniżej typy
nominalne (`crates/verum_types/src/infer/env.rs`). Nierozpoznane znaczniki
spadają do `Text`, chyba że zostaną obsłużone przez własną deklarację
`@tagged_literal`.

### Wymiana danych {#data-interchange}

```verum
json#"..."     → Json            // podstawowe sprawdzenie strukturalne w czasie parsowania
json5#"..."    → Text            // niedopasowane w typowaniu Composite; spada do Text
yaml#"..."     → Yaml            // alias: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` sprawdza podstawową strukturę JSON w czasie parsowania (poprawny
początkowy token JSON oraz zrównoważone nawiasy klamrowe, kwadratowe i
cudzysłowy) i parsuje pełny JSON w `LiteralRegistry`:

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

`json5#` jest rozpoznawane przez gramatykę znaczników leksera, ale tabela
typowania `Composite` parsera nie przypisuje mu osobnego typu nominalnego,
więc spada do `Text`. Używaj `json#`, gdy zależy Ci na typowaniu nominalnym
oraz sprawdzeniach strukturalnych podczas parsowania.

### Języki zapytań {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // alias: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` przypisuje obecnie nieparametryzowany typ nominalny `SqlQuery`
do literałów `sql#`. W `LiteralRegistry` parser SQL (`sql#`, `sql.postgres#`,
`pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#`) waliduje
składnię dialektu, zlicza gniazda parametrów `${expr}` oraz wylicza 64-bitowy
odcisk zapytania.

### Dopasowywanie wzorców {#pattern-matching}

```verum
rx#"..."       → Regex           // aliasy: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // alias: jsonpath#
```

`LiteralRegistry` zawiera walidator wyrażeń regularnych czasu kompilacji dla
`rx#` i `regex#` (uruchamiany w `MacroExpansionPhase`). W domyślnym potoku CLI
`rx#"..."` przypisuje typ `Regex` bez walidacji ani kompilacji wzorca do
wartości `Regex` w czasie wykonania — zobacz
[Księga przepisów → Regex](/pl/docs/cookbook/regex) oraz
[`text/regex`](/pl/docs/stdlib/text), aby dowiedzieć się, jak konstruować
wykonywalne wzorce za pomocą `Regex.new(...)`.

:::danger{title="Nominalne typy znaczników a konkretne deklaracje w core/"}

Kilka typów znaczników przypisywanych przez `verum_types` to symboliczne
nazwy nominalne bez odpowiadającej konkretnej deklaracji `type` w `core/`:

- **Zadeklarowane w `core/`**: `Regex`, `GlobPattern`, `JsonPath`,
  `JsonValue`, `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`,
  `Duration`, `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer` oraz
  `ShellCommand` (zauważ, że `core.net.http.Version` jest wyliczeniem wersji
  protokołu HTTP, a nie typem wersji semantycznej).
- **Wyłącznie nominalne (brak konkretnej deklaracji typu w `core/`)**:
  `CsvData`, `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`,
  `HtmlTemplate`, `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`,
  `XPathExpr`, `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`,
  `Base64`, `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`, `GeoCoord`,
  `ChemicalFormula` oraz `MusicNotation`.

Ponadto kontroler typów utrzymuje dwie osobne tabele znaczników: literały
źródłowe parsowane jako `LiteralKind::Composite`
(`crates/verum_types/src/infer/env.rs`) używają `Uri`, `Json`, `Yaml`, `Xml`,
`HtmlTemplate`, `CssStyles`, `Hostname`, `ChemicalFormula`, `MusicNotation`
oraz `GeoCoord`, natomiast `infer_tagged_literal_type` dla
`LiteralKind::Tagged` (`crates/verum_types/src/infer/modules.rs`) mapuje te
znaczniki na `Url`, `JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`,
`CssStylesheet`, `Host`, `Chemical`, `Musical` i `GeoPoint` (a ponadto mapuje
`json5#` na `JsonValue` oraz `ratio#` na `Ratio`). Ponieważ źródłowe
`url#"..."` przechodzi ścieżką `Composite`, otrzymuje typ `Uri` zamiast
`core.net.url.Url`.

W przeciwieństwie do pozostałych znaczników — które obecnie obniżają się w
czasie wykonania do zwykłych stałych napisowych — **`sh#"..."` obniża się
bezpośrednio do `core.shell.command.ShellCommand`** (`ShellCommand.new(...)`)
z automatycznym eskejpowaniem POSIX dla `${expr}` przez `Escaper.posix` oraz
jawnymi nieeskejpowanymi wstawkami `$unsafe{expr}` zarówno w Poziomie 0, jak
i w Poziomie 1 AOT (zobacz
[Tryb skryptowy → Literały `sh#`](/pl/docs/getting-started/script-mode#top-level-statements)).
Dla innych domen w kodzie wykonywalnym konstruuj wartości poprzez
konstruktor właściwego typu z biblioteki standardowej (`Regex.new`, `Url.parse`,
`Uuid.parse` itd.).
:::

### Identyfikatory {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` w infer_tagged_literal_type)
uri#"..."      → Uri             // ogólny URI (`Url` w infer_tagged_literal_type)
email#"..."    → Email           // alias: mail#
path#"..."     → PathBuf         // ścieżka systemu plików
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // alias: guid#
urn#"..."      → Urn
```

### Czas i daty {#temporal}

```verum
d#"2026-04-17"                → DateTime   // aliasy: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // alias: duration#
tz#"Europe/Warsaw"            → Timezone   // alias: timezone#
```

Wszystkie literały `d#`, `date#`, `datetime#` oraz `dt#` przypisują typ
nominalny `DateTime`; użyj `time#` dla `Time`, `dur#`/`duration#` dla
`Duration` oraz `tz#`/`timezone#` dla `Timezone`.

### Sieć {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 lub v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` w infer_tagged_literal_type
```

### Wersjonowanie i kodowanie {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // aliasy: semver#, version#
b64#"SGVsbG8="                → Base64     // alias: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // alias: percent#
```

### Strukturyzowane {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // alias: matrix#
vec#"1, 2, 3"                 → Vector     // alias: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` w infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Kod i skrypty {#code-script}

```verum
sh#"..."                      → ShellCommand  // aliasy: shell#, bash#; `${expr}` eskejpowane wg POSIX + `$unsafe{expr}`
css#"..."                     → CssStyles     // alias: style# (`CssStylesheet` w infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // literał specyfikacji formalnej (`LiteralKind::Contract`)
```

### Naukowe {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // aliasy: chemical#, formula#
music#"C major"               → MusicNotation    // aliasy: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` w infer_tagged_literal_type
```

## Interpolacja: `${expr}` wewnątrz literałów znakowanych {#interpolation-expr-inside-tagged-literals}

Literały znakowane obsługują interpolację wyrażeń za pomocą `${expr}` —
pojedynczy znak `$` jest traktowany dosłownie.

W `sh#"..."` generator kodu VBC obniża wstawki `${expr}` bezpośrednio zarówno
w Poziomie 0, jak i w Poziomie 1 AOT, eskejpując każdą interpolowaną wartość
przez `core.shell.escape.Escaper.posix` (podczas gdy `$unsafe{expr}` wstawia
nieeskejpowany tekst jawnie):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

W `sql#` oraz `json#` zapis `${expr}` oznacza pozycje wstawiania parametrów
lub wartości dla parsera domenowego:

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

Zauważ, że wydobywanie gniazd parametrów dla `sql#` odbywa się w
`LiteralRegistry` (`MacroExpansionPhase`), podczas gdy w domyślnym potoku CLI
obecnie wyłącznie `sh#` wykonuje pełne obniżanie `${expr}` w czasie wykonania.

## Pojedyncze vs. potrójne cudzysłowy {#single-vs-triple-quotes}

| Forma                | Sekwencje ucieczki? | Wielowierszowe? | Reguła zamykania cudzysłowów |
|----------------------|---------------------|-----------------|------------------------------|
| `tag#"..."`          | tak                 | nie             | `"` zamyka literał; eskejpuj wewnętrzne cudzysłowy przez `\"` |
| `tag#"""..."""`      | nie                 | tak             | osadzone `"` i `""` są dosłowne; `N >= 3` kolejnych `"` zamyka literał z `N - 3` dosłownymi końcowymi cudzysłowami |

Zawartość w potrójnych cudzysłowach jest **surowa** — bez `\n`, bez `\t`.
Pojedyncze `"` oraz podwójne `""` wewnątrz treści nie wymagają eskejpowania;
ciąg trzech lub więcej kolejnych `"` zamyka literał, zachowując `N - 3`
cudzysłowów na końcu zawartości:

```verum
let quoted = rx#""""bar"""";    // wzorzec to "bar" (4 końcowe cudzysłowy -> 1 dosłowne " + """)
```

Interpolacja (`${expr}`) działa zarówno w formie pojedynczej, jak i potrójnej.

## Własne znaczniki {#custom-tags}

Procedury obsługi literałów znakowanych definiowane przez użytkownika deklaruje
się przez dołączenie `@tagged_literal("tag")` do jednoargumentowej funkcji
`meta fn` z jawnym typem wynikowym:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // parsuj KDL w czasie kompilacji i emituj tokeny konstruujące KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Reguły egzekwowane podczas Przebiegu 1 (`MetaRegistryPhase`):

1. Procedura obsługi **musi** mieć atrybut `@tagged_literal("tag")` na `meta fn`.
2. **Musi** przyjmować dokładnie jeden parametr (zawartość literału) oraz
   deklarować jawny typ wynikowy.
3. Błędy walidacji zgłasza się przez `CompileDiag.emit_error(...)` (lub
   `@error(...)` w pozycji wyrażenia).

Zobacz **[Procedury obsługi literałów](/pl/docs/language/meta/literal-handlers)**,
aby poznać pełny status rejestracji i dyspozycji (`ParsedLiteral::Custom`
wobec wbudowanych parserów `LiteralRegistry`).

## Literały znakowane w systemie typów {#tagged-literals-in-the-type-system}

Nominalny typ literału znakowanego komponuje się z uściśleniami oraz
deklaracjami `const`:

```verum
// Wartość uściślona:
let even: Int { self % 2 == 0 } = 42;

// Literał znakowany ze swoim typem nominalnym:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Współpraca z `@verify` {#interaction-with-verify}

Podczas weryfikacji kodu dopasowującego wyrażenia regularne skonstruuj
skompilowany `Regex` przez `Regex.new(...)` i wywołaj `.is_match(text)`
(`Text.matches` jest iteratorem podnapisów, a nie predykatem wyrażeń
regularnych):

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

## Gramatyka {#grammar}

Ze [specyfikacji gramatyki](/pl/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Zobacz także {#see-also}

- **[Składnia](/pl/docs/language/syntax#tagged-literals)** — powierzchnia leksykalna.
- **[Procedury obsługi literałów](/pl/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal` oraz `@interpolation_handler`.
- **[Metaprogramowanie](/pl/docs/language/meta/overview)** — programowanie w czasie kompilacji oraz rejestracja wieloprzebiegowa.
- **[`text/regex`](/pl/docs/stdlib/text)** — interfejs API `Regex`.
- **[Bezpieczeństwo](/pl/docs/guides/security)** — bezpieczna interpolacja oraz obrona przed wstrzykiwaniem.
