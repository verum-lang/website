---
sidebar_position: 5
title: Skriptmodus
description: Einzeldatei-Verum-Skripte über eine Shebang-Zeile, mit Top-Level-Anweisungen, Exit-Code-Weitergabe sowie Interpreter- oder nativer Ausführung.
locale: "de"
canonicalId: "getting-started/script-mode"
canonicalSha256: "bd7ef26b67c5fdb9"
slug: "/de/docs/getting-started/script-mode"
---

# Skriptmodus {#script-mode}

Verum-Skripte sind einzelne `.vr`-Dateien mit Top-Level-Anweisungen.
Sie nutzen das Typsystem, das Speichermodell und die Standardbibliothek der Sprache
ohne eine `verum.toml` oder ein explizites `fn main()`.

Diese Seite ist die verbindliche Referenz dafür, was der Skriptmodus leistet, wie
man heute ein Verum-Skript schreibt und welchen genauen Vertrag
Parser, CLI und Laufzeit durchsetzen.

---

## Quellform und Ausführungs-Backend {#two-execution-roles-three-invocation-modes}

Verum zieht eine strikte Grenze zwischen zwei **Rollen**, die eine `.vr`-Quelldatei
einnehmen kann. Die Rolle wird durch den Dateiinhalt bestimmt:

- Eine **Verum-Anwendung** deklariert `fn main()`. Sie kann vom
  Interpreter ausgeführt oder per AOT zu einem nativen Binary kompiliert werden – beide
  Pfade verwenden denselben `main`-Einstieg. Kein Shebang.

- Ein **Verum-Skript** beginnt mit einem `#!`-Shebang an Byte 0 und hat
  **kein `fn main()`** – Top-Level-Anweisungen sind das Programm. Ein
  innerhalb eines Skripts geschriebenes `fn main` ist eine reguläre Funktion, nicht der
  Einstiegspunkt. Der synthetisierte Wrapper um die Top-Level-Anweisungen
  ist immer der Einstieg.

Die Quellform wählt den Einstiegspunkt. Das Ausführungs-Backend bestimmt,
ob dieser Einstieg im Interpreter oder in einem nativen Binary läuft:

| Backend | Quellform | Aufruf | Erforderliches Quellsignal |
|---|---|---|---|
| **Interpreter** | Anwendung | `verum run file.vr [-- args…]` | `fn main()` (sync oder async) |
| **AOT** | Anwendung | `verum run --aot file.vr` | `fn main()` |
| **Interpreter** | Skript | `verum file.vr [args…]` *oder* `./file.vr` | `#!`-Shebang an Byte 0 |
| **Interpreter** | Skript | `verum run --interp file.vr [-- args…]` | `#!`-Shebang an Byte 0 |
| **AOT** | Skript | `verum run --aot file.vr [-- args…]` | `#!`-Shebang an Byte 0 |

Die Shebang-Zeile ist **das** Signal, das ein Skript von einer
Bibliotheks-/Binary-Quelle unterscheidet. Eine `.vr`-Datei ohne Shebang muss
über `verum run` aufgerufen werden; der Versuch, die verkürzte Schreibweise darauf
anzuwenden, liefert einen präzisen Hinweis:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

Der Hinweis greift vor jeder Subcommand-Auswertung, sodass ein
falsch getippter Aufruf eine einzeilige Korrektur statt einer verwirrenden
Fehlermeldung „unknown subcommand“ erhält.

---

## Ihr erstes Skript {#your-first-script}

