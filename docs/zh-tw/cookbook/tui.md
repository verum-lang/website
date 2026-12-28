---
title: 使用 Elm 迴圈建立簡易 TUI
description: "Model / update / view — 使用 core.term 打造互動式計數器。"
locale: "zh-tw"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/zh-tw/docs/cookbook/tui"
---

# 極簡 TUI {#a-minimal-tui}

Verum 的 `core.term` 模組遵循 Elm 架構：由 **Model** 保存狀態，**`update(&mut self, msg)`** 更新狀態並回傳 `Command`，而 **`view(&self, frame)`** 則將模型算繪至 `Frame`。

### 完整程式 {#the-whole-program}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is
    | Increment
    | Decrement
    | Reset
    | Quit;

implement Counter {
    fn new() -> Counter { Counter { count: 0 } }
}

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Reset     => { self.count = 0;  none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        let block = Block.new()
            .title(" counter ")
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded)
            .border_style(Style.new().fg(Color.Cyan));

        let body = Paragraph.new()
            .block(block)
            .text([Line.raw(f"Count: {self.count}")])
            .alignment(Alignment.Center)
            .style(Style.new().fg(color).bold());

        f.render_widget(&body, area);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up        => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down      => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape    => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter.new())
}
```

執行：

```bash
$ verum run --release
```

你會看到：

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

按 **Up** / **Down**（或 `+` / `-`）可更改計數，按 **R** 重設，按 **Q** / **Esc**（或 **Ctrl+C**）離開。若從 `async` 進入點驅動 TUI，請使用 `run_async(model).await`。

### 三個核心部分 {#the-three-pieces}

**1. Model + `Msg`**。`Counter` 記錄與 `Msg` 和型別列舉了每一個狀態轉移。`Model` 宣告了 `type Msg;`。

**2. `update`**。狀態轉移：修改 `self` 並回傳描述任何副作用的 `Command<Msg>`。`none()` 會回傳 `Command.Noop`；`quit()` 則會回傳 `Command.Quit` 以乾淨退出。

**3. `view`**。純算繪函式：狀態 → 繪製出的 `Frame`。無狀態元件透過 `f.render_widget(&widget, area)` 進行算繪，而區域則以 `core.term.layout` 進行分割。

終端機輸入（鍵盤、滑鼠、視窗調整大小、貼上、焦點）會透過 `handle_event(&self, event: Event) -> Maybe<Self.Msg>` 送達。基於時間與串流的來源則使用 `subscriptions(&self) -> Subscription<Self.Msg>`，搭配 `core.term.app.subscription.{interval, every, once, from_stream, batch}`（在 `core.term.app` 中重新匯出為 `interval`、`every`、`once`、`sub_from_stream` 與 `sub_batch`）。

### 元件分層配置 {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // 標頭
            LayoutConstraint.Fill(1),       // 主體
            LayoutConstraint.Length(1),     // 狀態列
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### 可捲動清單 {#scrollable-list}

`SelectableList` 實作了 `StatefulWidget`（`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`），並接收一個擁有所有權的 `List<Line>`。由於 `Frame` 的內部緩衝區為私有，請將有狀態元件包裝進實作 `Widget` 的配接器中，使其 `render` 接收 `buf: &mut Buffer`，然後再呼叫 `f.render_widget(&adapter, area)`：

```verum
mount core.term.*;
mount core.term.app.none;
mount core.term.widget.protocol.{StatefulWidget, Widget};

type ListView is { items: List<Text>, selected: Int };

implement Widget for ListView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut lines: List<Line> = List.new();
        for item in &self.items {
            lines.push(Line.raw(item.clone()));
        }
        let mut state = ListState.with_selected(self.selected);
        SelectableList.new(lines)
            .block(Block.new().title("Files").borders(Borders.ALL))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(">> ")
            .render(area, buf, &mut state);
    }
}
```

在你的模型中追蹤選取索引（或在直接算繪至 `Buffer` 時驅動 `ListState.previous(total)` / `ListState.next(total)`），並在 `Model.view` 內將配接器傳遞給 `f.render_widget(&list_view, f.size())`。

### 非同步命令 {#async-commands}

在 `update` 中回傳 `Command.Async`（搭配實作 `AppFuture<Msg>` 的型別，由執行期迴圈透過 `poll_msg` 協作輪詢），或使用 `Command.Perform(fn)` 執行同步 thunk，以觸發延後工作：

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.read_to_string;
mount core.term.app.{AppFuture, Command};

type ReadFileJob is { path: Text };

implement AppFuture<Msg> for ReadFileJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let msg = match read_to_string(&self.path) {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(f"{e}"),
        };
        Poll.Ready(msg)
    }
}

fn load_file(path: Text) -> Command<Msg> {
    Command.Async(Heap.new(ReadFileJob { path: path }) as Heap<dyn AppFuture<Msg>>)
}
```

當 `poll_msg` 解析為 `Poll.Ready(msg)` 時，執行期會將 `msg` 路由回 `Model.update`。

### 文字輸入 {#text-input}

`TextInputState` 透過 `handle_key(ke: KeyEvent) -> Bool`，加上 `select_all()`、`copy()` 與 `clear()`，提供 Emacs 風格的單行編輯功能。從 `handle_event` 轉發按鍵事件：

```verum
type AppState is { input: TextInputState };

fn handle_event(&self, event: Event) -> Maybe<Msg> {
    match event {
        Event.Key(ke) => Maybe.Some(Msg.InputKey(ke)),
        _ => Maybe.None,
    }
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputKey(ke) => {
            if ke.is_enter() {
                self.input.select_all();
                let submitted = self.input.copy();
                self.input.clear();
                let _ = submitted;
            } else {
                let _ = self.input.handle_key(ke);
            }
            none()
        }
        _ => none(),
    }
}
```

與 `SelectableList` 相同，`TextInput` 實作了 `StatefulWidget`，並透過 `TextInput.new().placeholder("type a name").render(area, buf, &mut state)` 算繪至 `&mut Buffer`。

### 色彩主題 {#colour-themes}

`Theme` 提供 `Theme.dark()`、`Theme.light()` 與 `Theme.auto_detect(bg_color: Maybe<Rgb>)`。透過 `theme.role(&name)` 依角色名稱查詢語意樣式（`surface`、`surface_dim`、`on_surface`、`primary`、`on_primary`、`secondary`、`on_secondary`、`error`、`warning`、`success`、`info`、`border`、`border_focused`、`divider`、`text`、`text_dim`、`text_muted`、`text_highlight`、`selection`、`cursor`；未知名稱會產生 `Style.new()`）。

```verum
let theme = Theme.dark();          // 或 Theme.light()
// 或跟隨透過 OSC 11 回報的終端機背景色彩
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// 透過修補或覆寫角色的 Style 來客製化個別元件
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

`Theme` 的角色欄位對 `core.term.style.theme` 為私有；請從 `theme.role(&name)` 出發，利用 `Style` 建構器與 `.patch(...)` 衍生並客製化各元件樣式。

### 延伸閱讀 {#see-also}

- **[term](/zh-tw/docs/stdlib/term)** — 包含每一個元件的 7 層式 TUI 框架。
- **[語言 → 非同步與並行](/zh-tw/docs/language/async-concurrency)** — `Command.Async` 與 `Subscription` 所建基的 future、串流與協作式排程。
