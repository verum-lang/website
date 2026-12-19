---
sidebar_position: 5
title: "Skriptmodus"
description: "Einzeldatei-Verum-Skripte per Shebang, mit Top-Level-Anweisungen, Exit-Code-Weitergabe und Interpreter- oder nativer Ausführung."
locale: "de"
canonicalId: "getting-started/script-mode"
canonicalSha256: "1f23e3bcf6dbfbe5"
slug: "/de/docs/getting-started/script-mode"
---

# Skriptmodus {#script-mode}

Verum-Skripte sind einzelne `.vr`-Dateien mit Top-Level-Anweisungen.
Sie nutzen Typsystem, Speichermodell und Standardbibliothek der Sprache
ganz ohne `verum.toml` oder ein explizites `fn main()`.

Diese Seite ist die maßgebliche Referenz dafür, was der Skriptmodus tut,
wie man heute ein Verum-Skript schreibt und welchen genauen Vertrag
Parser, CLI und Laufzeit durchsetzen.

---

## Quellform und Ausführungs-Backend {#two-execution-roles-three-invocation-modes}

Verum zieht eine strikte Grenze zwischen zwei **Rollen**, die eine `.vr`-Quelldatei
einnehmen kann. Die Rolle wird durch den Inhalt der Datei bestimmt:

- Eine **Verum-Anwendung** deklariert `fn main()`. Sie kann vom Interpreter
  ausgeführt oder per AOT zu einem nativen Binärprogramm kompiliert werden —
  beide Pfade verwenden denselben `main`-Einstiegspunkt. Keine Shebang-Zeile.

- Ein **Verum-Skript** beginnt mit einem `#!`-Shebang an Byte 0 und besitzt
  **kein `fn main()`** — Top-Level-Anweisungen sind das Programm. Ein in
  einem Skript geschriebenes `fn main` ist eine gewöhnliche Funktion, nicht der
  Einstiegspunkt. Der synthetisierte Wrapper um die Top-Level-Anweisungen ist
  stets der Einstiegspunkt.

Die Quellform wählt den Einstiegspunkt. Das Ausführungs-Backend bestimmt,
ob dieser Einstieg im Interpreter oder als natives Binärprogramm läuft:

| Backend | Quellform | Aufruf | Erforderliches Quellsignal |
|---|---|---|---|
| **Interpreter** | Anwendung | `verum run file.vr [-- args…]` | `fn main()` (sync oder async) |
| **AOT** | Anwendung | `verum run --aot file.vr` | `fn main()` |
| **Interpreter** | Skript | `verum file.vr [args…]` *oder* `./file.vr` | `#!`-Shebang an Byte 0 |
| **Interpreter** | Skript | `verum run --interp file.vr [-- args…]` | `#!`-Shebang an Byte 0 |
| **AOT** | Skript | `verum run --aot file.vr [-- args…]` | `#!`-Shebang an Byte 0 |

Die Shebang-Zeile ist **das** Signal, das ein Skript von einer Bibliotheks- oder
Binärquelldatei unterscheidet. Eine `.vr`-Datei ohne Shebang muss über `verum run`
aufgerufen werden; der Versuch der bloßen Kurzform gibt einen präzisen Hinweis aus:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

Dieser Hinweis greift vor jedem Unterbefehl-Dispatch, sodass ein falsch getippter
Aufruf statt einer verwirrenden „unknown subcommand“-Meldung eine einzeilige
Lösung liefert.

---

## Ihr erstes Skript {#your-first-script}

