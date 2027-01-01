---
sidebar_position: 1
title: Ikhtisar
description: Kerangka kerja TUI Verum — tujuh lapisan dari terminal mentah hingga runtime aplikasi.
locale: "id"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/id/docs/stdlib/term/overview"
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus di seluruh core-tests/term: raw/capabilities dan app/accessibility berstatus complete, app/command berstatus stable, serta raw/{clipboard, escape, mod}, seluruh submodul style/*, seluruh submodul event/* (keys, mouse, parser, source, stream, types), seluruh submodul layout/*, render/{buffer, cell, frame, viewport}, app/{prompt, subscription}, dan suite widget (termasuk cakupan parsial widget/canvas) memiliki cakupan partial; render/{diff, graphics} tetap berstatus unverified."
---

# `core.term` — Kerangka kerja Terminal / TUI {#core-term-terminal-tui-framework}

Kerangka kerja TUI Verum adalah tumpukan tujuh lapisan. Setiap lapisan berdiri
sendiri: gunakan mode mentah (raw mode) untuk shell, mesin perenderan untuk
keluaran terskrip, atau kerangka kerja aplikasi penuh untuk aplikasi interaktif.

```mermaid
flowchart TB
    L6["Lapisan 6 — Kerangka kerja aplikasi<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Lapisan 5 — Pustaka widget<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Lapisan 4 — Mesin tata letak<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Lapisan 3 — Mesin perenderan<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Lapisan 2 — Gaya &amp; warna<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Lapisan 1 — Sistem peristiwa<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Lapisan 0 — I/O terminal mentah<br/>termios / WinCon · urutan escape · kapabilitas"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Yang membuatnya siap produksi {#what-makes-it-production-grade}

| Area | Verum `core.term` |
|---|---|
| **Asinkron** | `Command.Async(Heap<dyn AppFuture<Msg>>)` dan `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) melangkah secara kooperatif di dalam loop aplikasi bersama masukan terminal. |
| **Pembatalan** | Pada `Command.Quit` atau `Ctrl+C`, rencana perintah dan langganan yang aktif berhenti di-poll, `model.on_quit()` dijalankan, `Terminal.restore()` memulihkan kursor, layar alternatif, dan mode mentah, dan rencana yang tertunda dilepas ketika loop kembali. |
| **Unicode** | Kursor & lebar kluster grafem (aproksimasi UAX #11 / UAX #29 / UTS #51) — menangani karakter lebar CJK, tanda penggabung, urutan ZWJ, penimpaan presentasi VS15/VS16, dan bendera indikator regional. |
| **Tata letak** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Level 1 (`FlexLayout`), dan CSS Grid Level 1 (`GridLayout`), ditambah pintasan dan titik henti lebar. |
| **Gaya** | Penurunan skala warna adaptif berbasis perseptual CIELAB; TrueColor → 256 → 16 tanpa pergeseran yang kentara. |
| **Grafis** | Kitty, Sixel, iTerm2, dan cadangan Braille — terdeteksi otomatis dari `TermCapabilities`. |
| **Render diff** | Penyangga ganda (double-buffered), lewati jalur cepat tingkat baris, minimalisasi gerakan kursor, keluaran tersinkronisasi (Mode 2026). |
| **Tetikus / tempel / fokus** | Tetikus diperluas SGR, peristiwa fokus (Mode 1004), pendekodean tempel OSC 52, dan `RawTerminal.set_bracketed_paste(Bool)` (pengalih Mode 2004; pembingkaian CSI `200~`/`201~` belum diurai oleh `InputParser`). |
| **Papan klip** | Baca & tulis OSC 52, terpasang bawaan di `core.term.raw.clipboard`. |
| **Aksesibilitas** | Zona semantik OSC 133 (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Memilih lapisan terminal {#choosing-a-terminal-layer}

| Kebutuhan | Lapisan & modul | API utama |
| --- | --- | --- |
| Aplikasi TUI interaktif penuh dengan loop status bergaya Elm dan perintah asinkron | Lapisan 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Komponen UI yang dapat digunakan ulang (bingkai, paragraf, tabel, daftar, pohon, tab) | Lapisan 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| Pembagian area kotak responsif, Flexbox, dan Grid | Lapisan 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Penyangga sel headless / di luar layar dan perenderan berbasis diff | Lapisan 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Penurunan skala warna perseptual, tema, dan penjaga tautan hiper OSC-8 | Lapisan 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Penguraian peristiwa papan ketik, tetikus SGR, fokus, dan tempel | Lapisan 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Kontrol TTY mentah, pembangun urutan escape ANSI/OSC, papan klip, uji kapabilitas | Lapisan 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Mulai cepat {#quick-start}

### Perenderan widget di luar layar murni (dapat dijalankan tanpa TTY) {#pure-term-render}

Render widget `Block` berbingkai ke dalam `Buffer` di dalam memori tanpa I/O terminal sama sekali:

```verum
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.widget.{Widget, Block, Borders};

fn main() {
    let area = Rect.new(0, 0, 24, 5);
    let mut buf = Buffer.new(area.width(), area.height());
    let block = Block.new().title("Verum TUI").borders(Borders.ALL);
    block.render(area, &mut buf);

    assert_eq(buf.width(), 24);
    assert_eq(buf.height(), 5);
}
```

### Aplikasi arsitektur Elm interaktif {#interactive-term-app}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## Peta bacaan {#reading-map}

* **Konsep** — [arsitektur](./concepts/architecture.md), [pola Elm](./concepts/elm-pattern.md), [loop peristiwa](./concepts/event-loop.md), [perenderan](./concepts/rendering.md), [tata letak](./concepts/layout-system.md).
* **Widget** — [indeks setiap widget bawaan](./widgets/overview.md) beserta contoh minimal.
* **Panduan** — [perintah & langganan asinkron](./guides/async-commands.md), [penggayaan & tema](./guides/styling-theming.md), [resep tata letak](./guides/layout-guide.md).
* **Contoh** — [penghitung](./examples/counter.md), [aplikasi TODO](./examples/todo-app.md), [dasbor](./examples/dashboard.md).
* **Referensi** — seluruh permukaan API yang disusun berdasarkan lapisan di [bagian referensi](./reference/api-widgets.md).
* **Perbandingan** — [bagaimana `core.term` dibandingkan dengan Ratatui, Textual, Ink, dan Bubble Tea](./comparisons.md).
