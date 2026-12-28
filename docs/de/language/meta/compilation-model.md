---
sidebar_position: 2
title: Kompilierungsmodell
description: Wie Verums Compiler Metaprogrammierung plant — Mehrpass-Architektur, Meta-Sandbox, Determinismus-Garantien und Ressourcenlimits.
locale: "de"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/de/docs/language/meta/compilation-model"
---

# Das Kompilierungsmodell der Metaprogrammierung {#the-metaprogramming-compilation-model}

Metaprogrammierung ist fest in Verums Kompilierungspipeline eingebaut, statt als
Text-Präprozessor angeflanscht zu werden. Diese Seite erklärt, **wann**
Compile-Time-Code ausgeführt wird, **was** die Sandbox erlaubt und verbietet und
**welche** Ressourcenlimits jede Auswertung absichern.

## Schnellstart {#quick-start}

Berechnen Sie eine ausgerichtete Layout-Konstante während der
Compile-Time-Auswertung und verwenden Sie dieselbe `@const`-Funktion zur
Laufzeit erneut:

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## Das Henne-Ei-Problem {#the-chicken-and-egg-problem}

In einer naiven Single-Pass-Pipeline möchte die Namensauflösung, dass jedes
generierte Element vor ihrer Ausführung existiert, während die Makroexpansion möchte,
dass deklarierte Typen und dateiübergreifende Elemente vor dem Expandieren sichtbar
sind.

Verum vermeidet diesen Konflikt durch ein **Mehrpass-Kompilierungsmodell**, das
Deklarationen über alle Module hinweg registriert, bevor Expansion oder semantische
Prüfung beginnen.

### Durchlauf 1 — Parsen + Registrieren {#pass-1-parse-register}

Quelldateien im Cog werden in ASTs geparst, und die Meta-Registry-Phase
(`crates/verum_compiler/src/phases/meta_registry_phase.rs`) durchsucht
Top-Level-Deklarationen, bevor irgendeine Makroexpansion läuft:

- Registriert `meta fn`-Deklarationen, `@derive_macro("Name")`-Handler,
  `@tagged_literal("tag")`-Handler, `@interpolation_handler("name")`-Handler und
  `@differentiable`-Deklarationen in `MetaRegistry` und `LiteralRegistry`.
- Erfasst `extern`-FFI-Deklarationen, damit die Meta-Sandbox Aufrufe in fremde
  Funktionen zur Kompilierungszeit blockieren kann.
- Prüft auf zirkuläre Abhängigkeiten zwischen Meta-Funktionen (`M005`).

Am Ende von Durchlauf 1 besitzt der Compiler eine dateiübergreifende Sicht auf alle
registrierten Handler — unabhängig von Datei- oder Deklarationsreihenfolge.

### Durchlauf 2 — Makros expandieren {#pass-2-expand-macros}

Anhand der Registries aus Durchlauf 1 expandiert `MacroExpansionPhase`
(`crates/verum_compiler/src/phases/macro_expansion.rs`, eingebunden in
`verum_compiler::api::compile_with_config`) Compile-Time-Konstrukte:

1. Eingebaute Derives erzeugen reguläre `implement`-Blöcke (`verum_compiler::api::compile_with_config` führt `expand_source_derives` für `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow` und `MysqlTypedRow` vor Durchlauf 1 aus; `MacroExpansionPhase` verwendet `DeriveRegistry::new()`, die neben diesen sechs auch `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`, `ShellRender` und `Command` abdeckt, während `Ord` auf dem Projekt-Parse-Pfad in `pipeline/derive_inject.rs` injiziert wird).
2. Tagged Literals (`LiteralKind::Tagged`) werden über `LiteralRegistry`
   geparst und validiert.
3. `MetaLinter` analysiert Meta-Funktionen auf unsichere Muster (`@safe`/`@unsafe`).
4. Quote-Splices werden unter dem Hygienesystem expandiert, gefolgt von einer
   Post-Splice-Hygieneprüfung zum Abfangen versehentlicher Namenserfassungen.

:::note{title="Standard-CLI-Pipeline vs. MacroExpansionPhase"}

Die Standard-CLI-`CompilationPipeline` (`verum check`, `verum run`,
`verum build`) ruft `LiteralRegistry::parse_literal` bei getaggten Literalen
nicht auf: `verum_fast_parser` prüft eine grundlegende Struktur für `json#`
und `sh#`, `verum_types` weist nominale Tag-Typen zu, und `verum_vbc` senkt
`sh#` direkt auf `ShellCommand.new(...)` ab. Siehe
**[Getaggte Literale](/de/docs/language/tagged-literals)** und
**[Literal-Handler](./literal-handlers)** für die genaue Pipeline-Grenze.

:::