Speichern Sie dies als `hello.vr` und machen Sie die Datei ausführbar:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr            # per OS-Shebang-Ausführung
verum hello.vr        # bloßer Aufruf
verum run hello.vr    # explizite Form, funktioniert ebenfalls
```

Alle drei Formen erzeugen identische Ausgaben. Sowohl die Kernel-Shebang-Ausführung
unter Unix als auch die bloße Kurzform `verum hello.vr` landen im selben
Skript-Einstiegspunkt innerhalb des Compilers.

### Was hinter den Kulissen passiert {#what-happens-behind-the-scenes}

Wenn der Quelltext mit `#!` beginnt (BOM-tolerant — Editoren, die ein UTF-8-BOM
voranstellen, werden akzeptiert), akzeptiert der Compiler Top-Level-Anweisungen
neben den üblichen Deklarationen und verpackt sie in eine implizite
Einstiegsfunktion. Jede spätere Phase — Typprüfung, Verfeinerungsverifikation,
Speicheranalyse, Codegen — behandelt das Skript identisch zu einem regulären
`fn main()`-Programm. Der Skriptmodus ist ein einzelnes Signal am Dateianfang;
alles Nachgelagerte läuft durch denselben Compiler, der auch Ihre Binärprogramme baut.

---

## Top-Level-Anweisungen {#top-level-statements}

Im Skriptmodus werden Anweisungen akzeptiert, die auf Modulebene einer Bibliothek
Parse-Fehler wären. Der vollständige Umfang:

```verum
#!/usr/bin/env verum

// 1. let-Bindungen — lokale Variablen im Python-Stil, gültig im Wrapper.
let greeting = "hello";
let target = "world";

// 2. Ausdrucksanweisungen — beliebige Funktionen aufrufen, print usw.
print(f"{greeting}, {target}!");

// 3. defer / errdefer — RAII-Bereinigung am Skriptende.
defer print("(cleanup ran)");

// 4. Gemischt mit Top-Level-Deklarationen — hier deklariert, unten aufgerufen.
fn shout(s: Text) -> Text {
    return s.to_uppercase();
}

print(shout("done"));
```

Die Reihenfolge im Quelltext bleibt exakt erhalten: Elemente erscheinen im AST vor
dem Wrapper, aber der Rumpf des Wrappers enthält die Anweisungen in genau der
Reihenfolge, in der Sie sie geschrieben haben, sodass ein `let x = …` ohne
weiteren Aufwand auf die darüber deklarierte `fn` verweisen kann.

Eine Nicht-Skript-`.vr`-Datei (ohne Shebang) akzeptiert diese Top-Level-Formen
**nicht** — `let user = "x"` würde als Konstanten-Kurzschreibweise des
Bibliotheksmodus geparst werden, und `print(user); defer cleanup()` würde
fehlschlagen, da es keine Deklarationen sind. Die strikte Shebang-Anforderung hält
beide Grammatiken eindeutig, sodass dieselbe Datei niemals stillschweigend zwischen
den Modi wechselt.

---

## Exit-Codes {#exit-codes}

Der besondere Vorteil des Zusammentreffens von Skriptmodus und Verums Typsystem
besteht darin, dass **der Wert eines Skripts sein Exit-Code ist**. Drei Regeln
decken jeden Fall ab:

### Regel 1 — Abschlussausdruck wird zum Exit-Code {#rule-1-tail-expression-becomes-the-exit-code}

Ist die letzte Top-Level-Anweisung ein Ausdruck *ohne* abschließendes Semikolon,
hebt der Parser ihn in die Endposition des Wrappers und gibt seinen Wert zurück.
Ein `Int`-Wert ist der Exit-Status des Prozesses:

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

Normale Verum-Semantik von Blöcken als Ausdrücken — dieselbe Regel, die
`fn f() -> Int { print("x"); 7 }` den Wert 7 zurückgeben lässt — angewendet auf den
impliziten Skript-Wrapper. Keine neue Syntax, keine `return`-Verrenkungen, keine
Sonderheuristik für den „letzten Wert“.

### Regel 2 — `Bool` folgt der Unix-Konvention {#rule-2-bool-follows-unix-convention}