Speichern Sie dies als `hello.vr` und machen Sie die Datei ausführbar:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr            # über OS-Shebang-Exec
verum hello.vr        # direkter Aufruf
verum run hello.vr    # explizite Form, funktioniert ebenfalls
```

Alle drei Formen erzeugen identische Ausgaben. Sowohl die Kernel-Shebang-Ausführung
unter Unix als auch die Kurzform `verum hello.vr` landen
an demselben Skript-Einstieg innerhalb des Compilers.

### Was hinter den Kulissen geschieht {#what-happens-behind-the-scenes}

Wenn die Quelle mit `#!` beginnt (BOM-tolerant – Editoren, die eine
UTF-8-BOM voranstellen, werden akzeptiert), erlaubt der Compiler Top-Level-Anweisungen
neben den üblichen Deklarationen und verpackt sie in eine
implizite Einstiegsfunktion. Jede nachfolgende Phase – Typprüfung,
Verfeinerungs-Verifikation, Speicheranalyse, Codegen – behandelt das
Skript identisch zu einem regulären `fn main()`-Programm. Der Skriptmodus
ist ein einziges Signal am Anfang der Datei; alles Nachgelagerte
durchläuft denselben Compiler, der auch Ihre Binaries baut.

---

## Top-Level-Anweisungen {#top-level-statements}

Im Skriptmodus werden Anweisungen akzeptiert, die auf Modulebene einer
Bibliothek Syntaxfehler wären. Der vollständige Umfang:

```verum
#!/usr/bin/env verum

// 1. let-Bindungen — lokale Variablen im Python-Stil im Geltungsbereich des Wrappers.
let greeting = "hello";
let target = "world";

// 2. Ausdrucksanweisungen — beliebige Funktionen aufrufen, print usw.
print(f"{greeting}, {target}!");

// 3. defer / errdefer — RAII-Aufräumen am Skriptende.
defer print("(cleanup ran)");

// 4. Gemischt mit Top-Level-Deklarationen — hier deklariert, unten aufgerufen.
fn shout(s: Text) -> Text {
    return s.to_uppercase();
}

print(shout("done"));
```

Die Quellreihenfolge bleibt wortgetreu erhalten: Elemente erscheinen vor dem
Wrapper im AST, aber der Rumpf des Wrappers enthält die Anweisungen in
genau der Reihenfolge, in der Sie sie geschrieben haben, sodass ein `let x = …` das
darüber deklarierte `fn` ohne zusätzlichen Aufwand referenzieren kann.

Eine Nicht-Skript-`.vr`-Datei (ohne Shebang) akzeptiert diese
Top-Level-Formen **nicht** – `let user = "x"` würde als
Bibliotheksmodus-Konstantenkurzform geparst werden, und `print(user); defer
cleanup()` würde fehlschlagen, da es sich nicht um Deklarationen handelt. Die
strikte Shebang-Anforderung hält beide Grammatiken eindeutig, sodass
dieselbe Datei niemals stillschweigend zwischen den Modi wechselt.

---

## Exit-Codes {#exit-codes}

Der besondere Vorteil des Zusammenspiels von Skriptmodus und Verums Typsystem besteht darin,
dass **der Wert eines Skripts sein Exit-Code ist**. Drei Regeln decken
jeden Fall ab:

### Regel 1 – Der Schlussausdruck wird zum Exit-Code {#rule-1-tail-expression-becomes-the-exit-code}

Wenn die letzte Top-Level-Anweisung ein Ausdruck *ohne*
abschließendes Semikolon ist, hebt der Parser ihn in die Endposition des
Wrappers und gibt seinen Wert zurück. Ein `Int`-Wert ist der
Prozess-Exit-Status:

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

Standard-Verum-Semantik für Blöcke als Ausdrücke – dieselbe Regel,
die `fn f() -> Int { print("x"); 7 }` den Wert 7 zurückgeben lässt – angewendet
auf den impliziten Skript-Wrapper. Keine neue Syntax, keine `return`-Verrenkungen,
keine Sonderfall-Heuristik für den „letzten Wert“.

### Regel 2 – `Bool` folgt der Unix-Konvention {#rule-2-bool-follows-unix-convention}

