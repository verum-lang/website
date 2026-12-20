---
sidebar_position: 8
title: "Literal-Handler"
description: 'Getaggte Literale zur Kompilierzeit (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`), getaggte Interpolation (`${expr}`), `@tagged_literal` und `@interpolation_handler`.'
locale: "de"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/de/docs/language/meta/literal-handlers"
---

# Literal-Handler {#literal-handlers}

Verum validiert domänenspezifische Literale bereits zur Kompilierzeit, statt
SQL-Abfragen, reguläre Ausdrücke, Datumsangaben, URIs, JSON-Dokumente oder
Shell-Befehle als ungeprüfte `Text`-Zeichenketten zu belassen.

Die Grammatik (`grammar/verum.ebnf`) unterstützt:

- **Getaggte Literale** — `tag#"content"` (einfache Zeichenkette mit
  Escape-Sequenzen) und `tag#"""content"""` (rohe mehrzeilige Zeichenkette).
- **Getaggte interpolierte Literale** — `tag#"prefix ${expr} suffix"` und
  `tag#"""... ${expr} ..."""`, die domänenspezifisches Parsen zur Kompilierzeit
  mit sicherer `${expr}`-Interpolation kombinieren.
- **Format-Zeichenketten und sichere Interpolations-Handler** — das integrierte
  `f"..."` / `fmt"..."` sowie benutzerdefinierte Handler, die mit
  `@interpolation_handler("name")` deklariert werden.

## Warum Literal-Handler {#why-literal-handlers}