Ein `Bool`-Endwert wird auf die Unix-Exit-Code-Konvention abgebildet: `true` →
0 (Erfolg), `false` → 1 (Fehler):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok    // Exit 0 wenn check_thing() true zurückgab, sonst 1
```

### Regel 3 — alles andere ist Erfolg {#rule-3-anything-else-is-success}

`Unit` (`()`), `Nil`, `Float`, `Text`, Objekte, Zeiger — keines davon besitzt
Exit-Code-Semantik. Das Skript endet mit 0, sofern nichts ein Panic auslöst oder
ein `Int` ungleich null bzw. `false` zurückgibt. Ein Skript, das lediglich Dinge
ausgibt, endet also erfolgreich:

```verum
#!/usr/bin/env verum
print("done");        // Exit 0
```

### Stufen-Parität mit `fn main()` {#tier-parity-with-fn-main}

Dieselbe Weitergabe greift, wenn ein explizites `fn main() -> Int` im Interpreter
läuft — sein Rückgabewert wird zum Exit-Code, passend zu dem, was die
AOT-Kompilierung erzeugt (wo die C-Laufzeit den Rückgabewert von `main` als Argument
für `_exit` nimmt). Also:

```verum
fn main() -> Int {
    print("checking…");
    if check_failed() { return 2; }
    return 0;
}
```

```bash
$ verum run main.vr; echo "exit=$?"
checking…
exit=2
```

Der Interpreter- und der AOT-Pfad liefern identische Exit-Codes — eine Abweichung
zwischen Stufe 0 und Stufe 1 ist ein harter Vertragsbruch.

---

## Argumente {#arguments}

Ein Skript liest Kommandozeilenargumente über die Standardbibliothek —
`core.base.env.args()` liefert sie als `List<Text>` mit dem Programmnamen an
Index 0:

```verum
#!/usr/bin/env verum
mount core.base.env;

let args = env.args();
if args.len() < 2 {
    print("usage: greet.vr <name>");
    2
} else {
    print("hello, ");
    print(args[1]);
    0
}
```

```bash
$ ./greet.vr Alice
hello, Alice!
$ ./greet.vr; echo "exit=$?"
usage: greet.vr <name>
exit=2
```

Ein Skript darf kein `fn main` deklarieren. Wenn Sie feststellen, dass Sie nach
`fn main` greifen, ist Ihre Datei kein Skript, sondern eine Anwendung; entfernen Sie
die Shebang-Zeile und führen Sie sie über `verum run file.vr` aus.

---

## Warum Skripte in einer verifizierten Sprache {#why-scripts-in-a-verified-language}

Die meisten „Skriptsprachen“ sind aus gutem Grund dynamisch: Sie priorisieren
Iterationsgeschwindigkeit gegenüber Korrektheit. Verums Wette besteht darin, dass
beide nicht wirklich im Widerspruch stehen, wenn das Typsystem ausreichend
inferiert, die Kaltstartlatenz klein genug und der Compiler inkrementell genug ist.

Konkret erhält ein Verum-Skript:

- **Verfeinerungstypen.** `let port: Int{1024..=65535} = …` wird bereits beim
  Laden des Skripts geprüft. Ein falsches Literal schlägt fehl, bevor der Prozess
  irgendeine I/O ausführt.
- **Speichersicherheit.** Dreistufiges CBGR (Capability-basierte
  Generationenreferenzen). Standardmäßiges `&T` kostet **1,2–1,7 ns** pro
  Dereferenzierung; `&checked T` ist zur Kompilierzeit als sicher bewiesen und
  kostenfrei. Ein Skript als Shell-Ersatz erhält dieselbe `O(1)`-Garantie ohne
  Speicherlecks wie ein langlebiger Dienst.
- **Berechnungseigenschaften.** Der Rückgabetyp einer Funktion besagt bereits, ob
  sie fehlschlagen, allozieren oder I/O ausführen kann. Ein Skript, das eine
  unerwartete Grenze der Berechnungseigenschaften überschreitet, scheitert zur
  Kompilierzeit und nicht drei Minuten nach Beginn eines Deployments.
- **Die vollständige Standardbibliothek.** HTTP-Clients, SQLite, JSON,
  Nebenläufigkeits-Nurseries — die Primitive, die ein Binärprogramm
  ausliefernswert machen, sind genau die, die auch ein 30-zeiliges Skript
  erhaltenswert machen.
- **Derselbe SMT-Solver.** Fügen Sie einer Funktion im Skript `@verify(formal)`
  hinzu, und dasselbe SMT-Routing, das eine Protokollbibliothek prüft, prüft auch
  die Verträge des Skripts.

Die Kosten des Skriptmodus für Nutzer, die ihn nicht verwenden, betragen **null**.
Eine `.vr`-Datei ohne Shebang kompiliert exakt so wie vor Einführung des
Skriptmodus, und eine Skript-Quelle, die nur Deklarationen enthält, erzeugt keinen
Wrapper.

---

## Skripte mit Berechtigungen einschränken {#sandboxing-scripts-with-permissions}

Die CLI akzeptiert explizite Berechtigungsfreigaben (Grants) und wendet sie an
unterstützten Laufzeit- und nativen Berechtigungs-Gates an. Dies ist ein partieller
Durchsetzungsmechanismus, keine vollständige Isolation für nicht vertrauenswürdigen
Code. Eine Quelle ohne Berechtigungsdeklarationen oder Runner-Flags behält den
bisherigen uneingeschränkten Modus bei. Explizites `permissions = []`,
`default-permissions = []` oder `--deny-all` installiert eine Richtlinie ohne
Freigaben; eine leere Richtlinie wählt niemals uneingeschränkte Ausführung.

### Berechtigungen deklarieren {#declaring-grants}

Berechtigungen stehen im Frontmatter des Skripts, dem durch `// /// script`-Zeilen
begrenzten Inline-Metadatenblock. Das Frontmatter steht unmittelbar nach dem Shebang:

