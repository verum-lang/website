---
sidebar_position: 8
title: Literal-Handler
description: 'Getaggte Literale (sql#"..."), suffigierte Literale (42_px), Interpolations-Handler und wie Sie eigene Handler registrieren.'
locale: "de"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "341511ea5ef1738e"
slug: "/de/docs/language/meta/literal-handlers"
---

# Literal-Handler {#literal-handlers}

Ein Literal-Handler ist eine Meta-Funktion, die den Rohtext eines
Literals entgegennimmt und einen `TokenStream` zurückgibt. Verums
Literalsystem baut vollständig auf diesem Primitiv auf. Es gibt keine
fest einprogrammierte Liste „besonderer“ Literalformen – `sql#"..."`,
`json#"..."`, `rx#"..."`, `42_px`, `3.14_ft` und alles Weitere sind
benutzererweiterbar und werden durch gewöhnliche Meta-Funktionen
implementiert, an die der Compiler gezielt delegiert.

Diese Seite ist die vollständige Referenz für die drei Kategorien von
Literal-Handlern: **getaggte Literale**, **suffigierte Literale** und
**Interpolations-Handler**. Die vierte Form – kontextadaptive
Literale – ist eine Komposition der ersten drei und wird am Ende
behandelt.

## Warum Literal-Handler {#why-literal-handlers}

Die Motivation: Domänenspezifische Daten im Programmquelltext wirken als
opake Zeichenketten fehl am Platz.

```verum
// Ohne Handler – alles ist Text, jeder Fehler tritt erst zur Laufzeit auf:
let q: Text = "SELECT * FROM users WHERE id = ?";
let re: Text = r"^[a-z]+@[a-z]+\.[a-z]+$";
let width: Int = 120;   // sind das Pixel, Prozent, Spalten?

// Mit Handlern – zur Kompilierzeit typisiert, zur Kompilierzeit validiert:
let q = sql#"SELECT * FROM users WHERE id = :id";   // SqlQuery<[id: Int]>
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";             // CompiledRegex
let width = 120_px;                                 // Pixels
```

Der Literaltext wird zur Kompilierzeit geparst, präzise typisiert, und
jeder Syntaxfehler erscheint als Kompilierfehler, der direkt in das
Literal zeigt. Zur Laufzeit wird die geparste Repräsentation mitgeführt,
nicht die Zeichenkette.

## Getaggte Literale {#tagged-literals}

Form: `tag#"content"` (einzeilig) oder `tag#"""content"""` (mehrzeilig).
Der Tag ist ein Bezeichner, der einen registrierten Handler benennt; der
Inhalt ist der Text zwischen den Begrenzern.

### Einen Handler registrieren {#registering-a-handler}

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

### Verwendung {#usage}

```verum
let q = sql#"SELECT id, name FROM users WHERE id = :id AND active = :active";
// q hat den Typ SqlQuery<[id: Int, active: Bool]>
// Kompilierzeitfehler:
//   - Fehlerhaftes SQL
//   - Spalte/Tabelle nicht im Schema (sofern der Schema-Kontext verfügbar ist)
//   - Bind-Parameter ohne zugehörige Verum-Bindung
```

### Mehrzeilige Form {#multi-line-form}

```verum
let html = html#"""
    <div class="card">
      <h2>{title}</h2>
      <p>{body}</p>
    </div>
"""
```

Der Handler erhält den Rohinhalt mit entfernter führender Einrückung
bis zur minimalen gemeinsamen Einrückung, was den gängigen Erwartungen an
eine saubere Formatierung entspricht.

### Standardmäßig mit dem Compiler ausgelieferte getaggte Literale {#standard-tagged-literals-shipped-with-the-compiler}

| Tag       | Geparst als                         | Handler-Quelle        |
|-----------|-------------------------------------|-----------------------|
| `sql#`    | `SqlQuery<Params>`                  | `core.tagged.sql`     |
| `rx#`     | `CompiledRegex`                     | `core.tagged.regex`   |
| `json#`   | `JsonValue` (validiert)             | `core.tagged.json`    |
| `uri#`    | `Uri` (RFC-3986-validiert)          | `core.tagged.uri`     |
| `time#`   | `Instant` / `Duration` (RFC 3339)   | `core.tagged.time`    |
| `html#`   | `HtmlFragment`                      | `core.tagged.html`    |
| `css#`    | `CssRule`                           | `core.tagged.css`     |
| `shell#`  | `ShellCommand` (mit Maskierung)     | `core.tagged.shell`   |
| `path#`   | `Path` (validiert, ohne `..`)       | `core.tagged.path`    |
| `email#`  | `EmailAddress` (RFC 5322-lite)      | `core.tagged.email`   |
| `uuid#`   | `Uuid`                              | `core.tagged.uuid`    |
| `ipv4#`   | `Ipv4Addr`                          | `core.tagged.net`     |
| `ipv6#`   | `Ipv6Addr`                          | `core.tagged.net`     |
| `cidr#`   | `CidrBlock`                         | `core.tagged.net`     |
| `hex#`    | `Bytes` (hex-dekodiert)             | `core.tagged.bytes`   |
| `base64#` | `Bytes` (Base64-dekodiert)          | `core.tagged.bytes`   |

