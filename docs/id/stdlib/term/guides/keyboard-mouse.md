---
sidebar_position: 4
title: Papan ketik & tetikus
description: Menangani masukan di setiap lapisan — dari pencocokan pola KeyCode hingga tetikus SGR.
locale: "id"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "fa3cbab54158e0cb"
slug: "/id/docs/stdlib/term/guides/keyboard-mouse"
status: partial
status_detail: "Panduan penanganan keyboard dan mouse SGR di core.term.event; core-tests/term/event/{keys, types} lulus di bawah interpreter (partial), sementara penguraian masukan TTY langsung dan paritas AOT native memerlukan validasi terpisah."
---

# Papan ketik & tetikus {#keyboard-mouse}

## Mulai cepat {#quick-start}

Bangun nilai `KeyEvent` dan `ResizeEvent` lalu periksa pembantu pengubah (modifier), nama tombol, dan jenis peristiwanya:

```verum
mount core.term.event.keys.{KeyCode, Modifiers};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let quit_key = KeyEvent.with_mods(KeyCode.Char('q'), Modifiers.CTRL);
    let enter_key = KeyEvent.press(KeyCode.Enter);
    let ev = Event.Key(enter_key);
    let resize = ResizeEvent.new(120, 40);
    assert(ev.is_key());
    assert(enter_key.is_enter());
    assert_eq(resize.columns(), 120);
    assert_eq(KeyCode.Enter.name(), "Enter");
    let _q = quit_key;
    print(f"term keys ok: {resize.columns()}x{resize.rows()}");
}
```

## Peristiwa tombol {#key-events}

Masukan papan ketik tiba sebagai `Event.Key(ke)`. Baca kode tombolnya dengan
`ke.code()` dan uji flag pengubahnya (modifier) dengan `ke.modifiers()`. `InputParser`
ANSI memancarkan `KeyEventKind.Press` untuk urutan tombol yang dikenalinya.

### Pencocokan {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // variannya adalah `Fn`, bukan `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Pola umum {#common-patterns}

* **Navigasi bergaya Vim** — `KeyCode.Char('j') | KeyCode.Down` dalam satu cabang.
* **Pintasan global** — cegat sebelum pengiriman per-mode di `handle_event`:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Peralihan mode** — simpan `Mode` di dalam model Anda dan cocokkan terlebih dahulu.

## Peristiwa tetikus {#mouse-events}

Dalam mode SGR, laporan tetikus tiba sebagai `Event.Mouse(me)`. Pengurai
mengonversi kolom dan baris berbasis satu dari terminal ke posisi berbasis nol.
Gunakan `me.kind()` untuk membedakan aksi tombol, gerakan, dan masukan roda gulir. Shift,
Alt, dan Ctrl tetap tersedia melalui `me.modifiers()`.

Varian dari `MouseEventKind`:

* `Down(button)` / `Up(button)` / `Drag(button)` dengan `button: Left | Right | Middle`
* `Moved` — penunjuk di atas terminal tanpa tombol ditekan
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Pengujian posisi klik (hit testing) {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // diklik di dalam widget
}
```

### Penanganan seret (drag) {#drag-handling}

Simpan flag `dragging: Bool` di dalam state dan gunakan `Drag(button)` selama flag
tersebut aktif. `SplitState.handle_mouse` memperlihatkan pola ini.

## Peristiwa tempel (paste) {#paste-events}

`RawTerminal.set_bracketed_paste(true)` mengaktifkan/menonaktifkan Mode 2004 (`?2004h` / `?2004l`),
tetapi `Terminal.enter()` tidak mengaktifkan Mode 2004 secara otomatis dan `InputParser`
saat ini memancarkan `Event.Paste(Text)` hanya saat mendekode balasan papan klip OSC 52,
bukan urutan bracketed-paste CSI `200~` / `201~`.

## Peristiwa fokus {#focus-events}

`Event.FocusGained` / `Event.FocusLost` pada terminal yang mendukung mode 1004.
Berguna untuk:

* menjeda animasi / pengatur waktu saat jendela berada di latar belakang
* menulis penanda "sedang mengedit" untuk prompt shell
* menyegarkan data yang mungkin berubah saat tidak fokus

## Pengirim bawaan {#default-dispatchers}

Tipe state widget interaktif mengekspos pembantu penanganan tombol yang mengembalikan `Bool`:

| Tipe state | Metode & ikatan tombol |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Bergaya Emacs (lihat [referensi](../reference/api-widgets.md#textinput)) |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs-lite + Enter menyisipkan baris baru |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace untuk pencarian |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — Ubah ukuran dengan Ctrl+Panah |

Fungsi `handle_event` Anda sebaiknya:

1. Mengirimkan pintasan global terlebih dahulu.
2. Mengarahkan ke `handle_key` milik widget yang sedang fokus.
3. Beralih ke aksi tingkat aplikasi sebagai cadangan.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Global
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Per widget yang fokus
    match self.focus {
        FocusSearch => Some(Msg.SearchKey(ke)),
        FocusList   => match ke.code() {
            KeyCode.Up   => Some(Msg.ListUp),
            KeyCode.Down => Some(Msg.ListDown),
            _ => None,
        },
    }
}
```

Kemudian di `update`:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
