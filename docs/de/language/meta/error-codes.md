---
sidebar_position: 9
title: Meta-Diagnosen
description: Vollständige Referenz der Fehlercodes des Meta-Systems (M0xx–M6xx), Fehler bei Meta-Funktionen in Ausdrucksposition (E0410, E0441–E0446), Attributwarnungen (W0400–W0403), Stage-Warnungen (W1000–W1002) und Hinweise des Meta-Linters.
locale: "de"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/de/docs/language/meta/error-codes"
---

# Diagnosen des Meta-Subsystems {#meta-subsystem-diagnostics}

Das Metaprogrammierungs-Subsystem gibt strukturierte Diagnosen über die Standard-
Diagnosepipeline des Compilers aus (`verum build`, `verum check` und der LSP).

Diese Seite dokumentiert jeden Code, der ausgegeben wird von:

1. **Meta-Funktions- & Attributvalidierung** (`crates/verum_error/src/registry.rs`,
   `verum_fast_parser::attr_validation`, `verum_types::infer`) — `E0410`,
   `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002`.
2. **Meta-Evaluator, Sandbox, Quoting und Hygiene**
   (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **Meta-Linter** (`crates/verum_compiler/src/meta/linter/`) — Sicherheits- und
   Gefahrenprüfungen auf Rümpfen von `meta fn`.

## Schnellstart {#quick-start}

Rufen Sie implementierte Meta-Funktionen in Ausdrucksposition (`@file()`,
`@stringify(...)`) auf, deren genaue Stelligkeiten durch die
Compiler-Registry validiert werden:

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## Fehler bei Meta-Funktionen in Ausdrucksposition (`E0410`, `E0441`–`E0446`) {#expression-position-meta-function-errors-e0410-e0441-e0446}

Vor der Typinferenz gegen die zentrale Instanz `verum_ast::meta_fn::REGISTRY`
validiert:

| Code | Bedingung |
|------|-----------|
| `E0410` | Unbekannte Meta-Funktion: `@name(...)` benennt weder eine registrierte Compiler-Meta-Funktion noch `@builtin_*` noch eine im Gültigkeitsbereich liegende `meta`-Deklaration. |
| `E0441` | `@name(...)` benennt ein im Gültigkeitsbereich deklariertes `meta`-Makro, aber die Makroexpansion auf Ausdrucksebene wird noch nicht abgesenkt. |
| `E0442` | `@name(...)` ist mit `Status::Unimplemented` registriert (von der Sprache reserviert, es existiert keine Absenkung). |
| `E0443` | Meta-Funktion mit falscher Anzahl von Argumenten aufgerufen (`Arity`-Verletzung). |
| `E0444` | Meta-Funktionsargument verletzt sein `ArgKind` (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), oder ein kubischer Typmarker wird in Wertposition verwendet. |
| `E0445` | Compile-Time-Fehler, ausgelöst durch den eigenen `@error("...")`-Aufruf des Programms. |
| `E0446` | Meta-Funktion mit Stelligkeit ungleich null ohne Klammern benannt (kann nicht als Wert übergeben werden; in ein Lambda verpacken). |
| `E0000` / `W0000` | Innerhalb einer `meta fn` über die Builtins `compile_error` / `compile_warning` (`using [CompileDiag]`) ausgelöste Diagnose; in Ausdrucksposition verwenden Sie `@error("...")` (`E0445`) oder `@warning("...")`. |

## Warnungen zu Deklarationsattributen, Derives und Stages {#declaration-attribute-derive-and-stage-warnings}

| Code | Kategorie | Bedeutung |
|------|-----------|-----------|
| `W0400` | Attribut | Unbekanntes Attribut (wird im Standard-Validierungsmodus als No-op-Warnung akzeptiert). |
| `W0401` | Attribut | Gültiges Attribut auf einem nicht unterstützten Ziel (Hinweis: `@repr` auf einer Funktion ist ein ausnahmsloser Kompilierungsfehler). |
| `W0402` | Attribut | Widersprüchliche Attribute auf einem Element (z. B. `@cold` + `@hot`) oder unbekanntes Attribut, das im strengen Modus (`allow_unknown = false`) abgelehnt wird. |
| `W0403` | Attribut | Doppeltes, nicht wiederholbares Attribut auf einem Element (z. B. zwei `@verify`- oder zwei `@inline`-Attribute). |
| `W0507` | Derive | `@derive(...)` wurde syntaktisch akzeptiert, erzeugt jedoch für das angeforderte Protokoll auf diesem Typ keine Implementierung. |
| `W1000` | Staging | Stage-Abweichung in einem `quote`-Ausdruck. |
| `W1001` | Staging | Ungenutzte Meta-Stage. |
| `W1002` | Staging | Warnung vor Stage-Herabstufung. |

## Fehlercodes des Meta-Evaluators (`M0xx`–`M6xx`) {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError` (`crates/verum_compiler/src/meta/error.rs`) gliedert
Compile-Time-Auswertungsfehler in sieben nummerierte Familien. Ausgewählte Codes
tragen zudem ein äquivalentes Standard-`E`-Code-Suffix (in Klammern vermerkt) zur
Tooling-Kompatibilität.

### `M0xx` — Kern-Meta-Fehler {#m0xx-core-meta-errors}

| Code | Variante | Bedeutung |
|------|----------|-----------|
| `M001` | `MetaFunctionNotFound` (`E100`) | Meta-Funktion im Gültigkeitsbereich nicht gefunden |
| `M002` | `MetaArityMismatch` | Falsche Anzahl von Argumenten für eine Meta-Funktion |
| `M003` | `TypeMismatch` (`E101`) | Typabweichung in einem Meta-Ausdruck |
| `M004` | `MetaEvaluationFailed` | Allgemeiner Fehler bei der Compile-Time-Auswertung |
| `M005` | `CircularDependency` | Zirkuläre Aufrufabhängigkeit zwischen Meta-Funktionen |
| `M006` | `InvalidMetaStage` | Ungültige Stage-Ebene in `meta(N)` oder `quote(M)` |
| `M007` | `MetaStageMismatch` | Verletzung der Stage-Kohärenz (`current` vs. `target`) |
| `M008` | `MetaFunctionNotPure` | Meta-Funktion hat zur Kompilierungszeit unzulässige Seiteneffekte |

### `M1xx` — Meta-Builtin-Fehler {#m1xx-meta-builtin-errors}

| Code | Variante | Bedeutung |
|------|----------|-----------|
| `M101` | `UnknownBuiltin` | Unbekannter Name eines Meta-Builtins |
| `M102` | `ArityMismatch` | Falsche Anzahl von Argumenten für ein Meta-Builtin |
| `M103` | `TypeMismatchBuiltin` (`E101`) | Argumenttyp stimmt nicht mit der Builtin-Signatur überein |
| `M104` | `BuiltinEvalError` | Ausführung des Meta-Builtins fehlgeschlagen |
| `M105` | `BuiltinNotAvailable` | Builtin ist in der aktuellen Stage nicht verfügbar |
| `M106` | `AssertionFailed` | Zusicherung während der Compile-Time-Ausführung fehlgeschlagen |

### `M2xx` — Meta-Kontext-Fehler {#m2xx-meta-context-errors}

| Code | Variante | Bedeutung |
|------|----------|-----------|
| `M201` | `MissingContext` (`E100/E101`) | Builtin erfordert einen nicht in `using [...]` deklarierten Kontext |
| `M202` | `UnknownContext` (`E100`) | Unbekannter Kontextname in einer `using`-Klausel |
| `M203` | `ContextCapabilityDenied` | Operation durch die Capabilities des aktiven Kontexts verweigert |
| `M204` | `ContextScopeViolation` | Meta-Kontext außerhalb seines gültigen Gültigkeitsbereichs verwendet |
| `M205` | `DuplicateContext` | Derselbe Kontext mehrfach in `using [...]` aufgeführt |

### `M3xx` — Sandbox- und Ressourcenlimit-Fehler {#m3xx-sandbox-and-resource-limit-errors}

| Code | Variante | Bedeutung |
|------|----------|-----------|
| `M301` | `ForbiddenOperation` (`E103`) | Operation in der Meta-Sandbox verboten (Uhr, RNG, Prozessstart, FFI, veränderbare globale Variable) |
| `M302` | `MemoryLimitExceeded` | Speicherbudget überschritten (Sandbox-Standard: `100 MB`) |
| `M303` | `RecursionLimitExceeded` | Rekursionstiefe überschritten (Sandbox-Standard: `1_000`) |
| `M304` | `IterationLimitExceeded` | Budget für Schleifeniterationen überschritten (Sandbox-Standard: `1_000_000`) |
| `M305` | `TimeoutExceeded` | Ausführungszeitbudget überschritten (Sandbox-Standard: `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | Datei- oder Netzwerk-I/O im Meta-Kontext versucht |
| `M307` | `UnsafeNotAllowed` (`E103`) | `unsafe`-Konstrukt im Meta-Kontext versucht |
| `M308` | `PathTraversalBlocked` | Absoluter Pfad, `..`-Traversierung oder ausbrechender Symlink in `BuildAssets` blockiert |

Weichen Sie bei `M301` oder `M306` auf die zugelassene Compile-Time-Alternative
aus: `BuildAssets.load_text` / `BuildAssets.load` für projektbezogene
schreibgeschützte Dateien, `ProjectInfo.package_version()` /
`ProjectInfo.target_triple()` für deterministische Build-Metadaten sowie
`Hygiene.gensym(...)` für eindeutige Bezeichner.

### `M4xx` — Quote- und Hygiene-Fehler {#m4xx-quote-and-hygiene-errors}

| Code | Variante | Bedeutung |
|------|----------|-----------|
| `M400` | `InvalidQuoteSyntax` | Fehlerhafte Syntax innerhalb eines `quote { ... }`-Blocks |
| `M401` | `UnquoteOutsideQuote` | `$`-Splice außerhalb eines umschließenden `quote`-Blocks verwendet |
| `M402` | `HygieneViolation` | Versehentliche Namenserfassung durch die Hygieneprüfung erkannt |
| `M403` | `GensymCollision` | Interne Kollision generierter Symbole |
| `M404` | `ScopeResolutionFailed` | Bindung kann im generierten Code nicht aufgelöst werden |
| `M405` | `QuoteStageError` | Ungültige Ziel-Stage (`quote(target)` mit `target >= current`) |
| `M406` | `LiftTypeMismatch` | `lift(...)` auf einem Typ ohne Compile-Time-Token-Repräsentation aufgerufen |
| `M407` | `InvalidTokenTree` | Fehlerhafter Token-Baum innerhalb eines Quotes |
| `M408` | `CaptureNotDeclared` | Bezeichner ohne explizite Bindung oder Parameter-Splice erfasst |
| `M409` | `RepetitionMismatch` | Unterschiedliche Sequenzlängen in `$[for ...]`-Expansion |

### `M5xx` — Fehler bei Berechnungen auf Typebene {#m5xx-type-level-computation-errors}

| Code | Variante | Bedeutung |
|------|----------|-----------|
| `M501` | `TypeReductionFailed` | Berechnung auf Typebene konnte nicht reduziert werden |
| `M502` | `NormalizationDiverged` | Typnormalisierung hat Iterationsgrenze überschritten |
| `M503` | `SMTVerificationFailed` | SMT-Solver konnte eine Typeinschränkung nicht verifizieren |
| `M504` | `ProofConstructionFailed` | Beweisterm für das Ziel konnte nicht konstruiert werden |
| `M505` | `RefinementViolation` | Verfeinerungsprädikat zur Kompilierungszeit verletzt |
| `M506` | `MetaWhereUnsatisfied` | `where meta`-Bedingung nicht erfüllt |

### `M6xx` — Const-Evaluierungsfehler {#m6xx-const-evaluation-errors}

| Code | Variante | Bedeutung |
|------|----------|-----------|
| `M601` | `NonConstExpression` | Ausdruck kann nicht zur Kompilierungszeit ausgewertet werden |
| `M602` | `ConstOverflow` | Ganzzahl-Überlauf während der Const-Evaluierung |
| `M603` | `DivisionByZero` | Division durch null während der Const-Evaluierung |
| `M604` | `ConstTypeMismatch` | Typabweichung in einem Const-Ausdruck |
| `M605` | `IndexOutOfBounds` | Array- oder Slice-Index außerhalb der Grenzen bei Const-Evaluierung |
| `M606` | `PatternNotExhaustive` | Nicht erschöpfende Muster in einem Const-`match` |
| `M607` | `NoMatchingArm` | Kein passender Zweig in einem Const-`match` |

## Ausgeben von Diagnosen aus Meta-Funktionen (`CompileDiag`) {#emitting-diagnostics-from-meta-functions-compilediag}

Meta-Autoren melden aufruferseitige Diagnosen über `core.meta.contexts.CompileDiag`:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

Es gibt keine `abort`-Methode: Geben Sie Diagnosen aus und liefern Sie
`TokenStream.empty()` zurück, sodass die Kompilierung alle Befunde in einem einzigen
Durchlauf meldet. `CompileDiag.has_errors()`, `.error_count()` und `.warning_count()`
fragen die akkumulierten Zählerstände ab.

Für Diagnosen über mehrere Spannen hinweg mit Korrekturvorschlägen verwenden Sie
`DiagnosticBuilder`:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## Hinweise des Meta-Linters (`MetaLinter`) {#meta-linter-advisories-metalinter}

`MetaLinter` (`crates/verum_compiler/src/meta/linter/patterns.rs`) prüft die Rümpfe
von `meta fn` gegen achtzehn Sicherheits- und Gefahrenmuster:

- **Sicherheitsfehler (immer `error`):** SQL-Injection, Befehls-Injection,
  Pfad-Traversierung, dynamische Codeausführung, unsicherer Speicherzugriff, versteckte
  I/O, globale Mutation und Offenlegung sensibler Daten.
- **Sicherheits- und Leistungswarnungen (Standard `warning`):** String-Verkettung mit
  externen Eingaben, unsichere Format-Interpolation, Typverwechslung, ungeprüfte
  Casts, mögliche Compile-Time-Panics (`panic` / `unwrap`), unbegrenzte Rekursion,
  unbegrenzte Schleifen, Zugriff auf Laufzeit-APIs, nicht-deterministische Operationen,
  übermäßiger Ressourcenverbrauch und zyklomatische Komplexität über dem Schwellenwert.
- **Durchsetzung von Annotationen:** Eine als `@safe` markierte Funktion, die ein
  unsicheres Muster auslöst, scheitert mit einem Lint-Fehler; eine nicht annotierte
  Funktion mit unsicheren Mustern erhält eine Warnung und wird automatisch als `@unsafe`
  markiert.

## Lesen einer Diagnose {#reading-a-diagnostic}

Jede Diagnose meldet Schweregrad, Code, Meldung, primäre Spanne sowie optionale
sekundäre Spannen, Hinweise (`note`) und Hilfezeilen (`help`):

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` und `verum check` geben Diagnosen in menschenlesbarer Form auf
stderr aus (beide Befehle akzeptieren derzeit kein Flag `--format json`).
Maschinenlesbare JSON-Diagnosen stehen über den LSP sowie bei Befehlen
zur Verfügung, die JSON-Ausgabe unterstützen, darunter `verum lint --format json`,
`verum test --format json`, `verum bench --format json`, `verum audit --format json`
und `verum verify --lsp-mode`.

## Siehe auch {#see-also}

- **[Kompilierungsmodell](./compilation-model)** — Sandbox-Regeln und
  Ressourcenbudgets.
- **[Quote und Hygiene](./quote-and-hygiene)** — Sets-of-Scopes-Hygiene und
  `M400`–`M409`.
- **[Staging](./staging)** — Stage-Arithmetik und `M006` / `M007` / `M405` / `M406`.
- **[Referenz → Meta-Funktionen](/de/docs/reference/meta-functions)** — `E0410` und
  `E0441`–`E0446`.
- **[stdlib → meta](/de/docs/stdlib/meta)** — API-Referenz zu `CompileDiag`.
