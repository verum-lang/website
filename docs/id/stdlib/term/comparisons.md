---
sidebar_position: 6
title: Perbandingan
description: "Bagaimana core.term dibandingkan dengan Ratatui, Textual, Ink, dan Bubble Tea."
status: partial
status_detail: "Ikhtisar perbandingan arsitektur core.term; 30 dari 33 suite dalam core-tests/term lulus di bawah interpreter (raw/capabilities dan app/accessibility complete, app/command stable, 18 dari 19 widget partial), sementara render/{diff, graphics} dan widget/canvas masih belum terverifikasi."
locale: "id"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/id/docs/stdlib/term/comparisons"
---

# Perbandingan dengan kerangka kerja TUI lainnya {#comparison-with-other-tui-frameworks}

Tumpukan TUI Verum mengambil inspirasi dari kerangka kerja terminal yang sudah
mapan sembari terintegrasi langsung dengan runtime asinkron Verum, model
memori CBGR, dan sistem protokolnya.

## Mulai cepat {#quick-start}

Jalankan transisi `update` TEA minimal bersama cuplikan `Buffer` headless tanpa melampirkan TTY langsung:

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## Sekilas pandang {#at-a-glance}

| Aspek | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Arsitektur | TEA — Elm | Immediate | Reaktif / CSS | React + hooks | TEA — Elm |
| Rendering | Penyangga ganda + diff + lewati baris + keluaran tersinkronisasi | Penyangga ganda + diff | Diff + wilayah kotor | Diff VDOM | Penyangga ganda + diff |
| Tata letak | Constraint + **Flex** + **Grid** | Hanya Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss manual |
| Widget | 19 bawaan | ~20 | ~40 | ~15 melalui Ink UI | Set Bubbles (~15) |
| Asinkron | `task(future)` asli | `tokio` dihubungkan manual | `async def`, asli | async/await | `tea.Cmd` = `func() Msg` |
| Langganan | `Subscription` kelas satu | Manual | Pengamat CSS, reaktif | `useEffect` | `tea.Sub` (digantikan oleh `Cmd`) |
| Pembatalan | Terstruktur, otomatis | Manual | Otomatis | Manual | Manual |
| Unicode | Sadar grafem; emoji ZWJ, bendera | Melalui `unicode-width` | Penuh | Penuh | `runewidth` |
| Tetikus | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Grafis | Kitty + Sixel + iTerm2 + fallback Braille | Melalui pihak ketiga | Terbatas | Tidak | Tidak |
| Papan klip | OSC 52 bawaan | Melalui pihak ketiga | Melalui `pyperclip` | `clipboardy` | `clipboard-go` |
| Aksesibilitas | Zona OSC 133 | Tidak | Parsial | Tidak | Tidak |
| Profil warna | Deteksi otomatis + downsampling CIELAB | Deteksi otomatis (RGB) | Variabel CSS | Hanya truecolor | Deteksi otomatis |
| Pengujian | `update` murni, `Buffer` cuplikan | Terminal tiruan | Cuplikan `pytest` | `ink-testing-library` | Pengujian model |

## Keunggulan Verum {#what-verum-does-better}

- **Grafis siap pakai.** Fallback Kitty + Sixel + iTerm2 + Braille dipilih secara otomatis dari `TermCapabilities`.
- **Asinkron terstruktur.** `task(fut)` menerima nilai `AppFuture<Msg>` yang dilangkahkan secara kooperatif di dalam loop UI bersama rencana `Subscription`; rencana yang tertunda berhenti melakukan polling dan dilepas dengan rapi saat keluar.
- **Adaptasi warna perseptual.** Jarak CIELAB memberikan fallback yang setia pada shell 16-warna tempat jarak RGB naif meleset.
- **Flex + Grid penuh.** Bersama batasan `TermLayout`, Verum menyertakan CSS Flexbox Level 1 (`FlexLayout`) dan CSS Grid Level 1 (`GridLayout`) dengan satuan `Fr` dan `MinMax`.
- **Pengetikan kuat ujung-ke-ujung.** `Command<Msg>` dan `Subscription<Msg>` diparameterkan oleh tipe `Msg` aplikasi Anda, bukan payload tak bertipe.

## Tempat Textual menawarkan lebih banyak {#what-textual-does-better-today}

- **CSS deklaratif.** TCSS milik Textual adalah bahasa penataan gaya terminal khusus. Pembangun `Theme` + `Style` milik Verum mencapai penataan gaya yang sama secara eksplisit dalam kode — lihat [panduan penemaan](./guides/styling-theming.md).
- **Katalog widget bawaan lebih besar.** Textual menyertakan 40+ widget. Verum menyertakan 19 widget bawaan; komposit tambahan (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) dapat disusun dari primitif `Widget` / `StatefulWidget` yang ada.
- **Deployment web.** Aplikasi Textual dapat berjalan di peramban melalui `textual serve`. Deployment peramban untuk TUI Verum melalui WASM + xterm.js belum diimplementasikan.

## Keunggulan Ink / bergaya React {#what-ink-react-style-does-better}

- **Penggunaan ulang komponen.** Hook React membuat status per-widget ringan untuk dibagikan antar-komponen. `StatefulWidget` milik Verum dengan tipe terkait `State` bersifat eksplisit dan bertipe statis tetapi lebih panjang.

## Catatan migrasi {#migration-notes}

- **Dari Ratatui.** Lapisan rendering (`Buffer`, `Frame`, `Widget`) memetakan secara dekat (`Cell`, `set_string`, `set_style`, `get_mut`), sedangkan Lapisan 6 menggunakan TEA (`Model` / `update` / `view`) alih-alih perulangan kejadian langsung.
- **Dari Bubble Tea.** Arsitektur Elm memetakan secara langsung: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **Dari Textual.** Atribut reaktif menjadi transisi `Msg` eksplisit di `update`. Aturan CSS menjadi `Theme` + `Style` pada waktu render. Pengamat timer menjadi langganan fungsi bebas seperti `interval(period, || Msg.Tick)` dari `core.term.app`.

### Model TEA minimal di Verum {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
