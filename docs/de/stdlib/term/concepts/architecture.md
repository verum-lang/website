---
sidebar_position: 1
title: Architektur
description: "Die siebenschichtige Architektur des Verum-TUI-Frameworks und warum sie so aufgebaut ist."
locale: "de"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "cc13e5c9a2acb32b"
slug: "/de/docs/stdlib/term/concepts/architecture"
---

# Architektur {#architecture}

`core.term` ist in sieben Schichten unterteilt. Jede Schicht hat eine
einzige Zuständigkeit und hängt ausschließlich von den darunterliegenden
Schichten ab, sodass Sie genau auf der Abstraktionsebene einsteigen
können, die Ihr Programm benötigt.

```mermaid
flowchart TB
    subgraph L6["Schicht 6 — Anwendungs-Framework"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Schicht 5 — Widgets"]
      W1["Block · Paragraph"]
      W2["List · Table · Tree"]
      W3["Canvas · Chart"]
      W4["Input · TextArea · Dropdown · Split"]
    end
    subgraph L4["Schicht 4 — Layout"]
      Rect --> Constraint --> Flex --> Grid
    end
    subgraph L3["Schicht 3 — Rendering"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Schicht 2 — Stil"]
      Color --> Style --> Theme
    end
    subgraph L1["Schicht 1 — Ereignisse"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Schicht 0 — Rohe E/A"]
      Termios --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Entwurfsprinzipien {#design-principles}

1. **Reifikation statt Magie.** Seiteneffekte sind Werte (`Command`, `Subscription`), die von der Runtime interpretiert werden — `update` bleibt rein.
2. **Die Sprache nutzen.** Das Framework ist ein Konsument von `core.async` (Kanäle, Spawn, Timer, Abbruch) und `core.sync` (Atomics, Futex), keine Neuimplementierung.
3. **Komponierbar, nicht monolithisch.** Widgets sind einfache Typen mit einer `render`-Methode; Layouts sind reine Funktionen von `Rect` + Kindern auf `List<Rect>`.
4. **Protokolle statt Vererbung.** `Widget`, `StatefulWidget`, `Styled`, `Shape` sind kleine Protokolle; Komposition ersetzt tiefe Klassenhierarchien.
5. **Industrietaugliches Unicode, immer.** Graphem-Cluster sind überall die Einheit für Cursor-Navigation und Anzeigebreite, nicht UTF-8-Bytes.

## Schicht 0 — Rohe E/A {#layer-0-raw-i-o}

Modul: `core.term.raw`

| Datei | Zuständigkeit |
|---|---|
| `termios.vr` | Speichern und Wiederherstellen des POSIX-Terminalzustands über libSystem unter macOS und direkte Terminal-ioctls unter Linux |
| `wincon.vr` | Windows Console Host / VT-Aktivierung (`@ffi("kernel32")`) |
| `escape.vr` | `EscapeWriter` — CSI- / OSC- / DCS- / SS3-Hilfsfunktionen |
| `screen.vr` | Betreten/Verlassen des alternativen Bildschirms |
| `cursor.vr` | Cursor-Form + -Sichtbarkeit |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities` |
| `clipboard.vr` | OSC 52 setzen/lesen |

Die libc-Deklaration in `termios.vr` ist eine aktuelle
Implementierungsabhängigkeit; `core/term/event/source.vr` deklariert
ebenfalls libc `poll`. Host-Interpreter-Handler dürfen libc verwenden,
aber generierter nativer AOT-Terminalcode muss die [strikte Zielgrenze](/de/docs/architecture/no-libc-architecture)
einhalten: direkte Syscalls unter Linux und erlaubte libSystem-Einstiegspunkte
unter macOS. Die Tabelle ist kein Nachweis dafür, dass ein generiertes
Terminalprogramm bereits konform ist.

Die rohe Schicht allokiert niemals und liest niemals Terminaleingaben — sie
schreibt ausschließlich Bytes. Das Lesen ist Aufgabe von Schicht 1.

## Schicht 1 — Ereignisse {#layer-1-events}

Modul: `core.term.event`

