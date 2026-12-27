---
sidebar_position: 7
title: Skriptmodus
description: Einzeldatei-Verum-Skripte ohne Boilerplate, mit Inline-Auswertung, bedarfsgesteuertem Prelude, Exit-Code-Weitergabe, granularen Berechtigungen sowie Interpreter- oder nativer AOT-Ausführung.
locale: "de"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/de/docs/getting-started/script-mode"
---

# Skriptmodus {#script-mode}

Verum-Skripte sind einzelne `.vr`-Dateien mit Top-Level-Anweisungen.
Sie nutzen das vollständige Typsystem, das Speichermodell und die Standardbibliothek
der Sprache ohne `verum.toml`, ohne explizites `fn main()` und ohne wiederholten `mount`-Boilerplate.

Diese Seite dokumentiert die Möglichkeiten des Skriptmodus, wie man Verum-Skripte
schreibt und ausführt sowie welchen Vertrag Parser, CLI und Laufzeit durchsetzen.

---

## Schnellstart {#quick-start}

Speichern Sie diese eigenständige Datei als `squares.vr` und führen Sie sie direkt
mit `verum run squares.vr` aus — es ist kein `Verum.toml`-Manifest erforderlich:

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## Quellform und Ausführungs-Backend {#two-execution-roles-three-invocation-modes}

Verum unterscheidet zwei **Rollen**, die eine `.vr`-Quelldatei einnehmen kann:

- Eine **Verum-Anwendung** deklariert `fn main()` und besitzt keinen Skript-Header.
  Sie läuft im Interpreter (`verum run file.vr`) oder wird zu einem nativen Binary
  kompiliert (`verum run --aot file.vr` / `verum build file.vr`).

- Ein **Verum-Skript** beginnt mit einem `#!`-Shebang an Byte 0 (UTF-8-BOM-tolerant)
  oder einem Inline-Metadatenblock im PEP-723-Stil (`// /// script`).
  Top-Level-Anweisungen laufen in Quellreihenfolge über einen synthetisierten
  Einstiegs-Wrapper. Ein Skript darf zudem `fn main()` ohne Top-Level-Anweisungen
  deklarieren, wenn eine ausführbare Shebang-Datei eine explizite Einstiegsfunktion bevorzugt.

Das Ausführungs-Backend bestimmt, ob dieser Einstieg im VBC-Interpreter (Tier 0)
oder als kompiliertes natives Binary (Tier 1 AOT) läuft:

| Backend | Quellform | Aufruf | Signal |
|---|---|---|---|
| **Interpreter** | Anwendung | `verum run file.vr [-- args…]` | `fn main()` (synchron oder asynchron) |
| **AOT** | Anwendung | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **Interpreter** | Skript | `verum file.vr [args…]` *oder* `./file.vr` | `#!`-Shebang an Byte 0 |
| **Interpreter** | Skript | `verum run [--interp] file.vr [-- args…]` | `#!` oder `// /// script` |
| **AOT** | Skript | `verum run --aot file.vr [-- args…]` | `#!` oder `// /// script` |
| **Eigenständiges Binary** | Skript | `verum build file.vr` | `#!` oder `// /// script` |
| **Inline / Stdin** | Skript | `verum -e '<code_or_expr>'` / `verum -` | Impliziter Skriptmodus |
| **Watch** | Skript | `verum watch file.vr [--aot] [--clear] [-- args…]` | Neustart beim Speichern |

Eine `.vr`-Datei ohne Shebang kann die Kurzform `verum file.vr` nicht verwenden;
ein direkter Aufruf gibt einen konkreten Lösungshinweis aus:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## Dein erstes Skript {#your-first-script}

