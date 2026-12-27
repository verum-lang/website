---
sidebar_position: 5
title: "API リファレンス — イベント"
description: "Event、KeyEvent、MouseEvent、ResizeEvent、EventStream、AsyncEventStream、InputParser、Modifiers。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/ja/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Event 型、ANSI InputParser、および同期／非同期イベントストリームは core.term.event に実装されています。INVENTORY.md では core-tests/term/event/{keys, types} が未検証のままとなっています。"
---

# API リファレンス — イベント {#api-reference-events}

すべての型は `core.term.event` にあります。

## クイックスタート {#quick-start}

修飾子付きのキーボードイベントを構築し、`Event` にラップして、キーの述語と名前を検査します：

```verum
mount core.term.event.{Event, KeyEvent};
mount core.term.event.keys.{KeyCode, Modifiers};

fn main() {
    let ctrl_c = KeyEvent.with_mods(KeyCode.Char('c'), Modifiers.CTRL);
    assert(ctrl_c.is_ctrl_c());
    let ev = Event.Key(ctrl_c);
    assert(ev.is_key());
    let esc = KeyEvent.press(KeyCode.Escape);
    assert(esc.is_escape());
    assert_eq(KeyCode.Enter.name(), "Enter");
    print(f"term event ok: key={KeyCode.Enter.name()}, ctrl_c={ctrl_c.is_ctrl_c()}\n");
}
```

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;
```

| メソッド | シグネチャ |
| --- | --- |
| `is_key` | `fn is_key(&self) -> Bool` |
| `is_mouse` | `fn is_mouse(&self) -> Bool` |
| `is_resize` | `fn is_resize(&self) -> Bool` |
| `as_key` | `fn as_key(&self) -> Maybe<KeyEvent>` |
| `as_mouse` | `fn as_mouse(&self) -> Maybe<MouseEvent>` |

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;
```

| メソッド | シグネチャ |
| --- | --- |
| `code` | `fn code(&self) -> KeyCode` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |
| `kind` | `fn kind(&self) -> KeyEventKind` |
| `press` | `KeyEvent.press(code: KeyCode) -> KeyEvent` |
| `with_mods` | `KeyEvent.with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent` |
| `is_ctrl_c` | `fn is_ctrl_c(&self) -> Bool` |
| `is_escape` | `fn is_escape(&self) -> Bool` |
| `is_enter` | `fn is_enter(&self) -> Bool` |

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // Function keys F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // Keypad 5 with numlock off
    | Null;                 // Ctrl+Space or a NUL byte
```

| メソッド | シグネチャ |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Kitty キーボードプロトコルが報告するメディアキーや単独の修飾キーは `KeyCode` にはモデル化されていません。

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| メソッド | シグネチャ |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| 定数 | ビット |
|---|---|
| `Modifiers.NONE` | `0` |
| `Modifiers.SHIFT` | `0b0000_0001` |
| `Modifiers.CTRL` | `0b0000_0010` |
| `Modifiers.ALT` | `0b0000_0100` |
| `Modifiers.SUPER` | `0b0000_1000` |
| `Modifiers.HYPER` | `0b0001_0000` |
| `Modifiers.META` | `0b0010_0000` |

## `MouseEvent` {#mouseevent}

```verum
public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

| メソッド | シグネチャ |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

SGR デコーダはボタンコードと 1 始まりの正の座標 2 つを受け取り、0 始まりの `(column, row)` 位置を返します。未対応のボタン報告、不正な終端バイト、または不完全な座標に対しては `Maybe.None` を返します。ボタン押下を伴わない移動報告は `MouseEventKind.Moved` を生成します。パーサは `feed` 呼び出し間で不完全な入力を保持します。[XTerm mouse tracking](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking) を参照してください。

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

`ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent` で構築し、公開フィールドまたは `columns(&self) -> Int` と `rows(&self) -> Int` で寸法を読み取ります。

## `InputParser` {#inputparser}

`InputParser` は UTF-8 文字、制御キー、CSI/SS3 シーケンス、OSC ペイロード、および SGR マウス報告を処理する有限状態の ANSI 入力デコーダです。

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` はバイトスライスを処理し、認識したイベント数を返します。`next_event` はキュー済みのイベントを FIFO 順で取り出します。`reset` は不完全なシーケンスを破棄してステートマシンを初期状態へ戻します。

## `EventStream` {#eventstream}

```text
EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
EventStream.poll(&mut self, timeout: Duration) -> Maybe<Event>
EventStream.poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
EventStream.read(&mut self) -> IoResult<Event>
EventStream.try_read(&mut self) -> Maybe<Event>
EventStream.drain_pending(&mut self) -> List<Event>
EventStream.reset(&mut self)
```

ストリームはファイルディスクリプタを再度読み取る前に、キュー済みイベントを返します。タイムアウト（`Result.Ok(Maybe.None)`）、デコード済みイベント（`Result.Ok(Maybe.Some(event))`）、入力エラー（`Result.Err(error)`）を区別するには `poll_result(timeout)` を使用してください。入力終端は最後のキュー済みイベントの後に `IoErrorKind.UnexpectedEof` を報告します。簡易メソッドの `poll` と `try_read` はタイムアウトまたは入力エラー時に `Maybe.None` を返します。ストリームはそのディスクリプタの唯一のリーダーである必要があります。

単独の ESC バイトを受信すると、Alt キーまたは端末制御シーケンスを待つ 30 ミリ秒の待機が開始されます。その間隔が過ぎると、ストリームは Escape キーイベントを 1 つ発行します。短いポーリングも同じ期限を共有します。期限内に 2 バイト目を受信すると、そのプレフィックスは矢印キーや Alt キーとして解釈されます。

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Protocol implementations:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

Linux および macOS では、`events.next_event()` が `select` で使える `StreamNext<AsyncEventStream>` を返します。1 ターンにつき 1 回ディスクリプタをポーリングし、途中までの入力はストリームのパーサに保持されます。保留中の Future を破棄しても、次のイベントは後続のコンシューマから引き続き取得できます。EOF または読み取りエラーで反復は `Maybe.None` となり終了します。

```verum
mount core.async.future.ready;
mount core.term.event.{AsyncEventStream, Event};

async fn event_if_ready(events: &mut AsyncEventStream) -> Maybe<Event> {
    select biased {
        event = events.next_event().await => event,
        _ = ready(()).await => Maybe.None,
    }
}
```

macOS では VBC インタプリタがこのディスクリプタ経路をサポートしています。ネイティブ macOS コンパイルは固定サイズポーリングバッファのストレージ証明途中で停止する場合があります。

## マウスプロトコル補助関数 {#mouse-protocol-helpers}

`core.term.event` および `core.term.event.mouse` の両方から再エクスポートされています。

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // enable tracking (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // disable tracking in reverse order
```
