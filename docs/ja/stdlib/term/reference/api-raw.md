---
sidebar_position: 6
title: "API リファレンス — raw ターミナル"
description: "RawTerminal、EscapeWriter、TermCapabilities、CursorShape、クリップボード。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/ja/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "インタプリタ環境下で core-tests/term/raw/capabilities は complete、core-tests/term/raw/{clipboard, cursor, escape, mod} は部分的なインタプリタカバレッジを持ちます。実稼働 POSIX/Windows TTY バックエンドおよびネイティブ AOT パリティは別途追跡されています。"
---

# API リファレンス — raw ターミナル {#api-reference-raw-terminal}

すべての型は `core.term.raw` にあります。これは最下層であり、フレームワークの保証（終了時復元、Mode 2026、機能検出）は必要だが Elm ループは不要な場合に選択するレベルです。

## クイックスタート {#quick-start}

`core.term.raw` から `TerminalSize`、`CursorShape`、`ClearMode`、`ColorSupportLevel` の値を構築します：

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

`TerminalMode` は raw ターミナルバックエンドが使用する保存済みモードを保持します。そのフィールドは `core.term.raw` に制限されており、アプリケーションは `RawTerminal` のメソッドを通じてモードを変更します。`TerminalSize` は `size()` が返す公開データであり、呼び出し元はセルグリッドと任意のピクセル寸法を読み取れます。

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Each shape is a BLINKING/STEADY pair; the third pair is `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// One setter per mode taking a Bool — there is no enable_/disable_
// pair for mouse capture, bracketed paste, or focus events.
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

// Protocol implementations: RawTerminal, EscapeWriter, Read, Write, Drop
```

macOS および Linux（`@cfg(any(target_os = "linux", target_os = "macos"))`）では、`PosixTerminal.new()` が標準入力（`fd 0`）の現在の属性を保存し、`PosixTerminal.from_fd(fd)` が指定されたファイル記述子の属性を保存します。いずれのコンストラクタも無効な記述子や非端末に対しては I/O エラーを返します。`enable_raw_mode()` はカノニカル入力、エコー、シグナル処理、および出力後処理を無効化し、ブロッキング読み取りで 1 バイト単位の取得を可能にします。`disable_raw_mode()` は保存した属性を復元します。代替画面や raw モードが有効なままドロップされた場合も復元を試みますが、復元時のエラーを観測する必要がある場合は明示的に `disable_raw_mode()` を呼び出してください。

Windows（`@cfg(target_os = "windows")`）では、`WindowsTerminal.new() -> IoResult<WindowsTerminal>` が Virtual Terminal Processing を有効化した Windows Console API 上で同じ `RawTerminal`、`EscapeWriter`、`Read`、`Write`、`Drop` インターフェースを実装します。

## `EscapeWriter` {#escapewriter}

完全な UTF-8 制御シーケンスには `write_sequence` を使用します。CSI パラメータや OSC / DCS ペイロードには型付きメソッドを使用します。各呼び出しは所有権をバックエンドへ渡し、バックエンドはデータをバッファリングできます。継承された `Write.write_all` は借用バイトスライスを受け取ります。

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

`core.term.raw` は代替画面、サイズ取得、カーソル制御、記述子読み取りのための独立ヘルパー（`enter_alternate_screen`、`leave_alternate_screen`、`get_terminal_size`、`save_position`、`restore_position`、`move_to`、`move_up`、`move_down`、`move_right`、`move_left`、`set_shape`、`query_position`、`poll_read`、`blocking_read`）も再エクスポートします。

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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // blocking OSC 11 query, 100 ms timeout
```

`core.term.raw` は `TermCapabilities`、`ColorSupportLevel as ColorProfile`、`UnicodeSupport`、`MouseProtocol`、`detect_capabilities`、`query_background_color` を再エクスポートします（レイヤー 0 がレイヤー 2 の `core.term.style.color.Rgb` に依存しないよう、`QueryRgb` と `ColorSupportLevel` は `core.term.raw.capabilities` に配置されています）。

`$TERM`、`$COLORTERM`、`$TERM_PROGRAM`、`$TMUX`、`$STY`、`$NO_COLOR`、`$LANG` のヒューリスティクスと既知の端末エミュレータ一覧（`iTerm.app`、`iTerm2.app`、`kitty`、`WezTerm`、`Alacritty`、`Rio`、`ghostty`、`foot`、`contour`、`warp`、`vscode`）から構築されます。

## クリップボード (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` は `text` を Base64 エンコードして `OSC 52 ; c ; <base64> ST` を送出します。`clipboard_get` は `OSC 52 ; c ; ? ST` を送出し、その応答は入力イベントとして到着するため `InputParser` でパースします。多くのモダン端末（Kitty、iTerm2、foot、WezTerm）がアプリ単位の許可付きで対応しています。