Ein kleiner Pushdown-FSM-Eingabeparser übersetzt Byteströme in
strukturierte Ereignisse (`Event.Key`, `Event.Mouse`, `Event.Resize`,
`Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Es gibt zwei
Frontends:

* `EventStream` — synchron, blockierend oder mit zeitlich begrenztem Poll.
* `AsyncEventStream` implementiert `AsyncIterator` für `for await`. Unter Linux und macOS stellt er außerdem `next_event()` für einen `select`-Zweig bereit.

Mausereignisse werden standardmäßig im Format SGR Extended (1006) geparst.
Der Parser versteht außerdem X10-, Xterm-Normal- und urxvt-Kodierungen.

## Schicht 2 — Stil & Farbe {#layer-2-style-color}

Modul: `core.term.style`

`Color` ist ein Summentyp aus `Base16 | Ansi256 | Rgb | Hsl | Lab`. Das
`ColorProfile` des Zielterminals wird einmal beim Start erkannt;
`adapt_color()` senkt ein `Color` mithilfe des wahrnehmungsorientierten
CIELAB-Abstands statt des naiven euklidischen RGB-Abstands auf die beste
Annäherung des Terminals ab, was die empfundene Helligkeit und den Farbton
auf 16-Farben-Shells bewahrt.

Themes sind erstklassig: Ein `Theme` weist semantische Rollen zu
(`surface`, `primary`, `accent`, `error`, `success`, `muted`) statt roher
Farben, sodass eine Anwendung zur Laufzeit zwischen dunkel ↔ hell wechseln
kann, indem sie das Theme austauscht, statt jedes Widget anzufassen.

## Schicht 3 — Rendering {#layer-3-rendering}

Modul: `core.term.render`

Die Rendering-Engine arbeitet doppelt gepuffert. Pro Frame:

1. Die Anwendung rendert Widgets in `next: Buffer`.
2. `flush_diff(prev, next)` gibt die minimalen Escape-Sequenzen aus, um
   das Terminal von `prev` in `next` zu überführen.
3. Die Puffer werden getauscht; das bisherige `next` wird zu `prev`.

Der Diff-Algorithmus besitzt drei Fast-Paths:

* **Zeilenweises Überspringen (Row-level skip)** — eine in beiden Puffern identische Zeile gibt keine Bytes aus.
* **Natürliches Vorrücken** — aufeinanderfolgende Zellen derselben Zeile benötigen keine Cursor-Bewegung.
* **CUF/CUB-Zusammenfassung** — jeder horizontale Cursor-Sprung wird zu einem einzigen `ESC [ n C` / `ESC [ n D`.

Der gesamte Frame wird in synchronisierte Ausgabe nach Mode 2026
eingebettet, sodass das Terminal entweder den vollständigen neuen Frame
oder den vollständigen vorherigen anzeigt — niemals einen zerrissenen
Zwischenzustand.

## Schicht 4 — Layout {#layer-4-layout}

Modul: `core.term.layout`

Drei Layout-Engines, jeweils passend für ein anderes Problem:

* **`Constraint`** — linearer Solver zum Aufteilen eines Rechtecks nach `Length`, `Percentage`, `Ratio`, `Min`, `Max`, `Fill`. Am schnellsten.
* **`Flex`** — vollständiges CSS Flexbox Level 1, einschließlich mehrzeiligem Umbruch, `flex-grow`, `flex-shrink` und aller Varianten von `justify-content` / `align-items` / `align-content`.
* **`Grid`** — CSS Grid Level 1 mit `fr`-Einheiten, `minmax()` und Auto-Tracks.

Alle drei geben `List<Rect>` zurück — die gewählte Engine ist ein
Implementierungsdetail, das nicht in die Widgets durchschlägt.

## Schicht 5 — Widgets {#layer-5-widgets}

Modul: `core.term.widget`

Jedes Widget implementiert entweder `Widget` (zustandslos — reine Funktion
von `(self, Rect, Buffer)`) oder `StatefulWidget` (mit einem assoziierten
Typ `State`). Die Bibliothek umfasst derzeit zwanzig Widgets; siehe den
[Widget-Index](../widgets/overview.md) für die vollständige Liste.

## Schicht 6 — Anwendungs-Framework {#layer-6-app-framework}

Modul: `core.term.app`

Die Elm-Architektur: `Model`, `update(msg) -> Command`, `view(frame)`,
`subscriptions() -> Subscription`. Die Runtime interpretiert `Command` und
`Subscription` als Werte — `update` ist rein, alle Seiteneffekte werden
reifiziert und auf der Async-Runtime mit strukturiertem Abbruch gestartet.

Eine ausführliche Behandlung finden Sie unter [Das Elm-Muster in Verum](./elm-pattern.md).
