---
sidebar_position: 6
title: "API リファレンス — raw ターミナル"
description: "RawTerminal、EscapeWriter、TermCapabilities、CursorShape、クリップボード。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "f44869f49c157e3e"
slug: "/ja/docs/stdlib/term/reference/api-raw"
---

# API リファレンス — raw ターミナル {#api-reference-raw-terminal}

すべての型は `core.term.raw` に定義されています。これは最下層であり、フレームワークの各種保証（終了時の状態復元、Mode 2026、ケーパビリティ検出）は必要だが Elm ループは不要という場合に利用するレイヤです。

## `RawTerminal` {#rawterminal}

`TerminalMode` は raw ターミナルバックエンドが使用する保存済みモードを保持します。そのフィールドは `core.term.raw` に限定されており、アプリケーションは `RawTerminal` のメソッドを通じてモードを変更します。`TerminalSize` は `size()` によって返される公開データであり、呼び出し元はセルグリッドおよびオプションのピクセル寸法を読み取ることができます。

```verum
public type RawTerminal is protocol extends Read + Write { ... };

public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// 各形状は BLINKING / STEADY のペアです。3 つ目のペアは `Bar` です。
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// モードごとに Bool を受け取る単一のセッターを用意しています — マウスキャプチャ、
// ブラケットペースト、フォーカスイベントに対して enable_/disable_ のペアはありません。
implement RawTerminal {
    fn enable_raw_mode(&mut self) -> IoResult<()>
    fn disable_raw_mode(&mut self) -> IoResult<()>
    fn enter_alternate_screen(&mut self) -> IoResult<()>
    fn leave_alternate_screen(&mut self) -> IoResult<()>
    fn size(&self) -> IoResult<TerminalSize>
    fn is_tty(&self) -> Bool
    fn set_mouse_capture(&mut self, enable: Bool) -> IoResult<()>
    fn set_focus_events(&mut self, enable: Bool) -> IoResult<()>
    fn set_bracketed_paste(&mut self, enable: Bool) -> IoResult<()>
    fn set_cursor_shape(&mut self, shape: CursorShape) -> IoResult<()>
    fn set_cursor_visible(&mut self, visible: Bool) -> IoResult<()>
}
```

## `PosixTerminal` {#posixterminal}

```verum
PosixTerminal.new()                 -> IoResult<PosixTerminal>
PosixTerminal.from_fd(fd: FileDesc) -> IoResult<PosixTerminal>

implement RawTerminal for PosixTerminal { /* ... */ }
```

macOS および Linux では、`new()` は標準入力の現在の属性を保存します。`from_fd(fd)` は指定された記述子の属性を保存します。どちらのコンストラクタも、無効な記述子または非ターミナルに対しては I/O エラーを返します。`enable_raw_mode()` はカノニカル入力、エコー、シグナル処理、および出力後処理を無効化します。これによりブロッキング読み取りで 1 バイト単位の取得が可能になります。`disable_raw_mode()` は保存されていた属性を復元します。raw モードが有効なままターミナルをドロップした場合にも復元が試行されます。復元エラーを確実に検知する必要がある場合は、明示的に `disable_raw_mode()` を呼び出してください。

## `EscapeWriter` {#escapewriter}

完全な UTF-8 制御シーケンスには `write_sequence` を使用します。CSI パラメータ、あるいは OSC や DCS のペイロードには型付きメソッドを使用します。各呼び出しはバックエンドに所有権を渡し、バックエンドはデータをバッファリングする場合があります。継承元の `Write.write_all` は借用されたバイトスライスを受け取ります。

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

public fn detect_capabilities(fd: FileDesc) -> TermCapabilities;
public fn query_background_color(fd: FileDesc) -> Maybe<Rgb>;  // ブロッキング、100 ms タイムアウト
```

`$TERM`、`$COLORTERM`、`$TERM_PROGRAM`、`$TMUX`、`$STY`、`$NO_COLOR`、`$LANG` / `$LC_ALL` のヒューリスティック、および既知の対応プログラムリスト（`iTerm.app`、`kitty`、`WezTerm`、`Alacritty`、`foot`、`ghostty` など）から構築されます。

## クリップボード (OSC 52) {#clipboard-osc-52}

```verum
mount core.term.raw.clipboard.*;

fn clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>;
fn clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>;
```

`clipboard_get` は読み取りリクエストを送信します。応答は入力イベントとして到着するため、`InputParser` で解析する必要があります。ほとんどのモダンなターミナル（Kitty、iTerm2、foot、WezTerm）は、アプリごとの許可設定付きでこれをサポートしています。
