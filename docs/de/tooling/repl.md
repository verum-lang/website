---
sidebar_position: 6
title: "REPL"
description: "Interaktive Verum-Terminalsitzung auf Basis des vollständigen Typprüfers, der Standardbibliothek, der Skript-Präludium-Umgebung und des VBC-Interpreters."
locale: "de"
canonicalId: "tooling/repl"
canonicalSha256: "e7680187e7a8fb18"
slug: "/de/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` bietet eine interaktive Terminalsitzung auf Grundlage der vollständigen Verum-Kompilierungspipeline, der eingebetteten Standardbibliothek, des bedarfsgesteuerten Skript-Präludiums und des VBC-Interpreters. Nutzen Sie [Studio](/de/docs/tooling/studio), wenn Sie eine grafische Arbeitsumgebung mit Projektnavigation, Editor-Diagnosen und gespeicherten Ergebnissen bevorzugen.

## Starten {#launching}

```bash
verum repl
```

Geben Sie Ausdrücke, Bindungen oder Deklarationen direkt an der Eingabeaufforderung ein:

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

Reine Ausdrücke werden automatisch ausgewertet und ausgegeben. Explizite Ausgaben (`print(...)`, `println(...)`) und Kontrollflussanweisungen laufen ohne doppelte Ausgabe ab.

## Ausdrücke, Bindungen und Neudefinition {#expressions-bindings-and-redefinition}

- **Persistente Laufzeitbindungen**: `let`-Bindungen (`let x = ...`, `let mut count = 0`) bleiben über Eingaben hinweg für beliebige Laufzeitwerte (`List`, `Map`, `Text`, Records, Closures und mit `?` entpackte Werte) ohne Typannotation erhalten. Ein erneutes `let x = ...` überschattet die vorherige Bindung sauber.
- **Neudefinierbare Deklarationen**: Top-Level-Deklarationen (`fn`, `type`, `protocol`, `const`, `static`, `implement`, `context`, `mount`) bleiben in der Sitzung bestehen. Das Neudefinieren eines benannten `fn`, `type`, `protocol`, `const` oder `static` ersetzt die vorherige Definition ohne Duplikatfehler.
- **Fehlgeschlagene Eingaben beschädigen die Sitzung nicht**: Syntax-, Typ- oder Laufzeitfehler verwerfen nur die fehlerhafte Eingabe und bewahren alle bisherigen gültigen Bindungen und Deklarationen.
- **Bedarfsgesteuertes Skript-Präludium**: Skript-Hilfsmittel (`args`, `env`, `read_file`, `write_file`, `json`, `toml`, `Regex`, `sh#"..."`, `glob`, `Duration`, `Instant`, `Http1Client`) stehen automatisch ohne manuelles `mount` zur Verfügung.

## Interaktive Bearbeitung und mehrzeilige Eingabe {#interactive-editing-and-multi-line-input}

In interaktiven Unix-Terminals bietet `verum repl` integrierte Zeilenbearbeitung:

- **Cursor- und Zeilensteuerung**: Pfeiltasten links/rechts, Pos1 (`Ctrl-A`), Ende (`Ctrl-E`), Rücktaste, Entf, bis Zeilenende löschen (`Ctrl-K`), bis Zeilenanfang löschen (`Ctrl-U`), Wort löschen (`Ctrl-W`), Bildschirm leeren (`Ctrl-L`) und Zeile abbrechen (`Ctrl-C`).
- **Persistenter Verlauf**: Pfeiltasten hoch/runter blättern durch den sitzungsübergreifenden Verlauf in `~/.verum/repl_history`.
- **Tab-Vervollständigung**: vervollständigt `:Befehle`, Verum-Schlüsselwörter, Namen des Skript-Präludiums sowie aktive Bindungen und Deklarationen der Sitzung.
- **Nicht-TTY-Modus**: Wird `stdin` über eine Datei oder Pipe gespeist, wechselt die REPL automatisch auf einfache Zeilenlesung ohne Escape-Sequenzen.

Die Eingabeaufforderung wechselt auf `...`, solange runde `()`, eckige `[]` oder geschweifte `{}` Klammern offen sind (Klammern in Zeichenketten und Kommentaren werden ignoriert). Mit `:clear` oder `Ctrl-C` verwerfen Sie den mehrzeiligen Puffer.

## Befehle (`:`) {#commands}

| Befehl | Aktion |
| --- | --- |
| `:help`, `:h` | Befehlshilfe und Beispiele anzeigen. |
| `:quit`, `:q`, `:exit` | REPL-Sitzung beenden und Verlauf speichern. |
| `:type`, `:t <expr>` | Den Verum-Typ von `<expr>` über den Typprüfer ermitteln und anzeigen. |
| `:load`, `:l <file>` | Deklarationen aus einer `.vr`-Datei prüfen und in die Sitzung laden. |
| `:time <expr>` | `<expr>` auswerten und Kompilier- sowie Ausführungszeit ausgeben. |
| `:bindings`, `:b` | Aktive `mount`-Importe, Deklarationen und `let`-Bindungen auflisten. |
| `:history` | Aktuellen Befehlsverlauf der Sitzung anzeigen. |
| `:source` | Zusammengesetzten Sitzungsquelltext ausgeben. |
| `:status` | Pipeline- und Sitzungsübersicht anzeigen. |
| `:clear`, `:c` | Ausstehenden Mehrzeilen-Puffer verwerfen. |
| `:reset`, `:r` | Alle Bindungen, Deklarationen und offenen Eingaben zurücksetzen. |

Eine erfolgreiche REPL-Auswertung liefert Laufzeit-Evidenz, keinen formalen Beweis. Nutzen Sie die [CLI-Verifikation](../verification/gradual-verification.md) zur formalen Prüfung von Funktionsverträgen.

## Dateien vorladen {#preloading-files}

Laden Sie Deklarationen vor der ersten Eingabe mit `--preload` oder während einer Sitzung mit `:load`:

```bash
verum repl --preload helpers.vr
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## Skripte außerhalb der REPL ausführen {#running-scripts-outside-the-repl}

Für Einzeiler, `stdin`-Pipelines oder Skriptdateien ohne interaktive Sitzung verwenden Sie `verum -e '<expr>'`, `verum -`, `verum script.vr` oder `verum watch script.vr`. Siehe [Skriptmodus](../getting-started/script-mode.md) und [Ihre erste Stunde](../getting-started/first-hour.md).

## Siehe auch {#see-also}

- [Studio](./studio.md)
- [CLI-Referenz](../reference/cli-commands.md)
- [Skriptmodus](../getting-started/script-mode.md)