```verum
// /// script
// permissions = []
// ///
fn main() -> Int { 42 }
```

Jede Freigabe hat eine **Art (Kind)** und ein optionales **Ziel (Target)**:

| Art          | Bedeutung                                       | Zielgebunden             |
|--------------|-------------------------------------------------|--------------------------|
| `fs:read`    | Dateien lesen                                   | Ja (`fs:read=./data`)    |
| `fs:write`   | Dateien schreiben/erstellen/löschen (unlink)    | Ja                       |
| `net`        | TCP/UDP/HTTP ausgehend + lauschen               | Ja (`net=host:port`)     |
| `run`        | Unterprozesse starten, signalisieren, nicht-null beenden | Ja (Programmpfad) |
| `ffi`        | Rohes FFI / Inline-Assembly                     | Ja (Symbolname)          |
| `time`       | Wall-Clock- / Monotonic-Clock-Abfragen          | Nein                     |
| `random`     | Host-CSPRNG-Seeding                             | Nein                     |
| `env`        | Prozessumgebung lesen/schreiben                 | Nein                     |

Eine bloße Art gewährt den **Platzhalter (Wildcard)** für diesen Bereich:
`permissions = ["net"]` erlaubt jede Host:Port-Kombination, während
`permissions = ["net=internal.svc:5432"]` das aufgeführte Ziel deklariert. Die
tatsächliche Zieldurchsetzung hängt davon ab, ob das Gate diese Zielidentität
mitführt; siehe die Einschränkungen unten. Mehrere Ziele in einer Deklaration
kombinieren sich additiv (`["net=a:80", "net=b:80"]` erlaubt beides).

### CLI-Überschreibungen {#cli-overrides}

Sie können Berechtigungen auch über die Kommandozeile festlegen:

```bash
$ verum run --allow=fs:read=./logs script.vr  # Dateisystem-Freigabe hinzufügen
$ verum run --deny-all script.vr            # jede Freigabe verweigern
$ verum run --allow-all script.vr           # jeden Bereich freigeben
$ verum script.vr                          # Frontmatter-Richtlinie verwenden
```

CLI-Flags **erweitern** Frontmatter-Freigaben: Ein Frontmatter mit `["net"]`
plus `--allow=fs:read=./tmp` erhält am Ende beides. `--deny-all` ist die leere
Menge; `--allow-all` ist die Allmenge. Diese beiden Flags schließen sich
gegenseitig aus und überschreiben einzelne `--allow`-Freigaben. Jedes der beiden
Flags installiert eine Berechtigungsrichtlinie, selbst wenn die Quelle kein
Frontmatter besitzt, einschließlich gewöhnlicher `.vr`-Dateien.

Verwenden Sie `verum run` für Runner-Optionen. Ein bloßes `verum script.vr ...`
leitet Argumente nach der Datei an das Skript weiter, einschließlich Argumenten,
die wie Berechtigungs-Flags aussehen.

