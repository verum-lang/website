---
sidebar_position: 1
title: Arsitektur
description: Arsitektur tujuh lapisan dari kerangka kerja TUI Verum dan alasan pengorganisasiannya.
locale: "id"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/id/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "Panduan konsep arsitektur untuk core.term; 30 dari 33 suite di seluruh Lapisan 0–6 lulus di bawah interpreter (raw/capabilities dan app/accessibility complete, app/command stable, 18 dari 19 widget partial), sementara render/{diff, graphics} dan widget/canvas masih belum terverifikasi."
---

# Arsitektur {#architecture}

`core.term` dipecah menjadi tujuh lapisan. Setiap lapisan memiliki satu
tanggung jawab tunggal dan hanya bergantung pada lapisan-lapisan di bawahnya,
sehingga Anda dapat masuk pada tingkat abstraksi yang tepat sesuai kebutuhan
program Anda.

```mermaid
flowchart TB
    subgraph L6["Lapisan 6 — Kerangka kerja aplikasi"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Lapisan 5 — Widget"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Lapisan 4 — Tata letak"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Lapisan 3 — Rendering"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Lapisan 2 — Gaya"]
      Color --> Style --> Theme
    end
    subgraph L1["Lapisan 1 — Event"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Lapisan 0 — I/O mentah"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Mulai cepat {#quick-start}

Susun Lapisan 2, 3, dan 4 (`Style`, `Buffer`, dan `Rect`) secara langsung tanpa memulai loop event Lapisan 6:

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

## Prinsip desain {#design-principles}

1. **Reifikasi di atas keajaiban.** Efek samping adalah nilai (`Command`, `Subscription`) yang ditafsirkan oleh runtime — `update` tetap murni.
2. **Gunakan bahasanya.** Kerangka kerja ini dibangun langsung di atas protokol `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext`, dan `AsyncIterator` milik `core.async` bersama pewaktu `core.time.Instant` — tanpa menarik runtime terpisah ataupun primitif `core.sync`.
3. **Dapat disusun, bukan monolitik.** Widget adalah tipe biasa dengan metode `render`; tata letak adalah fungsi murni yang memetakan `Rect` dan batasan atau jalur anak ke `List<Rect>` (atau `List<List<Rect>>` untuk `GridLayout`).
4. **Protokol di atas pewarisan.** `Widget`, `StatefulWidget`, `Styled`, `Shape` adalah protokol berukuran kecil; komposisi menggantikan hierarki kelas yang dalam.
5. **Unicode kelas industri, selalu.** Gugus grafem adalah satuan navigasi kursor dan lebar tampilan di mana saja, bukan byte UTF-8.

## Lapisan 0 — I/O mentah {#layer-0-raw-i-o}

Modul: `core.term.raw`

| Berkas | Tanggung jawab |
|---|---|
| `termios.vr` | `PosixTerminal` — penyimpanan/pemulihan status terminal POSIX melalui `core.sys.darwin.libsystem` di macOS dan panggilan sistem `ioctl` (`TCGETS`/`TCSETSF`) langsung di Linux |
| `wincon.vr` | `WindowsTerminal` — Windows Console API / Virtual Terminal Processing melalui `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — pembantu CSI / OSC / DCS dan pembangun escape |
| `screen.vr` | Masuk/keluar layar alternatif, kueri ukuran terminal (`get_terminal_size`), dan kueri posisi kursor (`query_cursor_position`) |
| `cursor.vr` | Pergerakan kursor, simpan/pulihkan, visibilitas, bentuk (`CursorShape`), dan kueri posisi DSR |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, ditambah kueri latar belakang OSC 11 (`query_background_color`) |
| `clipboard.vr` | Atur/ambil OSC 52 (`clipboard_set`, `clipboard_get`) |

Baik `core.term.raw` maupun `core.term.event.source` tidak mendeklarasikan libc
secara langsung: di Linux, kontrol mode terminal, pembacaan, penulisan, dan
polling dirutekan melalui panggilan `core.sys.linux.syscall` langsung (`ioctl`,
`read`, `write`, `ppoll`); di macOS, dirutekan melalui batas
`core.sys.darwin.libsystem` yang terdokumentasi; di Windows, menggunakan
`core.sys.windows.kernel32`. Lihat
[batasan target ketat](/id/docs/architecture/no-libc-architecture) untuk aturan
platform yang mengatur program AOT hasil kompilasi.

`RawTerminal` memperluas `Read + Write`: backend menyangga urutan escape
keluar dan mengekspos pembacaan byte mentah serta pembantu balasan berbatas waktu
(`blocking_read`, `poll_read`, `query_cursor_position`, `query_background_color`),
sementara mendekode aliran byte menjadi event masukan terstruktur merupakan tugas Lapisan 1.

## Lapisan 1 — Event {#layer-1-events}

Modul: `core.term.event`

