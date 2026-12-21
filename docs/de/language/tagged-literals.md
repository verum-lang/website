---
sidebar_position: 25
title: Getaggte Literale
description: "Zur Kompilierzeit validierte Literale — sql#, json#, rx#, url#, d# und mehr."
locale: "de"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/de/docs/language/tagged-literals"
---

# Getaggte Literale {#tagged-literals}

Verums getaggte Literale bilden die Brücke zwischen einer Bytefolge und einem
stark typisierten, zur Kompilierzeit validierten Wert. Die Grammatik erlaubt jeden
Bezeichner als Tag; rund vierzig Tags werden vom Compiler direkt erkannt
und erzeugen echte Typen (`SqlQuery`, `Regex`, `Uri`, …) statt
`Text`.

Die Schreibweise ist immer dieselbe:

```verum
tag#"content"          // einzeilig — Escape-Sequenzen verarbeitet
tag#"""content"""      // roh, mehrzeilig — keine Escape-Sequenzen
```

Der Compiler weist jedem getaggten Literal bereits zur Parse-Zeit seinen eigenen **Typ** zu —
diese Hälfte funktioniert, und genau sie erkennt zuverlässig, wenn ein `Uri`
verwendet wird, wo ein `Int` erwartet wurde.

:::warning{title="Der Inhalt wird nicht validiert"}
Offensichtlich ungültige Inhalte werden von **jedem** Tag akzeptiert. Die gesamte Probe besteht aus drei Dateien und begleitet die
Aussage, damit Sie sie selbst erneut ausführen können:

```verum
// bad.vr — jedes Literal unten ist für seinen Tag unsinnig
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr` beendet sich mit **0** ohne jede Diagnose. Das Ersetzen jedes
Literals durch ein wohlgeformtes endet ebenfalls mit 0, was für sich genommen
nichts beweisen würde — ein Prüfer, der die Datei ignoriert, würde ebenfalls zweimal 0 liefern.
Daher enthält die Probe eine dritte Datei, die FEHLSCHLAGEN MUSS:

```verum
// mustfail.vr — die Kontrollprobe
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

Diese Kontrollprobe erfüllt zwei Aufgaben. Sie zeigt, dass der Prüfer diese Datei tatsächlich liest,
und sie zeigt, dass der Tag dem Literal TATSÄCHLICH einen Typ zuweist — `Uri`, nicht `Text`.
Der Typ wird zugewiesen; lediglich der Inhalt bleibt ungeprüft. Ein fehlerhaftes
Literal ist heute also kein Kompilierfehler; rechnen Sie mit dem Fehlschlag dort, wo Sie
den Wert verarbeiten.
:::

## Warum getaggte Literale? {#why-tagged-literals}

Ein schlichtes `Text` verrät dem Compiler nichts über die Struktur der Bytes,
die es trägt. Getaggte Literale verknüpfen eine **Grammatik** mit einem **Ergebnistyp**:

| Sie schreiben                          | Sie erhalten       | Validiert durch                |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | JSON5-toleranter Parser        |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | SQL-Grammatik                  |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | Regex-Compiler                 |
| `url#"https://example.com/path"`       | `Uri`              | URL-Parser (RFC 3986)          |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | ISO-8601-Parser                |
| `ip#"2001:db8::1"`                     | `IpAddr`           | IPv4/IPv6-Parser               |
| `ver#"1.2.3-rc.4"`                     | `Version`          | Semantic-Versioning-Parser     |

Die entscheidende Eigenschaft: Ein fehlerhafter Wert **kann** in einem Verum-Programm
**nicht existieren**. Validatoren laufen, bevor überhaupt Code generiert wird.

## Die vollständige Tag-Registrierung {#the-full-tag-registry}

Die Grammatik gruppiert Tags nach Kategorien. Jede unten aufgeführte Kategorie wird
vom Compiler akzeptiert; benutzerdefinierte Tags greifen auf benutzerdefinierte Makros zurück.

### Datenaustausch {#data-interchange}

Ergebnistypen, geprüft durch Übergabe jedes Literals an einer Stelle, an der ein `Int`
erforderlich ist, und Ablesen des vom Compiler genannten Typs:

```verum
json#"..."     → Json
json5#"..."    → Text            // KEIN eigener Typ — siehe unten
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` ist der Sonderfall: Es erzeugt einfaches `Text`, ist also nur eine alternative
Schreibweise und bietet keine der Typdisziplinen der anderen. Wenn
Sie Unterstützung durch den Typprüfer wünschen, schreiben Sie `json#`.