Ein `Bool`-Schlusswert wird auf die Unix-Exit-Code-Konvention abgebildet: `true` →
0 (Erfolg), `false` → 1 (Fehlschlag):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok    // Exit 0 wenn check_thing() true zurückgab, sonst 1
```

### Regel 3 – Alles andere bedeutet Erfolg {#rule-3-anything-else-is-success}

`Unit` (`()`), `Nil`, `Float`, `Text`, Objekte, Zeiger – keines davon
hat Exit-Code-Semantik. Das Skript endet mit 0, sofern kein
Panic aufgetreten ist oder ein ungleich-null `Int`/`false` zurückgegeben wurde. Ein Skript, das
lediglich Dinge ausgibt, endet daher erfolgreich:

```verum
#!/usr/bin/env verum
print("done");        // Exit 0
```

### Stufenparität mit `fn main()` {#tier-parity-with-fn-main}

Dieselbe Weitergabe greift, wenn ein explizites `fn main() -> Int`
unter dem Interpreter läuft – sein Rückgabewert wird zum Exit-Code,
was dem entspricht, was die AOT-Kompilierung erzeugt (bei der die C-Laufzeit
den Rückgabewert von `main` als Argument für `_exit` nimmt). Beispiel:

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

Der Interpreter- und der AOT-Pfad liefern identische Exit-Codes –
eine Abweichung zwischen Stufe 0 und Stufe 1 ist eine harte
Vertragsverletzung.

---

## Argumente {#arguments}

Ein Skript liest Kommandozeilenargumente über die Standardbibliothek –
`core.base.env.args()` liefert sie als `List<Text>` mit dem
Programmnamen an Index 0:

```verum
#!/usr/bin/env verum
mount core.base.env;

