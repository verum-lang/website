---
sidebar_position: 30
title: "core.cli — deklaratives CLI-Framework"
description: "Kommandozeilenwerkzeuge auf Verum-Art bauen: typisierte Argument-Protokolle (FromArg / ValueEnum), fließender AppBuilder.new-Builder, kombinatorbasierter Parser, Meinten-Sie-Diagnosen, sysexits-konforme Exit-Codes und deklarative @command-Syntax."
status: regression-only
slug: "/de/docs/stdlib/cli"
locale: "de"
canonicalId: "stdlib/cli"
canonicalSha256: "d8f296fb2ace661d"
---

# `core.cli` — deklaratives CLI-Framework {#core-cli-declarative-cli-framework}

`core.cli` ist Verums First-Class-Toolkit für den Bau von
Kommandozeilenwerkzeugen. Es behandelt die CLI als typisierte Oberfläche —
jedes Flag, Argument und Unterkommando ist eine deklarative Spezifikation,
die die Laufzeitumgebung in einen geparsten Wert mit strukturierten
Diagnosen auflöst — und verweist Ad-hoc-`args.next()`-Parsing im Rust-Stil
in die Compiler-Test-Ecke, wohin es gehört.

> **Einzeiliger Einstiegspunkt.** `mount core.cli.*;` importiert alles,
> was ein Skript braucht: Typen, Builder, Laufzeitumgebung, Fehlermodell,
> Hilfe-Renderer. Kein zweites Cog, kein Prozeduralmakro-Tanz.

## 1. Das mentale Modell {#1-the-mental-model}

Ein CLI-Programm ist ein Baum von Kommandos. Jedes Kommando trägt:

- **Flags** — lange (`--verbose`) und/oder kurze (`-v`) Optionen, die Werte
  entgegennehmen können (`--output FILE`).
- **Positionale Argumente** — erforderlich oder optional, mit einer optionalen
  **Stelligkeit (Arity)** (einzeln, wiederholt, alle verbleibenden).
- **Unterkommandos** — Kindkommandos, in die der Parser rekursiv absteigt.
- **Einen Handler** — eine Verum-Funktion, die den geparsten Argument-Record
  und einen Kontext entgegennimmt und einen `ExitCode` zurückgibt.

Alles Weitere (Hilfetexte, Vervollständigungen, Manpages, JSON-Schema-Beschreibung,
Dry-Run-Modus) wird von der Laufzeitumgebung aus dieser Spezifikation abgeleitet.

### Argumente in `main` lesen {#read-arguments-in-main}

Im Interpreter und in nativen macOS-Binärdateien kann `fn main()` über
`core.base.env.args()` lesen. Dessen erstes Element ist der Programmname.

In beiden Umgebungen erhält `fn main(args: List<Text>) -> Int` eine besessene
Liste der Benutzerargumente in Reihenfolge. Das erste Benutzerargument ist
`args[0]`. Werden keine Argumente übergeben, entsteht eine leere Liste. Eine
leere Zeichenkette zählt dennoch als ein Argument. Die zurückgegebene Ganzzahl
setzt den Exit-Code.

Eine native macOS-Binärdatei weist ungültiges UTF-8 vor dem Aufruf dieses
Einstiegspunkts zurück. Native Windows-Builds lehnen diese Signatur ab, da der
Startup-Code die Argumentliste nicht bereitstellen kann. Verwenden Sie für
dieses Ziel `fn main()`.

### Kommandobaum verifizieren {#verify-a-command-tree}

`core.cli.verify.verify(&command)` prüft die Wurzel und jedes Unterkommando
in Deklarationsreihenfolge. `VerificationReport.is_clean()` meldet, ob ein
Fehler gefunden wurde. `to_text()` enthält den vollständigen Kommandopfad,
etwa `error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` besucht denselben
Baum. `Property.RequiredReachable` prüft, ob jedes erforderliche Flag an
einem gültigen Aufruf teilnehmen kann.

Die Diagnose für ein doppeltes langes Flag enthält den Kommandopfad und den
wiederholten Flag-Namen. Unter macOS kann die native Ausführung eines
verschachtelten Verifikationsclients anhalten, bevor ein Bericht zurückgegeben
wird.

### Boolesche Einschränkung abfragen {#query-a-boolean-constraint}