Der vollständige Quellcode für jeden Handler wird in `core.tagged.*`
mitgeliefert. Ein Projekt kann einen getaggten Handler ersetzen, indem
es einen Handler mit demselben Tag in einem Geltungsbereich höherer
Priorität definiert; siehe **Prioritätsauflösung** weiter unten.

### Kontextanforderungen {#context-requirements}

Getaggte Handler können zusätzliche Kontexte benötigen:

- Reine Textvalidierung (`rx#`, `email#`, `uuid#`) benötigt nur
  `AstAccess` + `CompileDiag`.
- Schemabewusste Handler (`sql#` gegen ein typisiertes Schema, `json#`
  gegen ein JSON-Schema) benötigen `Schema`.
- Handler, die externe Ressourcen lesen (z. B. ein `import#"..."`-Handler,
  der ein Schema von der Festplatte lädt), benötigen `BuildAssets`.

Die `using [...]`-Klausel des Handlers deklariert diese auf dieselbe
Weise wie jede andere Meta-Funktion.

## Suffigierte Literale {#suffixed-literals}

Form: `value_suffix` – ein numerisches Literal, unmittelbar gefolgt von
einem Unterstrich und einem Bezeichner. Das Suffix benennt einen
registrierten Handler.

### Einen Handler registrieren {#registering-a-handler-1}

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

### Verwendung {#usage-1}

```verum
let width: Pixels = 120_px;       // → Pixels(120)
let height: Pixels = 1080_px;     // → Pixels(1080)
let scale: Pixels = 1.5_px;       // Kompilierfehler – nicht ganzzahlig
```

### Standardmäßig suffigierte Literale {#standard-suffixed-literals}

Einheitenliterale werden in `core.units` mitgeliefert:

| Suffix-Familie      | Beispiele                                           | Typ                        |
|---------------------|-----------------------------------------------------|----------------------------|
| Länge               | `120_px`, `2_cm`, `100_mm`, `10_m`, `2.4_km`        | `Length<UnitKind>`         |
| Zeit                | `500_ms`, `30_s`, `5_min`, `2_h`, `7_days`          | `Duration<UnitKind>`       |
| Datengröße          | `1024_B`, `128_KiB`, `2_MiB`, `4_GiB`               | `DataSize<UnitKind>`       |
| Speicherfrequenz    | `100_Hz`, `2_kHz`, `5_MHz`, `3_GHz`                 | `Frequency<UnitKind>`      |
| Winkel              | `90_deg`, `3.14_rad`, `100_gon`                     | `Angle<UnitKind>`          |
| Prozent / Verhältnis| `50_pct`, `0.5_ratio`                               | `Percent` / `Ratio`        |
| Währung             | `100_usd`, `99.99_eur`, `150_gbp`                   | `Money<Currency>`          |

Einheitenarithmetik ist typgeprüft: `2_km + 500_m` ist gültig,
`2_km + 500_ms` ist ein Typfehler. Das vollständige Einheiten-Protokoll
befindet sich im Abschnitt `core.units` der Standardbibliothek.

### Verfeinerungsbewusste Suffix-Handler {#refinement-aware-suffix-handlers}

Ein Suffix-Handler kann einen Verfeinerungstyp ausgeben:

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

// Verwendung:
let p = 8080_port;        // Port { 1 <= self && self <= 65535 }
let bad = 70000_port;     // Kompilierfehler: außerhalb des gültigen Bereichs
```

## Interpolations-Handler {#interpolation-handlers}

Ein Format-Literal – geschrieben mit dem Präfix `f"..."` oder einem
Präfix für einen Interpolations-Handler – kann von einem Handler
geparst werden statt vom Standard-Formatierer. Auf diese Weise erhalten
`log.info(level"message {x}")` oder `assert(invariant"x > 0 && x < n")`
eine domänenspezifische Semantik.

### Einen Handler registrieren {#registering-a-handler-2}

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

### Verwendung {#usage-2}

```verum
let id = 42;
let user = sql"SELECT * FROM users WHERE id = {id} AND active = true";
// Kompiliert zu einem Prepared Statement mit id als erstem gebundenen
// Parameter. SQL-Injection ist konstruktionsbedingt unmöglich.
```

### `InterpPart` {#interppart}

Der Handler erhält eine Liste von Teilen:

```verum
type InterpPart is
    | Literal(Text)           // ein Abschnitt aus Klartext zwischen geschweiften Klammern
    | Interpolated(ExprAst);  // der Inhalt einer {expr}-Gruppe
