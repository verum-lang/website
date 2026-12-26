---
sidebar_position: 2
title: "Ihre erste Stunde"
description: "Einen Studio-Workspace öffnen, ein Programm und ein Skript ausführen sowie einen begrenzten Funktionsvertrag verifizieren."
locale: "de"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/de/docs/getting-started/first-hour"
---

# Ihre erste Stunde mit Verum {#your-first-hour-with-verum}

Nutzen Sie Studio zum Bearbeiten und Prüfen Ihres Quellcodes und verwenden Sie anschließend dieselbe Verum-Toolchain,
um ihn auszuführen und einen Funktionsvertrag zu verifizieren. Jedes der folgenden Beispiele ist eine vollständige Datei.

## Workspace öffnen {#open-a-workspace}

[Installieren Sie Verum](/de/docs/getting-started/installation), legen Sie ein leeres Verzeichnis an
und öffnen Sie es:

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

Öffnen Sie die vom Befehl ausgegebene URL. Halten Sie das zugehörige Sitzungs-Token vertraulich.
Falls Ihre Installation den Studio-Befehl nicht enthält, folgen Sie der
[Anleitung für den eigenständigen Studio-Build](/de/docs/tooling/studio#start-a-workspace).

Studio bietet einen Datei-Explorer, einen Editor und ein Ergebnispanel. Fahren Sie mit dem Mauszeiger
über ein Aktionssymbol, um dessen Bezeichnung und Tastenkürzel zu sehen. Öffnen Sie **Settings**, um die
Oberflächensprache oder die Tastenbelegung zu ändern. Studio läuft lokal und führt Programme mit den
Rechten Ihres Benutzerkontos aus; verwenden Sie nur Workspaces, deren Code Sie vertrauen.

## Ein vollständiges Programm ausführen {#run-a-complete-program}

Speichern Sie Folgendes als `main.vr` in Ihrem Workspace, aktualisieren Sie den Explorer und öffnen Sie die Datei:

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

Wählen Sie **Check source** (die Schaltfläche **Check**) und anschließend
**Run source** (**Run**). Das Programm gibt `49` aus. Bei fokussiertem Editor
führt Command/Ctrl + Umschalt + Eingabe **Check source** aus und
Command/Ctrl + Eingabe führt **Run source** aus. Beide Aktionen verwenden den
eingereichten Editor-Puffer, sodass auch eine ungespeicherte Änderung ihr
eigenes Ergebnis liefern kann. Command/Ctrl + S speichert den Quellcode auf der
Festplatte.

Die entsprechenden Terminalbefehle arbeiten mit der gespeicherten Datei:

```bash
verum check main.vr
verum run --interp main.vr
```

Ändern Sie das Argument auf `8` und führen Sie das Programm erneut aus: Die Ausgabe wird zu `64`. Prüfen Sie
im Ergebnispanel die Quellidentität und den Status des ausgewählten Laufs, bevor Sie ein früheres Ergebnis zur
Beurteilung Ihres aktuellen Codes heranziehen. Ein erfolgreicher Lauf belegt, was bei dieser konkreten Eingabe
geschehen ist; er beweist die Funktion nicht für jede ganze Zahl.

## Mit einem Skript experimentieren {#experiment-with-a-script}

Speichern Sie dies als `experiment.vr` und öffnen Sie die Datei in Studio:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Wählen Sie **Run source** (**Run**), um `42` auszugeben. Die Shebang-Zeile aktiviert das Skript-Parsing und erlaubt
Top-Level-Anweisungen ohne `fn main()`. Dasselbe gespeicherte Skript lässt sich direkt ausführen:

```bash
verum experiment.vr
```

Skripte teilen sich Sprache und Standardbibliothek von Verum mit regulären Anwendungen. Weitere Informationen zu
Argumenten, Berechtigungen und Ausführungs-Backends finden Sie unter
[Skriptmodus](/de/docs/getting-started/script-mode).

## Einen begrenzten Vertrag verifizieren {#verify-a-bounded-contract}

Speichern Sie dieses vollständige Programm als `increment.vr`:

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

Die Vorbedingung begrenzt die zulässige Eingabe auf `0` bis `99`, sodass das Addieren von eins bei `Int`
nicht überlaufen kann. Die Nachbedingung verlangt, dass der Rückgabewert größer als die Eingabe ist.
Starten Sie die Verifikation dieser Funktion im Terminal:

```bash
verum verify increment.vr --function increment --timeout 15
```

Die Zusammenfassungszeile meldet jede Ergebniskategorie getrennt — für diese
Datei:
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
(wobei `1 without obligations` für `main` steht). Prüfen Sie, dass `proved`
gleich `1` ist und `failed`, `timeout` sowie `skipped` sämtlich `0` sind. Dies
ist ein Ergebnis der formalen Verifikations-Engine für die ausgewählte Funktion
und ihren angegebenen Vertrag unter dem Modell des Verifizierers. Es ist
kein Beweis für die gesamte Anwendung, den Compiler oder jedes Laufzeitverhalten. Ein Timeout oder eine
übersprungene Verpflichtung ist kein erfolgreicher Beweis.

Ersetzen Sie `value + 1` durch `value - 1` und führen Sie denselben Verifikationsbefehl erneut aus. Die
Nachbedingung schlägt fehl; der Bericht liefert ein Gegenbeispiel und der Befehl beendet sich mit einem
Fehlerstatus. Stellen Sie die ursprüngliche Implementierung wieder her, bevor Sie fortfahren.

Die Studio-Aktion **Check a declaration** (Alt + Umschalt + Eingabe) prüft Deklarationen vom Typ
**Logical theorem** sowie **Finite function contract** (boolesche Funktionen und Funktionen über
feldfreien Varianten). Verwenden Sie den obigen CLI-Befehl `verum verify` für Funktionsverträge mit
Ganzzahlarithmetik wie `increment`; Modulprüfung und erfolgreiche Ausführung ersetzen keine formale
Verifikation.

## Weiterlernen {#continue-learning}

- [Sprachtour](/de/docs/getting-started/tour) — Typen, Funktionen und Kontrollfluss.
- [Studio](/de/docs/tooling/studio) — Projektnavigation, Diagnosen, überprüfte Agenten-Änderungen und
  quellgebundene Ergebnisse.
- [REPL](/de/docs/tooling/repl) — eine Terminalsitzung für kurze Experimente.
- [Graduelle Verifikation](/de/docs/verification/gradual-verification) — Verträge und Verifikationsstufen.
