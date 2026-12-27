---
sidebar_position: 4
title: キーボードとマウス
description: あらゆるレベルでの入力処理 — KeyCode のパターンマッチから SGR マウスまで。
locale: "ja"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "0a00be3cff252a5b"
slug: "/ja/docs/stdlib/term/guides/keyboard-mouse"
status: unverified
status_detail: "core.term.event におけるキーボードおよび SGR マウス処理のガイドです。INVENTORY.md では core-tests/term/event/{keys, types} が未検証のままとなっています。"
---

# キーボードとマウス {#keyboard-mouse}

## クイックスタート {#quick-start}

`KeyEvent` と `ResizeEvent` の値を構築し、修飾キー、キー名、およびイベント種別ヘルパーを確認します：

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

## キーイベント {#key-events}

キーボード入力は `Event.Key(ke)` として届きます。`ke.code()` でキーコードを読み取り、`ke.modifiers()` で修飾キーフラグをテストします。ANSI の `InputParser` は、認識したキーシーケンスに対して `KeyEventKind.Press` を発行します。

### マッチング {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // バリアント名は `F` ではなく `Fn`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### よくあるパターン {#common-patterns}

* **Vim 風のナビゲーション** — 1 つのアームに `KeyCode.Char('j') | KeyCode.Down` をまとめます。
* **グローバルホットキー** — `handle_event` 内でモード別のディスパッチより先にインターセプトします：
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **モード切り替え** — モデル内に `Mode` を保持し、最初にそれでマッチします。

## マウスイベント {#mouse-events}

SGR モードでは、マウスレポートが `Event.Mouse(me)` として届きます。パーサは端末の 1 始まりの列・行を 0 始まりの位置に変換します。ボタン操作、移動、ホイール入力を区別するには `me.kind()` を使用します。Shift、Alt、Ctrl は `me.modifiers()` を通じて取得できます。

`MouseEventKind` のバリアント：

* `Down(button)` / `Up(button)` / `Drag(button)`（`button: Left | Right | Middle`）
* `Moved` — ボタンを押さずに端末上をポインタが移動
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### ヒットテスト {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // ウィジェット内部がクリックされた
}
```

### ドラッグ処理 {#drag-handling}

状態に `dragging: Bool` フラグを保持し、セットされている間は `Drag(button)` を使用します。`Split` ウィジェットの `handle_mouse` がこのパターンを示しています。

## ペーストイベント {#paste-events}

ブラケットペーストが有効な場合（アプリフレームワークのデフォルト）、ペーストされたペイロード全体が単一の `Event.Paste(Text)` として届き、キーストロークと混ざることはありません。これはパスワードプロンプトや、ペーストスプーフィングによって悪用されるおそれのあるあらゆる入力において重要です。

## フォーカスイベント {#focus-events}

Mode 1004 をサポートする端末では `Event.FocusGained` / `Event.FocusLost` が発生します。次のような用途に便利です：

* ウィンドウがバックグラウンドにあるときにアニメーションやタイマーを一時停止する
* シェルプロンプト用に「現在編集中」マーカーを出力する
* フォーカスを外している間に変更された可能性のあるデータを再取得する

## デフォルトのディスパッチャ {#default-dispatchers}

組み込みのキー処理を持つウィジェットは、`Bool` を返す `handle_key(ke)` を公開しています：

| ウィジェット | バインディング |
|---|---|
| `TextInput` | Emacs 風（[リファレンス](../reference/api-widgets.md#textinput) を参照） |
| `TextArea` | 簡易 Emacs + Enter で改行挿入 |
| `Dropdown` | Up / Down / PgUp / PgDn / Home / End / Enter / Esc / 検索用 Backspace |
| `Split`（`SplitState.handle_resize_key` 経由） | Ctrl+矢印キーによるリサイズ |

`handle_event` は次の順序で実装すべきです：

1. 最初にグローバルホットキーをディスパッチする。
2. フォーカスされているウィジェットの `handle_key` にルーティングする。
3. アプリレベルのアクションにフォールバックする。

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // グローバル
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // フォーカスされているウィジェットごと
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

その後、`update` 内で次のように処理します：

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
