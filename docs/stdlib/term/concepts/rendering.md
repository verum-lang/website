---
sidebar_position: 4
title: Rendering
description: Cells, buffers, diff, synchronized output — how a frame becomes terminal bytes.
status: partial
status_detail: "Conceptual guide to core.term.render; core-tests/term/render/viewport and headless Buffer widget rendering pass under the interpreter (partial), while core-tests/term/render/{diff, graphics} remain unverified."
---

# Rendering

A `Frame` is a write-only view onto a `Buffer`. A `Buffer` is a flat
`List<RenderCell>` indexed by `y * width + x` (`core.term.render`
re-exports `RenderCell` as `Cell`). Every cell stores an extended
grapheme cluster (UTF-8 text) plus its `Style`.

```verum
public type RenderCell is {
    grapheme: Text,    // UAX #29 extended cluster, e.g. "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // second cell of a wide cluster
};
```

## Quick start {#quick-start}

Allocate a headless `Buffer`, write styled text at cell coordinates, and verify bounds:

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

## Double buffering

The `Terminal` owns two buffers:

```mermaid
flowchart LR
    V[model.view] -->|write| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T[Terminal bytes]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)` fills `next`.
* `flush_diff` walks `prev` and `next` cell-by-cell and emits the minimal
  escape sequences to transition `prev → next` on the real terminal.
* Buffers swap; the old `next` becomes the new `prev`.

For a model that draws directly, call `terminal.begin_frame()?` to clear the
drawing buffer and pick up terminal resizes. Pass `terminal.frame_mut()` to
the view, then call `terminal.present()?` to write the changes and apply the
requested cursor position. `terminal.draw(callback)` performs the same three
steps.

After `terminal.init()?`, call `terminal.restore()` to restore the cursor,
leave the alternate screen and restore the original input settings. Restoration
attempts each acquired step and returns the first I/O error. You can retry
after an error. Repeating a successful restoration produces no terminal output.

## Diff algorithm

`flush_diff` has three fast paths:

| Fast path | Trigger | Emitted bytes |
|---|---|---|
| **Row skip** | Whole row equal in `prev` and `next` | 0 |
| **Natural advance** | Next cell is `(cursor_x + 1, cursor_y)` | 0 (just the cell) |
| **Single CUF/CUB** | Movement is horizontal within the same row | `ESC [ n C` or `ESC [ n D` |
| Fallback | Any other motion | absolute `CUP (y;x)` |

Style transitions are coalesced: successive cells with the same style share
one SGR sequence. When a modifier is *cleared* (e.g. going from bold to
non-bold), the algorithm emits `CSI 0 m` to reset and then re-establishes
the target style — most terminals have no single-byte "unbold" SGR.

## Synchronized output (Mode 2026)

The whole frame is wrapped:

```
ESC [ ? 2026 h   (begin synchronized update)
 … all the diff …
ESC [ ? 2026 l   (end)
```

Compliant terminals buffer the entire sequence and either commit atomically
or stay on the old frame — no tearing. Incompatible terminals ignore the
DECSET/DECRST private mode sequence (`?2026h` / `?2026l`) and render as if it
weren't there.

## Cell widths (Unicode)

`RenderCell.width()` (accessible as `Cell.width()`) is computed by
`grapheme_width()`, which approximates UAX #11 + UTS #51:

* **0 columns** — combining marks (Mn/Me, many scripts), ZWJ, variation
  selectors, BiDi format, soft hyphen.
* **2 columns** — East Asian Wide / Fullwidth, CJK Unified Ideographs,
  Hangul Syllables, Extended_Pictographic.
* **emoji presentation override** — a pictographic base + `U+FE0F` (VS16)
  is forced to 2 columns; a pictographic + `U+FE0E` (VS15) drops back to 1.
* **flags** — two Regional Indicator Symbols adjacent in the cluster render
  as 2 columns together.

Wide clusters occupy two adjacent cells; the second is marked `skip` so the
diff renderer does not emit a stray half-glyph.

## Viewport modes

```verum
// Re-exported by `core.term.render` as `Viewport` (alias of `RenderViewport`)
public type Viewport is
    | Fullscreen                       // take over the whole terminal
    | Inline { public height: Int }    // last `height` rows, scrollback above
    | Fixed { public area: Rect };     // explicit rect, for embedding
```

`core.term.render.viewport` defines `Viewport` (`RenderViewport`) to model
fullscreen, inline, and fixed-region rendering geometry. Currently,
`Terminal.new()` always initializes `Fullscreen` and `Terminal.enter()` enters
the alternate screen unconditionally; inline and fixed-region sessions must be
managed directly over `RawTerminal` and `Buffer` / `flush_diff`.

## Graphics protocols

Module: `core.term.render.graphics`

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

`create_graphics_renderer` auto-selects:

1. **Kitty graphics protocol** (base64 APC, preferred)
2. **Sixel** accepts RGB24 pixels. Other formats return `IoErrorKind.Unsupported` before the renderer writes a control sequence.
3. **iTerm2 inline images** (OSC 1337)
4. **Braille fallback** (U+2800..U+28FF, works everywhere)

## Performance knobs

* **Allocations.** `Buffer.new(w, h)` allocates one `List<RenderCell>` of
  size `w * h`; resizing is rare. Avoid building throwaway `Buffer`s per
  frame — mutate the frame's buffer in place.
* **Style patch order.** `buf.set_style(rect, style)` patches every cell;
  prefer passing the target style directly to `Buffer.set_string` and
  `RenderCell.set_char` to skip the second pass.
* **Row skip sensitivity.** If your app redraws everything identically
  every frame, the row-level fast path ensures zero bytes are emitted and
  the loop blocks in `poll` for the whole frame budget.
