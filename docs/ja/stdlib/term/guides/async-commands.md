---
sidebar_position: 1
title: 非同期コマンドとサブスクリプション
description: Verum 流の副作用 — 具象化され、キャンセル可能な非同期処理。
locale: "ja"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/ja/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "core.term.app における Command と Subscription のガイドです。INVENTORY.md では core-tests/term/app/command は stable である一方、サブスクリプションと完全なイベントループ実行は未検証のままとなっています。"
---

# 非同期コマンドとサブスクリプション {#async-commands-subscriptions}

`Command` と `Subscription` の双対性は、ネットワーク、ディスク、タイマー、ストリームといった実際の処理を行いつつ `update` を純粋に保つための TUI アプリの仕組みです。このページは実践ガイドです。型自体の詳細については [Elm パターン](../concepts/elm-pattern.md) を参照してください。

## 要約（TL;DR） {#tl-dr}

| やりたいこと… | 使用するもの |
|---|---|
| 同期サンクを実行し、その戻り値を `Msg` に変換する | `perform(thunk)` |
| 非同期 Future を起動し、その結果を `Msg` として配信する | `task(future)` |
| 複数のコマンドを並列に実行する | `batch([c1, c2, c3])` |
| 複数のコマンドを直列に実行する | `sequence([c1, c2, c3])` |
| ワンショットタイマー → `d` 後に Msg を送る | `tick(d, \|\| Msg.Timeout)` |
| 定期的なティック | `interval(d, \|\| Msg.Tick)` |
| タイムスタンプ付きのティック | `every(d, \|t\| Msg.Clock(t))` |
| 所有された `Heap<dyn Stream<Item = Msg>>` から受信する | `sub_from_stream(stream)` |
| 終了する | `quit()` |

すべての非同期処理はアプリのグローバルな `CancellationToken` を監視します。ユーザーが終了すると、稼働中のすべての Future に通知が届き、クリーンに終了します。

## 例：データの取得 {#example-fetch-data}

```verum
type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` が最初の取得処理を起動します。
* `Load` を受け取った `update` が次の取得処理を開始します。
* `Loaded(Ok|Err)` が結果を記録します。`update` 内に `.await` はなく、値の構築のみを行います。

## 例：時計 {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* self.time を表示 */ }
}
```

## 例：タイマーとストリームの組み合わせ {#example-combining-timer-stream}

```verum
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

両方が並行して実行され、ループはラウンドロビンでメッセージをドレインします。

## キャンセル {#cancellation}

`Command.Async`、`Command.Tick`、およびすべての `Subscription` バリアントから起動されたタスクは、アプリの `CancellationToken` を監視します。終了時は次の順序で処理されます：

1. ループを抜けます（`Ok(())` または発生したエラーを返します）。
2. `cancel_src.cancel()` がトークンをキャンセル状態に切り替えます。
3. 実行中のすべてのタスクが `token.is_cancelled()` を確認し、早期リターンします。
4. タスクが保持する `Sender<Msg>` のクローンが破棄され、チャネルが閉じられます。
5. `model.on_quit()` が実行され、端末が復元されます。

明示的なキャンセル処理を書く必要はほとんどありません。すべて自動的に接続されています。例外的な処理（たとえば UI の終了後も TCP 接続を開いたままにするなど）を行う場合は、Command システムの外側で `core.async.spawn` を使って独自のタスクを起動してください。

## バックプレッシャ {#backpressure}

メッセージチャネルは無制限です。ループが `update` を処理できる速度よりも速くメッセージを生成するストリームは、メモリ圧迫に達するまでチャネルバッファを肥大化させます。対処法は 2 つあります：

1. **ソース側でスロットル / デバウンスを行う。**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   サブスクリプションが受け取るストリーム型については [バックプレッシャ](../concepts/event-loop.md#backpressure) を参照してください。
2. **`update` 内で重複を破棄する。** 最新の Msg が古いものを上書きする場合、古い状態遷移は単に破棄します。

## 非同期コマンドのテスト {#testing-async-commands}

`Command` はエフェクトではなく*値*であるため、中身を検査できます：

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

パス全体を実行したい場合は、実際のランタイムを使った結合テストを作成してください。
