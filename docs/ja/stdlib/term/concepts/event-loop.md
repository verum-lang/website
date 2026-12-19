---
sidebar_position: 3
title: イベントループ
description: termios から `update` へのイベントの流れと、非同期コマンドの往復処理の仕組み。
locale: "ja"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "dc0932bb5ec5c7fd"
slug: "/ja/docs/stdlib/term/concepts/event-loop"
---

# イベントループ {#the-event-loop}

ランタイムのループを理解することは、TUI アプリのパフォーマンス、実行順序、並行性を推論する鍵となります。このページでは、ループの 1 ティックを端から端まで追っていきます。

## ティック {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as ユーザー
    participant K as カーネル (tty)
    participant S as EventStream
    participant L as メインループ
    participant M as Model
    participant D as ディスパッチャ
    participant C as channel&lt;Msg&gt;

    L->>+L: draw(frame) { model.view(frame) }
    L->>C: try_recv (最大 64 件のメッセージをドレイン)
    C-->>L: msgs
    L->>M: ドレインされたメッセージごとに update(msg)
    M-->>L: Command
    L->>D: dispatch(Cmd)
    D->>C: 起動された非同期タスクから send(msg)
    U->>K: キー押下
    K->>S: バイトストリーム
    L->>S: poll(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>D: dispatch(Cmd)
    L->>L: 次のティック
```

各ティックは **描画 → ドレイン → ポーリング** を実行します。負荷がない場合、ループは最大 1 フレーム分（デフォルトでは 16 ms）`poll` でブロックし、イベントまたはタイムアウトでブロック解除されます。これによりアイドル時でも一定の ~60 FPS のケイデンスが維持され、`Subscription.interval` が時間通りに発火します。

## フレーム予算 {#frame-budget}

デフォルトの予算は 16 ms（~60 FPS）です。（現時点では）別のレートを選択するには、アプリをラップしてポーリングタイムアウトを置き換えることでしか調整できません。次のリリースでは、`run` に渡す `AppOptions` を通じてこれを公開する予定です。

## メッセージの優先度 {#message-priority}

単一のティック内では、ドレインがイベントポーリングの**前**に実行されます。つまり、`Command.Async` やサブスクリプションによって生成されたメッセージが先に到着し、ユーザーの次のキー押下が処理される前にモデルの状態を変更できます。ドレイン数には上限（デフォルト 64）があるため、行儀の悪いストリームであっても入力を飢餓状態にすることはありません。

## 非同期コマンド — 往復処理 {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|Command.Async(fut)| D["ディスパッチ"]
    D -->|spawn_detached| Task["タスク"]
    Task -->|fut.await| Msg2["Msg 値"]
    Msg2 -->|try_send| C["channel&lt;Msg&gt;"]
    C --> Loop["ループ"]
    Loop -->|update| NewCmd["新しいコマンド"]
```

* `core.async.task` の **spawn_detached** が Future をエグゼキュータに配置します。このタスクはアプリループと同じ `CancellationToken` によって管理されます。
* **`try_send`** はホットパス上でロックフリーです（MPSC キューへの単一プッシュ＋起床）。
* アプリが終了中の場合、トークンがキャンセル状態に切り替わり、タスクは早期リターンします。破棄されたチャネルにメッセージが配信されることはありません。

## サブスクリプション — 往復処理 {#subscriptions-round-trip}

各 `Subscription` バリアントは、起動時に 1 つのデタッチされたタスクへと引き上げられます：

| バリアント | タスク本体 |
|---|---|
| `Interval(d, f)` | `loop { sleep(d).await; tx.try_send(f()) }` |
| `Every(d, f)` | `loop { sleep(d).await; tx.try_send(f(Instant.now())) }` |
| `Once(d, f)` | `sleep(d).await; tx.try_send(f())` |
| `StreamSub(s)` | `for await x in s { tx.try_send(x) }` |
| `Batch([s…])` | ネストされたサブスクリプションごとに 1 つのデタッチされたタスクを起動 |

すべてのタスクは `try_send` の前後で `cancel.is_cancelled()` をチェックするため、`Quit` や `Ctrl+C` によってクリーンに終了します。

## 順序保証 {#ordering-guarantees}

* 単一の `update` 呼び出しから生成されたコマンドは、`Batch` / `Sequence` 内に記述した順序でディスパッチされます。
* `Sequence(a, b)` は、`b` が開始する前に `a` が完了することを保証します。
* `Batch(a, b)` は順序を保証せず、インターリーブは任意です。
* ティック内では、メッセージはチャネルから FIFO 順でドレインされます。

## グローバルホットキー {#global-hotkeys}

`handle_event` に関わらず、ランタイムは次のキーをインターセプトします：

* `Ctrl+C` → グレースフル終了（SIGINT 入力と同等）。
* （予定）`Ctrl+Z` → SIGTSTP / SIGCONT と連携したサスペンド / 再開。

`handle_event` をオーバーライドして先に `Ctrl+C` にマッチさせて握りつぶすことでこれを無効化しようとしても、ランタイムのチェックは `handle_event` より**前**に行われるため、`handle_event` だけでは Ctrl+C による終了を防ぐことは*できません*。将来のオプション `AppOptions { intercept_ctrl_c: false }` でこれを設定可能にする予定です。

## バックプレッシャ {#backpressure}

デフォルトのチャネルは無制限であるため、高速な非同期プロデューサはループのドレインを追い越す可能性があります。これが問題になる場合は、`core.async.stream.StreamExt` の `throttle` / `debounce` メソッドでプロデューサをラップしてください：

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` は所有された `Heap<dyn Stream<Item = Msg>>` を受け取ります。すでにこの型を持つストリームを渡してください。たとえば、`stream_once(7)` からスロットルしたストリームに `Heap.new` を適用すると、具象型を含むヒープが生成されます。その値を直接 `sub_from_stream` に渡すと `E400` が発生します。