`json#` implementiert eine **tolerante** Grammatik — nahe an JSON5:

```verum
let cfg = json#"""
    {
        name: "verum",       // Schlüssel ohne Anführungszeichen
        features: [
            "refinement",
            "dependent",     // abschließendes Komma erlaubt
        ],
        /* Blockkommentare erlaubt */
        quoted_ok: 'einfache Anführungszeichen ebenfalls',
    }
""";
```

Das Beispiel mit der toleranten Grammatik oben zeigt, wofür der Tag *gedacht* ist; beachten Sie aus dem
Warnhinweis am Anfang dieser Seite, dass der Inhalt heute tatsächlich nicht gegen
diese Grammatik geprüft wird, sodass auch ein Inhalt, der überhaupt kein JSON ist,
kompiliert.

### Abfragesprachen {#query-languages}

```verum
sql#"..."      → SqlQuery        // SQL-92 mit gängigen Erweiterungen
gql#"..."      → GraphQLDoc      // Alias: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

SQL-Literale nehmen an *strukturierter Abfragetypisierung* teil: Der Compiler
inferiert die Parametertypen und die Form der Ergebniszeilen aus den
Bind-Variablen der Abfrage.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### Musterabgleich {#pattern-matching}

```verum
rx#"..."       → Regex           // Alias: re#, regex#
glob#"..."     → GlobPattern     // Shell-artiges Globbing
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

Regex-Literale werden zur Kompilierzeit validiert. Sie werden **nicht** in
einen regulären Ausdruck kompiliert — siehe die Gefahrenbox auf
[cookbook/regex](/de/docs/cookbook/regex), die misst, was `rx#"..."`
heute tatsächlich tut. Ihre öffentliche API ist
[`text/regex`](/de/docs/stdlib/text).

:::danger{title="Zehn der achtzehn Formen auf dieser Seite benennen einen Typ, der nicht existiert"}