Eine `BoolFormula` besitzt ihre Operanden. Verwenden Sie `iff` für Äquivalenz
und `imply_` für Implikation. Der Evaluator leiht eine Formel aus, sodass Sie
mehrere Fragen über denselben Baum stellen können. Unter einer partiellen
Belegung gibt `evaluate` den Wert `EvalResult.Unknown` zurück, wenn eine
Seite einer Äquivalenz unbestimmt bleibt.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` gibt eine erfüllende Belegung zurück, sofern eine
existiert. `is_valid(&formula)` sucht nach einem Gegenbeispiel und liefert
`true`, wenn jede Belegung die Einschränkung erfüllt.

## 2. Deklarative API — `@command`-Derive (Phase 1) {#2-declarative-api-command-derive-phase-1}

:::caution{title="Deklarative Syntax"}
Der Compiler generiert aus `@command` keinen Kommandoparser.
Das folgende Beispiel veranschaulicht die Syntax. Ein Handler, der einen
benutzerdefinierten `Args`-Record entgegennimmt, kann nicht als
Programmeinstiegspunkt dienen.

Die Deklaration in `core/cli/derive_example.vr` verwendet `=` für
Attributargumente und einen benannten Handler, der `&HandlerContext`
entgegennimmt.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Wen gegrüßt werden soll.
    @arg(positional, required) name: Text,

    /// Begrüßung N-mal wiederholen.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Abschließenden Zeilenumbruch unterdrücken.
    @flag(long: "no-newline")
    no_newline: Bool,
};

fn main(args: Args) -> ExitCode {
    for _ in 0 .. args.count {
        if args.no_newline {
            print(&f"hello, {args.name}");
        } else {
            print(&f"hello, {args.name}\n");
        }
    }
    ExitCode.Ok
}
```

Das Attribut `@command` veranschaulicht die geplante deklarative Oberfläche,
die einer `AppBuilder`-Kette entspricht und `CommandSpec` sowie `App` für
`core.cli.runtime` erzeugt.

## 3. Builder-API — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Wenn Sie volle Kontrolle benötigen — programmatische Spezifikationserzeugung,
dynamische Registrierung von Unterkommandos, benutzerdefinierte
Vervollständigungslogik — bauen Sie den Befehlsbaum direkt mit `AppBuilder`:

Der Builder ist `AppBuilder`, und er nimmt den Namen UND die einzeilige
Beschreibung gemeinsam entgegen — es gibt keinen `.about(…)`-Schritt. Ob ein
Flag ein Wert- oder Schalter-Flag ist, wird über seinen KONSTRUKTOR gewählt
(`FlagSpec.value` vs. `FlagSpec.switch`), nicht über einen `.takes_value()`-Builder,
und jeder Spezifikationskonstruktor nimmt seinen Hilfetext als zweites Argument
entgegen.

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec);
```

`AppBuilder.build()` liefert eine **`CommandSpec`** — die Beschreibung des
Kommandos — und `App.from_spec` macht daraus die ausführbare `App`. `App` ist
nicht generisch: Sie besteht aus `{ spec, registry, style }`, und Handler
werden mit `.register(name, handler)` angehängt.

Die Builder für einzelne Argumente sind `ArgBuilder` und `FlagBuilder`; jeder
endet mit `.build()` und liefert die entsprechende Spezifikation. Verwenden Sie
die Konstruktoren `ArgSpec` / `FlagSpec` direkt, wenn Sie keine zusätzlichen
Schritte brauchen:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

Eine `App` kann auf mehrere Arten aufgerufen werden:

```verum
// Standard: argv aus `env` parsen, dispatchen und den Prozess beenden.
// `run_or_exit` liefert `!` — es kehrt nicht zurück. Intern liest es
// `env.args()`, ruft `try_run` auf und übergibt `code.code()` an `env.exit`.
app.run_or_exit();

// Testmodus: einen konstruierten argv-Vektor parsen und den Exit-Code
// zurückerhalten, statt den Prozess zu beenden. Wird in `@test` und
// Golden-Test-Harnesses verwendet.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// JSON-Schema-Export: Eine Spezifikation serialisiert in ein stabiles Schema
// für Editoren / Shells / Vervollständigungs-Engines. Es ist eine freie
// Funktion auf der SPEZIFIKATION, keine Methode auf der App —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Ein wertnehmendes langes Flag akzeptiert sowohl `--mode value` als auch
`--mode=value`. Nur das erste Gleichheitszeichen trennt den Namen vom Wert.
Zum Beispiel liefert `--mode=λ=x` den Wert `λ=x`, und `--mode=` liefert einen
leeren Wert. Der Kommandoparser und der Flag-Kombinator verwenden dieselbe
Regel.

