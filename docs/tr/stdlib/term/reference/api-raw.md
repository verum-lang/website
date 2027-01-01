---
sidebar_position: 6
title: "API başvurusu — ham terminal"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, pano."
locale: "tr"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/tr/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities complete durumdadır ve core-tests/term/raw/{clipboard, cursor, escape, mod} kısmi yorumlayıcı kapsamına sahiptir; canlı POSIX/Windows TTY arka uçları ve yerel AOT denkliği ayrıca izlenmektedir."
---

# API başvurusu — ham terminal {#api-reference-raw-terminal}

Tüm türler `core.term.raw` içinde bulunur. Bu en alt katmandır: çerçevenin
güvencelerine (çıkışta geri yükleme, Mode 2026, yetenek algılama) ihtiyacınız
var ancak Elm döngüsüne ihtiyacınız yoksa, düzeyiniz burasıdır.

## Hızlı başlangıç {#quick-start}

`core.term.raw` modülünden `TerminalSize`, `CursorShape`, `ClearMode` ve `ColorSupportLevel` değerleri oluşturun:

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

`TerminalMode`, ham terminal arka uçları tarafından kullanılan kaydedilmiş
kipi tutar. Alanları `core.term.raw` ile sınırlıdır. Uygulamalar kipleri
`RawTerminal` yöntemleri aracılığıyla değiştirir. `TerminalSize`, `size()`
tarafından döndürülen genel veridir; çağıranlar hücre ızgarasını ve isteğe
bağlı piksel boyutlarını okuyabilir.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Her biçim bir BLINKING/STEADY çiftidir; üçüncü çift `Bar`'dır.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// Kip başına Bool alan tek bir ayarlayıcı — fare yakalama, köşeli
// parantezli yapıştırma veya odak olayları için enable_/disable_ çifti yoktur.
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

// Protokol uygulamaları: RawTerminal, EscapeWriter, Read, Write, Drop
```

macOS ve Linux üzerinde (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`PosixTerminal.new()` standart girdinin (`fd 0`) geçerli özniteliklerini
kaydeder. `PosixTerminal.from_fd(fd)` sağlanan tanımlayıcının özniteliklerini
kaydeder. Her iki yapıcı da geçersiz bir tanımlayıcı veya terminal olmayan
bir aygıt için G/Ç hatası döndürür. `enable_raw_mode()` kurallı girdiyi,
yankılamayı, sinyal işlemeyi ve çıktı son işlemesini devre dışı bırakır;
böylece bloklayıcı bir okuma tek bir bayt döndürebilir. `disable_raw_mode()`
kaydedilmiş öznitelikleri geri yükler. Hâlâ alternatif ekrana veya ham kipe
sahip bir terminali düşürmek (drop) de geri yükleme girişiminde bulunur.
Çağıranın bir geri yükleme hatasını gözlemlemesi gerektiğinde
`disable_raw_mode()` yöntemini açıkça çağırın.

Windows üzerinde (`@cfg(target_os = "windows")`), `WindowsTerminal.new() ->
IoResult<WindowsTerminal>`, Virtual Terminal Processing etkinleştirilmiş
Windows Console API üzerinde aynı `RawTerminal`, `EscapeWriter`, `Read`,
`Write` ve `Drop` yüzeyini uygular.

## `EscapeWriter` {#escapewriter}

Eksiksiz bir UTF-8 denetim dizisi için `write_sequence` kullanın. CSI
parametreleri veya OSC ve DCS yükleri için türlendirilmiş yöntemleri kullanın.
Her çağrı sahipliği veriyi ara belleğe alabilen arka uca devreder. Devralınan
`Write.write_all` ödünç alınmış bir bayt dilimi kabul eder.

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

`core.term.raw` ayrıca alternatif ekran, boyut, imleç denetimi ve tanımlayıcı
okumaları için bağımsız yardımcıları yeniden dışa aktarır (`enter_alternate_screen`,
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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // bloklayıcı OSC 11 sorgusu, 100 ms zaman aşımı
```

`core.term.raw`, `TermCapabilities`, `ColorSupportLevel as ColorProfile`,
`UnicodeSupport`, `MouseProtocol`, `detect_capabilities` ve
`query_background_color` öğelerini yeniden dışa aktarır (`QueryRgb` ve
`ColorSupportLevel`, Katman 0'ın Katman 2'deki `core.term.style.color.Rgb`
türüne bağımlı olmaması için `core.term.raw.capabilities` içinde bulunur).

`$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`, `$NO_COLOR`,
`$LANG` buluşsal yöntemleri ve bilinen iyi terminal listelerinden
(`iTerm.app`, `iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`,
`foot`, `contour`, `warp`, `vscode`) oluşturulur.

## Pano (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set`, `text` değerini base64 ile kodlar ve `OSC 52 ; c ; <base64> ST`
yayar. `clipboard_get`, `OSC 52 ; c ; ? ST` yayar; yanıt `InputParser`
tarafından ayrıştırılacak bir girdi olayı olarak gelir. Modern terminallerin
çoğu bunu uygulama başına izinle destekler (Kitty, iTerm2, foot, WezTerm).