```verum
// Ohne getaggte Literale — einfacher Text, Fehler zeigen sich erst zur Laufzeit:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Mit getaggten Literalen — zur Kompilierzeit geparst und validiert:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Syntaxfehler innerhalb eines getaggten Literals werden zur Kompilierzeit mit der
Quelltextspanne des Literals gemeldet.

## Getaggte Literale {#tagged-literals}

Syntax (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Mehrzeilige Form {#multi-line-form}

Dreifache Anführungszeichen `"""..."""` sind rohe mehrzeilige Zeichenketten
(ohne Backslash-Escape-Verarbeitung; schreiben Sie `""""` für ein literales
dreifaches Anführungszeichen), erlauben aber in getaggten interpolierten
Literalen weiterhin `${expr}`-Interpolation:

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

### Integrierte getaggte Literale des Compilers {#built-in-tagged-literals-shipped-with-the-compiler}

Der Compiler registriert diese integrierten Parser für getaggte Literale vorab
in `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`):

| Tag(s) | Geparste Repräsentation | Beschreibung |
|--------|-------------------------|--------------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix-Zeitstempel) | ISO-8601-Datum / -Zeitstempel (z. B. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (Nanosekunden) | Dauer-Literal (z. B. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Zur Kompilierzeit validierter regulärer Ausdruck |
| `interval#` | `Interval` | Numerisches Intervall mit inklusiven/exklusiven Grenzen (z. B. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Gleitkomma-Matrix in zeilenweiser Anordnung (z. B. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Nach RFC 3986 validierte URI / URL |
| `email#` | `Email` | Validierte E-Mail-Adresse |
| `uuid#`, `guid#` | `Uuid` | Validierte, normalisierte UUID |
| `json#` | `Json` | Zur Kompilierzeit validierter JSON-Wert |
| `xml#` | `Xml` | Zur Kompilierzeit validiertes XML-Dokument |
| `yaml#`, `yml#` | `Yaml` | Zur Kompilierzeit validiertes YAML-Dokument |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Zur Kompilierzeit validiertes SQL mit Dialekt-Tag, `${expr}`-Parameterslots und 64-Bit-Anweisungs-Fingerprint |
| `sh#` | `ShellCmd` | Shell-Befehlsvorlage, abgesenkt auf `core.shell.exec.sh()` mit automatischem Escaping von `${expr}` über `core.shell.escape.Escaper.posix` (`$unsafe{...}` umgeht das Escaping innerhalb von `unsafe`) |

Darüber hinaus wird `contract#"..."` in der Grammatik für formale
Verifikationsvertrags-Annotationen erkannt.

### Registrierung eines benutzerdefinierten `@tagged_literal`-Handlers {#registering-a-custom-taggedliteral-handler}

Benutzerdefinierte Handler für getaggte Literale werden in Pass 1
(`MetaRegistryPhase`) registriert, indem `@tagged_literal("tag")` an eine
`meta fn` angehängt wird. Die Registry-Phase validiert, dass der Handler:

1. Als `meta fn` deklariert ist.
2. **Genau einen Parameter** entgegennimmt (den Literaltext).
3. Einen expliziten Rückgabetyp deklariert.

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

:::note{title="Aktueller Dispatch für benutzerdefinierte `@tagged_literal`-Handler"}

Die oben aufgeführten integrierten Tags führen vollständige Kompilierzeit-Parser
in `LiteralRegistry` aus. Benutzerdefinierte `@tagged_literal("tag")`-Handler
werden in Pass 1 validiert und in `LiteralRegistry` registriert, während der
Kompilierzeitaufruf beliebiger benutzerdefinierter Verum-Handler-Funktionen
derzeit `ParsedLiteral::Custom` erzeugt, statt den Benutzerrumpf inline
auszuführen.

:::

## Interpolations-Handler {#interpolation-handlers}

Die integrierte Zeichenketten-Interpolation verwendet `f"Hello {name}"` (oder
`fmt"..."`) und formatiert jedes `{expr}` über `Display` mit optionalen
Formatspezifizierern (`{val:.2}`).

Für domänenspezifische sichere Interpolation (etwa parametrisierte Abfragen
oder automatisch maskiertes Markup) unterstützt Pass 1 (`MetaRegistryPhase`)
`@interpolation_handler("name")` an einer `meta fn` mit zwei Parametern:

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

Für SQL- und Shell-Vorlagen in normalem Code empfiehlt sich heute die Verwendung
der integrierten getaggten interpolierten Formen
`sql#"SELECT * FROM users WHERE id = ${id}"` und `sh#"ls -la ${dir}"`, die das
Parsen zur Kompilierzeit, die Parametrisierung und das POSIX-Escaping direkt im
Compiler durchführen.

## Sicherheitsannotationen des Linters (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

Der Meta-Linter (`crates/verum_compiler/src/meta/linter/`) analysiert
`meta fn`-Handler — einschließlich Interpolations-Handlern — auf Injection-
und Sicherheitsrisiken (SQL-Injection, Command-Injection, Path-Traversal,
unmaskierte Zeichenkettenverkettung oder Formatierung externer Eingaben):

- `@safe` sichert zu, dass der Handler alle Sicherheitsprüfungen des
  Meta-Linters besteht; wird ein unsicheres Muster gefunden, gibt der Linter
  einen harten Fehler aus.
- `@unsafe` kennzeichnet einen Handler, der absichtlich unmaskierte Eingaben
  ausgibt; Aufrufstellen geben Warnungen aus.
- Ein unannotierter Handler mit erkannten unsicheren Mustern erhält eine
  Warnung und wird automatisch als `@unsafe` markiert.

## Zusammengesetzte und kontextadaptive Literale {#composite-and-context-adaptive-literals}

Die Grammatik (`grammar/verum.ebnf` §1.5.4) definiert außerdem syntaktische
Produktionen für zusammengesetzte Literale (`ident#"..."`, `ident#(...)`,
`ident#[...]`, `ident#{...}`) sowie bloße kontextadaptive Literale (`#RRGGBB` /
`#RRGGBBAA`-Hex-Farbliterale, `@ident`, `$ident`). Benutzerdefinierte
Registrierungsattribute wie `@suffixed_literal` oder `@context_adaptive_literal`
sind nicht Teil der Attribut-Registry des Compilers; verwenden Sie für
Domäneneinheiten die oben genannten integrierten getaggten Literale oder
gewöhnliche typisierte Konstruktoren (`Duration.from_millis(500)`,
`Money.from_cents(...)`).

## Siehe auch {#see-also}

- **[Getaggte Literale (Sprachseite)](/de/docs/language/tagged-literals)** —
  benutzerorientierter Leitfaden zur Literalsyntax von Verum.
- **[Makroarten](./macro-kinds)** — wie sich Literal-Handler in die vier
  Makroformen einfügen.
- **[Token-Stream-API](./token-api)** — `TokenStream`, `Literal`, `MetaSpan`
  und `CompileDiag`.
- **[Kompilierungsmodell](./compilation-model)** — Pass-1-Registrierung und
  Sandbox-Regeln.
- **[Diagnosen](./error-codes)** — Meta-Fehlercodes und Linter-Hinweise.
