---
sidebar_position: 4
title: "键盘与鼠标"
description: "在各个层级处理输入——从 KeyCode 模式匹配到 SGR 鼠标事件。"
locale: "zh"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "0a00be3cff252a5b"
slug: "/zh/docs/stdlib/term/guides/keyboard-mouse"
status: unverified
status_detail: "core.term.event 键盘与 SGR 鼠标处理指南；core-tests/term/event/{keys, types} 在 INVENTORY.md 中仍处于未验证状态。"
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

在状态中维护一个 `dragging: Bool` 标志，并在其为真时处理 `Drag(button)`。`Split` 小部件的 `handle_mouse` 演示了这一模式。

## 粘贴事件 {#paste-events}

如果启用了括号粘贴模式（应用框架默认开启），整段粘贴文本会作为单条 `Event.Paste(Text)` 到达——绝不会与普通按键交错混杂。这对于密码输入框以及任何可能因粘贴伪造而受攻击的输入场景至关重要。

## 焦点事件 {#focus-events}

在支持 mode 1004 的终端上会触发 `Event.FocusGained` / `Event.FocusLost`。典型用途包括：

* 窗口切到后台时暂停动画 / 定时器
* 为 shell 提示符写入“正在编辑”标记
* 刷新在失焦期间可能已发生变化的数据

## 默认分发器 {#default-dispatchers}

内置按键处理能力的小部件会暴露返回 `Bool` 的 `handle_key(ke)` 方法：

| 小部件 | 按键绑定 |
|---|---|
| `TextInput` | Emacs 风格（参见[参考文档](../reference/api-widgets.md#textinput)） |
| `TextArea` | 轻量 Emacs 风格 + Enter 插入换行符 |
| `Dropdown` | Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace 用于搜索 |
| `Split`（通过 `SplitState.handle_resize_key`） | Ctrl+方向键调整大小 |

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
