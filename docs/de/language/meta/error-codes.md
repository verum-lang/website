---
sidebar_position: 9
title: Meta-Diagnosen
description: Diagnosekategorien des Metaprogrammierungs-Subsystems — strukturierte Fehler, Linter-Hinweise und der Aufbau jeder Meldung.
locale: "de"
canonicalId: "language/meta/error-codes"
canonicalSha256: "1e4f447d05b12fbc"
slug: "/de/docs/language/meta/error-codes"
---

# Diagnosen des Meta-Subsystems {#meta-subsystem-diagnostics}

Das Metaprogrammierungs-Subsystem gibt Diagnosen im selben Format aus wie der
übrige Compiler: Schweregrad, Meldung, ein primärer Span mit beschriftetem
Quelltextausschnitt, null oder mehr sekundäre Spans sowie eine maschinenlesbare
JSON-Form, wenn `--format json` übergeben wird.

Diese Seite katalogisiert die **Diagnosekategorien** — die Formen von Fehlern
und Warnungen, die das Meta-Subsystem erzeugen kann. Konkrete Fehlercodes und
Formulierungen sind über Minor-Releases hinweg stabil, jedoch nicht über
Major-Releases hinweg; ändert sich ein Code, weisen die Release Notes darauf
hin.

## Diagnosekategorien {#diagnostic-categories}

Meta-Diagnosen gliedern sich in fünf strukturierte Klassen, die intern jeweils
durch einen eigenen Fehlertyp repräsentiert werden:

| Klasse                  | Ausgelöst durch                                             |
|-------------------------|-------------------------------------------------------------|
| `ParseError`            | Fehlerhaftes Quote, unausgeglichener Splice, verirrter `$` außerhalb eines Quote |
| `MacroError`            | Fehler zur Expansionszeit — unpassende Formen, falsche Argumente |
| `SandboxError`          | Versuch einer verbotenen Operation innerhalb einer Meta-Funktion |
| `TypeError` (meta)      | Ein eingefügter (spliced) Ausdruck scheitert bei der Typprüfung an der Splice-Stelle |
| `InterpreterError`      | Verletzung von Ressourcenlimits oder Nichtdeterminismus während der Expansion |

Alle fünf sind in die Standard-Diagnosepipeline integriert: Sie erscheinen in
`verum build`, der LSP blendet sie inline ein, und CI kann sie nach Klassennamen
filtern.

## `ParseError` — Quote- / Splice-Syntax {#parseerror-quote-splice-syntax}

Wird ausgelöst, wenn der Parser des Meta-Subsystems einen Quote-Rumpf oder
eine Splice-Form ablehnt. Typische Auslöser:

- Unausgeglichene geschweifte Klammern innerhalb von `quote { ... }`.
- Ein `$ident` oder `${expr}` außerhalb eines umschließenden `quote`.
- Fehlerhafte Iteration: `$[for x in xs { ... ]` ohne schließendes `]`, oder
  eine Nichtübereinstimmung bei der Trennzeichen-Wiederholung.
- Ein ungültiger Stufen-Spezifizierer: `quote(abc)` oder `$(stage bad){ expr }`.
- Ein Token-Baum, der nach der Tokenisierung unbekannte Zeichen enthält.

Die Diagnose markiert stets das fehlerhafte Zeichen und schlägt, sofern der
Kontext dies zulässt, die korrekte Form vor:

```
error: unbalanced quote body
  --> src/macros.vr:24:12
   |
24 |     quote { let x = 1 ;
   |            ^ opening `{` is never closed
   |
   = help: add `}` at the end of the quote body, or use `$[for …]` for
           iteration that produces multiple statements.
```

## `MacroError` — Fehler zur Expansionszeit {#macroerror-expansion-time-failure}

Wird ausgelöst, wenn ein Makro expandiert, die Ausgabe jedoch nicht die von
der Splice-Stelle erwartete Form hat. Typische Auslöser:

- Die Splice-Stelle ist eine Ausdrucksposition und das Makro hat ein Item
  erzeugt, oder umgekehrt.
- Die `using [...]`-Klausel eines Makros lässt einen erforderlichen
  Meta-Kontext aus.
- Ein Makro parst ein Argument, das ein Zeichenkettenliteral sein sollte, und
  erhält einen Nicht-Literal-Token-Baum.
- Ein Derive-Makro läuft auf einem Typ, den es nicht verarbeiten kann (einem
  Protokolltyp, einem Typ ohne Felder oder einem Typ, dessen Generics nicht
  eingeschränkt werden können).
- Ein `TypeInfo`-gesteuerter Zweig eines Makros gibt eine Diagnose über
  `CompileDiag.emit_error(...)` aus und liefert anschließend einen Stream
  zurück, den die Splice-Stelle nicht verwenden kann.