```

Der Standard-Handler `f"..."` verkettet die Teile über das
`Display`-Protokoll; ein benutzerdefinierter Handler kann mit den
Teilen beliebig verfahren.

### Häufige Interpolations-Handler {#common-interpolation-handlers}

| Präfix       | Zweck                                                | Handler-Quelle      |
|--------------|------------------------------------------------------|---------------------|
| `f"..."`     | Standard-Formatierer – `Display` pro Teil            | `core.fmt`          |
| `sql"..."`   | Vorbereitetes SQL; interpolierte Werte werden Bind-Parameter | `core.tagged.sql`   |
| `html"..."`  | HTML; interpolierte Werte HTML-maskiert              | `core.tagged.html`  |
| `shell"..."` | Shell-Befehl; interpolierte Werte Shell-maskiert     | `core.tagged.shell` |
| `log"..."`   | Strukturierter Log-Eintrag mit extrahierten Feldern  | `core.tagged.log`   |
| `path"..."`  | Pfad; interpolierte Werte pfad-maskiert              | `core.tagged.path`  |

Die sicherheitssensiblen Handler (`sql`, `html`, `shell`, `path`) führen
die Maskierung automatisch zur Kompilierzeit durch. Sie sind der
Hauptgrund, warum Interpolations-Handler existieren – sie schließen eine
ganze Klasse von Injection-Schwachstellen konstruktionsbedingt aus.

## Kontextadaptive Literale {#context-adaptive-literals}

Die Komposition von getaggten und interpolierten Literalen mit Schema-
bzw. Kontextbewusstsein. Beispiel: `color#"red"` wird in einem
`@ColorTheme(Dark)`-Kontext anders aufgelöst als in einem
`@ColorTheme(Light)`-Kontext und wählt jeweils den zum Theme passenden
Farbton.

```verum
@context_adaptive_literal("color")
pub meta fn color(content: Text, span: Span)
    -> TokenStream
    using [ProjectInfo, AstAccess, CompileDiag]
{
    // Features sind in ProjectInfo BOOLESCH — `is_feature_enabled`,
    // `enabled_features`, `default_features`. Es gibt keine
    // Schlüssel-Wert-Abfrage, daher ist ein Theme ein Flag, und sein
    // Fehlen ist der Standardfall und kein zu meldender Fehler.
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

## Prioritätsauflösung {#priority-resolution}

Mehrere Cogs in einem Abhängigkeitsgraphen können Handler für dasselbe
Tag oder Suffix definieren. Der Compiler löst dies mit einer
deterministischen Priorität auf:

1. **Handler des aktuellen Cog** schlagen importierte Handler.
2. Unter den Importen schlagen **explizite Importe** (`mount core.tagged.sql;`)
   transitive Re-Exporte.
3. Gleichstände werden alphabetisch nach Cog-Namen aufgelöst, wobei der
   Konflikt als Linter-Warnung protokolliert wird, die beide Kontrahenten
   nennt.

Ein Projekt kann einen Handler zum Cog-weiten Standard erklären, indem es
ihn unter `core.tagged.*` re-exportiert oder ihn unter
`[meta.tagged_literals]` in `verum.toml` aufführt.

## Sicherheitsattribute {#safety-attributes}

Interpolations-Handler, die vom Benutzer kontrollierte Eingaben
entgegennehmen, sollten ihre Sicherheitsklasse dokumentieren. Die
konventionellen Attribute sind:

| Attribut  | Bedeutung                                                      |
|-----------|----------------------------------------------------------------|
| `@safe`   | Standard. Der Handler maskiert oder lehnt unsichere Eingaben ab. |
| `@unsafe` | Der Handler kann Eingaben wörtlich ausgeben. Warnung bei Verwendung. |

Ein Handler ohne Sicherheitsattribut wird konventionell als `@safe`
behandelt, wenn er selbst eine reine Maskierung auf Zeichenkettenebene
durchführt, und als `@unsafe`, wenn er irgendeinen interpolierten Wert
wörtlich ausgibt. Sicherheitssensitive Projekte können die Warnung über
fehlende Sicherheitshinweise in `verum.toml` unter `[lint]` zu einem
Fehler hochstufen.

## Debuggen von Literalen {#debugging-literals}

:::note{title="Nicht implementiert"}

`--show-expansions` ist kein Flag, das `verum build` oder `verum check`
heute akzeptiert – beide antworten mit `error: unexpected argument
'--show-expansions' found`. Der folgende Abschnitt beschreibt das
geplante Werkzeug.

:::

Die Übergabe von `--show-expansions` an `verum build` (oder `verum check`)
gibt die Form nach der Expansion jedes getaggten und interpolierten
Literals im Build aus, sodass Sie genau ablesen können, was der Handler
erzeugt hat.

## Siehe auch {#see-also}

- **[Getaggte Literale (Sprachseite)](/de/docs/language/tagged-literals)**
  – die benutzerseitige Dokumentation des Standardsatzes.
- **[Makroarten](./macro-kinds)** – wie sich Literal-Handler in die
  vier Makroformen einfügen.
- **[Token-Stream-API](./token-api)** – `InterpPart`, `Literal`,
  `Span`.
- **[Kompilierungsmodell](./compilation-model)** – wann die
  Literal-Expansion ausgeführt wird.
- **[Diagnosen](./error-codes)** – wie Diagnosen von Literal-Handlern
  strukturiert sind.
