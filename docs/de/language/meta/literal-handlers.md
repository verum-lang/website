---
sidebar_position: 8
title: "Literal-Handler"
description: 'Getaggte Literale (sql#"...", rx#"...", json#"...", sh#"..."), LiteralRegistry-Parser, getaggte Interpolation (${expr}), @tagged_literal und @interpolation_handler.'
locale: "de"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/de/docs/language/meta/literal-handlers"
---

# Literal-Handler {#literal-handlers}

Verums Literal-Handler-Architektur trennt domänenspezifische Literale —
SQL-Abfragen, reguläre Ausdrücke, Datumsangaben, URIs, JSON-Dokumente und
Shell-Befehle — über nominale Domänentypen und Kompilierzeit-Parser in
`LiteralRegistry` von untypisierten `Text`-Zeichenketten.

Die Grammatik (`grammar/verum.ebnf`) unterstützt:

- **Getaggte Literale** — `tag#"content"` (einfache Zeichenkette mit
  Escape-Sequenzen) und `tag#"""content"""` (rohe mehrzeilige Zeichenkette).
- **Getaggte interpolierte Literale** — `tag#"prefix ${expr} suffix"` und
  `tag#"""... ${expr} ..."""`, die Domänen-Tags mit `${expr}`-Interpolation
  kombinieren.
- **Format-Zeichenketten und sichere Interpolations-Handler** — das integrierte
  `f"..."` / `fmt"..."` sowie benutzerdefinierte Handler, die mit
  `@interpolation_handler("name")` deklariert werden.

:::warning{title="Pipeline-Geltungsbereich: MacroExpansionPhase vs. Standard-CLI"}

Das vollständige Parsen zur Kompilierzeit über `LiteralRegistry::parse_literal`
läuft in `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`) bei
der Verarbeitung von `LiteralKind::Tagged`-Knoten.

Die Standard-CLI-`CompilationPipeline` (`verum check`, `verum run`,
`verum build`) ruft `LiteralRegistry::parse_literal` derzeit **nicht** auf:
Sie führt grundlegende strukturelle Prüfungen zur Parse-Zeit auf `json#` und
`sh#` durch (`verum_fast_parser`), weist in `verum_types` nominale Tag-Typen
zu und senkt `sh#` direkt auf `core.shell.command.ShellCommand.new(...)` mit
POSIX-Escaping (`Escaper.posix`) ab, ohne den Inhalt anderer Tags zu
validieren. Die vollständige Typ-Tabelle und das Lowering-Verhalten der
Standard-CLI finden Sie unter **[Getaggte Literale](/de/docs/language/tagged-literals)**.

:::

## Schnellstart {#quick-start}

Verwenden Sie eingebaute Formatliterale (`f"..."`) und typisierte
Ganzzahlliterale (`0xFF_u8`), die direkt vom Compiler geprüft werden:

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

## Warum Literal-Handler {#why-literal-handlers}

```verum
// Einfacher Text — kein Domänentyp:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Getaggte Literale — nominale Domänentypen, mit LiteralRegistry-Parsern:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Wenn `MacroExpansionPhase` `LiteralRegistry::parse_literal` aufruft, werden
Syntaxfehler innerhalb eines unterstützten getaggten Literals zur Kompilierzeit
mit der Quelltextspanne des Literals gemeldet.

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
(ohne Backslash-Escape-Verarbeitung; eingebettete `"` und `""` sind literal,
und eine Folge von `N >= 3` aufeinanderfolgenden Anführungszeichen schließt das
Literal mit `N - 3` angehängten literalen Anführungszeichen), erlauben aber in
getaggten interpolierten Literalen weiterhin `${expr}`-Interpolation:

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

### Integrierte getaggte Literale in `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`)
registriert diese integrierten Parser für getaggte Literale für
`MacroExpansionPhase` (`verum_compiler::api::compile_with_config`) vorab:

| Tag(s) | `ParsedLiteral`-Variante | Beschreibung |
|--------|--------------------------|--------------|
| `d#`, `date#`, `datetime#` | `DateTime` (Unix-Zeitstempel) | ISO-8601-Datum / -Zeitstempel (z. B. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (Nanosekunden) | Dauer-Literal (z. B. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Validator für reguläre Ausdrücke |
| `interval#` | `Interval` | Numerisches Intervall mit inklusiven/exklusiven Grenzen (z. B. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Gleitkomma-Matrix in zeilenweiser Anordnung (z. B. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | RFC-3986-URI-/URL-Parser |
| `email#` | `Email` | E-Mail-Adressen-Parser |
| `uuid#`, `guid#` | `Uuid` | Normalisierter UUID-Parser |
| `json#` | `Json` | JSON-Parser (in der Standard-CLI zusätzlich zur Parse-Zeit strukturell geprüft) |
| `xml#` | `Xml` | XML-Dokument-Parser |
| `yaml#`, `yml#` | `Yaml` | YAML-Dokument-Parser |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL-Parser mit Dialekt-Tag, `${expr}`-Parameterslots und 64-Bit-Anweisungs-Fingerprint |

Zwei weitere Tags werden außerhalb von `LiteralRegistry::register_builtin_handlers()` behandelt:

- **`sh#`**: nicht in der Handler-Tabelle von `LiteralRegistry` vorab registriert (obwohl es einen `ParsedLiteral::ShellCmd`-Zweig gibt); in der VBC-Codegenerierung (`verum_vbc`) wird es direkt auf `core.shell.command.ShellCommand.new(...)` abgesenkt, wobei `${expr}` automatisch über `core.shell.escape.Escaper.posix` escaped wird (`$unsafe{...}` umgeht das Escaping).
- **`contract#"..."`**: wird in der Grammatik für formale Verifikationsvertrags-Annotationen erkannt.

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

:::note{title="Aktueller Dispatch für integrierte und benutzerdefinierte @tagged_literal-Handler"}

In `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`) führen
die oben aufgeführten integrierten Tags ihre Kompilierzeit-Parser in
`LiteralRegistry` für `LiteralKind::Tagged`-Knoten aus, während
benutzerdefinierte `@tagged_literal("tag")`-Handler während Pass 1 validiert
und registriert werden und derzeit `ParsedLiteral::Custom` erzeugen, statt den
Benutzer-Verum-Rumpf inline auszuführen.

In der Standard-CLI-`CompilationPipeline` (`verum check`, `verum run`,
`verum build`) wird `LiteralRegistry::parse_literal` nicht aufgerufen:
Getaggte Literale erhalten in `verum_types` nominale Typen, grundlegende
strukturelle Prüfungen zur Parse-Zeit laufen für `json#` und `sh#`, und `sh#`
wird direkt auf `ShellCommand.new(...)` abgesenkt. Siehe
**[Getaggte Literale](/de/docs/language/tagged-literals)**.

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

In ausführbarem Code über die Standard-CLI-Pipeline wird `sh#"ls -la ${dir}"`
direkt auf `ShellCommand.new(...)` mit automatischem POSIX-Escaping auf
`${expr}` sowohl auf Stufe 0 als auch im nativen Stufe-1-AOT abgesenkt; das
Parsen der Parameterslots für `sql#"SELECT * FROM users WHERE id = ${id}"` läuft
in `LiteralRegistry` unter `MacroExpansionPhase` (verwenden Sie außerhalb von
`MacroExpansionPhase` parametrisierte Abfrage-APIs in `core.database`, wenn
Abfragen zur Laufzeit ausgeführt werden).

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
