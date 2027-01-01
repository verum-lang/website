---
sidebar_position: 2
title: "API 參考 — 應用程式框架"
description: "Model、Command、Subscription、run、run_async、互動式提示與 OSC 133 無障礙標記。"
status: partial
status_detail: "在直譯器下，core-tests/term/app/accessibility 為 complete 且 core-tests/term/app/command 為 stable；core-tests/term/app/{app, prompt, subscription} 具備直譯器 partial 涵蓋率，而即時 TTY 事件迴圈執行與原生 AOT 一致性則另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/zh-tw/docs/stdlib/term/reference/api-app"
---

# API 參考 — 應用程式框架 {#api-reference-application-framework}

所有第 6 層型別與函式皆位於 `core.term.app`（實作於 `core.term.app.{app, command, subscription, prompt, accessibility}`）。

## 快速開始 {#quick-start}

使用 `none()`、`quit()`、`.and(...)`、`interval(...)` 與 `sub_batch(...)` 建立並組合具型別的 `Command<Msg>` 與 `Subscription<Msg>` 值：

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

## `Model` 協定 {#model-protocol}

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

遞送至執行期迴圈的內部訊息封套（使用者的 `Model` 實作僅會觀測到 `Self.Msg`）：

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

// 獨立函式建構子（由 core.term.app 重新匯出）
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// 組合子
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // 扇出（fan-out）；吸收 Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // 循序；扁平化 Sequence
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

// 由 `core.term.app` 重新匯出的獨立函式建構子：
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="core.term.app 中的訂閱建構子別名"}
`core.term.app.subscription` 定義了 `none`、`from_stream` 與 `batch`。傘狀模組 `core.term.app` 將其重新匯出為 **`sub_none`**、**`sub_from_stream`** 與 **`sub_batch`**，使其不會與 `core.term.app.command.{none, batch}` 發生名稱衝突。
:::

## 進入點 {#entry-points}

```verum
/// 同步進入點 — 執行協作式 `AppPlan` 輪詢迴圈
/// （`noop_context()`）並搭配同步 `EventStream` 輸入。
public fn run<M: Model>(model: M) -> IoResult<()>;

/// 非同步進入點 — 委派給相同同步輪詢迴圈的 `async fn` 包裝函式
/// （目前會阻塞呼叫端執行緒，不會讓渡控制權）。
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## 提示 {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

互動式提示會先從標準輸入讀取按鍵事件前繪製一個畫面，並在離開時恢復終端機狀態。設定、繪製、輸入與終端機恢復的失敗皆會透過 `IoResult` 傳播。

- `select` 與 `multi_select` 回傳零基底索引；空的選項清單會立即回傳 `Maybe.None` 或空清單而不會開啟終端機。按下 Escape 會以相同的空結果取消。
- 在 `confirm` 中，Enter、Escape、`n` 與 `N` 回應 `false`；`y` 與 `Y` 回應 `true`。
- `input` 與 `password` 使用字素邊界近似處理（將基底字元連同其組合標記一併移動與刪除，且在 `password` 中每個字素叢集顯示一個遮罩字形）。Enter 確認接受；Escape 回傳空文字。
- 由於 Escape、Alt 組合鍵與方向鍵序列共用 `0x1B` 前導位元組，提示讀取器在將單獨的 Escape 視為取消之前，會等待至多 30 ms 以接收後續位元組。

## 無障礙輔助（`core.term.app.accessibility`） {#accessibility-core-term-app-accessibility}

`core.term.app` 重新匯出了 `SemanticZone`、`Politeness` 與 `write_semantic_zone`。四個便利 `mark_*` 輔助函式則直接從 `core.term.app.accessibility` 掛載：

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

這些函式會輸出 OSC 133 序列，供 Shell 與終端機模擬器（iTerm2、WezTerm、Ghostty、Kitty）用於提示詞跳轉、命令輸出選取與螢幕閱讀器導覽。
