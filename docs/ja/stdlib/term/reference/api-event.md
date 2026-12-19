---
sidebar_position: 5
title: "API リファレンス — イベント"
description: "Event、KeyEvent、MouseEvent、EventStream、InputParser、Modifiers の API リファレンス。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "aea1fab139df42e3"
slug: "/ja/docs/stdlib/term/reference/api-event"
---

# API リファレンス — イベント {#api-reference-events}

すべての型は `core.term.event` に定義されています。

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;

implement Event {
    fn is_key(&self)    -> Bool;
    fn is_mouse(&self)  -> Bool;
    fn is_resize(&self) -> Bool;
    fn as_key(&self)    -> Maybe<KeyEvent>;
    fn as_mouse(&self)  -> Maybe<MouseEvent>;
}
```

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;

implement KeyEvent {
    fn code(&self) -> KeyCode;
    fn modifiers(&self) -> Modifiers;
    fn kind(&self) -> KeyEventKind;
    fn press(code: KeyCode) -> KeyEvent;
    fn with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent;
    fn is_ctrl_c(&self) -> Bool;
    fn is_escape(&self) -> Bool;
    fn is_enter(&self)  -> Bool;
}
```

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // F1..F35 — バリアント名は `F` ではなく `Fn`
    | Backspace | Enter  | Tab  | BackTab
    | Escape                // `Esc` ではありません
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // NumLock オフ時のテンキー 5
    | Null;                 // Ctrl+Space または NUL バイト
```

`Media(MediaKey)` や `Modifier(ModifierKey)` は存在しません。Kitty プロトコルが報告するメディアキーおよび修飾キー単体はここではモデル化されていません。一方、`KeypadBegin` と `Null` は実装に存在し、これまで記載が漏れていたバリアントです。

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { bits: UInt8 };

implement Modifiers {
    fn contains(&self, flag: Modifiers) -> Bool;
    fn union(self, other: Modifiers)      -> Modifiers;
    fn difference(self, other: Modifiers) -> Modifiers;
    fn is_empty(&self) -> Bool;           // `empty` ではなく `is_empty`
    fn to_text(&self) -> Text;
}
```

| 定数 | | |
|---|---|---|
| `Modifiers.NONE` | | |
| `Modifiers.SHIFT` | `Modifiers.CTRL` | |
| `Modifiers.ALT` | `Modifiers.SUPER` | |
| `Modifiers.HYPER` | `Modifiers.META` | |

## `MouseEvent` {#mouseevent}

```verum
implement MouseEvent {
    fn kind(&self) -> MouseEventKind;
    fn position(&self) -> (Int, Int);
    fn modifiers(&self) -> Modifiers;
}

public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

SGR デコーダはボタンコードと 2 つの正の座標を受け取ります。未対応のボタン報告、不正な終端バイト、または不完全な座標に対しては `Maybe.None` を返します。ボタン押下なしの移動報告は `Moved` を生成します。パーサは `feed` 呼び出し間で不完全な入力を保持します。[XTerm マウストラッキング](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)

## `EventStream` {#eventstream}

```verum
public type EventStream is { ... };

EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
    fn poll(&mut self, timeout: Duration) -> Maybe<Event>
    fn poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
    fn read(&mut self) -> IoResult<Event>
    fn try_read(&mut self) -> Maybe<Event>
    fn drain_pending(&mut self) -> List<Event>
    fn reset(&mut self)
```

ストリームは、記述子を再度読み取る前にキュー内のイベントを配信します。タイムアウト（`Ok(None)`）、デコード済みイベント（`Ok(Some(event))`）、および入力エラー（`Err(error)`）を区別するには `poll_result(timeout)` を使用してください。入力終端では、最後にキューに残っていたイベントを返した後に `UnexpectedEof` が報告されます。簡易メソッドの `poll` と `try_read` は、タイムアウト時または入力エラー時に `None` を返します。ストリームはその記述子の唯一の読み取り手である必要があります。

単独の ESC バイトは、Alt キーまたはターミナル制御シーケンスを判別するため 30 ミリ秒の待機を開始します。この待機時間が満了すると、ストリームは 1 つの Escape キーイベントを発行します。短い間隔でのポーリングもこの同じ期限を共有します。期限内に 2 バイト目を受信した場合、そのプレフィックスは矢印キーや Alt キーに変換されます。

## `AsyncEventStream` {#asynceventstream}

```verum
public type AsyncEventStream is { ... };

AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream

implement AsyncIterator for AsyncEventStream {
    type Item = Event;
    async fn next(&mut self) -> Maybe<Event>
}
```

Linux および macOS では、`events.next_event()` は `select` で使用するための `StreamNext<AsyncEventStream>` を返します。これはターンごとに 1 回記述子をポーリングし、不完全な入力をストリームのパーサ内に保持します。保留中の Future をドロップしても、次のイベントは後続のコンシューマから引き続き取得可能です。EOF または読み取りエラーが発生すると、`Maybe.None` を返して反復を終了します。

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

VBC（Verum バイトコード）インタプリタは macOS 上でこの記述子パスをサポートしています。macOS のネイティブコンパイルでは、固定サイズポーリングバッファに使用されるストレージの証明中に停止する場合があります。

## マウスプロトコルヘルパー {#mouse-protocol-helpers}

```verum
mount core.term.event.mouse.*;

fn parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>;
fn mouse_enable_sequence()  -> Text;   // トラッキング有効化 (X10 + Any + SGR)
fn mouse_disable_sequence() -> Text;
```