let args = env.args();
if args.len() < 2 {
    print("usage: greet.vr <name>");
    2
} else {
    print(f"hello, {args[1]}!");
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

Ein Skript darf kein `fn main` deklarieren. Wenn Sie feststellen, dass Sie
`fn main` benötigen, ist Ihre Datei kein Skript – sie ist eine Anwendung;
entfernen Sie den Shebang und führen Sie sie über `verum run file.vr` aus.

---

## Warum Skripte in einer verifizierten Sprache {#why-scripts-in-a-verified-language}

Die meisten „Skriptsprachen“ sind aus einem bestimmten Grund dynamisch: Sie
priorisieren Iterationsgeschwindigkeit gegenüber Korrektheit. Verums Wette ist, dass
diese beiden gar nicht im Widerspruch stehen, wenn das Typsystem
ausreichend inferiert ist, die Kaltstartlatenz klein genug ist und der
Compiler inkrementell genug arbeitet.

Konkret erhält ein Verum-Skript:

- **Verfeinerungstypen.** `let port: Int { self >= 1024 && self <= 65535 } = …`
  wird beim Laden des Skripts geprüft. Ein falsches Literal schlägt fehl, bevor der Prozess
  irgendeine I/O ausführt.
- **Speichersicherheit.** Dreistufiges CBGR (**Capability-basierte
  Generationenreferenzen**). Standard-`&T` trägt ein Ziel-Prüfbudget von `< 15 ns`
  pro Dereferenzierung; `&checked T` ist zur Kompilierzeit als sicher bewiesen bei `0 ns` Overhead. Ein Shell-Ersatzskript erhält dasselbe `O(1)`-Speichersicherheitsmodell
  wie ein langlebiger Dienst.
- **Berechnungseigenschaften und explizite Kontexte.** Der Compiler
  inferiert Berechnungseigenschaften (`Pure`, `IO`, `Async`, `Fallible`,
  `Mutates`) zur Kompilierzeit, während Laufzeitabhängigkeiten explizite
  `using [...]`-Kontextgrenzen überschreiten. Ein Skript, das eine Reinheitsbedingung
  verletzt oder eine nicht deklarierte Kontextgrenze überschreitet, schlägt zur Kompilierzeit
  fehl, nicht drei Minuten nach einem Deployment.
- **Die vollständige Standardbibliothek.** HTTP-Clients, SQLite, JSON,
  Nebenläufigkeits-Nurseries – die Primitive, die ein Binary
  auslieferungswürdig machen, sind auch das, was ein 30-Zeilen-Skript
  bewahrenswert macht.
- **Derselbe SMT-Solver.** Fügen Sie `@verify(formal)` zu einer Funktion
  in einem Skript hinzu, und dasselbe SMT-Routing, das eine
  Protokollbibliothek prüft, überprüft auch die Verträge des Skripts.

Die Kosten des Skriptmodus für Benutzer, die ihn nicht verwenden, betragen **null**.
Eine `.vr`-Datei ohne Shebang wird exakt so kompiliert, wie sie es
vor der Existenz des Skriptmodus getan hätte, und eine Quelle im Skriptmodus,
die nur Deklarationen enthält, erzeugt keinen Wrapper.

---

## Skripte mit Berechtigungen sandboxen {#sandboxing-scripts-with-permissions}

Die CLI akzeptiert explizite Berechtigungserteilungen (Grants) und wendet sie an unterstützten
Laufzeit- und nativen Berechtigungs-Gates an. Dies ist ein partieller Durchsetzungsmechanismus, keine vollständige
Isolation für nicht vertrauenswürdigen Code. Eine Quelle ohne Berechtigungsdeklarationen oder Runner-Flags
behält den bisherigen uneingeschränkten Modus bei. Explizites `permissions = []`,
`default-permissions = []` oder `--deny-all` installiert eine Richtlinie ohne Grants;
eine leere Richtlinie wählt niemals eine uneingeschränkte Ausführung aus.

### Berechtigungen deklarieren {#declaring-grants}

Berechtigungen stehen im Frontmatter des Skripts, dem inline
Metadatenblock, der durch `// /// script`-Zeilen begrenzt wird. Das Frontmatter
steht unmittelbar nach dem Shebang:

```verum
#!/usr/bin/env verum
// /// script
// permissions = []
// ///
print("sandboxed script");
0
```

Jede Berechtigung hat eine **Art** (`Kind`) und ein optionales **Ziel** (`Target`):

| Art          | Bedeutung                                       | Zielgebunden möglich     |
|--------------|-------------------------------------------------|--------------------------|
| `fs:read`    | Dateien lesen                                   | Ja (`fs:read=./data`)    |
| `fs:write`   | Dateien schreiben/erstellen/entfernen           | Ja                       |
| `net`        | TCP/UDP/HTTP ausgehend + lauschen               | Ja (`net=host:port`)     |
| `run`        | Unterprozesse starten, signalisieren, nicht-null beenden | Ja (Programmpfad) |
| `ffi`        | Rohes FFI / Inline-Assembly                     | Ja (Symbolname)          |
| `time`       | Wanduhr- / monotone Uhrzeit lesen               | Nein                     |
| `random`     | Host-CSPRNG-Seeding                             | Nein                     |
| `env`        | Prozessumgebung lesen/schreiben                 | Nein                     |

Eine bloße Art gewährt den **Platzhalter (Wildcard)** für diesen Geltungsbereich:
`permissions = ["net"]` erlaubt jede Host:Port-Kombination,
während `permissions = ["net=internal.svc:5432"]` das
aufgeführte Ziel deklariert. Die tatsächliche Zieldurchsetzung hängt davon ab, ob das Gate diese
Zielidentität trägt; siehe die Einschränkungen unten. Mehrere Ziele in einer Deklaration werden
additiv kombiniert (`["net=a:80", "net=b:80"]` erlaubt beide).

### CLI-Überschreibungen {#cli-overrides}

Sie können Berechtigungen auch über die Kommandozeile auswählen:

```bash
$ verum run --allow=fs:read=./logs script.vr  # eine Dateisystem-Berechtigung hinzufügen
$ verum run --deny-all script.vr            # jede Berechtigung verweigern
$ verum run --allow-all script.vr           # jeden Geltungsbereich gewähren
$ verum script.vr                          # Frontmatter-Richtlinie verwenden
```

CLI-Flags **ergänzen** Frontmatter-Grants: Ein Frontmatter, das
`["net"]` deklariert, plus `--allow=fs:read=./tmp` ergibt am Ende
beide. `--deny-all` ist die leere Menge; `--allow-all` ist die
universelle Menge. Diese beiden Flags schließen sich gegenseitig aus und überschreiben
einzelne `--allow`-Grants. Jedes der beiden Flags installiert eine Berechtigungsrichtlinie,
selbst wenn die Quelle kein Frontmatter hat, einschließlich gewöhnlicher `.vr`-Dateien.

Verwenden Sie `verum run` für Runner-Optionen. Ein bloßes `verum script.vr ...` leitet
Argumente nach der Datei an das Skript weiter, einschließlich Argumenten, die wie
Berechtigungs-Flags aussehen.

Berechtigungsmodus und Runner-Grants fließen neben Quelle, Compiler und anderen
Ausführungs-Flags in die Cache-Identitäten von sowohl VBC als auch AOT ein. Eine eingeschränkte
Anfrage kann kein Binary wiederverwenden, das unter uneingeschränkter Ausführung zwischengespeichert wurde.

### Durchsetzung: dasselbe Gate, beide Stufen {#enforcement-same-gate-both-tiers}

Beide Policy-Builder verwenden dieselben aufgelösten CLI-Grants und Scope-Zuordnungen.
Dies gleicht Entscheidungen an übereinstimmenden Gates ab; es garantiert nicht, dass jede
Operation in beiden Ausführungsstufen ein Gate erreicht. Der Mechanismus:

* **Interpreter (Stufe 0).** Ein Laufzeit-`PermissionRouter` sitzt
  in der Dispatch-Schleife. Jeder gegatete FFI-Aufruf (`open`,
  `connect`, `socket`, `_exit`, `mmap`, …) und jedes rohe
  Syscall-Gate prüft den Router. Ein verweigerter Aufruf löst einen Panic mit
  `permission denied: <scope>(<target>)` aus und endet mit Exit-Code 143
  (SIGTERM-artig, unterscheidbar vom Logik-Panic-Exit 1).

* **AOT (Stufe 1).** Die CLI übergibt die aufgelöste Richtlinie an den
  LLVM-Lowerer, der **die Grants zur Kompilierzeit fest in das erzeugte
  Binary einbrennt**. Jeder `PermissionAssert`-Opcode im
  Bytecode wird in eine von vier Formen heruntergebrochen – ausgewählt pro Aufrufstelle
  zur Kompilierzeit, nicht zur Laufzeit:

  | Richtlinienstatus für diesen Geltungsbereich | Emittierte IR                                    |
  |----------------------------------------------|--------------------------------------------------|
  | Bedingungslos erlaubt (Wildcard / Always-Allow) | **Kein Code** (der Assert entfällt vollständig; LLVM sieht null Overhead) |
  | Vollständig verweigert (keine Grants jeglicher Form) | Bedingungsloses `puts("permission denied …") + _exit(143) + unreachable` (LLVM entfernt den gegateten Intrinsic-Rumpf via DCE) |
  | Spezifische Ziele aufgeführt                 | `switch i64 %target_id { T1 => ok, T2 => ok, default => panic }` (LLVM kompiliert das Switch zu kompakten Branch-on-Equal-Sequenzen) |
  | Keine Skriptmodus-Richtlinie installiert (vertrauenswürdiger Anwendungspfad) | **Kein Code** (jedes Gate entfällt; entspricht dem Allow-All-Standard des Interpreters) |

  Der Verweigerungszweig wird an jeder Permission-Assertion-Stelle emittiert, sodass
  LLVM gleichwertige Zweige zusammenführen kann. Dies bietet keine Betriebssystem-Isolation
  und schützt keine Operationen, die keine Permission-Assertion besitzen.

* **Zur Build-Zeit versiegelt.** Der AOT-Cache-Schlüssel enthält den
  Berechtigungsmodus und die Grants, sodass ein für eine Richtlinie zwischengespeichertes Binary
  niemals für eine andere wiederverwendet wird. Die kompilierte `.bin` eines Skripts spiegelt
  stets die Richtlinie wider, die beim Build aktiv war.

### Grenzen der Durchsetzung {#enforcement-limits}

Die CLI bildet Dateisystem-Lese- und Schreibberechtigungen derzeit auf einen einzigen Laufzeit-Scope ab.
Einige FFI-Grenzen tragen ein Platzhalter-Ziel statt eines Pfads oder Hosts, sodass
feingranulare Ziel-Grants nicht einheitlich durchsetzbar sind. Unklassifizierte FFI-Symbole
umgehen die aktuelle Grenztabelle. Speicher und Kryptografie bleiben
unabhängig von den deklarierten Grants erlaubt.

Eingebettete `Engine`, kompilierte `Session` und verschachtelte `World`-Ausführung haben ebenfalls
unterschiedliche Pfade zur Vererbung von Capabilities. Behandeln Sie eine CLI-Richtlinie oder
`Engine.sandboxed()` nicht als vollständige Abschottung von Code Dritter. Die relevanten
Implementierungsgrenzen sind
[`file.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/file.rs),
[`ffi_extended.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs)
und [`script_engine.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/script_engine.rs).

### Wire-Format-Vertrag {#wire-format-contract}

Der Interpreter und der AOT-Lowerer einigen sich auf eine stabile
**Scope-Tag**-Zuordnung für den Wire-kodierten `PermissionAssert`-Opcode
(einzelnes Byte unmittelbar nach dem Opcode):

| Byte | Scope         |
|------|---------------|
| 0    | Syscall       |
| 1    | FileSystem    |
| 2    | Network       |
| 3    | Process       |
| 4    | Memory        |
| 5    | Cryptography  |
| 6    | Time          |

Unbekannte Bytes fallen auf **Syscall** zurück – den am stärksten eingeschränkten
Scope –, sodass eine fehlerhafte oder zukünftig getaggte Aufrufstelle im Zweifel
strenger statt schwächer gegatet wird.

### Diagnosen {#diagnostics}

Ein verweigerter Aufruf liefert eine typisierte Fehlermeldung. Der Interpreter gibt aus:

```text
permission denied: Network(0xDEADBEEF)
```

Das AOT-Binary gibt, sofern mit dem Standard-Panic-Prolog kompiliert, aus:

```text
permission denied: script lacks `network` grant for this operation
```

und beendet sich mit 143. Werkzeuge (Test-Runner, On-Call-Dashboards) können
Capability-Verletzungen anhand des Exit-Codes von Logik-Panics unterscheiden:
143 = Capability, 1 = Logik.

---

## Der Vertrag {#the-contract}

Die Invarianten, auf die Sie sich verlassen können:

1. **Der `#!`-Shebang an Byte 0 ist das einzige Skript-Signal.**
   Nicht die `.vr`-Endung, keine Verzeichnislayout-Konvention.
   Entweder sind die ersten beiden Bytes `#!` (oder eine `EF BB BF`-BOM
   gefolgt von `#!`) oder die Datei ist eine reguläre Bibliotheks-/Binary-Quelle.

2. **Rollen überschneiden sich nicht.** Eine Anwendung hat `fn main()` und keinen
   Shebang; ein Skript hat einen Shebang und kein `fn main()`. Ein `fn main`,
   das innerhalb einer als Skript markierten Quelle deklariert wird, ist eine reguläre Funktion –
   es ist nicht der Programmeinstieg. Um ein Skript zu einer Anwendung hochzustufen,
   entfernen Sie den Shebang und fügen `fn main()` hinzu; um eine Anwendung zu einem
   Skript herabzustufen, tun Sie das Umgekehrte.

3. **Reine Bibliotheksquellen bleiben unberührt.** Eine `.vr`-Datei
   ohne Shebang und ohne Top-Level-Anweisungen kompiliert
   exakt so wie immer, ohne zusätzlichen Wrapper oder Laufzeitkosten.

4. **Ein fehlender Einstieg ist ein Fehler.** Eine `.vr`-Datei ohne
   Shebang UND ohne `fn main()` erzeugt eine klare „No entry
   point found“-Diagnose, die beide Behebungspfade auflistet
   (einen Shebang hinzufügen oder `fn main()` definieren).

5. **Exit-Codes von Interpreter und AOT stimmen überein.** Ob Sie das
   Skript über den Interpreter ausführen oder vorab kompilieren
   (`verum run --aot script.vr`), der Prozess-Exit-Code ist
   derselbe: Der Rückgabewert von Tail-Int / `fn main` erreicht das Betriebssystem
   über beide Stufen hinweg identisch.
