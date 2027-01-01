---
sidebar_position: 1
title: 非同期コマンドとサブスクリプション
description: Verum 流の副作用 — 具象化され、キャンセル可能な非同期処理。
locale: "ja"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/ja/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "core.term.app における Command と Subscription のガイドです。core-tests/term/app/command は stable で、core-tests/term/app/subscription は部分的なインタプリタカバレッジ（ファクトリおよび AppStream ポーリング）を持ち、実 TTY 上でのイベントループ実行およびネイティブ AOT パリティは別途追跡されています。"
---

# 非同期コマンドとサブスクリプション {#async-commands-subscriptions}

`Command` と `Subscription` の双対性は、ネットワーク、ディスク、タイマー、ストリームといった実際の処理を行いつつ `update` を純粋に保つための TUI アプリの仕組みです。このページは実践ガイドです。型自体の詳細については [Elm パターン](../concepts/elm-pattern.md) を参照してください。

## クイックスタート {#quick-start}

並列コマンド（`batch`）および直列コマンド（`sequence`）と、タイマーサブスクリプション（`interval`、`once`、`sub_batch`）を組み合わせます：

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## 要約（TL;DR） {#tl-dr}

| やりたいこと… | 使用するもの |
|---|---|
| 同期サンクを実行し、その戻り値を `Msg` に変換する | `perform(thunk)` |
| `AppFuture<Msg>` タスクを起動し、その結果を `Msg` として配信する | `task(app_future)` |
| 複数のコマンドを並列に実行する | `batch([c1, c2, c3])` |
| 複数のコマンドを直列に実行する | `sequence([c1, c2, c3])` |
| ワンショットタイマー → `d` 後に Msg を送る | `tick(d, \|\| Msg.Timeout)` |
| 定期的なティック | `interval(d, \|\| Msg.Tick)` |
| タイムスタンプ付きのティック | `every(d, \|t\| Msg.Clock(t))` |
| 所有された `Heap<dyn AppStream<Msg>>` から受信する | `sub_from_stream(stream)` |
| 終了する | `quit()` |

アプリケーションループ（`core.term.app` の `run` および `run_async`）は、各フレームで `noop_context()` を使ってポーリングされる単一の `AppPlan` キュー内でコマンドとサブスクリプションを協調的に実行します（1 ティックあたりプランごとに最大 64 ステップ）。モデルが `Command.Quit` を発行するかユーザーが `Ctrl+C` を押すと、ループは終了してアクティブなプランのポーリングを停止し、`model.on_quit()` を呼び出して端末を復元し、ループが戻るときに残っている `AppPlan` をドロップします。

## 例：データの取得 {#example-fetch-data}

`task(fut)` は `AppFuture<Msg>`（`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`）を実装する任意の型を受け取ります。生の `async { ... }` ブロックは受け取りません（`Future` から `AppFuture` へのブランケット実装は存在しません）：

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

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
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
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
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

どちらも各フレームでアクティブな `AppPlan` キューの内部で協調的にステップ実行されます。

## キャンセルとシャットダウン {#cancellation}

`run` / `run_async` はすべてのアクティブな `AppPlan` を UI ループ上で直接所有しているため（デタッチされたバックグラウンドタスクや MPSC チャネルを起動しない）、シャットダウンは決定論的です：

1. `Command.Quit`、`Ctrl+C`、入力の EOF、または端末 I/O エラーによってループを抜け、アクティブな `AppPlan` のポーリングを停止します。
2. `model.on_quit()` が実行されます。
3. `terminal.restore()` が raw モードを解除し、画面を復元します。
4. 残りの `AppPlan`（保留中の `AppFuture`、`Tick`、`Subscription` ノードを含む）は、ループが戻るときにドロップされます。

ノンブロッキングなバックグラウンド I/O（UI ティックを停止させてはならないネットワークリクエストなど）が必要な場合は、有界チャネル経由で通信する独自のタスクを `core.async.spawn` で実行し、`AppFuture` または `AppStream` アダプタ内で `try_recv()` をポーリングしてください。

## バックプレッシャ {#backpressure}

各アクティブな `AppPlan` は**1 フレームあたり最大 64 回**までステップ実行されるため、高速にメッセージを生成する `AppStream` であっても描画やキーボード入力を飢餓状態にすることはありません。それでも、`AppStream` の実装は有界に保ってください：

1. **`AppStream` アダプタ内部でスロットルまたは結合を行う**（あるいは有界チャネルから読み取る）ことで、現在のフレームの予算を使い切った時点で `poll_msg_next` が `Poll.Pending` を返すようにします。
   協調的ポーリングループの詳細は [バックプレッシャ](../concepts/event-loop.md#backpressure) を参照してください。
2. **`update` 内で重複を破棄する。** 最新の `Msg` が古いものを置き換える場合、保留中の状態を直接上書きします。

## 非同期コマンドのテスト {#testing-async-commands}

`Command` はエフェクトではなく*値*であるため、中身を検査できます：

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

パス全体を実行したい場合は、実際のランタイムを使った結合テストを作成してください。
