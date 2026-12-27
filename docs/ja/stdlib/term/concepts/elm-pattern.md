---
sidebar_position: 2
title: Elm パターン
description: 完全な非同期統合を備えた、Verum における Model / update / view / subscriptions。
locale: "ja"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
slug: "/ja/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "core.term.app の Model / Command / Subscription アーキテクチャの概念ガイドです。INVENTORY.md において core-tests/term/app/command は stable、core-tests/term/app/accessibility は complete である一方、完全なイベントループとプロンプトは未検証のままとなっています。"
---

# Verum における Elm パターン {#the-elm-pattern-in-verum}

Verum の TUI フレームワークは、The Elm Architecture（TEA）を中心に構築されています。すなわち、純粋な状態遷移関数、純粋なビュー関数、そしてランタイムが実行すべき副作用を伴うランタイムアクション（コマンド）の具象化された記述です（Verum のコンパイル時計算特性とは区別されます）。TEA は単なるスタイルの選択ではありません。フレームワークが構造化並行性、決定論的なテスト、そして安全なキャンセルを標準で提供できるのは、このアーキテクチャのおかげです。

```mermaid
flowchart LR
    subgraph Runtime
      E["イベント<br/>キーボード / マウス / リサイズ"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[("新しい状態")]
      Cmd --> Disp["ディスパッチ<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["サブスクリプション<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R["描画"]
    end
```

## クイックスタート {#quick-start}

純粋な TEA の `update` ステートマシンを `main()` から直接駆動し、返される `Command` の値を検証します：

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## `Model` プロトコル {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

必須なのは `update` と `view` のみです。その他には適切なデフォルト実装があります。

### `init` {#init}

起動時にディスパッチされる最初の `Command` を返します。永続化された状態の読み込み、キャッシュのウォームアップ、またはワンショットの初期ティックの登録に使用します。

### `update` {#update}

**純粋**でなければなりません。`Msg` を受け取り、`self` を更新して、*ランタイムが次に何をすべきか*を記述する `Command` を返します。ここで I/O を直接実行せず、`Command.Async(future)` または `Command.Tick(duration, thunk)` として具象化してください。

### `view` {#view}

`self` に対して**純粋**かつ**決定論的**でなければなりません。1 フレームにつき最大 1 回呼び出され、提供された `Frame` 以外の状態を変更してはなりません。

### `handle_event` {#handleevent}

低レベルの `Event` を高レベルの `Msg` にマッピングします。イベントを無視する場合は `None` を返します。このメソッドは不要なイベントをフィルタリングする場所でもあります（たとえば、キーボード専用のアプリで `Event.Mouse(_)` に対して `None` を返すなど）。

### `subscriptions` {#subscriptions}

タイマー（`interval`、`every`、`once`）やカスタム `AppStream<Msg>` アダプタ（`sub_from_stream`）など、ランタイムが各フレームでポーリングすべきメッセージソースを宣言的に記述します。ループはアクティブなサブスクリプションを協調的な `AppPlan` キュー内で追跡し、終了時に自動的にドロップします。

### `on_quit` {#onquit}

イベントループが終了した後、端末が復元される前に呼び出されます。状態のフラッシュや最終サマリーのログ出力などに使用します。

## コマンド — 外部へのランタイムアクション {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // 同期サンク
    | Async(Heap<dyn AppFuture<Msg>>)         // 非同期 Future
    | Batch(List<Command<Msg>>)                     // 並列ファンアウト
    | Sequence(List<Command<Msg>>)                  // 直列チェーン
    | Tick(Duration, fn() -> Msg)                   // 遅延サンク
    | Quit;                                         // ランタイム終了
```

### ビルダー {#builders}

| ファクトリ | 例 |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(FetchUsersTask.new(url))`（`fut: F where F: AppFuture<Msg>`） |
| `batch([a, b])` | 両方を並列に起動します |
| `sequence([a, b])` | `a` が完了してから `b` を開始します |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | ワンショット |
| `quit()` | グレースフルシャットダウン |

### コンビネータ {#combinators}

`Command` はアプリカティブ風の DSL を提供します：

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // ファンアウト
    .then(perform(|| Msg.Ready));       // 直列実行
```

`and` は `Noop` を吸収し、ネストされた `Batch` を平坦化します。`then` はネストされた `Sequence` を平坦化します。どちらも順序のセマンティクスを保持します。

## サブスクリプション — 入力ストリーム {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

60 ms ごとのアニメーションティックには、`fn() -> Msg` 型のコールバックを `interval(Duration.from_millis(60), on_tick)` に渡します。
クロックとファイルシステムウォッチャーを組み合わせるには、ウォッチャーが所有するストリームをサブスクリプションに渡します。

```verum
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## 実行モデル {#execution-model}

`run(model)` と `run_async(model)` はどちらも同じ協調的な `run_loop(model)`（`core/term/app/app.vr`）を駆動します。ループは `model.init()` と `model.subscriptions()` でアクティブな `List<AppPlan<M.Msg>>` キューを初期化し、次の処理を繰り返します：

```mermaid
flowchart LR
    R["フレーム描画"] --> S["AppPlan をステップ実行<br/>≤64 ステップ / プラン"]
    S --> U["model.update → AppPlan をエンキュー"]
    U --> P["イベントポーリング<br/>16ms 予算"]
    P --> R
    P --> E["handle_event → update"]
    E --> S
```

各アクティブな `AppPlan` は 1 ティックあたり最大 64 ステップまで `noop_context()` でポーリングされ（メッセージの洪水による描画の飢餓を防ぎます）、端末入力は 16 ms のフレーム予算（≈ 60 FPS）でポーリングされます。

終了時（`Command.Quit`、`Ctrl+C`、入力の EOF、または端末 I/O エラー）、ランタイムは次の処理を行います：

1. ティックループを抜け、アクティブな `AppPlan` ノードのポーリングを停止します。
2. `model.on_quit()` を呼び出します。
3. 端末の状態を復元します（代替画面の終了、raw モードの解除、カーソルの再表示）。
4. ループの復帰時に残っている `AppPlan` ノードをドロップし、`IoResult<()>` を呼び出し元に返します。

## `update` のテスト {#testing-update}

`update` は純粋であるため、単体テストは非常に簡単です：

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

`view` 関数も同様に、モックの `Frame` / `Buffer` に対してテストできます。スナップショットテストでは、生成された `Buffer.to_lines()` をリポジトリにチェックインされた期待出力と比較します — 詳しくは [テストガイド](../guides/testing-tui.md) を参照してください。