Speichere diesen Code als `hello.vr` und mache die Datei ausführbar:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # Betriebssystem-Shebang-Ausführung
verum hello.vr              # Direkter Aufruf (Tier 0, gecachter VBC)
verum run --aot hello.vr    # Natives Binary (Tier 1, gecachtes AOT mit execve)
verum build hello.vr        # Eigenständige native ausführbare Datei
```

(`-o <FILE>` bei `verum build` ist für Terminalausgaben mit `--emit-obj`
oder `--emit-asm` reserviert; das Bauen einer eigenständigen nativen
ausführbaren Datei schreibt in den von `verum build` ausgegebenen
Standard-Ausgabepfad.)

Kompilierter Bytecode wird in `~/.verum/script-cache/` zwischengespeichert
(LZ4-komprimiert mit automatischer LRU-Bereinigung), kompilierte native Binaries
in `~/.verum/script-aot-cache/`. Beide Caches hashen den Einstiegsquelltext, die
Compiler-Identität, Ausführungsflags, Berechtigungsrichtlinie, Sprachfeatures,
den Digest der eingebetteten Standardbibliothek sowie jede transitive lokale Abhängigkeit.

---

## Inline-Auswertung und Standardeingabe {#inline-eval-and-stdin}

Für schnelle Einzeiler und Shell-Pipelines lässt sich Code direkt über `-e` / `--eval`
übergeben oder per `-` aus der Standardeingabe lesen:

```bash
verum -e '21 * 2'                        # reine Ausdrücke geben automatisch aus: 42
verum -e 'let x = 21; print(x * 2)'      # Mehr-Anweisungs-Skripte laufen unverändert
echo 'print(f"sum={6 * 7}");' | verum -  # Skript aus der Standardeingabe lesen
```

Inline-Aufrufe über `-e` und `-` laufen vollständig im Arbeitsspeicher, ohne temporäre
Dateien anzulegen oder den Festplatten-Skriptcache zu füllen, und melden exakte 1-basierte
Zeilennummern unter `<eval>` bzw. `<stdin>`, unabhängig davon, ob das aktuelle
Arbeitsverzeichnis eine `verum.toml` enthält.

---

## Bedarfsgesteuertes Skript-Prelude ohne Boilerplate {#script-prelude}

Skripte benötigen für alltägliche Aufgaben keine wiederholten `mount`-Deklarationen.
Verweist ein Skript auf einen der folgenden ungebundenen Bezeichner, injiziert der
Compiler automatisch ausschließlich die genau verwendeten selektiven `mount`-Deklarationen
— ohne Overhead für ungenutzte Module und ohne das Bibliotheks-`core.prelude` zu belasten:

- **Prozess & Umgebung**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **Dateien & Pfade**: `read_file`, `read_to_string`, `write_file`, `read_bytes`,
  `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **Daten, Text & Shell**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **Zeit & HTTP**: `Duration`, `Instant`, `Http1Client`

Benutzerdeklarationen, explizite `mount`-Anweisungen und Top-Level-`let`-Bindungen
haben stets Vorrang und überdecken Prelude-Namen sauber.

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## Top-Level-Anweisungen, `?`-Weitergabe und `sh#`-Literale {#top-level-statements}

Im Skriptmodus lassen sich Anweisungen und Deklarationen in Quellreihenfolge frei mischen:

```verum
#!/usr/bin/env verum

// 1. let-Bindungen und Top-Level-`?`-Fehlerweitergabe (Result oder Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. Shell-Befehlsliterale mit automatischem POSIX-Escaping bei ${expr}.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. Top-Level-defer / errdefer und unsafe-Blöcke.
defer print("(cleanup ran)");

// 4. Hilfsdeklarationen neben Anweisungen.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **Top-Level-`?`**: Funktioniert in Skripten sowohl für `Result<T, E>` als auch für
  `Maybe<T>` ohne explizite Rückgabetyp-Deklaration. Bei `Err(e)` oder `None` geben
  sowohl Tier 0 als auch Tier 1 AOT die Fehlermeldung auf `stderr` aus und beenden den
  Prozess mit einem Exit-Status ungleich Null.
- **Bereichsgebundene `await`-Erkennung**: Ein Skript wird nur dann asynchron, wenn
  `await` auf Top-Level erscheint. Ein `await` innerhalb eines `async { ... }`-Blocks,
  eines Closures oder einer `async fn`-Deklaration macht das Top-Level-Skript nicht asynchron.
- **Shell-Literale (`sh#"..."`)**: Jede `${expr}`-Interpolation wird vor dem Bau von
  `ShellCommand` automatisch über `Escaper.posix` abgesichert. Verwende `$unsafe{expr}`
  nur dann, wenn vertrauenswürdige Shell-Syntax gezielt unverändert eingefügt werden soll.

---

## Exit-Codes {#exit-codes}

Der Abschlusswert eines Skripts bestimmt den Prozess-Exit-Status in Tier 0 und Tier 1 AOT identisch:

### Regel 1 — abschließendes `Int` wird zum Exit-Code {#rule-1-tail-int-becomes-the-exit-code}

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

### Regel 2 — abschließendes `Bool` folgt der Unix-Konvention {#rule-2-tail-bool-follows-unix-convention}

`true` beendet mit `0` (Erfolg); `false` beendet mit `1` (Fehler):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### Regel 3 — alles andere beendet mit `0` {#rule-3-anything-else-exits-0}

`Unit` (`()`), `Float`, `Text` und strukturierte Werte beenden mit `0`, sofern das
Skript keine Panic auslöst, keinen Fehler per `?` weiterreicht und nicht `exit(code)` aufruft.