Berechtigungsmodus und Runner-Freigaben fließen neben Quelltext, Compiler und
anderen Ausführungs-Flags in die Cache-Identitäten sowohl von VBC als auch von AOT
ein. Eine eingeschränkte Anfrage kann kein unter uneingeschränkter Ausführung
zwischengespeichertes Binärprogramm wiederverwenden.

### Durchsetzung: dasselbe Gate, beide Stufen {#enforcement-same-gate-both-tiers}

Beide Richtlinien-Builder verwenden dieselben aufgelösten CLI-Freigaben und
dieselbe Bereichszuordnung. Dies gleicht Entscheidungen an übereinstimmenden Gates
ab; es belegt nicht, dass jede Operation in beiden Ausführungsstufen ein Gate
erreicht. Der Mechanismus:

* **Interpreter (Stufe 0).** Ein Laufzeit-`PermissionRouter` lebt innerhalb der
  Dispatch-Schleife. Jeder gegatete FFI-Aufruf (`open`, `connect`, `socket`,
  `_exit`, `mmap`, …) und jedes rohe Syscall-Gate prüft den Router. Ein
  verweigerter Aufruf löst ein Panic mit `permission denied: <scope>(<target>)`
  aus und beendet mit Exit-Code 143 (im SIGTERM-Stil, unterscheidbar vom
  Logik-Panic mit Exit-Code 1).

* **AOT (Stufe 1).** Die CLI übergibt die aufgelöste Richtlinie an den
  LLVM-Lowerer, der **die Freigaben zur Kompilierzeit in die erzeugte Binärdatei
  einbackt**. Jeder `PermissionAssert`-Opcode im Bytecode wird in eine von vier
  Formen gesenkt — ausgewählt pro Aufrufstelle zur Kompilierzeit, nicht zur
  Laufzeit:

  | Richtlinienzustand für diesen Bereich               | Emittierte IR                                       |
  |-----------------------------------------------------|-----------------------------------------------------|
  | Bedingungslos erlaubt (Wildcard / Always-Allow)     | **Kein Code** (die Zusicherung entfällt vollständig; LLVM sieht null Overhead) |
  | Vollständig verweigert (keine Freigabe irgendeiner Form) | Bedingungsloses `puts("permission denied …") + _exit(143) + unreachable` (LLVM entfernt den gegateten Intrinsic-Rumpf per DCE) |
  | Bestimmte Ziele aufgeführt                          | `switch i64 %target_id { T1 => ok, T2 => ok, default => panic }` (LLVM kompiliert das Switch zu kompakten Branch-on-Equal-Sequenzen) |
  | Keine Skriptmodus-Richtlinie installiert (vertrauenswürdiger Anwendungspfad) | **Kein Code** (jedes Gate entfällt; entspricht dem Allow-All-Standard des Interpreters) |

  Der Verweigerungszweig wird an jeder Berechtigungs-Assertionsstelle emittiert,
  sodass LLVM gleichwertige Zweige zusammenführen kann. Dies bietet keine
  Betriebssystem-Isolation und schützt keine Operationen ohne
  Berechtigungs-Assertion.

* **Zur Build-Zeit versiegelt.** Der AOT-Cache-Schlüssel enthält den
  Berechtigungsmodus und die Freigaben, sodass eine für eine Richtlinie
  zwischengespeicherte Binärdatei niemals für eine andere wiederverwendet wird.
  Die kompilierte `.bin`-Datei eines Skripts spiegelt stets die Richtlinie wider,
  die beim Bauen aktiv war.

### Grenzen der Durchsetzung {#enforcement-limits}

Die CLI bildet Lese- und Schreibfreigaben für das Dateisystem derzeit auf einen
einzigen Laufzeitbereich ab. Einige FFI-Grenzen führen ein Platzhalter-Ziel statt
eines Pfads oder Hosts mit, sodass feingranulare Zielfreigaben nicht einheitlich
durchsetzbar sind. Nicht klassifizierte FFI-Symbole umgehen die aktuelle
Grenz-Tabelle. Speicher und Kryptographie bleiben unabhängig von den
deklarierten Freigaben erlaubt.

