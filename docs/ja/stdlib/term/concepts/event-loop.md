---
sidebar_position: 3
title: イベントループ
description: termios から update へのイベントの流れと、非同期コマンドの往復処理の仕組み。
locale: "ja"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/ja/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "core.term イベントループの概念ガイドです。core-tests/term/app/command は stable、core-tests/term/app/accessibility は complete であり、core-tests/term/event/{keys, types} および app/prompt はインタプリタ下で通過しています（partial）。一方、完全なライブ TTY ループの実行には個別の検証が必要です。"
---

# イベントループ {#the-event-loop}

ランタイムのループを理解することは、TUI アプリのパフォーマンス、実行順序、並行性を推論する鍵となります。このページでは、ループの 1 ティックを端から端まで追っていきます。

## クイックスタート {#quick-start}

入力イベント `Event.Key` と `Event.Resize` を構築し、それらの分類ヘルパーを確認します：

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## ティック {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as ユーザー
    participant K as カーネル (tty)
    participant S as EventStream
    participant L as メインループ
    participant Q as AppPlan キュー
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: アクティブプランをステップ実行 (最大 64 ステップ / プラン, noop_context)
    Q-->>L: 準備完了の Msg
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: AppPlan をエンキュー
    U->>K: キー押下
    K->>S: バイトストリーム
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: AppPlan をエンキュー
    L->>L: 次のティック
```

各ティックは **描画 → アクティブプランのステップ実行 → ポーリング** を実行します。負荷がない場合、`run_loop` は最大 1 フレーム分（16 ms）`events.poll_result(frame_budget)` でブロックし、イベントまたはタイムアウトでブロック解除されます。これによりアイドル時でも一定の ~60 FPS のケイデンスが維持され、`Subscription.Interval` や `Once` のタイマーが予定通りに発火します。

## フレーム予算 {#frame-budget}

`run` および `run_async` の内部ではフレーム予算は 16 ms（~60 FPS）に固定されています。別のポーリングタイムアウトが必要なアプリケーションは、`Terminal` と `EventStream.poll_result` を直接駆動します。

## メッセージの優先度 {#message-priority}

単一のティック内では、アクティブなコマンドおよびサブスクリプションのプランがイベントポーリングの**前**にステップ実行されます。そのため、`Command.Async`、タイマー、またはストリームによって生成されたメッセージは、次のキー押下が処理される前にモデルの状態を更新します。各プランは 1 ティックあたり 64 ステップを上限としており、負荷の高いプロデューサであっても端末入力を飢餓状態にすることはありません。

## 非同期コマンド — 往復処理 {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["AppPlan キュー"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M["Model.update"]
    M -->|Command| P
```

* `Command.Async` は `Heap<dyn AppFuture<Msg>>`（`core.term.app.command` の `task(fut)` で構築）をラップし、`run_loop` 内の各ティックで `noop_context()` を使って協調的にポーリングされます。
* `poll_msg` が `Poll.Ready(msg)` を返すと、そのメッセージは直接 `model.update(msg)` に渡され、結果として返されたコマンドがアクティブプランキューに追加されます。
* `Command.Quit` または `Ctrl+C` を受けると、`run_loop` はティックループを抜け、`model.on_quit()` を呼び出したうえで `terminal.restore()` により端末を復元します。

## サブスクリプション — 往復処理 {#subscriptions-round-trip}

`model.subscriptions()` は起動時にアクティブな `AppPlan` として登録されます：

| バリアント | 実行時の動作 |
|---|---|
| `Interval(d, f)` | 各ティックで単調増加クロック `Instant.now()` を確認し、`d` が経過するたびに `f()` を送出 |
| `Every(d, f)` | `Interval` と同様だが、ティックの `Instant` を `f(now)` に渡す |
| `Once(d, f)` | `d` の経過後に `f()` を一度だけ発火して完了 |
| `StreamSub(s)` | `Heap<dyn AppStream<Msg>>` を `poll_msg_next` でポーリングし、`Maybe.None` まで要素を送出 |
| `Batch([s…])` | 子サブスクリプションをプラン内の並行ワークノードとして展開 |

`Command.Quit` または `Ctrl+C` でループが終了すると、アクティブなプランのポーリングが停止され、`model.on_quit()` と `terminal.restore()` が実行されたうえで、ループの復帰時に残りのプランが破棄されます。

## 順序保証 {#ordering-guarantees}

* 単一の `update` 呼び出しから生成されたコマンドは、`Batch` / `Sequence` 内に記述した順序でキューに入れられます。
* `Sequence(a, b)` は、`b` が開始する前に `a` が完了することを保証します。
* `Batch(a, b)` は厳密な完了順序を定めずに子コマンドをファンアウトします。
* ティック内では、準備完了ノードは 1 プランあたり 64 ステップの上限まで FIFO 順で処理されます。

## グローバルホットキー {#global-hotkeys}

`handle_event` に関わらず、ランタイムは次のキーをインターセプトします：

* `Ctrl+C` → グレースフル終了（ループを終了し、`model.on_quit()` を呼び出して端末を復元します）。
* `SIGTSTP`/`SIGCONT` と連携した `Ctrl+Z` によるサスペンド / 再開は未実装です。

`Ctrl+C` のチェックは `handle_event` より**前**に無条件で実行されるため、`handle_event` から抑止することはできません。

## バックプレッシャ {#backpressure}

各アクティブプランは 1 ティックあたり最大 64 回ステップ実行されるため、高速なストリームはティックあたりの予算を使い切る可能性があります。高頻度のプロデューサは `core.async.stream.StreamExt` の `throttle` / `debounce` でラップしてください：

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` は所有された `Heap<dyn AppStream<Msg>>` を受け取ります。すでにこのトレイトオブジェクト型を持つストリームを渡してください。たとえば、`stream_once(7)` からスロットルしたストリームに `Heap.new` を適用すると、具象型を含むヒープが生成され、その値を直接 `sub_from_stream` に渡すと `E400` が発生します。
