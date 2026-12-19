---
sidebar_position: 6
title: REPL
description: Eine Terminalsitzung für Verum-Deklarationen und explizite Programmausgabe.
locale: "de"
canonicalId: "tooling/repl"
canonicalSha256: "4c70a1e390832041"
slug: "/de/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` stellt eine zeilenorientierte Terminalsitzung bereit, die auf dem VBC-Compiler und dem VBC-Interpreter basiert. Verwenden Sie [Verum Studio](/de/docs/tooling/studio) für eine grafische Arbeitsumgebung mit Projektnavigation, Editor-Diagnosen und protokollierten Ergebnissen.

## Starten {#launching}

```bash
verum repl
```

Geben Sie eine Deklaration ein und verwenden Sie sie in einer späteren Eingabeaufforderung:

```text
verum[1]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[2]> print(twice(21));
42
verum[3]> :quit
Goodbye!
```

Verwenden Sie explizite `print(...)`-Anweisungen, um Ergebnisse anzuzeigen. Bloße Ausdrücke werden derzeit ausgeführt, ohne ihren Wert automatisch auszugeben.

## Ausdrücke und Definitionen {#expressions-and-definitions}

Deklarationen werden als Quelltext akkumuliert und für nachfolgende Operationen neu kompiliert. Eine erfolgreiche Deklaration steht späteren Eingabeaufforderungen zur Verfügung. Eine fehlgeschlagene Deklaration wird nicht in die Sitzung übernommen.

Ein `let` auf Eingabeaufforderungsebene wird zu einer Sitzungsdeklaration angehoben: Eine nicht annotierte Bindung wird zu `const`, während eine Bindung mit explizitem Typ zu `static` wird. Dies stellt keine gewöhnliche veränderliche lokale Variable über mehrere Eingabeaufforderungen hinweg bereit. Verwenden Sie ein Skript oder eine Anwendung, wenn Ausführungsreihenfolge und persistenter Laufzeitzustand eine Rolle spielen.

## Mehrzeilige Eingabe {#multi-line-input}

Die Eingabeaufforderung wechselt zu `...`, solange Begrenzungszeichen offen bleiben. Vervollständigen Sie die Eingabe, um sie abzuschicken, oder verwenden Sie `:clear`, um den ausstehenden Puffer zu verwerfen. Dies ist eine einfache Zeileneingabe und kein vollständiger Editor; Verum Studio bietet den grafischen Bearbeitungs-Workflow.

## Befehle (`:`) {#commands}

| Befehl | Aktion |
| --- | --- |
| `:help`, `:h` | Befehlshilfe anzeigen. |
| `:quit`, `:q`, `:exit` | Sitzung beenden. |
| `:clear`, `:c` | Ausstehenden Mehrzeilen-Puffer verwerfen. |
| `:reset`, `:r` | Akkumulierte Deklarationen und den ausstehenden Puffer leeren. |
| `:source` | Akkumulierten Deklarations-Quelltext ausgeben. |
| `:status` | Pipeline- und Sitzungsinformationen anzeigen. |

In dieser Terminal-REPL gibt es keine Befehle wie `:verify`, `:load`, `:save`, `:type` oder Profiling-Befehle. Speichern Sie ein vollständiges Programm und verwenden Sie die [CLI-Verifikation](../verification/gradual-verification.md) für Funktionsverträge. Eine erfolgreiche REPL-Auswertung ist ein Ausführungsnachweis, kein Beweis.

## Sitzungs-Replay {#session-replay}

Um Deklarationen vor der ersten Eingabeaufforderung zu laden, speichern Sie dies als `helpers.vr`:

```verum
fn twice(value: Int) -> Int {
    value * 2
}
```

```bash
verum repl --preload helpers.vr
```

Geben Sie anschließend `print(twice(21));` ein, um `42` auszugeben. Das Vorabladen validiert die Deklarationen des Moduls und fügt sie hinzu; es ist kein Notebook-Replay und keine Aufzeichnung früherer Läufe.

## Ausführen eines Skripts (ohne REPL) {#running-a-script-no-repl}

Verwenden Sie `verum script.vr` für eine Datei, die mit einem Skript-Shebang beginnt, oder `verum run --interp app.vr` für eine Anwendung, die `fn main()` deklariert. Siehe [Skriptmodus](../getting-started/script-mode.md) und [Ihre erste Stunde](../getting-started/first-hour.md) für vollständige Beispiele.

## Programmgesteuerte Nutzung der REPL {#using-the-repl-programmatically}

Die Terminal-REPL wird durch die Rust-Komponente `verum_compiler::Repl` implementiert. Es gibt kein Standardbibliotheksmodul `core.eval.repl`, das ein Verum-Programm einbinden könnte.

## Siehe auch {#see-also}

- [Verum Studio](./studio.md)
- [CLI-Referenz](../reference/cli-commands.md)
- [Skriptmodus](../getting-started/script-mode.md)
