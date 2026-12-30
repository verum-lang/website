---
sidebar_position: 4
title: Rendering
description: "Zellen, Puffer, Diff, synchronisierte Ausgabe — wie aus einem Frame Terminal-Bytes werden."
locale: "de"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/de/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "Konzeptleitfaden zu core.term.render; core-tests/term/render/viewport und das Headless-Widget-Rendering in Buffer bestehen unter dem Interpreter (partial), während core-tests/term/render/{diff, graphics} unverifiziert bleiben."
---

# Rendering {#rendering}

Ein `Frame` ist eine reine Schreibansicht auf einen `Buffer`. Ein `Buffer` ist
eine flache `List<RenderCell>`, die über `y * width + x` indiziert wird
(`core.term.render` re-exportiert `RenderCell` als `Cell`). Jede Zelle
speichert einen erweiterten Graphem-Cluster (UTF-8-Text) sowie ihren `Style`.

```verum
public type RenderCell is {
    grapheme: Text,    // erweiterter UAX-#29-Cluster, z. B. "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // zweite Zelle eines breiten Clusters
};
```

## Schnellstart {#quick-start}

Allokieren Sie einen Headless-`Buffer`, schreiben Sie gestalteten Text an Zellkoordinaten und überprüfen Sie die Grenzen:

```verum
mount core.term.render.{Buffer};
mount core.term.style.{Style};

fn main() {
    let mut buf = Buffer.new(20, 4);
    buf.set_string(2, 1, &"Verum TUI", Style.new());
    assert_eq(buf.width(), 20);
    assert_eq(buf.height(), 4);
    assert(buf.in_bounds(2, 1));
    print(f"term render ok: {buf.width()}x{buf.height()}");
}
```

## Doppelpufferung {#double-buffering}

Das `Terminal` besitzt zwei Puffer:

```mermaid
flowchart LR
    V[model.view] -->|schreibt| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T["Terminal-Bytes"]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)` füllt `next`.
* `flush_diff` durchläuft `prev` und `next` Zelle für Zelle und sendet die
  minimalen Escape-Sequenzen, um `prev → next` auf dem echten Terminal
  überzuführen.
* Die Puffer werden getauscht; das alte `next` wird zum neuen `prev`.

Für ein Modell, das direkt zeichnet, rufen Sie `terminal.begin_frame()?` auf, um
den Zeichenpuffer zu leeren und Terminalgrößenänderungen zu übernehmen.
Übergeben Sie `terminal.frame_mut()` an die View und rufen Sie anschließend
`terminal.present()?` auf, um die Änderungen zu schreiben und die angeforderte
Cursorposition anzuwenden. `terminal.draw(callback)` führt dieselben drei
Schritte aus.

Nach `terminal.init()?` rufen Sie `terminal.restore()` auf, um den Cursor
wiederherzustellen, den Alternate Screen zu verlassen und die ursprünglichen
Eingabeeinstellungen wiederherzustellen. Die Wiederherstellung versucht jeden
belegten Schritt und gibt den ersten I/O-Fehler zurück. Nach einem Fehler können
Sie es erneut versuchen. Das Wiederholen einer erfolgreichen Wiederherstellung
erzeugt keine Terminalausgabe.

## Diff-Algorithmus {#diff-algorithm}

`flush_diff` besitzt drei Fast Paths:

| Fast Path | Auslöser | Gesendete Bytes |
|---|---|---|
| **Zeilen-Skip** | Ganze Zeile in `prev` und `next` identisch | 0 |
| **Natürliches Vorrücken** | Nächste Zelle ist `(cursor_x + 1, cursor_y)` | 0 (nur die Zelle) |
| **Einzelnes CUF/CUB** | Bewegung ist horizontal innerhalb derselben Zeile | `ESC [ n C` oder `ESC [ n D` |
| Fallback | Jede andere Bewegung | absolutes `CUP (y;x)` |

Stilübergänge werden zusammengefasst: Aufeinanderfolgende Zellen mit demselben
Stil teilen sich eine SGR-Sequenz. Wenn ein Modifikator *gelöscht* wird (z. B.
von fett auf nicht-fett), sendet der Algorithmus `CSI 0 m` zum Zurücksetzen und
baut anschließend den Zielstil neu auf — die meisten Terminals besitzen kein
Einzelbyte-SGR für „nicht fett“.

## Synchronisierte Ausgabe (Modus 2026) {#synchronized-output-mode-2026}

Der gesamte Frame wird umschlossen:

```
ESC [ ? 2026 h   (synchronisierte Aktualisierung beginnen)
 … der gesamte Diff …
ESC [ ? 2026 l   (Ende)
```

Konforme Terminals puffern die gesamte Sequenz und übernehmen sie entweder
atomar oder bleiben beim alten Frame — kein Tearing. Inkompatible Terminals
ignorieren die DECSET/DECRST-Private-Mode-Sequenz (`?2026h` / `?2026l`) und
rendern, als wäre sie nicht vorhanden.

## Zellbreiten (Unicode) {#cell-widths-unicode}

`RenderCell.width()` (erreichbar als `Cell.width()`) wird durch
`grapheme_width()` berechnet, was UAX #11 + UTS #51 annähert:

* **0 Spalten** — kombinierende Zeichen (Mn/Me, viele Schriften), ZWJ,
  Variantenselektoren, BiDi-Formatzeichen, weicher Trennstrich.
* **2 Spalten** — East Asian Wide / Fullwidth, CJK Unified Ideographs,
  Hangul Syllables, Extended_Pictographic.
* **Emoji-Präsentationsüberschreibung** — eine piktografische Basis + `U+FE0F`
  (VS16) wird auf 2 Spalten erzwungen; eine piktografische Basis + `U+FE0E`
  (VS15) fällt auf 1 Spalte zurück.
* **Flaggen** — zwei nebeneinanderliegende Regional Indicator Symbols im
  Cluster rendern gemeinsam als 2 Spalten.

Breite Cluster belegen zwei benachbarte Zellen; die zweite wird als `skip`
markiert, damit der Diff-Renderer kein vereinzeltes Halbglyph ausgibt.

## Viewport-Modi {#viewport-modes}

```verum
// Von `core.term.render` als `Viewport` re-exportiert (Alias von `RenderViewport`)
public type Viewport is
    | Fullscreen                       // das gesamte Terminal übernehmen
    | Inline { public height: Int }    // letzte `height` Zeilen, Scrollback darüber
    | Fixed { public area: Rect };     // explizites Rect, zum Einbetten
```

`core.term.render.viewport` definiert `Viewport` (`RenderViewport`), um
Vollbild-, Inline- und feststehende Bereichsgeometrien für das Rendering zu
modellieren. Derzeit initialisiert `Terminal.new()` immer `Fullscreen` und
`Terminal.enter()` wechselt bedingungslos in den Alternate Screen; Inline- und
Fixed-Region-Sitzungen müssen direkt über `RawTerminal` und `Buffer` /
`flush_diff` verwaltet werden.

## Grafikprotokolle {#graphics-protocols}

Modul: `core.term.render.graphics`

```verum
public type GraphicsRenderer is protocol {
    fn render_image(&mut self, @noescape data: &[Byte], format: ImageFormat, area: Rect) -> IoResult<()>;
    fn clear_images(&mut self, area: Rect) -> IoResult<()>;
};

public fn create_graphics_renderer(
    caps: &TermCapabilities,
    w: &mut (dyn EscapeWriter),
) -> Heap<dyn GraphicsRenderer>;
```

`create_graphics_renderer` wählt automatisch aus:

1. **Kitty-Grafikprotokoll** (Base64-APC, bevorzugt)
2. **Sixel** akzeptiert RGB24-Pixel. Andere Formate geben `IoErrorKind.Unsupported`
   zurück, bevor der Renderer eine Steuersequenz schreibt.
3. **iTerm2-Inline-Bilder** (OSC 1337)
4. **Braille-Fallback** (U+2800..U+28FF, funktioniert überall)

## Stellschrauben für Performance {#performance-knobs}

* **Allokationen.** `Buffer.new(w, h)` allokiert eine `List<RenderCell>` der Größe
  `w * h`; Größenänderungen sind selten. Vermeiden Sie es, pro Frame
  Wegwerf-`Buffer` zu erzeugen — mutieren Sie den Puffer des Frames direkt an
  Ort und Stelle.
* **Reihenfolge von Stil-Patches.** `buf.set_style(rect, style)` passt jede
  Zelle an; übergeben Sie den Zielstil besser direkt an `Buffer.set_string` und
  `RenderCell.set_char`, um den zweiten Durchlauf einzusparen.
* **Sensitivität des Zeilen-Skips.** Wenn Ihre App in jedem Frame alles
  identisch neu zeichnet, sorgt der zeilenbasierte Fast Path dafür, dass null
  Bytes gesendet werden und die Schleife für das gesamte Frame-Budget in
  `poll` blockiert.
