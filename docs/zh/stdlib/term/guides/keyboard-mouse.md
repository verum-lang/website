---
sidebar_position: 4
title: "键盘与鼠标"
description: "在各个层级处理输入——从 KeyCode 模式匹配到 SGR 鼠标事件。"
locale: "zh"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "fa3cbab54158e0cb"
slug: "/zh/docs/stdlib/term/guides/keyboard-mouse"
status: partial
status_detail: "core.term.event 键盘与 SGR 鼠标处理指南；core-tests/term/event/{keys, types} 已在解释器下通过（partial），而实时 TTY 输入解析与原生 AOT 对等性需要单独验证。"
---

# 键盘与鼠标 {#keyboard-mouse}

## 快速开始 {#quick-start}

构建 `KeyEvent` 与 `ResizeEvent` 值，并检查修饰键、键名及事件种类辅助方法：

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

## 键盘事件 {#key-events}

键盘输入以 `Event.Key(ke)` 的形式到达。通过 `ke.code()` 读取键码，并通过 `ke.modifiers()` 检测修饰键标志。ANSI `InputParser` 会为其识别的按键序列发出 `KeyEventKind.Press`。

### 模式匹配 {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // 变体名为 `Fn`，而非 `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### 常见模式 {#common-patterns}

* **类 Vim 导航**——在同一个匹配分支中写入 `KeyCode.Char('j') | KeyCode.Down`。
* **全局热键**——在 `handle_event` 中先于按模式分发进行拦截：
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **模式切换**——在模型中保存一个 `Mode` 字段，并首先对其做匹配。

## 鼠标事件 {#mouse-events}

在 SGR 模式下，鼠标报告以 `Event.Mouse(me)` 的形式到达。解析器会将终端从 1 开始的行列坐标转换为从 0 开始的位置。使用 `me.kind()` 来区分按键动作、移动和滚轮输入。Shift、Alt 与 Ctrl 修饰键仍可通过 `me.modifiers()` 获取。

`MouseEventKind` 的变体如下：

* `Down(button)` / `Up(button)` / `Drag(button)`，其中 `button: Left | Right | Middle`
* `Moved`——未按下任何按键时的指针移动
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### 命中测试 {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // 在小部件区域内点击
}
```

### 拖拽处理 {#drag-handling}

在状态中维护一个 `dragging: Bool` 标志，并在其为真时处理 `Drag(button)`。`SplitState.handle_mouse` 演示了这一模式。

## 粘贴事件 {#paste-events}

`RawTerminal.set_bracketed_paste(true)` 可切换 Mode 2004（`?2004h` / `?2004l`），但 `Terminal.enter()` 不会自动启用 Mode 2004，且 `InputParser` 目前仅在解码 OSC 52 剪贴板响应时发出 `Event.Paste(Text)`，而不会为 CSI `200~` / `201~` 括号粘贴序列发出该事件。

## 焦点事件 {#focus-events}

在支持 mode 1004 的终端上会触发 `Event.FocusGained` / `Event.FocusLost`。典型用途包括：

* 窗口切到后台时暂停动画 / 定时器
* 为 shell 提示符写入“正在编辑”标记
* 刷新在失焦期间可能已发生变化的数据

## 默认分发器 {#default-dispatchers}

交互式小部件的状态类型会暴露返回 `Bool` 的按键处理辅助方法：

| 状态类型 | 方法与按键绑定 |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs 风格（参见[参考文档](../reference/api-widgets.md#textinput)） |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — 轻量 Emacs 风格 + Enter 插入换行符 |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace 用于搜索 |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — Ctrl+方向键调整大小 |

你的 `handle_event` 应遵循以下顺序：

1. 首先分发全局热键。
2. 路由到当前聚焦小部件的 `handle_key`。
3. 回退到应用级操作。

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // 全局
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // 按当前聚焦小部件分发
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

随后在 `update` 中处理：

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
