---
sidebar_position: 6
title: "Referensi API — terminal mentah"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, papan klip."
locale: "id"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/id/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities berstatus complete dan core-tests/term/raw/{clipboard, cursor, escape, mod} memiliki cakupan interpreter partial; backend TTY POSIX/Windows aktif dan paritas AOT native dilacak secara terpisah."
---

# Referensi API — terminal mentah {#api-reference-raw-terminal}

Semua tipe berada di `core.term.raw`. Ini adalah lapisan terendah: jika Anda
membutuhkan jaminan kerangka kerja (pulihkan saat keluar, Mode 2026, deteksi
kapabilitas) tetapi tidak memerlukan loop Elm-nya, ini adalah tingkat Anda.

## Mulai cepat {#quick-start}

Bangun nilai `TerminalSize`, `CursorShape`, `ClearMode`, dan `ColorSupportLevel` dari `core.term.raw`:

```verum
mount core.term.raw.{ClearMode, CursorShape, TerminalSize};
mount core.term.raw.capabilities.ColorSupportLevel;

fn main() {
    let size = TerminalSize {
        columns: 120,
        rows: 40,
        pixel_width: Maybe.None,
        pixel_height: Maybe.None,
    };
    let shape = CursorShape.SteadyBar;
    let mode = ClearMode.All;
    let color = ColorSupportLevel.TrueColor;
    assert_eq(size.columns, 120);
    assert_eq(size.rows, 40);
    assert(shape is CursorShape.SteadyBar);
    assert(mode is ClearMode.All);
    assert(color is ColorSupportLevel.TrueColor);
    print(f"term raw ok: {size.columns}x{size.rows}\n");
}
```

## `RawTerminal` {#rawterminal}

`TerminalMode` menyimpan mode tersimpan yang digunakan oleh backend terminal
mentah. Field-fieldnya dibatasi pada `core.term.raw`. Aplikasi mengubah mode
melalui metode `RawTerminal`. `TerminalSize` adalah data publik yang
dikembalikan oleh `size()`; pemanggil dapat membaca grid sel dan dimensi piksel
opsionalnya.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Setiap bentuk adalah pasangan BLINKING/STEADY; pasangan ketiga adalah `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// Satu setter per mode yang menerima Bool — tidak ada pasangan
// enable_/disable_ untuk penangkapan tetikus, bracketed paste, atau peristiwa fokus.
public type RawTerminal is protocol extends Read + Write {
    fn enable_raw_mode(&mut self) -> IoResult<()>;
    fn disable_raw_mode(&mut self) -> IoResult<()>;
    fn enter_alternate_screen(&mut self) -> IoResult<()>;
    fn leave_alternate_screen(&mut self) -> IoResult<()>;
    fn size(&self) -> IoResult<TerminalSize>;
    fn is_tty(&self) -> Bool;
    fn set_mouse_capture(&mut self, enable: Bool) -> IoResult<()>;
    fn set_focus_events(&mut self, enable: Bool) -> IoResult<()>;
    fn set_bracketed_paste(&mut self, enable: Bool) -> IoResult<()>;
    fn set_cursor_shape(&mut self, shape: CursorShape) -> IoResult<()>;
    fn set_cursor_visible(&mut self, visible: Bool) -> IoResult<()>;
};
```

## `PosixTerminal` {#posixterminal}

```text
PosixTerminal.new()                 -> IoResult<PosixTerminal>
PosixTerminal.from_fd(fd: FileDesc) -> IoResult<PosixTerminal>
PosixTerminal.flush(&mut self)      -> IoResult<()>
PosixTerminal.write_bytes(&mut self, data: &[Byte]) -> IoResult<Int>
PosixTerminal.write_str(&mut self, s: &Text)        -> IoResult<()>

// Implementasi protokol: RawTerminal, EscapeWriter, Read, Write, Drop
```