Eingebettetes `Engine`, kompiliertes `Session` und verschachtelte
`World`-Ausführung haben ebenfalls unterschiedliche Pfade zur
Fähigkeitsvererbung. Betrachten Sie eine CLI-Richtlinie oder `Engine.sandboxed()`
nicht als vollständige Abschottung von Fremdcode. Die maßgeblichen
Implementierungsgrenzen sind
[`file.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/file.rs),
[`ffi_extended.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs)
und [`script_engine.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/script_engine.rs).

### Wire-Format-Vertrag {#wire-format-contract}

Interpreter und AOT-Lowerer einigen sich auf eine stabile
**Scope-Tag**-Zuordnung für den Wire-kodierten `PermissionAssert`-Opcode (ein
einzelnes Byte unmittelbar nach dem Opcode):

| Byte | Bereich       |
|------|---------------|
| 0    | Syscall       |
| 1    | FileSystem    |
| 2    | Network       |
| 3    | Process       |
| 4    | Memory        |
| 5    | Cryptography  |
| 6    | Time          |

Unbekannte Bytes fallen auf **Syscall** zurück — den am stärksten
eingeschränkten Bereich —, sodass eine fehlerhafte oder zukünftig getaggte
Aufrufstelle im Zweifel stärker und niemals schwächer absichert.

### Diagnosen {#diagnostics}

Ein verweigerter Aufruf erzeugt einen typisierten Fehler. Der Interpreter gibt aus:

```text
permission denied: Network(0xDEADBEEF)
```

Das AOT-Binärprogramm gibt, sofern mit dem Standard-Panic-Prolog kompiliert, aus:

```text
permission denied: script lacks `network` grant for this operation
```

und beendet mit Exit-Code 143. Werkzeuge (Test-Runner, On-Call-Dashboards) können
Fähigkeitsverletzungen anhand des Exit-Codes von Logik-Panics unterscheiden:
143 = Fähigkeit, 1 = Logik.

---

## Der Vertrag {#the-contract}

Die Invarianten, auf die Sie sich verlassen können:

1. **Der `#!`-Shebang an Byte 0 ist das einzige Skript-Signal.**
   Nicht die `.vr`-Endung, nicht eine Konvention beim Verzeichnislayout.
   Entweder sind die ersten beiden Bytes `#!` (oder ein `EF BB BF`-BOM gefolgt von
   `#!`), oder die Datei ist eine reguläre Bibliotheks-/Binärquelldatei.

2. **Rollen überschneiden sich nicht.** Eine Anwendung hat `fn main()` und keinen
   Shebang; ein Skript hat einen Shebang und kein `fn main()`. Ein in einer als
   Skript markierten Quelle deklariertes `fn main` ist eine reguläre Funktion — es
   ist nicht der Programmeinstiegspunkt. Um ein Skript zu einer Anwendung
   aufzuwerten, entfernen Sie den Shebang und fügen `fn main()` hinzu; um eine
   Anwendung zu einem Skript herabzustufen, tun Sie das Gegenteil.

3. **Reine Bibliotheksquellen bleiben unberührt.** Eine `.vr`-Datei ohne Shebang
   und ohne Top-Level-Anweisungen kompiliert exakt wie eh und je, ohne
   zusätzlichen Wrapper oder Laufzeitkosten.

4. **Ein fehlender Einstiegspunkt ist ein Fehler.** Eine `.vr`-Datei ohne Shebang
   UND ohne `fn main()` erzeugt eine klare „No entry point found“-Diagnose, die
   beide Wiederherstellungswege nennt (Shebang hinzufügen oder `fn main()`
   definieren).

5. **Exit-Codes von Interpreter und AOT stimmen überein.** Ob Sie das Skript
   über den Interpreter ausführen oder vorab kompilieren (`verum run --aot
   script.vr`), der Prozess-Exit-Code ist derselbe: Der Rückgabewert von
   Tail-Int / `fn main` erreicht das Betriebssystem über beide Stufen identisch.
