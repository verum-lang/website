---
sidebar_position: 4
title: Rendering
description: "Sel, buffer, diff, keluaran tersinkronisasi — bagaimana sebuah bingkai menjadi byte terminal."
locale: "id"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/id/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "Panduan konseptual untuk core.term.render; core-tests/term/render/viewport dan perenderan widget Buffer headless lulus di bawah interpreter (partial), sedangkan core-tests/term/render/{diff, graphics} masih belum terverifikasi."
---

# Rendering {#rendering}

`Frame` adalah tampilan hanya-tulis di atas `Buffer`. `Buffer` adalah
`List<RenderCell>` datar yang diindeks oleh `y * width + x` (`core.term.render`
mengekspor ulang `RenderCell` sebagai `Cell`). Setiap sel menyimpan gugus grafem
diperpanjang (teks UTF-8) beserta `Style`-nya.

```verum
public type RenderCell is {
    grapheme: Text,    // gugus diperpanjang UAX #29, mis. "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // sel kedua dari gugus lebar
};
```

## Mulai cepat {#quick-start}

Alokasikan `Buffer` headless, tulis teks bergaya pada koordinat sel, dan verifikasi batasnya:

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

## Penyangga ganda {#double-buffering}

`Terminal` memiliki dua penyangga:

```mermaid
flowchart LR
    V[model.view] -->|tulis| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T[Byte terminal]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)` mengisi `next`.
* `flush_diff` menelusuri `prev` dan `next` sel demi sel lalu memancarkan urutan
  escape minimal untuk mentransisikan `prev → next` pada terminal sebenarnya.
* Penyangga ditukar; `next` lama menjadi `prev` baru.

Untuk model yang menggambar secara langsung, panggil `terminal.begin_frame()?` untuk
membersihkan penyangga gambar dan menangkap pengubahan ukuran terminal. Teruskan
`terminal.frame_mut()` ke view, lalu panggil `terminal.present()?` untuk menulis
perubahan dan menerapkan posisi kursor yang diminta. `terminal.draw(callback)`
melakukan tiga langkah yang sama.

Setelah `terminal.init()?`, panggil `terminal.restore()` untuk memulihkan kursor,
meninggalkan layar alternatif, dan memulihkan pengaturan masukan awal. Pemulihan
mencoba setiap langkah yang diperoleh dan mengembalikan galat I/O pertama. Anda
dapat mencoba lagi setelah galat. Mengulang pemulihan yang berhasil tidak
menghasilkan keluaran terminal apa pun.

## Algoritme diff {#diff-algorithm}

`flush_diff` memiliki tiga jalur cepat:

| Jalur cepat | Pemicu | Byte yang dipancarkan |
|---|---|---|
| **Lewati baris** | Seluruh baris sama di `prev` dan `next` | 0 |
| **Kemajuan alami** | Sel berikutnya adalah `(cursor_x + 1, cursor_y)` | 0 (hanya selnya) |
| **CUF/CUB tunggal** | Gerakan bersifat horizontal di baris yang sama | `ESC [ n C` atau `ESC [ n D` |
| Cadangan | Gerakan lainnya | `CUP (y;x)` absolut |

Transisi gaya digabungkan: sel berturut-turut dengan gaya yang sama berbagi
satu urutan SGR. Ketika sebuah pengubah *dihapus* (mis. berubah dari tebal ke
tidak tebal), algoritme memancarkan `CSI 0 m` untuk mereset lalu membangun kembali
gaya target — sebagian besar terminal tidak memiliki SGR satu-byte untuk "hapus tebal".

## Keluaran tersinkronisasi (Mode 2026) {#synchronized-output-mode-2026}

Seluruh bingkai dibungkus:

```
ESC [ ? 2026 h   (mulai pembaruan tersinkronisasi)
 … seluruh diff …
ESC [ ? 2026 l   (selesai)
```

Terminal yang patuh menyangga seluruh urutan dan menerapkannya secara atomik
atau tetap pada bingkai lama — tanpa robekan layar. Terminal yang tidak kompatibel
mengabaikan urutan mode privat DECSET/DECRST (`?2026h` / `?2026l`) dan merender seolah-olah urutan tersebut tidak ada.

## Lebar sel (Unicode) {#cell-widths-unicode}

`RenderCell.width()` (dapat diakses sebagai `Cell.width()`) dihitung oleh
`grapheme_width()`, yang mengaproksimasi UAX #11 + UTS #51:

* **0 kolom** — tanda penggabung (Mn/Me, banyak aksara), ZWJ, pemilih
  variasi, format BiDi, tanda hubung lunak.
* **2 kolom** — East Asian Wide / Fullwidth, Ideograf Terpadu CJK,
  Suku Kata Hangul, Extended_Pictographic.
* **penimpaan presentasi emoji** — dasar piktografis + `U+FE0F` (VS16)
  dipaksa menjadi 2 kolom; piktografis + `U+FE0E` (VS15) kembali menjadi 1.
* **bendera** — dua Simbol Indikator Regional yang berdekatan dalam gugus
  dirender sebagai 2 kolom bersama-sama.

Gugus lebar menempati dua sel berdekatan; sel kedua ditandai `skip` agar perender
diff tidak memancarkan setengah glif yang tersesat.

## Mode viewport {#viewport-modes}

```verum
// Diekspor ulang oleh `core.term.render` sebagai `Viewport` (alias dari `RenderViewport`)
public type Viewport is
    | Fullscreen                       // mengambil alih seluruh terminal
    | Inline { public height: Int }    // `height` baris terakhir, scrollback di atas
    | Fixed { public area: Rect };     // rect eksplisit, untuk penyematan
```

`core.term.render.viewport` mendefinisikan `Viewport` (`RenderViewport`) untuk memodelkan
geometri rendering layar penuh, sebaris, dan wilayah tetap. Saat ini,
`Terminal.new()` selalu menginisialisasi `Fullscreen` dan `Terminal.enter()` memasuki
layar alternatif tanpa syarat; sesi sebaris dan wilayah tetap harus
dikelola langsung di atas `RawTerminal` dan `Buffer` / `flush_diff`.

## Protokol grafis {#graphics-protocols}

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

`create_graphics_renderer` memilih secara otomatis:

1. **Protokol grafis Kitty** (APC base64, diutamakan)
2. **Sixel** menerima piksel RGB24. Format lain mengembalikan `IoErrorKind.Unsupported` sebelum perender menulis urutan kontrol.
3. **Gambar sebaris iTerm2** (OSC 1337)
4. **Fallback Braille** (U+2800..U+28FF, bekerja di mana saja)

## Pengaturan performa {#performance-knobs}

* **Alokasi.** `Buffer.new(w, h)` mengalokasikan satu `List<RenderCell>` berukuran
  `w * h`; pengubahan ukuran jarang terjadi. Hindari membuat `Buffer` sekali pakai
  per bingkai — mutasikan penyangga bingkai di tempat.
* **Urutan penambalan gaya.** `buf.set_style(rect, style)` menambal setiap sel;
  utamakan meneruskan gaya target langsung ke `Buffer.set_string` dan
  `RenderCell.set_char` untuk melewati lintasan kedua.
* **Kepekaan lewati baris.** Jika aplikasi Anda menggambar ulang semuanya secara identik
  pada setiap bingkai, jalur cepat tingkat baris memastikan nol byte dipancarkan dan
  loop memblokir di `poll` selama seluruh anggaran bingkai.
