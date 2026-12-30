---
sidebar_position: 1
title: Architektur
description: "Die siebenschichtige Architektur des Verum-TUI-Frameworks und warum sie so aufgebaut ist."
locale: "de"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/de/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "Architektur-Konzeptleitfaden für core.term; 30 von 33 Suiten über die Schichten 0–6 bestehen unter dem Interpreter (raw/capabilities und app/accessibility complete, app/command stable, 18 von 19 Widgets partial), während render/{diff, graphics} und widget/canvas unverifiziert bleiben."
---

# Architektur {#architecture}

`core.term` ist in sieben Schichten unterteilt. Jede Schicht hat eine
einzige Zuständigkeit und hängt ausschließlich von den darunterliegenden
Schichten ab, sodass Sie genau auf der Abstraktionsebene einsteigen können,
die Ihr Programm benötigt.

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
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Schicht 4 — Layout"]
      Rect --> Constraint --> FlexLayout --> GridLayout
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
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Schnellstart {#quick-start}

Komponieren Sie die Schichten 2, 3 und 4 (`Style`, `Buffer` und `Rect`) direkt, ohne die Event-Loop der Schicht 6 zu starten:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## Entwurfsprinzipien {#design-principles}

1. **Reifikation statt Magie.** Seiteneffekte sind Werte (`Command`, `Subscription`), die von der Runtime interpretiert werden — `update` bleibt rein.
2. **Die Sprache nutzen.** Das Framework baut direkt auf den Protokollen `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext` und `AsyncIterator` aus `core.async` sowie auf `core.time.Instant`-Timern auf — ohne eine separate Runtime oder `core.sync`-Primitive einzubinden.
3. **Komponierbar, nicht monolithisch.** Widgets sind einfache Typen mit einer `render`-Methode; Layouts sind reine Funktionen, die ein `Rect` sowie Kind-Constraints oder Tracks auf `List<Rect>` abbilden (oder `List<List<Rect>>` bei `GridLayout`).
4. **Protokolle statt Vererbung.** `Widget`, `StatefulWidget`, `Styled`, `Shape` sind kleine Protokolle; Komposition ersetzt tiefe Klassenhierarchien.
5. **Industrietaugliches Unicode, immer.** Graphem-Cluster sind überall die Einheit für Cursor-Navigation und Anzeigebreite, nicht UTF-8-Bytes.

## Schicht 0 — Rohe E/A {#layer-0-raw-i-o}

Modul: `core.term.raw`

| Datei | Zuständigkeit |
|---|---|
| `termios.vr` | `PosixTerminal` — Speichern und Wiederherstellen des POSIX-Terminalzustands über `core.sys.darwin.libsystem` unter macOS und direkte `ioctl`-Syscalls (`TCGETS`/`TCSETSF`) unter Linux |
| `wincon.vr` | `WindowsTerminal` — Windows Console API / Virtual Terminal Processing über `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — CSI- / OSC- / DCS-Hilfsfunktionen und Escape-Builder |
| `screen.vr` | Betreten/Verlassen des alternativen Bildschirms, Terminalgrößenabfragen (`get_terminal_size`) und Cursorpositionsabfrage (`query_cursor_position`) |
| `cursor.vr` | Cursor-Bewegung, Speichern/Wiederherstellen, Sichtbarkeit, Form (`CursorShape`) und DSR-Positionsabfrage |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities` sowie OSC-11-Hintergrundabfrage (`query_background_color`) |
| `clipboard.vr` | OSC-52-Setzen/Lesen (`clipboard_set`, `clipboard_get`) |

Weder `core.term.raw` noch `core.term.event.source` deklarieren libc direkt:
Unter Linux laufen Terminalmodus-Steuerung, Lesen, Schreiben und Polling über
direkte `core.sys.linux.syscall`-Aufrufe (`ioctl`, `read`, `write`, `ppoll`);
unter macOS laufen sie über die dokumentierte Grenze `core.sys.darwin.libsystem`;
unter Windows nutzen sie `core.sys.windows.kernel32`. Siehe die
[strikte Zielgrenze](/de/docs/architecture/no-libc-architecture) für die
Plattformregeln generierter AOT-Programme.

`RawTerminal` erweitert `Read + Write`: Backends puffern ausgehende
Escape-Sequenzen und bieten rohe Byte-Leseoperationen sowie zeitbegrenzte
Antworthelfer (`blocking_read`, `poll_read`, `query_cursor_position`,
`query_background_color`), während das Dekodieren von Byteströmen in
strukturierte Eingabeereignisse Aufgabe von Schicht 1 ist.

## Schicht 1 — Ereignisse {#layer-1-events}

Modul: `core.term.event`

Ein endlicher Automat als Eingabeparser (`InputParser`) übersetzt Byteströme in
strukturierte Ereignisse (`Event.Key`, `Event.Mouse`, `Event.Resize`,
`Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Es gibt zwei
Frontends:

* `EventStream` — synchron, blockierend (`read`) oder zeitbegrenztes Polling (`poll`, `poll_result`).
* `AsyncEventStream` — implementiert `AsyncIterator` (für `for await`) und `Stream` und stellt `next_event()` für einen `select`-Zweig unter Linux, macOS und Windows bereit.

Mausereignisse werden im Format SGR Extended (Mode 1006, `CSI < ... M/m`) über
`parse_sgr_mouse` dekodiert. `RawTerminal.set_mouse_capture(true)` aktiviert
Normal-Tracking, Any-Event-Tracking und SGR-Extended-Kodierung (`?1000h`,
`?1003h`, `?1006h`), sodass Terminals Mauseingaben im SGR-Format melden.

## Schicht 2 — Stil & Farbe {#layer-2-style-color}

Modul: `core.term.style`

`Color` ist ein Summentyp aus `Reset`, den 16 benannten ANSI-Basisfarben
(`Black` bis `White` sowie `DarkGrey` und `Grey`), `Ansi256(Int)`,
`TrueColor(Rgb)` und `FromHsl(Hsl)`. Das `ColorProfile` des Zielterminals wird
beim Start erkannt; `adapt_color()` senkt ein `Color` mithilfe des
wahrnehmungsorientierten CIELAB-Abstands (`Lab`, über `Rgb.to_lab()`) statt des
naiven euklidischen RGB-Abstands auf die beste Annäherung des Terminals ab und
bewahrt so empfundene Helligkeit und Farbton auf 16-Farben-Shells.

Themes sind erstklassig: Ein `Theme` weist semantische Stilrollen zu
(`surface`, `surface_dim`, `primary`, `secondary`, `error`, `warning`,
`success`, `info`, `text`, `text_muted`, `selection`, `cursor` sowie
Rahmenrollen) statt roher Farben, sodass eine Anwendung zur Laufzeit zwischen
dunkel ↔ hell wechseln kann, indem sie das Theme austauscht, statt jedes Widget
anzufassen.

## Schicht 3 — Rendering {#layer-3-rendering}

Modul: `core.term.render`

Die Rendering-Engine arbeitet doppelt gepuffert. Pro Frame:

1. Die Anwendung rendert Widgets in `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` gibt die minimalen
   Escape-Sequenzen aus, um das Terminal von `prev` in `next` zu überführen.
3. Die Puffer werden getauscht; das bisherige `next` wird zu `prev`.

Der Diff-Algorithmus besitzt drei Fast-Paths:

* **Zeilenweises Überspringen (Row-level skip)** — eine in beiden Puffern identische Zeile gibt keine Bytes aus.
* **Natürliches Vorrücken** — aufeinanderfolgende Zellen derselben Zeile benötigen keine Cursor-Bewegung.
* **CUF/CUB-Zusammenfassung** — jeder horizontale Cursor-Sprung wird zu einem einzigen `ESC [ n C` / `ESC [ n D`.

Der gesamte Frame wird in synchronisierte Ausgabe nach Mode 2026 (`begin_sync`
/ `end_sync`) eingebettet, sodass das Terminal entweder den vollständigen neuen
Frame oder den vollständigen vorherigen anzeigt — niemals einen zerrissenen
Zwischenzustand.

## Schicht 4 — Layout {#layer-4-layout}

Modul: `core.term.layout`

Drei Layout-Engines, jeweils passend für ein anderes Problem:

* **`TermLayout` (`Layout`)** — 5-Pass-Constraint-Solver zum Aufteilen eines Rechtecks nach `LayoutConstraint` (`Constraint`): `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. Am schnellsten.
* **`FlexLayout`** — CSS Flexbox Level 1, einschließlich mehrzeiligem Umbruch (`FlexWrap`), `grow`, `shrink` sowie den Ausrichtungsmodi `JustifyContent` / `AlignItems` / `AlignContent`.
* **`GridLayout`** — CSS Grid Level 1 mit den `GridTrack`-Varianten `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)` und `Auto` (wie `Fr(1.0)` bemessen) sowie Spalten- und Zeilenabständen.

`TermLayout.split` und `FlexLayout.compute` geben `List<Rect>` zurück, während
`GridLayout.compute` eine zweidimensionale `List<List<Rect>>` mit Indizierung
`cells[row][col]` liefert — Widgets konsumieren unabhängig von der verwendeten
Engine einfache `Rect`-Bereiche.

## Schicht 5 — Widgets {#layer-5-widgets}

Modul: `core.term.widget`

Achtzehn der neunzehn eingebauten Widgets implementieren entweder `Widget` (zustandslos —
`render(&self, area: Rect, buf: &mut Buffer)`) oder `StatefulWidget` (mit
einem assoziierten `type State` und
`render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), während
`TermSplit` (`core.term.widget.split`) `layout(...)` und
`render_divider(...)` direkt bereitstellt. Siehe den
[Widget-Index](../widgets/overview.md) für die vollständige Liste.

## Schicht 6 — Anwendungs-Framework {#layer-6-app-framework}

Modul: `core.term.app`

Die Elm-Architektur: `Model` (`type Msg`,
`update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)` sowie optionale Standardmethoden `init`,
`handle_event`, `subscriptions` und `on_quit`), ausgeführt durch `run` oder
`run_async`. Die Runtime interpretiert `Command` und `Subscription` als Werte —
`update` bleibt rein, während aktive `AppPlan`-Knoten kooperativ in der
UI-Schleife über `noop_context()` schrittweise ausgeführt werden. `core.term.app` bietet außerdem
interaktive Eingabeaufforderungen (`confirm`, `select`, `input`,
`multi_select`, `password`) und semantische OSC-133-Zonen (`SemanticZone`,
`write_semantic_zone`).

Eine ausführliche Behandlung finden Sie unter [Das Elm-Muster in Verum](./elm-pattern.md).