Pada macOS dan Linux (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`PosixTerminal.new()` menyimpan atribut masukan standar saat ini (`fd 0`).
`PosixTerminal.from_fd(fd)` menyimpan atribut deskriptor yang diberikan. Kedua
konstruktor mengembalikan galat I/O untuk deskriptor yang tidak valid atau bukan
terminal. `enable_raw_mode()` menonaktifkan masukan kanonik, gema (echo),
pemrosesan sinyal, dan pascapemrosesan keluaran sehingga pembacaan pemblokiran
dapat mengembalikan satu byte tunggal. `disable_raw_mode()` memulihkan atribut
yang tersimpan. Melepas (drop) terminal yang masih mengaktifkan layar alternatif
atau mode mentah juga mencoba pemulihan. Panggil `disable_raw_mode()` secara
eksplisit ketika pemanggil perlu mengamati galat pemulihan.

Pada Windows (`@cfg(target_os = "windows")`), `WindowsTerminal.new() ->
IoResult<WindowsTerminal>` mengimplementasikan permukaan `RawTerminal`,
`EscapeWriter`, `Read`, `Write`, dan `Drop` yang sama melalui Windows Console
API dengan Virtual Terminal Processing diaktifkan.

## `EscapeWriter` {#escapewriter}

Gunakan `write_sequence` untuk urutan kontrol UTF-8 yang lengkap. Gunakan
metode bertipe untuk parameter CSI atau muatan OSC dan DCS. Setiap pemanggilan
menyerahkan kepemilikan kepada backend, yang dapat menyangga datanya.
`Write.write_all` yang diwarisi menerima irisan byte pinjaman.

```verum
public type EscapeWriter is protocol extends Write {
    fn write_sequence(&mut self, sequence: Text) -> IoResult<()>;
    fn write_csi(&mut self, params: List<Int>, final_byte: Byte) -> IoResult<()>;
    fn write_osc(&mut self, code: Int, data: Text) -> IoResult<()>;
    fn write_dcs(&mut self, data: Text) -> IoResult<()>;
    fn move_to(&mut self, col: Int, row: Int) -> IoResult<()>;
    fn clear(&mut self, mode: ClearMode) -> IoResult<()>;
    fn begin_sync(&mut self) -> IoResult<()>;
    fn end_sync(&mut self) -> IoResult<()>;
};
```

`core.term.raw` juga mengekspor ulang pembantu mandiri untuk layar alternatif,
ukuran, kontrol kursor, dan pembacaan deskriptor (`enter_alternate_screen`,
`leave_alternate_screen`, `get_terminal_size`, `save_position`,
`restore_position`, `move_to`, `move_up`, `move_down`, `move_right`,
`move_left`, `set_shape`, `query_position`, `poll_read`, `blocking_read`).

## `TermCapabilities` {#termcapabilities}

```verum
public type TermCapabilities is {
    color_profile: ColorSupportLevel,
    unicode_support: UnicodeSupport,
    mouse_protocol: MouseProtocol,
    has_alternate_screen: Bool,
    has_synchronized_output: Bool,
    has_bracketed_paste: Bool,
    has_focus_events: Bool,
    has_kitty_keyboard: Bool,
    has_kitty_graphics: Bool,
    has_sixel: Bool,
    has_iterm_images: Bool,
    has_hyperlinks: Bool,
    has_osc52_clipboard: Bool,
    has_cursor_shape: Bool,
    term_name: Text,
    term_program: Maybe<Text>,
    is_tmux: Bool,
    is_screen: Bool,
};

public type QueryRgb is {
    public r: UInt8,
    public g: UInt8,
    public b: UInt8,
};
```

```text
detect_capabilities(fd: FileDesc)    -> TermCapabilities
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // kueri OSC 11 pemblokiran, batas waktu 100 ms
```

`core.term.raw` mengekspor ulang `TermCapabilities`, `ColorSupportLevel as
ColorProfile`, `UnicodeSupport`, `MouseProtocol`, `detect_capabilities`, dan
`query_background_color` (`QueryRgb` dan `ColorSupportLevel` berada di
`core.term.raw.capabilities` sehingga Lapisan 0 tidak bergantung pada
`core.term.style.color.Rgb` milik Lapisan 2).

Dibangun dari heuristik `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`,
`$NO_COLOR`, `$LANG`, serta daftar terminal yang diketahui baik (`iTerm.app`,
`iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`, `foot`,
`contour`, `warp`, `vscode`).

## Papan klip (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` mengenkode `text` dengan base64 dan memancarkan
`OSC 52 ; c ; <base64> ST`. `clipboard_get` memancarkan `OSC 52 ; c ; ? ST`;
responsnya tiba sebagai peristiwa masukan untuk diurai oleh `InputParser`.
Sebagian besar terminal modern mendukung hal ini dengan izin per aplikasi
(Kitty, iTerm2, foot, WezTerm).