Die Diagnose trägt typischerweise zwei Spans: den Makroaufruf und das
fehlerhafte Konstrukt innerhalb der generierten Ausgabe.

## `SandboxError` — verbotene Operation zur Kompilierzeit {#sandboxerror-forbidden-compile-time-operation}

Wird ausgelöst, wenn der Rumpf einer Meta-Funktion eine Operation
referenziert, die die Sandbox nicht zulässt. Die verbotenen Operationen und
ihre zulässigen Alternativen sind unter
[Kompilierungsmodell → Meta-Sandbox](./compilation-model#the-meta-sandbox)
aufgeführt; die Kurzliste:

- Systemuhr (`Clock.*`, `Time.*`) — verboten. Verwenden Sie
  `ProjectInfo.build_id()`, wenn Sie eine deterministische Markierung benötigen.
- Zufall (`Random.*`) — verboten. Wenn Sie pro Aufruf einen deterministischen
  Bezeichner benötigen, verwenden Sie `Hygiene.gensym(...)`.
- Netzwerk-I/O (`Http`, `tcp_*`, `udp_*`) — auf jeder Stufe verboten. Externe
  Daten müssen über das Build-System einfließen.
- Dateisystem (allgemein) — außerhalb von `BuildAssets` verboten und nur
  innerhalb der deklarierten Asset-Wurzeln des Projekts erlaubt.
- Prozessstart — vollständig verboten.

Jede `SandboxError`-Meldung endet mit einer **help**-Zeile, die auf die
zulässige Alternative verweist, sofern eine existiert.

## `TypeError` (an der Splice-Stelle) {#typeerror-at-splice-site}

Wird ausgelöst, wenn der generierte Code eines Makros den Type-Checker in
Durchlauf 3 erreicht und dieser ihn ablehnt. Dies sind die häufigsten Fehler
bei neuen Derives und Attribut-Makros. Typische Formen:

- Ein generierter Aufruf übergibt die falsche Anzahl an Argumenten (oft ein
  Fehler in einem `$[for ...]`, der einen Eintrag auslässt oder dupliziert).
- Ein generierter Ausdruck hat den falschen Typ (oft durch `lift` eines Werts,
  dessen `Quotable`-Implementierung einen Typ ausgibt, den die Splice-Stelle
  nicht erwartet).
- Eine generierte Funktion referenziert einen Bezeichner, der an der
  Splice-Stelle nicht im Scope liegt — entweder weil das Hygienemodell die
  Erfassung abgelehnt hat oder weil der Bezeichner mit dem falschen Kontext
  eingefügt wurde.

Der primäre Span der Diagnose ist **die Splice-Stelle**, nicht das Quote, das
den fehlerhaften Code erzeugt hat. Ein sekundärer Span verweist zurück auf das
Quote. Das ist wichtig: Der Fehler liegt meist im Makro, tritt aber in der
Datei des Benutzers zutage. Beide Spans in der Ausgabe machen diesen
Zusammenhang unmittelbar sichtbar.

## `InterpreterError` — Ressourcenlimits {#interpretererror-resource-limits}

Wird ausgelöst, wenn ein Makro eines seiner Budgets überschreitet:

- **Rekursionslimit** — standardmäßig 256 verschachtelte Aufrufe.
- **Zeitlimit** — standardmäßig 10 Sekunden pro Aufruf.
- **Speicherlimit** — standardmäßig 256 MB pro Aufruf.
- **Nichtdeterminismus-Auslösung** — der inkrementelle Cache hat bei
  identischen Eingaben abweichende Ausgaben beobachtet. Sollte unmöglich sein;
  dies weist auf einen Compiler-Fehler hin.

Alle vier lassen sich (für eine bestimmte Meta-Funktion) über die Attribute
`@meta[recursion_limit = N]`, `@meta[timeout = N]` und `@meta[memory = N]` an
der Deklaration der Funktion lockern.

## Schweregrad {#severity}

Jede Meta-Diagnose besitzt einen von vier Schweregraden, die aus dem
allgemeinen Diagnosesystem geerbt sind:

| Schweregrad | Verhalten                                                      |
|-------------|----------------------------------------------------------------|
| `error`     | Lässt den Build fehlschlagen. Expansion bricht ab, es entsteht keine Ausgabe. |
| `warning`   | Wird ausgegeben, lässt den Build aber nicht fehlschlagen. Konfigurierbar über `[lint]` |
| `note`      | Wird begleitend zu einer Hauptmeldung ausgegeben; liefert nur Kontext. |
| `help`      | Verweist auf die zulässige Korrektur. Stets optional.          |

Makroautoren geben diese über den `CompileDiag`-Kontext aus:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

Es gibt kein `abort`. Ein Makro, das nicht fortfahren kann, gibt seine Diagnose
aus und liefert `TokenStream.empty()` zurück; der Build schlägt fehl, weil ein
Fehler ausgegeben wurde. `CompileDiag.has_errors()`, `.error_count()` und
`.warning_count()` lassen ein Makro erkennen, was es bereits gemeldet hat.

Oder beziehen Sie für eine vollständig strukturierte Diagnose mit mehreren
Spans einen Builder aus dem Kontext — jede Methode gibt ihn zurück, und `emit`
verbraucht ihn:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record, or add `@derive(ClonePartial)`")
    .emit();
```

## Linter-Hinweise (standardmäßig Warnungen) {#linter-advisories-warnings-by-default}

Über harte Fehler hinaus gibt ein statischer Analysedurchlauf Hinweise für
Muster aus, die erlaubt, aber verdächtig sind. Repräsentative Kategorien:

- **Rekursive Makros ohne erkennbaren Basisfall.**
- **Makroausgabe, die einen reinen Laufzeitkontext aus dem Inneren eines Quote
  referenziert** — die Splice-Stelle wird keinen Zugriff auf diesen Kontext
  haben.
- **Ungenutzter deklarierter Meta-Kontext** — das Makro hat eine Capability
  angefordert, die es nie genutzt hat.
- **Leerer `implement`-Block**, der von einem Derive ausgegeben wurde.
- **Interpolations-Handler ohne Sicherheitsattribut** — der Handler gibt
  benutzergesteuerten Text aus, ohne sein Escaping-Verhalten zu deklarieren;
  das Projekt kann dies über `[lint.require_interpolation_safety = "error"]` zu
  einem Fehler hochstufen.
- **Zyklische Derive-Abhängigkeiten** — `@derive(A)` erfordert B, was wiederum
  A erfordert.
- **Inkonsistente Attributreihenfolge** — z. B. `@verify` nach `@derive`
  angewendet, wenn die übliche Konvention `@verify` zuerst vorsieht.

Jeder Hinweis kann unter `[lint]` in `verum.toml` einzeln stummgeschaltet, zu
einem `note` herabgestuft oder zu einem `error` hochgestuft werden:

```toml
[lint]
meta = "warn"                              # Standard
"meta.recursive_macro" = "error"
"meta.unused_context" = "allow"
"meta.interpolation_safety_missing" = "error"
```

## Eine Diagnose lesen {#reading-a-diagnostic}

Jede Meta-Diagnose folgt einer einheitlichen Struktur:

```
error: hygiene violation — accidental capture
  --> src/macros.vr:24:21
   |
24 |         let y = x + 1;
   |                 ^ this identifier resolves to the caller's `x`
   |
   = help: receive `x` as a parameter to the macro and splice it with `${x}`,
           or apply `@capture(x)` to the meta function to inherit the
           caller's binding explicitly.
   = note: see https://verum-lang.org/docs/language/meta/quote-and-hygiene
```

Die vier verpflichtenden Bestandteile:

1. **Schweregrad** (`error`) und **Meldung** (die menschenlesbare
   Zusammenfassung).
2. **Primärer Span** (`--> file:line:col`) — wohin der Cursor zu setzen ist.
3. **Beschriftete Quelltextzeile** — das fehlerhafte Konstrukt hervorgehoben.
4. **Help-Zeile** — die zulässige Korrektur oder ein Link zur tiefergehenden
   Erklärung.

Wo sinnvoll, enthalten Diagnosen **sekundäre Spans** (zugehörige Stellen: die
Typdeklaration, die das Derive erzwungen hat, der nicht passende Parameter usw.)
sowie **Notes**, die zurück in diese Dokumentation verlinken.

## JSON-Ausgabe {#json-output}

`verum build --format json` gibt ein JSON-Objekt pro Diagnose aus:

```json
{
  "level": "error",
  "class": "MacroError",
  "message": "hygiene violation — accidental capture",
  "primary_span": {
    "file": "src/macros.vr",
    "start_line": 24, "start_col": 21,
    "end_line": 24,   "end_col": 22
  },
  "secondary_spans": [],
  "help": [
    "receive `x` as a parameter to the macro and splice it with `${x}`"
  ],
  "notes": [
    "see https://verum-lang.org/docs/language/meta/quote-and-hygiene"
  ]
}
```

Geeignet zur Weiterverarbeitung in Editor-Plugins, CI-Dashboards oder
benutzerdefinierten Test-Harnesses.

## Siehe auch {#see-also}

- **[Kompilierungsmodell](./compilation-model)** — wo diese Diagnosen in der
  Pipeline entstehen.
- **[Quote und Hygiene](./quote-and-hygiene)** — die Quelle der meisten
  `MacroError`- und Hygiene-bezogenen Diagnosen.
- **[Makroarten](./macro-kinds)** — die vier Makroformen und die Diagnosen, die
  jede typischerweise erzeugt.
- **[stdlib → meta → `CompileDiag`](/de/docs/stdlib/meta)** — die API, über
  die Makroautoren Diagnosen ausgeben.
