---
sidebar_position: 6
title: Perbandingan
description: "Perbandingan core.term terhadap Ratatui, Textual, Ink, dan Bubble Tea."
locale: "id"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "496676282783c349"
slug: "/id/docs/stdlib/term/comparisons"
---

# Perbandingan dengan kerangka kerja TUI lainnya {#comparison-with-other-tui-frameworks}

Tumpukan TUI Verum merupakan pendatang baru di industri yang telah memiliki
pilihan matang. Ia meminjam secara bebas dari semuanya, dan berbeda dalam
beberapa aspek yang beropini kuat.

## Sekilas pandang {#at-a-glance}

| Aspek | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| Arsitektur | TEA — Elm | Immediate | Reaktif / CSS | React + hooks | TEA — Elm |
| Rendering | Penyangga ganda + diff + lewati baris + keluaran tersinkronisasi | Penyangga ganda + diff | Diff + wilayah kotor | Diff VDOM | Penyangga ganda + diff |
| Tata letak | Constraint + **Flex** + **Grid** | Hanya Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss manual |
| Widget | 20 bawaan | ~20 | ~40 | ~15 melalui Ink UI | Set Bubbles (~15) |
| Asinkron | `task(future)` asli | `tokio` yang Anda hubungkan sendiri | `async def`, asli | async/await | `tea.Cmd` = `func() Msg` |
| Langganan | `Subscription` kelas satu | Manual | Pengamat CSS, reaktif | `useEffect` | `tea.Sub` (digantikan oleh `Cmd`) |
| Pembatalan | Terstruktur, otomatis | Manual | Otomatis | Manual | Manual |
| Unicode | Sadar grafem; emoji ZWJ, bendera | Melalui `unicode-width` | Penuh | Penuh | `runewidth` |
| Tetikus | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Grafis | Kitty + Sixel + iTerm2 + fallback Braille | Melalui pihak ketiga | Terbatas | Tidak | Tidak |
| Papan klip | OSC 52 bawaan | Melalui pihak ketiga | Melalui `pyperclip` | `clipboardy` | `clipboard-go` |
| Aksesibilitas | Zona OSC 133 | Tidak | Parsial | Tidak | Tidak |
| Profil warna | Deteksi otomatis + downsampling CIELAB | Deteksi otomatis (naif) | Variabel CSS | Hanya truecolor | Deteksi otomatis |
| Pengujian | `update` murni, `Buffer` cuplikan | Terminal tiruan | Cuplikan `pytest` | `ink-testing-library` | Pengujian model |

## Keunggulan Verum {#what-verum-does-better}

* **Grafis siap pakai.** Kitty + Sixel + iTerm + fallback Braille cukup dengan
  satu pemanggilan fungsi (`create_graphics_renderer(caps, writer)`).
* **Asinkron terstruktur.** `task(future)` dijalankan pada runtime yang sama
  yang mendukung `core.async`; pembatalan terhubung secara otomatis.
* **Adaptasi warna perseptual.** Jarak CIELAB memberikan fallback yang tepat
  pada shell 16-warna; jarak RGB naif (Ratatui, Bubble Tea) tidak demikian.
* **Flex + Grid lengkap.** Ratatui hanya menyertakan `Constraint`; Verum memiliki
  CSS Flex Level 1 ditambah CSS Grid Level 1 dengan satuan `fr` dan `minmax()`.
* **Pengetikan kuat ujung ke ujung.** `Command<Msg>` milik Verum terparameterisasi;
  milik Bubble Tea adalah `func() tea.Msg` dengan muatan `interface{}`.

## Keunggulan Textual saat ini {#what-textual-does-better-today}

* **CSS deklaratif.** TCSS milik Textual adalah bahasa penataan gaya terminal
  khusus. Pembangun `Theme` + `Style` milik Verum menyamai daya ekspresinya
  dengan kode yang lebih eksplisit untuk tampilan statis — lihat [panduan tema](./guides/styling-theming.md).
* **40+ widget.** Pustaka widget Textual adalah yang terbesar di industri.
  Verum menyertakan 20 widget siap produksi; sebagian besar yang belum ada
  (`DataTable`, `Switch`, `TabbedContent`, `Markdown`, `DirectoryTree`)
  dapat dirakit dari primitif yang ada dalam < 200 baris.
* **Deployment web.** Aplikasi Textual dapat berjalan di peramban melalui
  `textual serve`. Deployment peramban untuk TUI Verum melalui WASM + xterm.js
  belum diimplementasikan.

## Keunggulan gaya Ink/React {#what-ink-react-style-does-better}

* **Penggunaan ulang komponen.** Hook React membuat state per-widget mudah
  dibagikan antarkomponen. `StatefulWidget` Verum dengan tipe `State`
  terkait setara, tetapi memerlukan lebih banyak kode pelengkap.

## Catatan migrasi {#migration-notes}

* **Dari Ratatui.** Lapisan rendering (`Buffer`, `Frame`, `Widget`) hampir
  1:1 — `Cell`, `set_string`, `set_style`, `get_mut` — sehingga memindahkan
  widget sebagian besar hanyalah latihan sintaks. Lapisan `app` berbeda (TEA
  vs immediate); tetapi jika aplikasi Ratatui Anda menggunakan `tokio` + mesin
  status, Anda sudah setengah jalan menuju TEA.
* **Dari Bubble Tea.** Arsitektur Elm memetakan langsung secara sejajar.
  `tea.Cmd` ↔ `Command`; `tea.Sub` ↔ `Subscription`; `tea.Model.Update`
  ↔ `Model.update`; `tea.Model.View` ↔ `Model.view`. Perbedaan terbesar:
  perintah Verum bertipe `Msg`, bukan `interface{}`.
* **Dari Textual.** Atribut reaktif menjadi transisi `Msg` eksplisit di
  `update`. Aturan CSS menjadi `Theme` + `Style` saat waktu render. Pengamat
  pewaktu menjadi `Subscription.interval`.