Ein Parser-Kombinator liest ein geteiltes Slice von argv-Tokens. Rufen Sie
`parser.parse(tokens, at)` mit Position 0 für die an
`main(args: List<Text>)` übergebene Liste oder mit Position 1 auf, um den
Programmnamen in `env.args()` zu überspringen. Das Ergebnis ist ein
`core.cli.parser.ParseStep<A>` mit drei Varianten.

| Ergebnis | Bedeutung |
| --- | --- |
| `Matched { value, next }` | Der Parser hat einen Wert erzeugt. Fahren Sie bei `next` fort, das gleich der Länge des Slice sein darf. Ein Wert kann aus der Eingabe ausleihen. |
| `Mismatch(error)` | Der Parser hat die Eingabe an der Startposition abgelehnt. Ein anderer Parser kann diese Position versuchen. |
| `Failed(error)` | Der Parser meldet einen verbindlichen Fehler, etwa ein passendes langes Flag ohne Wert. |

Beispielsweise sammelt `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
aufeinanderfolgende `--mode`-Werte und stoppt beim ersten abweichenden Token.
Jede erfolgreiche Wiederholung muss innerhalb des Slice voranschreiten. Eine
ungültige Position oder ein Treffer ohne Fortschritt erzeugt `Failed`.

Verwenden Sie `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`,
um höchstens ein Vorkommen zu lesen. Fehlt das Flag, enthält das Ergebnis
`Maybe.None` und die ursprüngliche Position. Ein vorhandenes Flag mit
fehlendem Wert meldet seinen Fehler über beide Kombinatoren.

## 4. Das Fehlermodell {#4-the-error-model}

`App.try_run` gibt einen `ParseError` zurück, wenn das Parsen der Argumente
fehlschlägt. Verwenden Sie `message()`, um die Zusammenfassung auszuleihen,
und `diagnostics()`, um das geordnete Slice der Hinweise auszuleihen. Jeder
Hinweis kann sich mit `to_text()` selbst rendern. Die Fehlerart bestimmt den
Exit-Status über `exit_code()`. Beispielsweise wird ein unbekanntes Flag auf
`ExitCode.Usage` abgebildet, dessen numerischer Code 2 ist.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(error.message());
    for hint in error.diagnostics() {
        print(hint.to_text());
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

## 5. Geschichtete Module {#5-layered-modules}

Wenn Sie nur das importieren möchten, was Sie benötigen, stellt das Framework
jede Komponente als Untermodul von `core.cli` bereit:

| Modul | Zweck |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | Protokolle `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | kombinatorbasierter argv-Parser (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | adaptiver Hilfe-Renderer (verwendet `core.term.style`) |
| `core.cli.builder`      | fließende `AppBuilder.new(…)`-Kette |
| `core.cli.runtime`      | `App`-Laufzeitumgebung + `HandlerContext`-Dispatcher |
| `core.cli.derive`       | Metadaten-Unterstützung für `@command`-Derive |
| `core.cli.completion`   | Generierung von Shell-Vervollständigungsskripten (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | `man(1)`-Format-Renderer |
| `core.cli.config`       | XDG-artige Konfigurationsdatei-Auflösung |
| `core.cli.frontmatter`  | Parser für `//! ---`-Metadatenblöcke (TOML-Teilmenge) in Bibliotheks-CLIs |
| `core.cli.permissions`  | grobgranulare Befehlsprüfungen über `Permission` / `PermissionPolicy` |
| `core.cli.repl`         | interaktiver REPL-Host |
| `core.cli.plugin`       | explizites `PluginManifest`- / `PluginRegistry`-Modell |
| `core.cli.json_schema`  | JSON-Schema-Export jeder `CommandSpec`-Spezifikation |
| `core.cli.refinement`   | Argumentvalidatoren mit Verfeinerungstypen (`Int { self > 0 }` usw.) |
| `core.cli.testing`      | Parser-, Fuzzing- und Snapshot-Hilfsfunktionen für `@test` |

## 6. Exit-Code-Disziplin {#6-exit-code-discipline}

Verum-CLIs folgen der BSD-Familie `sysexits.h`. `ExitCode` enthält den
kanonischen Katalog:

| Variante | Code | Wann |
|---|---:|---|
| `Ok` | 0 | Erfolg |
| `GenericError` | 1 | allgemeiner Fehler |
| `Usage` | 2 | falsches argv / Parse-Fehler |
| `DataErr` | 65 | ungültige Eingabedaten |
| `NoInput` | 66 | Eingabedatei nicht lesbar |
| `NoUser` | 67 | Adressat unbekannt |
| `NoHost` | 68 | Host unbekannt |
| `Unavailable` | 69 | Dienst nicht verfügbar |
| `Software` | 70 | interner Softwarefehler |
| `OsErr` | 71 | betriebssystemseitiger Fehler |
| `CantCreate` | 73 | Ausgabe kann nicht erstellt werden |
| `IoErr` | 74 | allgemeiner E/A-Fehler |
| `TempFail` | 75 | vorübergehender Fehler (erneut versuchen) |
| `NoPerm` | 77 | Berechtigung verweigert |
| `ConfigErr` | 78 | Konfigurationsfehler |
| `SigInt` | 130 | unterbrochen (Strg-C) |
| `SigTerm` | 143 | beendet |
| `Custom(Int)` | *n* | jeder Code, den der obige Katalog nicht benennt |

`ExitCode` konvertiert nur in eine Richtung: `code(&self) -> Int` liefert die
POSIX-Nummer (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). Es gibt kein
`from_raw`; um mit einer Nummer zu beenden, die das Enum nicht benennt, rufen
Sie direkt `env.exit(n)` auf.

## 7. Berechtigungsintegration {#7-permissions-integration}

`core.cli.permissions` definiert grobgranulare `Permission`-Capabilities
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), einen
`PermissionPolicy`-Container (`unrestricted()`, `empty()`, `grant(...)`,
`allows(...)`) sowie `check_command(&spec, &required, &policy)`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` liefert `Result.Err(ParseError)` mit dem Namen der ersten
fehlenden Berechtigung; Anwendungen, die Verweigerungen direkt auf einen
Exit-Code abbilden, verwenden `ExitCode.NoPerm` (`77`). Für durch die CLI
durchgesetztes Skript-Sandboxing mit `--allow=<scope>[=<targets>]` und
`--deny-all` siehe [Berechtigungen im Skript-Modus](../getting-started/script-mode.md).

## 8. Testen {#8-testing}

`core.cli.testing` stellt In-Process-Hilfsfunktionen für argv-Parsing, Fuzzing
und Snapshot-Vergleiche bereit (`try_parse`, `argv_of`, `fuzz_one`,
`snapshot_help`, `snapshot_text`, `SimResult`):

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.ArgSpec;
mount core.cli.testing.{try_parse, argv_of, fuzz_one};

@test
fn parses_count_flag() {
    let spec = AppBuilder.new("wave", "Greet")
        .arg(ArgSpec.required("name", "Who to greet"))
        .flag(FlagBuilder.value("count", "Repeat count").short('n').default("1").build())
        .build();
    let argv = argv_of(List.from(["Maxim", "--count", "3"]));
    assert(try_parse(&spec, argv.clone()).is_ok());
    let sim = fuzz_one(&spec, argv);
    assert(sim.ok());
}
```

Verwenden Sie `snapshot_help(&spec, &expected)` oder
`snapshot_text(&actual, &expected, &label)`, um gerenderte Hilfetexte,
Vervollständigungen oder Manpages mit einer erwarteten Zeichenkette abzugleichen.

## 9. Plugin-Erkennung {#9-plugin-discovery}

Die Standardbibliothek stellt ein explizites Plugin-Register für Anwendungen
bereit, die ihre eigene Kommandooberfläche zusammenstellen.

`core.cli.plugin` modelliert Plugins, statt sie zu suchen:
`PluginManifest.new(name, version)` und ein `PluginRegistry`, in das Sie mit
`install` installieren, nach `count` fragen und das Sie mit `attach_to` an
eine `CommandSpec` anhängen. Das Aufzählen dessen, was tatsächlich auf `PATH`
liegt, ist kein Teil davon — es gibt kein `discover()`, und das Register wird
vom Aufrufer befüllt.

## 10. Siehe auch {#10-see-also}

- [Skript-Modus](../getting-started/script-mode.md) — Verums
  Shebang-freundlicher Einzeldatei-Modus, der unter der Haube `core.cli`
  verwendet.
- [`core.term`](./term.md) — Terminal-Styling, die Grundlage für das
  Rendering von `core.cli.help`.
- [Kochbuch: ein CLI-Werkzeug bauen](../cookbook/cli-tool.md) — ein
  vollständiges durchgearbeitetes Beispiel.
