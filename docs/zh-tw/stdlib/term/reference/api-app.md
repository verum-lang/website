---
sidebar_position: 2
title: API 參考 — 應用程式框架
description: "應用程式框架 API 參考：Model、Command、Subscription、run 與 run_async。"
locale: "zh-tw"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "48b344811306606c"
slug: "/zh-tw/docs/stdlib/term/reference/api-app"
---

# API 參考 — 應用程式框架 {#api-reference-application-framework}

所有符號皆位於 `core.term.app`；大多數也從 `core.term.app.*` 重新匯出。

## `Model` 協定 {#model-protocol}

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
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// 建構器
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// 組合子
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // 扇出執行；會吸收 Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // 循序執行；會展平 Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## 進入點 {#entry-points}

```verum
/// 同步進入點 — 在內部透過非同步執行期阻塞執行。
public fn run<M: Model>(model: M) -> IoResult<()>;

/// 非同步進入點 — 透過 select / join 與使用者的 future 整合。
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## 互動式提示 {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

互動式提示會在從標準輸入讀取下一個按鍵事件前先算繪一個畫面。結束時會嘗試還原終端機狀態。設定、繪製與輸入失敗皆會透過 `IoResult` 向上傳遞。若回答已被接受或已取消，還原失敗的錯誤將會回傳給呼叫端。

兩個選取函式皆回傳從 0 開始的索引。空的選項清單會立即產生 `Maybe.None` 或空串列。按下 Escape 亦會回傳相同的值。在 `confirm` 中，按下 Enter、Escape 與 `n` 會回答 `false`，而 `y` 則回答 `true`。兩個字母皆接受大寫。

`input` 與 `password` 使用文字小工具的字素邊界近似實作。例如，它們會將字母與其結合重音符號一起移動及刪除，而 `password` 會為該配對顯示單一遮罩字形。按下 Enter 會回傳編輯後的文字，而 Escape 事件則回傳空文字。

終端機對於 Escape、Alt 與方向鍵可能會傳送相同的起始位元組。事件讀取器會等待最多 30 毫秒以接收下一個位元組。若單獨按下 Escape，會在該間隔結束後取消提示。

## 無障礙功能 {#accessibility}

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

這些函式會發出 OSC 133 序列；支援整合的殼層（`iTerm`、`WezTerm`、`Ghostty`、`Kitty`）會利用它們實現捲動回溯語意與螢幕閱讀器整合。