Bestandsaufnahme über jeden in `core/` deklarierten Typ, wobei Kommentare
entfernt wurden, damit ein Name darin nicht fälschlicherweise für eine Deklaration gehalten wird:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nichts
```

Nicht vorhanden: `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` →
`DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` →
`MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` →
`Urn`, `xpath` → `XPathExpr`.

Vorhanden und als Typen nutzbar: `Regex`, `GlobPattern`, `JsonPath`,
`JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration` und `ShellCommand`.
Im Gegensatz zu den übrigen Tags — die zur Laufzeit derzeit eine einfache
Zeichenkette speichern, sodass Methodenaufrufe gegen `Text` dispatcht werden —
wird **`sh#"..."` direkt in `core.shell.command.ShellCommand` abgesenkt**
(`ShellCommand.new(...)`), mit automatischem POSIX-Escaping für `${expr}` über
`Escaper.posix` und expliziten unescapten Einfügungen `$unsafe{expr}` sowohl in
Stufe 0 als auch in Stufe 1 AOT (siehe
[Skriptmodus → `sh#`-Literale](/de/docs/getting-started/script-mode#top-level-statements)).
Für die anderen Tags dokumentiert die Regex-Seite das derzeitige
Klartext-Verhalten.

Die beiden Hälften des Compilers widersprechen sich zudem bei `url#`: Eine Tabelle
nennt `Url`, eine andere `Uri`, und `Uri` ist nirgendwo deklariert — der
Prüfer meldet eine fehlende Methode „for type `Uri`“ auf einem Typ, der
nicht existiert.

Mit Ausnahme von `sh#"..."` betrachten Sie das folgende Tag-Verzeichnis als die
vorgesehene Oberfläche und konstruieren typisierte Werte bei der Ausführung über
den eigenen Konstruktor des jeweiligen Typs.
:::

### Bezeichner {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // generischer URI (Obermenge von URL)
email#"..."    → EmailAddress    // RFC 5321 Lokalteil+Domain
path#"..."     → Path            // Dateisystempfad, plattformabhängig
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### Zeitangaben {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

Aliase: `date#`, `time#`, `datetime#`. Der Compiler disambiguiert
`d#"..."` durch Inspektion des Inhalts — eine explizite Artangabe ist nicht nötig.

### Netzwerk {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 oder v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### Versionierung, Kodierung {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // Alias: semver#
b64#"SGVsbG8="                → Bytes         // Base64-validiert
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // Prozent-kodiert → Text
```

### Strukturiert {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // zeilenorientierte Matrix
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### Code / Skript {#code-script}

```verum
sh#"..."                      → ShellCommand  // POSIX-Escaping `${expr}` + `$unsafe{expr}`-Einfügung
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // formale Spezifikation
```

### Wissenschaftlich {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## Interpolation: `${expr}` in getaggten Literalen {#interpolation-expr-inside-tagged-literals}

Getaggte Literale unterstützen Ausdrucksinterpolation mit **Capture-sicherer**
Substitution. Die Escape-Sequenz lautet immer `${expr}` — ein einzelnes `$` ist wörtlich.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

Das erzeugte SQL ist **parametrisiert** — es findet keine Zeichenkettenkonkatenation
statt. `${table}` wird vom SQL-Validator als Bezeichnerposition interpretiert;
`${id}` wird als Parameter inferiert. Auf diese Weise unterbinden getaggte
Literale Injection-Angriffe: Der Validator, nicht der Programmierer,
entscheidet, wo Einsetzungen sicher sind.

Für JSON:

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

Der JSON-Validator verlangt `${...}`-Einsetzungen an Stellen, an denen ein JSON-Wert
erwartet wird; das Einsetzen roher Bytes an einer Schlüsselposition ist ein Fehler:

```verum
// Fehler: ${user.field_name} an einer JSON-Schlüsselposition
let bad = json#"{\"${user.field_name}\": 1}";
```

## Einfache vs. dreifache Anführungszeichen {#single-vs-triple-quotes}

| Form                 | Escapes? | Mehrzeilig? | Verdopplungsregel für `"""` |
|----------------------|----------|-------------|-----------------------------|
| `tag#"..."`          | ja       | nein        | entfällt                    |
| `tag#"""..."""`      | nein     | ja          | `""""..."""" `              |

Inhalt in dreifachen Anführungszeichen ist **roh** — kein `\n`, kein `\t`. Die einzige Escape-Regel ist
die Vierfach-Anführungszeichen-Regel: `"""` im Inhalt wird als `""""` geschrieben.

```verum
let literal = rx#""""bar"""";   // Regex, der auf die Zeichenkette bar""" passt
```

Interpolation (`${expr}`) funktioniert sowohl in der einfachen als auch in der dreifachen Form.

## Benutzerdefinierte Tags {#custom-tags}

Die Tag-Registrierung ist für die Validatoren des Compilers geschlossen, aber offen für
Benutzercode. Ein benutzerdefiniertes Makro (`meta fn foo`), dessen Name einem
unbekannten Tag entspricht, fängt das Literal zur Parse-Zeit ab:

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // KDL zur Kompilierzeit parsen, ein KdlDoc ausgeben
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Regeln für benutzerdefinierte Tags:

1. Das Makro **muss** als `meta fn` deklariert sein und einen `TokenStream` zurückgeben.
2. Der Makroname ist der Tag.
3. Der Rumpf erhält den Inhalt des Literals als `tt` (Token-Tree — rohe
   UTF-8-Bytes gekapselt).
4. Validierungsfehler werden über `@error(...)` gemeldet; die Kompilierung
   bricht mit der Diagnose des Makros ab.

## Getaggte Literale im Typsystem {#tagged-literals-in-the-type-system}

Der Ergebnistyp eines getaggten Literals interagiert mit dem gesamten Typsystem:

```verum
// Verfeinertes getaggtes Literal:
let even: Int { self % 2 == 0 } = 42;

// Ein Regex mit verfeinerter Länge (Kompilierzeit):
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Getaggte Literale im const-Kontext:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

Verfeinerungen des Ergebnisses werden nach der Validierung geprüft.

## Zusammenspiel mit `@verify` {#interaction-with-verify}

Getaggte Literale sind besonders wertvoll für SMT-verifizierten Code:

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

Der reguläre Ausdruck wird einmal zur Verifikationszeit kompiliert. Die SMT-Engine
schließt über die Mustermenge, nicht über beliebige Zeichenketten.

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

- **[Syntax](/de/docs/language/syntax#tagged-literals)** — die lexikalische Registrierung.
- **[Metaprogrammierung](/de/docs/language/meta/overview)** — benutzerdefinierte Tags definieren.
- **[`text/regex`](/de/docs/stdlib/text)** — die `Regex`-API.
- **[Sicherheit](/de/docs/guides/security)** — getaggte Literale als Schutzmaßnahme
  gegen Injection.