Pengurai masukan mesin status berhingga (`InputParser`) menerjemahkan aliran byte
menjadi event terstruktur (`Event.Key`, `Event.Mouse`, `Event.Resize`,
`Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Tersedia dua ujung depan:

* `EventStream` — sinkron, memblokir (`read`) atau polling berbatas waktu (`poll`, `poll_result`).
* `AsyncEventStream` — mengimplementasikan `AsyncIterator` (untuk `for await`) dan `Stream`, serta menyediakan `next_event()` untuk cabang `select` di Linux, macOS, dan Windows.

Event tetikus didekode dalam format SGR Extended (Mode 1006, `CSI < ... M/m`)
melalui `parse_sgr_mouse`. `RawTerminal.set_mouse_capture(true)` mengaktifkan
pelacakan normal, pelacakan semua-event, dan pengkodean SGR Extended (`?1000h`,
`?1003h`, `?1006h`) agar terminal melaporkan masukan tetikus dalam format SGR.

## Lapisan 2 — Gaya & warna {#layer-2-style-color}

Modul: `core.term.style`

`Color` adalah tipe jumlah yang mencakup `Reset`, 16 warna dasar ANSI bernama
(`Black` hingga `White`, ditambah `DarkGrey` dan `Grey`), `Ansi256(Int)`,
`TrueColor(Rgb)`, dan `FromHsl(Hsl)`. `ColorProfile` dari terminal target
dideteksi saat startup; `adapt_color()` menurunkan `Color` ke aproksimasi
terbaik terminal menggunakan jarak perseptual CIELAB (`Lab`, melalui `Rgb.to_lab()`)
alih-alih jarak Euclidean RGB naif, sehingga menjaga kecerahan tampak dan rona
pada shell 16-warna.

Tema adalah warga kelas satu: sebuah `Theme` menetapkan peran gaya semantik (`surface`,
`surface_dim`, `primary`, `secondary`, `error`, `warning`, `success`, `info`,
`text`, `text_muted`, `selection`, `cursor`, dan peran batas) alih-alih warna
mentah, sehingga aplikasi dapat beralih gelap↔terang saat runtime dengan mengganti
tema alih-alih menyentuh setiap widget.

## Lapisan 3 — Rendering {#layer-3-rendering}

Modul: `core.term.render`

Mesin rendering menggunakan penyangga ganda. Pada setiap bingkai:

1. Aplikasi merender widget ke dalam `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` memancarkan urutan escape minimal
   untuk mentransisikan terminal dari `prev` ke `next`.
3. Penyangga ditukar; `next` sebelumnya menjadi `prev`.

Algoritme diff memiliki tiga jalur cepat:

* **Lewati tingkat baris** — baris yang identik di kedua penyangga tidak memancarkan byte apa pun.
* **Kemajuan alami** — sel berurutan pada baris yang sama tidak memerlukan gerakan kursor.
* **Peringkasan CUF/CUB** — setiap lompatan kursor horizontal menjadi satu `ESC [ n C` / `ESC [ n D`.

Seluruh bingkai dibungkus dalam keluaran tersinkronisasi Mode 2026 (`begin_sync` /
`end_sync`) sehingga terminal menampilkan bingkai baru secara lengkap atau
bingkai sebelumnya secara lengkap — tidak pernah keadaan setengah jadi yang terpecah.

## Lapisan 4 — Tata letak {#layer-4-layout}

Modul: `core.term.layout`

Tiga mesin tata letak, masing-masing cocok untuk masalah yang berbeda:

* **`TermLayout` (`Layout`)** — pemecah batasan 5-lintasan yang membagi persegi panjang menurut `LayoutConstraint` (`Constraint`): `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. Paling cepat.
* **`FlexLayout`** — CSS Flexbox Level 1, termasuk pembungkusan multi-baris (`FlexWrap`), `grow`, `shrink`, dan mode perataan `JustifyContent` / `AlignItems` / `AlignContent`.
* **`GridLayout`** — CSS Grid Level 1 dengan varian `GridTrack` yaitu `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)`, dan `Auto` (berukuran seperti `Fr(1.0)`), ditambah celah kolom dan baris.

`TermLayout.split` dan `FlexLayout.compute` mengembalikan `List<Rect>`, sedangkan
`GridLayout.compute` mengembalikan `List<List<Rect>>` 2D yang diindeks sebagai
`cells[row][col]` — widget mengonsumsi area `Rect` biasa terlepas dari mesin
mana yang menghitungnya.

## Lapisan 5 — Widget {#layer-5-widgets}

Modul: `core.term.widget`

Delapan belas dari sembilan belas widget bawaan mengimplementasikan `Widget` (tanpa state —
`render(&self, area: Rect, buf: &mut Buffer)`) atau `StatefulWidget` (dengan
`type State` terkait dan
`render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), sedangkan
`TermSplit` (`core.term.widget.split`) mengekspos `layout(...)` dan
`render_divider(...)` secara langsung. Lihat [indeks widget](../widgets/overview.md)
untuk daftar lengkapnya.

## Lapisan 6 — Kerangka kerja aplikasi {#layer-6-app-framework}

Modul: `core.term.app`

The Elm Architecture: `Model` (`type Msg`, `update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)`, ditambah bawaan opsional `init`,
`handle_event`, `subscriptions`, dan `on_quit`), yang dijalankan oleh `run` atau
`run_async`. Runtime menafsirkan `Command` dan `Subscription` sebagai nilai —
`update` tetap murni sementara simpul `AppPlan` yang aktif melangkah secara kooperatif di
loop UI melalui `noop_context()`. `core.term.app` juga menyediakan prompt interaktif
(`confirm`, `select`, `input`, `multi_select`, `password`) serta zona semantik
OSC 133 (`SemanticZone`, `write_semantic_zone`).

Lihat [Pola Elm di Verum](./elm-pattern.md) untuk pembahasan lengkapnya.
