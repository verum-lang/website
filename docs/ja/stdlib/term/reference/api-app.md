---
sidebar_position: 2
title: "API リファレンス — アプリフレームワーク"
description: "Model、Command、Subscription、run、run_async、対話型プロンプト、および OSC 133 アクセシビリティマーカー。"
status: partial
status_detail: "インタプリタ環境下で core-tests/term/app/accessibility は complete、core-tests/term/app/command は stable です。core-tests/term/app/{app, prompt, subscription} は部分的なインタプリタカバレッジを持ち、実 TTY 上でのイベントループ実行およびネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/ja/docs/stdlib/term/reference/api-app"
---

# API リファレンス — アプリケーションフレームワーク {#api-reference-application-framework}

すべてのレイヤー 6 型および関数は `core.term.app` に配置されています（`core.term.app.{app, command, subscription, prompt, accessibility}` 全体にわたって実装されています）。

## クイックスタート {#quick-start}

型付きの `Command<Msg>` および `Subscription<Msg>` の値を `none()`、`quit()`、`.and(...)`、`interval(...)`、および `sub_batch(...)` で構築・合成します：

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## `Model` プロトコル {#model-protocol}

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

## `AppMessage<Msg>` {#appmessage}

ランタイムループへ配信される内部メッセージエンベロープ（ユーザーの `Model` 実装が観測するのは `Self.Msg` のみです）：

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// 自由関数ビルダー（core.term.app で再エクスポート）
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// コンビネータ
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // ファンアウト；Noop を吸収
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // 直列；Sequence を平坦化
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// `core.term.app` で再エクスポートされる自由関数ビルダー：
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="core.term.app における Subscription ビルダーエイリアス"}
`core.term.app.subscription` は `none`、`from_stream`、および `batch` を定義しています。アンブレラ `core.term.app` は、`core.term.app.command.{none, batch}` と衝突しないよう、これらを **`sub_none`**、**`sub_from_stream`**、および **`sub_batch`** として再エクスポートします。
:::

## エントリーポイント {#entry-points}

```verum
/// 同期エントリー — 同期 `EventStream` 入力とともに協調的 `AppPlan`
/// ポーリングループ（`noop_context()`）を実行する。
public fn run<M: Model>(model: M) -> IoResult<()>;

/// 非同期エントリー — 同じ同期ポーリングループに委譲する `async fn` ラッパー
/// （現時点では制御を譲らず呼び出しスレッドをブロックする）。
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## プロンプト {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

対話型プロンプトは標準入力からキーイベントを読み取る前にフレームを描画し、終了時に端末を復元します。セットアップ、描画、入力、および端末復元の失敗は `IoResult` を通じて伝播します。

- `select` と `multi_select` は 0 始まりのインデックスを返します。空の選択肢リストを渡すと、端末を開かずに即座に `Maybe.None` または空リストを返します。Escape を押すと同様の空の結果でキャンセルします。
- `confirm` では、Enter、Escape、`n`、および `N` が `false` と回答し、`y` と `Y` が `true` と回答します。
- `input` と `password` は書記素境界の近似を使用します（基底文字とその結合文字をまとめて移動・削除し、`password` ではクラスタごとに 1 つのマスクグリフを表示します）。Enter で確定し、Escape で空テキストを返します。
- Escape、Alt コード、および矢印シーケンスは `0x1B` 先行バイトを共有しているため、プロンプトリーダーは単独の Escape をキャンセルとして扱う前に後続バイトを最大 30 ms 待機します。

## アクセシビリティ（`core.term.app.accessibility`） {#accessibility-core-term-app-accessibility}

`core.term.app` は `SemanticZone`、`Politeness`、および `write_semantic_zone` を再エクスポートします。4 つの便利な `mark_*` ヘルパーは `core.term.app.accessibility` から直接マウントします。

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

これらはシェルおよび端末エミュレータ（iTerm2、WezTerm、Ghostty、Kitty）がプロンプトジャンプ、コマンド出力選択、およびスクリーンリーダーナビゲーションのために消費する OSC 133 シーケンスを出力します。
