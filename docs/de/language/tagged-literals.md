---
sidebar_position: 25
title: Getaggte Literale
description: "Domänentypisierte Literale — sql#, json#, rx#, url#, d#, sh# und mehr."
locale: "de"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/de/docs/language/tagged-literals"
---

# Getaggte Literale {#tagged-literals}

Verums getaggte Literale hängen einem Zeichenketteninhalt ein Domänen-Tag an,
sodass der Compiler statt schlichtem `Text` einen Domänentyp (`SqlQuery`,
`Regex`, `Uri`, `Json`, `ShellCommand`, …) zuweist. Die Grammatik erlaubt jeden
Bezeichner als Tag, und rund vierzig eingebaute Tags werden vom Compiler direkt
erkannt.

Die Schreibweise ist immer dieselbe:

```verum
tag#"content"          // einzeilig — Escape-Sequenzen verarbeitet
tag#"""content"""      // roh, mehrzeilig — keine Escape-Sequenzen
```

:::warning{title="Aktueller Validierungs- und Lowering-Umfang über Pipelines hinweg"}
Die Behandlung getaggter Literale unterscheidet sich zwischen der Standard-CLI-Pipeline
und der eigenständigen Makroexpansions-Pipeline:

- **Standard-CLI-`CompilationPipeline` (`verum check`, `verum run`, `verum build`)**:
  - **Strukturprüfungen zur Parse-Zeit (`verum_fast_parser`)** laufen nur für
    `json#` (gültiges einleitendes JSON-Token und ausgeglichene `{}` / `[]` /
    Anführungszeichen) und `sh#` (ausgeglichene Anführungszeichen und kein
    abschließender Backslash außerhalb von `${...}`). Alle anderen Tags (`url#`,
    `ip#`, `d#`, `ver#`, `rx#`, `sql#`, …) werden ohne Inhaltsvalidierung
    akzeptiert.
  - **Die Typprüfung (`verum_types`)** weist jedem erkannten Tag seinen
    nominalen Typ zu (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`,
    `SqlQuery`, `ShellCommand`, …), sodass Typabweichungen zurückgewiesen
    werden:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    Fehlerhafte Inhalte in anderen Tags als `json#` und `sh#` werden von
    `verum check` nicht zurückgewiesen:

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

  - **Codegenerierung (`verum_vbc`)**: **`sh#"..."`** senkt direkt in
    `core.shell.command.ShellCommand.new(...)` ab, mit automatischem
    POSIX-Escaping auf `${expr}` über `core.shell.escape.Escaper.posix` und
    expliziten `$unsafe{expr}`-Einfügungen sowohl in Stufe 0 als auch in
    Stufe 1 AOT. Andere getaggte Literale senken zur Laufzeit derzeit zu
    einfachen Zeichenkettenkonstanten ab.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  Vollständige Kompilierzeit-Inhaltsparser für eingebaute Tags (`d#`, `dur#`,
  `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`, `uuid#`/`guid#`, `json#`,
  `xml#`, `yaml#`/`yml#`, `sql#` + Dialekt-Tags und `sh#`) liegen in
  `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) und
  laufen, wenn `MacroExpansionPhase` `LiteralKind::Tagged`-Knoten verarbeitet.
  Siehe **[Literal-Handler](/de/docs/language/meta/literal-handlers)** für die
  `LiteralRegistry`-API und Pass-Architektur.

Außerhalb von `sh#"..."` konstruieren Sie Laufzeit-Domänenobjekte über den
Konstruktor des jeweiligen Standardbibliothek-Typs (zum Beispiel `Regex.new`,
`Url.parse` oder `Uuid.parse`), wenn zur Laufzeit Validierung und
Domänenmethoden benötigt werden.
:::

## Warum getaggte Literale? {#why-tagged-literals}

Ein schlichtes `Text` verrät dem Compiler nichts über die Domäne der Bytes, die
es trägt. Getaggte Literale verknüpfen ein **Domänen-Tag**, einen **nominalen
Ergebnistyp** und (über `LiteralRegistry`) einen **Kompilierzeit-Parser**:

| Sie schreiben                          | Nominaler Typ (`verum_types`) | `LiteralRegistry`-Parser |
|----------------------------------------|-------------------------------|--------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                        | JSON-Parser (+ Strukturprüfung zur Parse-Zeit) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                    | SQL-Dialekt-Parser |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                       | Regex-Validator |
| `url#"https://example.com/path"`       | `Uri`                         | URI-Parser (RFC 3986) |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                    | ISO-8601-Parser |
| `ip#"2001:db8::1"`                     | `IpAddr`                      | *(nur Typ; kein eingebauter Parser)* |
| `ver#"1.2.3-rc.4"`                     | `Version`                     | *(nur Typ; kein eingebauter Parser)* |

Die Zuweisung getrennter nominaler Typen trennt Domänenliterale während der
Typprüfung von untypisiertem `Text`, während `LiteralRegistry` die in
`MacroExpansionPhase` verwendeten Kompilierzeit-Parser bereitstellt.

## Die vollständige Tag-Registrierung {#the-full-tag-registry}

Der Parser senkt jedes `tag#"..."`- / `tag#"""..."""`-Quellliteral (außer
`contract#`, das `LiteralKind::Contract` verwendet) in `LiteralKind::Composite`
ab, und `verum_types` weist die unten gezeigten nominalen Typen zu
(`crates/verum_types/src/infer/env.rs`). Nicht erkannte Tags fallen auf `Text`
zurück, sofern sie nicht von einer benutzerdefinierten
`@tagged_literal`-Deklaration behandelt werden.

### Datenaustausch {#data-interchange}

```verum
json#"..."     → Json            // grundlegende Strukturprüfung zur Parse-Zeit
json5#"..."    → Text            // nicht in Composite-Typisierung enthalten; fällt auf Text zurück
yaml#"..."     → Yaml            // Alias: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` prüft eine grundlegende JSON-Struktur zur Parse-Zeit (gültiges
einleitendes JSON-Token sowie ausgeglichene geschweifte Klammern, eckige
Klammern und Anführungszeichen) und parst vollständiges JSON in
`LiteralRegistry`:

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

`json5#` wird von der Tag-Grammatik des Lexers erkannt, aber die
`Composite`-Typisierungstabelle des Parsers weist ihm keinen eigenen nominalen
Typ zu, sodass es auf `Text` zurückfällt. Bevorzugen Sie `json#`, wenn Sie
nominale Typisierung und Strukturprüfungen zur Parse-Zeit wünschen.

### Abfragesprachen {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // Alias: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` weist `sql#`-Literalen derzeit den nicht-parametrisierten
nominalen Typ `SqlQuery` zu. In `LiteralRegistry` validiert der SQL-Parser
(`sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`,
`sql.mysql#`, `mysql#`) die Dialektsyntax, zählt `${expr}`-Parameter-Slots und
berechnet einen 64-Bit-Statement-Fingerabdruck.

### Musterabgleich {#pattern-matching}

```verum
rx#"..."       → Regex           // Aliase: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // Alias: jsonpath#
```

`LiteralRegistry` enthält einen Kompilierzeit-Regex-Validator für `rx#` und
`regex#` (ausgeführt in `MacroExpansionPhase`). In der Standard-CLI-Pipeline
weist `rx#"..."` den Typ `Regex` zu, ohne das Muster zu validieren oder in
einen Laufzeit-`Regex`-Wert zu kompilieren — siehe
[Kochbuch → Regex](/de/docs/cookbook/regex) und
[`text/regex`](/de/docs/stdlib/text) zur Konstruktion ausführbarer Muster mit
`Regex.new(...)`.

:::danger{title="Nominale Tag-Typen vs. konkrete Deklarationen in core/"}

Mehrere von `verum_types` zugewiesene Tag-Typen sind symbolische nominale Namen
ohne passende konkrete `type`-Deklaration in `core/`:

- **In `core/` deklariert**: `Regex`, `GlobPattern`, `JsonPath`, `JsonValue`,
  `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`, `Duration`,
  `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer` und `ShellCommand`
  (beachten Sie, dass `core.net.http.Version` das Enum für die
  HTTP-Protokollversion ist und kein Semantic-Versioning-Typ).
- **Nur nominal (keine konkrete `core/`-Typdeklaration)**: `CsvData`,
  `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`,
  `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`,
  `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`, `Base64`,
  `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`, `GeoCoord`,
  `ChemicalFormula` und `MusicNotation`.

Darüber hinaus führt der Typprüfer zwei getrennte Tag-Tabellen: als
`LiteralKind::Composite` geparste Quellliterale
(`crates/verum_types/src/infer/env.rs`) verwenden `Uri`, `Json`, `Yaml`, `Xml`,
`HtmlTemplate`, `CssStyles`, `Hostname`, `ChemicalFormula`, `MusicNotation` und
`GeoCoord`, während `infer_tagged_literal_type` für `LiteralKind::Tagged`
(`crates/verum_types/src/infer/modules.rs`) diese Tags auf `Url`, `JsonValue`,
`YamlValue`, `XmlDocument`, `HtmlDocument`, `CssStylesheet`, `Host`, `Chemical`,
`Musical` und `GeoPoint` abbildet (und außerdem `json5#` auf `JsonValue` sowie
`ratio#` auf `Ratio` abbildet). Da `url#"..."` im Quelltext den `Composite`-Pfad
nimmt, erhält es den Typ `Uri` statt `core.net.url.Url`.

Im Gegensatz zu den übrigen Tags — die zur Laufzeit derzeit auf einfache
Zeichenkettenkonstanten absenken — **senkt `sh#"..."` direkt in
`core.shell.command.ShellCommand` ab** (`ShellCommand.new(...)`), mit
automatischem POSIX-Escaping auf `${expr}` über `Escaper.posix` und
expliziten unescapten Einfügungen `$unsafe{expr}` sowohl in Stufe 0 als auch in
Stufe 1 AOT (siehe
[Skriptmodus → `sh#`-Literale](/de/docs/getting-started/script-mode#top-level-statements)).
Für andere Domänen in ausführbarem Code konstruieren Sie Werte über den eigenen
Konstruktor des jeweiligen Standardbibliothek-Typs (`Regex.new`, `Url.parse`,
`Uuid.parse` usw.).
:::

### Bezeichner {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` in infer_tagged_literal_type)
uri#"..."      → Uri             // generischer URI (`Url` in infer_tagged_literal_type)
email#"..."    → Email           // Alias: mail#
path#"..."     → PathBuf         // Dateisystempfad
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // Alias: guid#
urn#"..."      → Urn
```

### Zeitangaben {#temporal}

```verum
d#"2026-04-17"                → DateTime   // Aliase: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // Alias: duration#
tz#"Europe/Warsaw"            → Timezone   // Alias: timezone#
```

Alle `d#`-, `date#`-, `datetime#`- und `dt#`-Literale weisen den nominalen Typ
`DateTime` zu; verwenden Sie `time#` für `Time`, `dur#`/`duration#` für
`Duration` und `tz#`/`timezone#` für `Timezone`.

### Netzwerk {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 oder v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` in infer_tagged_literal_type
```

### Versionierung, Kodierung {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // Aliase: semver#, version#
b64#"SGVsbG8="                → Base64     // Alias: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // Alias: percent#
```

### Strukturiert {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // Alias: matrix#
vec#"1, 2, 3"                 → Vector     // Alias: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` in infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Code / Skript {#code-script}

```verum
sh#"..."                      → ShellCommand  // Aliase: shell#, bash#; POSIX-escapetes `${expr}` + `$unsafe{expr}`
css#"..."                     → CssStyles     // Alias: style# (`CssStylesheet` in infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // formales Spezifikationsliteral (`LiteralKind::Contract`)
```

### Wissenschaftlich {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // Aliase: chemical#, formula#
music#"C major"               → MusicNotation    // Aliase: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` in infer_tagged_literal_type
```

## Interpolation: `${expr}` in getaggten Literalen {#interpolation-expr-inside-tagged-literals}

Getaggte Literale unterstützen Ausdrucksinterpolation mit `${expr}` — ein
einzelnes `$` ist wörtlich.

In `sh#"..."` senkt der VBC-Codegenerator `${expr}`-Einfügungen sowohl in
Stufe 0 als auch in Stufe 1 AOT direkt ab und escapet jeden interpolierten Wert
über `core.shell.escape.Escaper.posix` (während `$unsafe{expr}` Text explizit
unescapet einfügt):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

In `sql#` und `json#` markiert `${expr}` Parameter- oder Werteinfügepositionen
für den Domänen-Parser:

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

Beachten Sie, dass die Extraktion von `sql#`-Parameterslots in
`LiteralRegistry` (`MacroExpansionPhase`) läuft, während in der
Standard-CLI-Pipeline derzeit nur `sh#` eine vollständige
`${expr}`-Laufzeitabsenkung durchführt.

## Einfache vs. dreifache Anführungszeichen {#single-vs-triple-quotes}

| Form                 | Escapes? | Mehrzeilig? | Regel für schließende Anführungszeichen |
|----------------------|----------|-------------|-----------------------------------------|
| `tag#"..."`          | ja       | nein        | `"` schließt das Literal; innere Anführungszeichen mit `\"` escapen |
| `tag#"""..."""`      | nein     | ja          | eingebettete `"` und `""` sind wörtlich; `N >= 3` aufeinanderfolgende `"` schließen mit `N - 3` wörtlichen nachgestellten Anführungszeichen |

Inhalt in dreifachen Anführungszeichen ist **roh** — kein `\n`, kein `\t`.
Einzelne `"` und doppelte `""` im Rumpf benötigen kein Escaping; eine Folge von
drei oder mehr aufeinanderfolgenden `"` schließt das Literal und behält `N - 3`
Anführungszeichen am Ende des Inhalts bei:

```verum
let quoted = rx#""""bar"""";    // Muster ist "bar" (4 schließende Anführungszeichen -> 1 wörtliches " + """)
```

Interpolation (`${expr}`) funktioniert sowohl in der einfachen als auch in der
dreifachen Form.

## Benutzerdefinierte Tags {#custom-tags}

Benutzerdefinierte Handler für getaggte Literale werden deklariert, indem
`@tagged_literal("tag")` an eine einparametrige `meta fn` mit explizitem
Rückgabetyp angehängt wird:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // KDL zur Kompilierzeit parsen und Tokens zur Konstruktion eines KdlDoc ausgeben
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Regeln, die in Durchlauf 1 (`MetaRegistryPhase`) durchgesetzt werden:

1. Der Handler **muss** `@tagged_literal("tag")` auf einer `meta fn` tragen.
2. Er **muss** genau einen Parameter (den Inhalt des Literals) entgegennehmen
   und einen expliziten Rückgabetyp deklarieren.
3. Validierungsfehler werden über `CompileDiag.emit_error(...)` (oder
   `@error(...)` in Ausdrucksposition) gemeldet.

Siehe **[Literal-Handler](/de/docs/language/meta/literal-handlers)** für den
vollständigen Registrierungs- und Dispatch-Status (`ParsedLiteral::Custom` vs.
eingebaute `LiteralRegistry`-Parser).

## Getaggte Literale im Typsystem {#tagged-literals-in-the-type-system}

Der nominale Typ eines getaggten Literals lässt sich mit Verfeinerungen und
`const`-Deklarationen kombinieren:

```verum
// Verfeinerter Wert:
let even: Int { self % 2 == 0 } = 42;

// Getaggtes Literal mit seinem nominalen Typ:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Zusammenspiel mit `@verify` {#interaction-with-verify}

Wenn Sie Code verifizieren, der gegen reguläre Ausdrücke abgleicht,
konstruieren Sie einen kompilierten `Regex` mit `Regex.new(...)` und rufen
`.is_match(text)` auf (`Text.matches` ist ein Teilzeichenketten-Iterator, kein
Regex-Prädikat):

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

## Grammatik {#grammar}

Aus der [Grammatikreferenz](/de/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Siehe auch {#see-also}

- **[Syntax](/de/docs/language/syntax#tagged-literals)** — die lexikalische Oberfläche.
- **[Literal-Handler](/de/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal` und `@interpolation_handler`.
- **[Metaprogrammierung](/de/docs/language/meta/overview)** — Kompilierzeit-Programmierung und Mehrpass-Registrierung.
- **[`text/regex`](/de/docs/stdlib/text)** — die `Regex`-API.
- **[Sicherheit](/de/docs/guides/security)** — sichere Interpolation und Injection-Abwehr.
