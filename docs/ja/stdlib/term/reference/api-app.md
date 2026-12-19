---
sidebar_position: 2
title: "API リファレンス — アプリフレームワーク"
description: "Model / Command / Subscription / run / run_async の API リファレンス。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "1e5f02e46a6ccad6"
slug: "/ja/docs/stdlib/term/reference/api-app"
---

# API リファレンス — アプリケーションフレームワーク {#api-reference-application-framework}

すべてのシンボルは `core.term.app` に定義されており、ほとんどが `core.term.app.*` から再エクスポートされています。

## `Model` プロトコル {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn Future<Output = Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// ビルダー
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: Future<Output = Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// コンビネータ
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // ファンアウト。Noop を吸収
    fn then(self, other: Command<Msg>) -> Command<Msg>   // 直列実行。Sequence を平坦化
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn Stream<Item = Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn Stream<Item = Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## エントリポイント {#entry-points}

```verum
/// 同期エントリ — 内部で非同期ランタイムをブロック実行します。
public fn run<M: Model>(model: M) -> IoResult<()>;

/// 非同期エントリ — select / join を介してユーザーの Future と統合します。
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

対話型プロンプトは、標準入力から次のキーイベントを読み取る前にフレームを描画します。終了時にはターミナルの状態を復元しようとします。セットアップ、描画、および入力の失敗は `IoResult` を通じて伝播します。回答が確定またはキャンセルされた場合、復元に失敗すると呼び出し元にエラーが返されます。

どちらの選択関数も 0 始まりのインデックスを返します。選択肢が空の場合は即座に `Maybe.None` または空リストを返します。Escape キーも同様の値を返します。`confirm` では、Enter、Escape、および `n` が `false` を返し、`y` が `true` を返します。どちらの文字も大文字を受け付けます。

`input` および `password` はテキストウィジェットの書記素境界近似を使用します。たとえば、基底文字とその結合アクセント記号をまとめて移動・削除し、`password` はそのペアに対して 1 つのマスク文字を表示します。Enter で編集済みテキストが返され、Escape イベントでは空テキストが返されます。

ターミナルによっては、Escape、Alt、および矢印キーに対して同じ先頭バイトを送信することがあります。イベントリーダーは次のバイトを最大 30 ミリ秒待機します。Escape キーを単独で押した場合は、その間隔の後にプロンプトがキャンセルされます。

## アクセシビリティ {#accessibility}

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { exit_code: Int }
    | Region { role: Text, label: Text }
    | Live { politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter))      -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter))     -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter))    -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

これらは OSC 133 シーケンスを出力します。対応するシェル（`iTerm`、`WezTerm`、`Ghostty`、`Kitty`）は、これらをスクロールバックのセマンティクスやスクリーンリーダー連携に利用します。
