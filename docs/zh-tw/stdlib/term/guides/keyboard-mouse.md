---
sidebar_position: 4
title: 鍵盤與滑鼠
description: 處理各層級的輸入——從 KeyCode 模式比對到 SGR 滑鼠事件。
locale: "zh-tw"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "0a00be3cff252a5b"
slug: "/zh-tw/docs/stdlib/term/guides/keyboard-mouse"
status: unverified
status_detail: "core.term.event 鍵盤與 SGR 滑鼠事件處理指南；core-tests/term/event/{keys, types} 於 INVENTORY.md 中仍未驗證。"
---

# 鍵盤與滑鼠 {#keyboard-mouse}

## 快速開始 {#quick-start}

建立 `KeyEvent` 與 `ResizeEvent` 值，並檢查修飾鍵、按鍵名稱與事件類型輔助方法：

```verum
mount core.term.event.keys.{KeyCode, Modifiers};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let quit_key = KeyEvent.with_mods(KeyCode.Char('q'), Modifiers.CTRL);
    let enter_key = KeyEvent.press(KeyCode.Enter);
    let ev = Event.Key(enter_key);
    let resize = ResizeEvent.new(120, 40);
    assert(ev.is_key());
    assert(enter_key.is_enter());
    assert_eq(resize.columns(), 120);
    assert_eq(KeyCode.Enter.name(), "Enter");
    let _q = quit_key;
    print(f"term keys ok: {resize.columns()}x{resize.rows()}");
}
```

## 按鍵事件 {#key-events}

鍵盤輸入會以 `Event.Key(ke)` 的形式送達。可使用 `ke.code()` 讀取按鍵代碼，並使用 `ke.modifiers()` 測試其修飾鍵旗標。ANSI `InputParser` 會為其辨識的按鍵序列發出 `KeyEventKind.Press`。

### 模式比對 {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // 變體名稱是 `Fn`，而非 `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### 常見模式 {#common-patterns}

* **類 Vim 導覽** — 在同一個分支中比對 `KeyCode.Char('j') | KeyCode.Down`。
* **全域快捷鍵** — 在 `handle_event` 依模式分派前先進行攔截：
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **模式切換** — 在模型中儲存 `Mode` 並優先對其進行模式比對。

## 滑鼠事件 {#mouse-events}

在 SGR 模式下，滑鼠回報會以 `Event.Mouse(me)` 送達。剖析器會將終端機從 1 開始的欄與列座標轉換為從 0 開始的位置。使用 `me.kind()` 來區分按鍵動作、移動與滾輪輸入。Shift、Alt 與 Ctrl 仍可透過 `me.modifiers()` 取得。

`MouseEventKind` 的變體：

* `Down(button)` / `Up(button)` / `Drag(button)`，其中 `button: Left | Right | Middle`
* `Moved` — 指標在終端機上方移動且未按下按鍵
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### 點擊測試 {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // 點擊落在小工具內部
}
```

### 拖曳處理 {#drag-handling}

在狀態中維護一個 `dragging: Bool` 旗標，並在其設為 `true` 時處理 `Drag(button)`。`Split` 小工具的 `handle_mouse` 即示範了此模式。

## 貼上事件 {#paste-events}

若已啟用括號貼上模式（bracketed paste，應用程式框架的預設值），整份貼上的負載會作為單一的 `Event.Paste(Text)` 送達——絕不會與按鍵輸入交錯。這對於密碼提示以及任何可能遭到貼上欺騙攻擊的輸入而言相當重要。

## 焦點事件 {#focus-events}

在支援模式 1004 的終端機上會收到 `Event.FocusGained` / `Event.FocusLost`。適用於：

* 當視窗位於背景時暫停動畫或計時器
* 為殼層提示字元寫入「目前正在編輯」標記
* 重新整理在失去焦點期間可能已變更的資料

## 預設分派器 {#default-dispatchers}

內建按鍵處理的小工具會公開回傳 `Bool` 的 `handle_key(ke)`：

| 小工具 | 快捷鍵綁定 |
|---|---|
| `TextInput` | Emacs 風格（參閱[參考文件](../reference/api-widgets.md#textinput)） |
| `TextArea` | 精簡 Emacs 風格 + Enter 插入換行 |
| `Dropdown` | Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace 用於搜尋 |
| 透過 `SplitState.handle_resize_key` 操作 `Split` | Ctrl+方向鍵調整大小 |

您的 `handle_event` 應遵循以下順序：

1. 優先分派全域快捷鍵。
2. 導向至目前聚焦小工具的 `handle_key`。
3. 後備處理應用程式層級的動作。

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // 全域
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // 依聚焦的小工具處理
    match self.focus {
        FocusSearch => Some(Msg.SearchKey(ke)),
        FocusList   => match ke.code() {
            KeyCode.Up   => Some(Msg.ListUp),
            KeyCode.Down => Some(Msg.ListDown),
            _ => None,
        },
    }
}
```

接著在 `update` 中：

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