### Durchlauf 3 — Semantische Analyse {#pass-3-semantic-analysis}

Nach der Expansion laufen Typinferenz, Verfeinerungsprüfung, CBGR-Analyse,
Kontextprüfung und Verifikation auf dem expandierten AST. Fehlermeldungen und
LSP-Diagnosen arbeiten auf dem expandierten Code mit Quellspannen, die auf die
Ursprungsorte zurückverweisen.

### Dateiübergreifende Auflösung in der Praxis {#cross-file-resolution-in-practice}

```verum
// Datei: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// Datei: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

Da Durchlauf 1 Deklarationen über alle Module hinweg registriert, bevor Durchlauf 2
Attribute expandiert, sehen die Derives von `UserRecord` den Typ `User` ohne manuelle
Dateireihenfolge oder Vorwärtsdeklarationen.

## Die Meta-Sandbox {#the-meta-sandbox}

Da eine `meta fn` innerhalb des Compilers läuft, würden uneingeschränkte I/O, Uhren,
Zufallszahlen oder Subprozesse reproduzierbare Builds und inkrementelles Caching
brechen. Verum erzwingt bei der Compile-Time-Ausführung eine **Sandbox** über
Parsing, statisches Linting und Auswertung hinweg.

### Was die Sandbox erlaubt {#what-the-sandbox-allows}

| Kategorie | Erlaubte Operationen |
|----------|----------------------|
| Reine Berechnung | Gesamte Arithmetik, Logik, Kontrollfluss, Pattern-Matching |
| Sammlungen | `List`, `Map`, `Set`, `Text` |
| Quoting | `quote { ... }`, `QuoteBuilder`, Manipulation von `TokenStream` |
| Reflektion | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| Diagnosen | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| Hygiene | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| Build-Assets | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (projektbezogen, schreibgeschützt) |
| Caching | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| Parallele Meta-Arbeit | `meta async fn` für CPU-gebundene Compile-Time-Arbeit |

### Was die Sandbox verbietet {#what-the-sandbox-forbids}

| Kategorie | Verbotene Operationen | Fehlercode |
|----------|-----------------------|------------|
| Netzwerk-I/O | Sockets, HTTP-Clients, jeglicher Netzwerkaufruf | `M306` |
| Uneingeschränkte Datei-I/O | Jeder Dateisystem-Schreibzugriff oder jeder Lesezugriff außerhalb von `BuildAssets` / Projektwurzel (`..` oder absolute Pfade) | `M306`, `M308` |
| Uhr und Zufälligkeit | Systemuhren, monotone Timer, RNGs | `M301` |
| Prozessstart & FFI | Ausführung von Subprozessen und `extern`-FFI-Aufrufe | `M301` |
| `unsafe`-Blöcke | Rohe Zeiger / `unsafe`-Konstrukte innerhalb von Meta-Code | `M307` |
| Veränderbare globale Zustände | Geteilter veränderbarer globaler Zustand über Aufrufe hinweg | `M301` |

Verbotene Operationen werden statisch oder beim Eintritt in die Auswertung mit einer
Sandbox-Diagnose (`M301`–`M308`) zurückgewiesen.

### Determinismus-Garantien {#determinism-guarantees}

1. **Durch Eingaben bestimmte Ausgabe.** Bei identischen Quell-Token und
   `BuildAssets`-Eingaben erzeugt eine Meta-Funktion bei jedem Build dieselbe Ausgabe.
2. **Cache-fähig.** `MacroState.cache_get` / `cache_set` und der inkrementelle Cache
   des Compilers schlüsseln Ergebnisse anhand von Eingabe-Fingerabdrücken.
3. **Reproduzierbare Builds.** Das Kompilieren desselben Cogs auf verschiedenen
   Maschinen erzeugt identische VBC-Ausgabe und identische Beweis-Metadaten.
4. **Sichere Cog-Verteilung.** Konsumenten können beweis-tragende Cogs verifizieren,
   ohne dem Build-Host des Autors vertrauen zu müssen.

### `BuildAssets` — projektbezogene schreibgeschützte Dateien {#buildassets-project-scoped-read-only-files}

Das Laden von Versionsdateien, Schemata oder statischen Vorlagen nutzt den Kontext
`BuildAssets`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

Von `BuildAssets` erzwungene Regeln:

- Pfade werden relativ zur Projektwurzel oder zu konfigurierten Asset-Verzeichnissen
  aufgelöst; absolute Pfade und `..`-Traversierung werden blockiert (`M308`).
- Symlinks, die außerhalb der Projektwurzel auflösen, werden vor dem Lesen
  abgewiesen.
- Es existiert keine Schreib-API; Meta-Funktionen können das Dateisystem nicht
  verändern.
- Asset-Lesevorgänge integrieren sich in die Abhängigkeitsverfolgung
  (`MacroState.depend_on_file`).

## Asynchrone Meta-Funktionen {#meta-async-functions}

`meta async fn` unterstützt CPU-gebundene parallele Compile-Time-Arbeit (zum Beispiel
das gleichzeitige Verarbeiten unabhängiger Typen oder Schemata):

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

Sandbox-Regeln bleiben innerhalb von `meta async fn` strikt durchgesetzt:
Laufzeit-I/O-Kontexte (`Http`, `FileSystem`, `Database`) sind zur Kompilierungszeit
niemals im Gültigkeitsbereich.

## Der Meta-Linter {#the-meta-linter}

Über harte Sandbox-Prüfungen hinaus analysiert `MetaLinter`
(`crates/verum_compiler/src/meta/linter/`) die Rümpfe von `meta fn` statisch auf
Sicherheits- und Gefährdungsmuster:

- **Sicherheitsmuster (Fehler):** SQL-Injection, Befehls-Injection, Pfad-Traversierung,
  dynamische Codeausführung, unsicherer Speicherzugriff, versteckte I/O, globale
  Mutation und Offenlegung sensibler Daten.
- **Sicherheits- und Leistungswarnungen:** nicht maskierte String-Verkettung oder
  Formatierung mit externen Eingaben, ungeprüfte Casts, mögliche Compile-Time-Panics
  (`panic` / `unwrap`), unbegrenzte Rekursion oder Schleifen, Zugriff auf
  Laufzeit-APIs, nicht-deterministische Operationen und hohe zyklomatische Komplexität.
- **Sicherheitsannotationen:** Eine mit `@safe` annotierte `meta fn` scheitert beim
  Linting, sobald ein unsicheres Muster erkannt wird; eine nicht annotierte Funktion mit
  erkannten unsicheren Mustern erhält eine Warnung und wird automatisch als `@unsafe`
  markiert.

Siehe [Diagnosen](./error-codes) für den vollständigen Diagnosekatalog.

## Ressourcenlimits zur Kompilierungszeit {#compilation-time-resource-limits}

Jeder Meta-Aufruf läuft unter expliziten Ressourcenlimits, die von `ResourceLimiter`
(`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`) durchgesetzt werden:

| Ressource | Sandbox-Standard | Restriktives Profil | Permissives Profil | Fehlercode |
|-----------|------------------|---------------------|--------------------|------------|
| Schleifeniterationen | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| Rekursionstiefe | `1_000` (`DEFAULT_RECURSION_LIMIT = 256` in `core.meta`) | `100` | `10_000` | `M303` |
| Speicherallokation | `100 MB` (`DEFAULT_MEMORY_LIMIT = 64 MB` in `core.meta`) | `10 MB` | `1 GB` | `M302` |
| Ausführungs-Timeout | `30_000 ms` (30 s) | `5_000 ms` (5 s) | `300_000 ms` (5 min) | `M305` |

Eine `meta fn` kann ihre aktiven Limits zur Kompilierungszeit über `MetaRuntime`
(`MetaRuntime.recursion_limit()`, `iteration_limit()`, `memory_limit()`,
`timeout_ms()`) oder pro Stage über `StageInfo` (`stage_recursion_limit()`,
`stage_iteration_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`) abfragen.

Wenn sich ein Makro einem Ressourcenbudget nähert, cachen Sie wiederholte
Teilberechnungen mit `MacroState.memo` / `MacroState.cache_set`, statt auf höhere
Limits zu setzen.

## Beobachtbarkeit {#observability}

Über `CompileDiag` ausgegebene Compile-Time-Diagnosen erscheinen direkt in
`verum build`, `verum check` und dem LSP, und `MetaBench` stellt Compile-Time-Timer
und Speicherzähler innerhalb von Meta-Code bereit. Ein eigenes CLI-Flag zum Ausgeben
des expandierten Quellcodes (wie `--show-expansions`) ist in `verum build` oder
`verum check` derzeit nicht implementiert.

## Siehe auch {#see-also}

- **[Makroarten](./macro-kinds)** — Derive-, Attribut-, funktionsähnliche und
  deklarative Formen.
- **[Quote und Hygiene](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder` und
  Sets-of-Scopes-Hygiene.
- **[Staging](./staging)** — N-stufiges Quoting, `lift` und stufenübergreifende
  Referenzen.
- **[Token-Stream-API](./token-api)** — `TokenStream`, `Token`, `Literal` und
  `MetaSpan`.
- **[Diagnosen](./error-codes)** — jeder vom Meta-Subsystem ausgegebene Code
  (`M0xx`–`M6xx`, `E0410`, `E0441`–`E0446` und `W04xx`).