---

## Inline-Metadaten (`// /// script`) und `[profile]` {#frontmatter}

Skripte können TOML-Metadaten direkt nach dem optionalen Shebang (oder am Dateianfang
ohne Shebang) in `// /// script` … `// ///`-Zeilenkommentaren einbetten:

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

Erkannte Felder:

- `verum`: Minimale Verum-Toolchain-Versionsanforderung (Semver-Spezifikation, vor der Ausführung geprüft).
- `dependencies`: Inline-Cog-Abhängigkeiten in Kurzform (`"json@1"`) oder als Tabelle
  (`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`). Lokale
  `path`-Abhängigkeiten werden auch von `verum lsp` automatisch für Hover,
  Vervollständigungen, Diagnosen und Sprung zur Definition aufgelöst.
- `permissions`: Granulare Berechtigungsfreigaben, die zur Laufzeit durchgesetzt werden.
- `edition`: Sprach-Edition (informativ).
- `[profile]`: Skriptspezifische Ausführungsstandards (`tier = 0 | 1`, `opt-level = 0..=3`,
  `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`). Mit `tier = 1` wird
  automatisch die gecachte Tier-1-AOT-Ausführung gewählt, ohne `--aot` anzugeben.
- `[run]`: Laufzeit-Standardwerte einschließlich `default-permissions = [...]`, die mit
  `permissions` und CLI-`--allow`-Flags zusammengeführt werden.

---

## Watch-Modus {#watch-mode}

Mit `verum watch` wird ein eigenständiges Skript automatisch neu ausgeführt, sobald sich
die Datei selbst oder benachbarte `.vr`-Dateien ändern:

```bash
verum watch deploy.vr --clear               # Tier-0-Interpreter
verum watch bench.vr --aot -- --iterations 5 # Tier-1-AOT mit weitergereichten Argumenten
```

---

## Warum Skripte in einer verifizierten Sprache {#why-scripts-in-a-verified-language}

Verum-Skripte erben dieselben Garantien wie kompilierte Anwendungen:

- **Refinement-Typen**: `let port: Int { self >= 1024 && self <= 65535 } = …`
  wird geprüft, bevor das Skript I/O ausführt.
- **Speichersicherheit**: Dreistufiges CBGR (**Capability-Based Generational
  References**) schützt Standardreferenzen `&T` mit einem Prüfbudget von `< 15 ns`,
  während `&checked T` statisch ohne Laufzeitkosten (`0 ns`) verifiziert wird.
- **Berechnungseigenschaften und explizite Kontexte**: Compile-Zeit-Eigenschaften
  (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) und explizite `using [...]`-Kontexte
  funktionieren in Skripten und Binaries identisch.
- **Vollständige Standardbibliothek**: JSON, TOML, HTTP, SQLite, Regex, Glob,
  Shell-DSLs und strukturierte Nebenläufigkeits-Nurseries stehen sofort bereit.
- **Derselbe formale Verifizierer**: Mit `@verify(formal)` an einer Funktion im Skript
  prüft dieselbe Verifikations-Pipeline, die Bibliotheken auditiert, auch die Verträge des Skripts.

---

## Skripte mit Berechtigungen absichern {#sandboxing-scripts-with-permissions}

Die CLI setzt explizite Berechtigungsfreigaben über Laufzeit- und native Prüfstellen hinweg durch.
Eine Quelle ohne `permissions` im Frontmatter und ohne CLI-Berechtigungsflags läuft uneingeschränkt.
Explizite `permissions = []`, `default-permissions = []` oder `--deny-all` aktivieren
eine Deny-All-Richtlinie mit null Freigaben.

### Freigaben deklarieren {#declaring-grants}

Jede Freigabe besteht aus einer **Art** und einer optionalen kommagetrennten **Zielliste**:

| Art | Bedeutung | Zielspezifisch |
|---|---|---|
| `fs:read` | Dateien und Metadaten lesen | Ja (`fs:read=./data`) — Pfadpräfix mit lexikalischer `..`-Normalisierung |
| `fs:write` | Dateien schreiben, erstellen, umbenennen oder löschen | Ja (`fs:write=./out`) — getrennt von `fs:read` |
| `net` | Ausgehendes und lauschendes TCP/UDP/HTTP | Ja (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | Umgebungsvariablen lesen, auflisten (`env.vars()`) und ändern | Ja (`env=PATH,APP_MODE`) |
| `run` | Unterprozesse und Shell-Befehle starten | Ja (`run=git`, `run=/usr/bin/env`) |
| `ffi` | Rohe FFI-/Syscall-Grenzen | Ja (Symbolname) |
| `time` | Privilegierte Uhrzeitänderung | Nein (nur pauschal) |
| `random` | Host-CSPRNG-Seeding | Nein (nur pauschal) |

Dateisystem-Freigaben erzwingen strikte Trennung von Lesen und Schreiben sowie
lexikalische Pfadnormalisierung: `fs:read=./data` erlaubt das Lesen von `./data/file.txt`,
verweigert das Schreiben von `./data/file.txt` und blockiert Ausbrüche wie
`./data/../secret.txt`. Umgebungsfreigaben filtern die Aufzählung von `env.vars()` und
steuern sowohl Lesezugriffe (`var`, `var_opt`) als auch Änderungen (`set_var`, `remove_var`).

### CLI-Überschreibungen {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # nur lesende Präfixfreigabe hinzufügen
verum run --allow=env=APP_MODE script.vr      # einzelne Umgebungsvariable freigeben
verum run --deny-all script.vr                # alle Freigaben verweigern
verum run --allow-all script.vr               # alle Bereiche freigeben
verum script.vr                               # Frontmatter-Richtlinie verwenden
```

CLI-Flags `--allow` ergänzen Frontmatter-Freigaben. `--deny-all` und `--allow-all`
schließen einander aus und überschreiben frühere Angaben. Berechtigungsmodus und
Freigaben fließen in beide Cache-Schlüssel (VBC und AOT) ein, sodass ein eingeschränkter
Lauf niemals einen uneingeschränkten Cache-Eintrag wiederverwendet.

### Durchsetzung: dasselbe Richtlinienmodell in beiden Stufen {#enforcement-same-policy-model-across-tiers}

* **Interpreter (Tier 0)**: Ein `PermissionRouter` prüft sowohl Hash-basierte
  (`PermissionAssert` / roher Syscall) als auch strukturierte String-Zielrichtlinien
  (`check_target`) hinter einem `(scope, target_id)`-Warm-Path-Cache. Verweigerte
  Dateisystem-, Netzwerk- und Shell-Operationen liefern typisierte `PermissionDenied`-Fehler;
  verweigerte Umgebungs- oder rohe Syscall-Prüfungen lösen eine Permission-Denied-Panic aus.

* **AOT (Tier 1)**: Die aufgelöste Richtlinie wird zur Compile-Zeit in das native Binary
  eingebrannt. Bedingungslos erlaubte `PermissionAssert`-Stellen werden vollständig entfernt;
  verweigerte Stellen werden zu einem unbedingten Fehlerabbruch gesenkt; spezifische
  Zielfreigaben werden zu kompakten Ziel-ID-Prüfungen gesenkt.

### Grenzen der Durchsetzung {#enforcement-limits}

Skriptberechtigungen bilden eine Laufzeit-Capability-Schicht der Sprache und keinen
OS-Container oder Kernel-Sandbox-Mechanismus. Nicht klassifizierte rohe FFI-Symbole
außerhalb der Laufzeit-Grenztabelle umgehen das FFI-Gate, und die Bereiche `Memory`
sowie `Cryptography` bleiben standardmäßig offen. Eingebettete `Engine`-, kompilierte
`Session`- und verschachtelte `World`-Ausführungspfade verwalten die
Capability-Vererbung eigenständig. Für nicht vertrauenswürdigen Code sollten
Verum-Skriptberechtigungen mit Betriebssystem-Isolation (Container, seccomp oder
macOS-Sandbox-Profile) kombiniert werden.

### Wire-Format-Vertrag {#wire-format-contract}

Interpreter und natives Backend teilen eine stabile Byte-Tag-Zuordnung für `PermissionAssert`:

| Byte | Bereich |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

Unbekannte Bytes (`>= 11`) fallen auf `Syscall` zurück, sodass fehlerhafte Aufrufstellen
unter strengerer Absicherung geschlossen fehlschlagen.

---

## Der Vertrag {#the-contract}

1. **Explizites Skript-Signal**: Entweder ein `#!`-Shebang an Byte 0 (BOM-tolerant),
   ein Inline-Frontmatter-Block `// /// script` oder der explizite Inline-/Stdin-Modus
   (`verum -e` / `verum -`) aktiviert das Skript-Parsing.
2. **Klare Trennung von Anwendungen**: Bibliotheks- und Anwendungsmodule ohne
   Skript-Header bleiben unberührt und frei von Wrapper-Overhead.
3. **Stufenparität**: Interpreter (Tier 0) und natives AOT (Tier 1) stimmen bei
   Einstiegsauflösung, Exit-Codes, Top-Level-`?`-Fehlerbehandlung, `sh#`-Escaping
   und Cache-Invalidierung überein.
