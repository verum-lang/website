---
sidebar_position: 1
title: "API 参考 — 组件"
description: "core.term.widget 中全部组件的完整签名参考。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/zh/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "19 个内置组件中有 18 个已在解释器下通过 core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}；widget/canvas 仍为 unverified，原生 AOT 对等性另行跟踪。"
---

# API 参考 — 组件 {#api-reference-widgets}

所有 19 个组件结构体及其状态类型均位于 `core.term.widget` 中，并同时从 `core.term.widget.*` 与根模块 `core.term.*` 重新导出。其中四个类型在重新导出时提供了更简短的别名，同时在其各自叶子子模块中保留完整名称：`TextSpan`（`Span`）、`TableRow`（`Row`）、`TermGauge`（`Gauge`）以及 `TermSplit`（`Split`）。下文引用的配套配置类型（`BorderChars`、`ScrollbarOrientation`、`CanvasMode`、`Marker`、`Shape`、`SparkDirection`、`BarSet`、`Pos`）由 `core.term.widget` 导出，而非 `core.term`。`core.term.app` 导出的是应用框架（`Model`、`Command`、`Subscription`、交互提示与无障碍支持），而非组件本身。本页为紧凑型 API 参考；如需循序渐进的讲解，请参阅[组件目录](../widgets/overview.md)。

## 快速开始 {#quick-start}

计算 `Block` 的内部矩形区域，并将带边框的 `Paragraph` 渲染到离屏 `Buffer` 中：

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Style};
mount core.term.widget.{Alignment, Block, Borders, Line, Paragraph, Widget};

fn main() {
    let block = Block.new()
        .title("Status")
        .title_alignment(Alignment.Center)
        .borders(Borders.ALL);
    let inner = block.inner(Rect.new(0, 0, 20, 5));
    assert_eq(inner.width(), 18);
    assert_eq(inner.height(), 3);
    let para = Paragraph.new()
        .text([Line.raw("Ready")])
        .block(block)
        .style(Style.new());
    let mut buf = Buffer.new(20, 5);
    para.render(Rect.new(0, 0, 20, 5), &mut buf);
    assert_eq(buf.width(), 20);
    print(f"term widgets ok: inner={inner.width()}x{inner.height()}");
}
```

## 协议 {#protocols}

```verum
public type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
};

public type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
};

public type Styled is protocol {
    fn style(self, style: Style) -> Self;
};
```

## `Block` {#block}

`Block` 实现了 `Widget` 与 `Styled` 协议。构建器方法按值消费 `self` 并返回 `Block`；`inner` 则借用 `&self`。

```verum
public type BorderType is
    | None
    | Plain
    | Rounded
    | Double
    | Thick
    | Custom { public chars: BorderChars };

public type Alignment is Left | Center | Right;
```

| 方法 | 作用 |
| --- | --- |
| `Block.new() -> Block` | 创建区块，默认配置为 `Borders.NONE`、`BorderType.Rounded`、`Alignment.Left` 和 `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | 设置顶部边框标题 |
| `.title_alignment(self, align: Alignment) -> Block` | 设置标题对齐方式（`Left`、`Center`、`Right`） |
| `.borders(self, borders: Borders) -> Block` | 选择显示的边框边（`NONE`、`TOP`、`RIGHT`、`BOTTOM`、`LEFT`、`ALL`，或通过 `.union(other)` 组合） |
| `.border_type(self, bt: BorderType) -> Block` | 选择边框线字形（`None`、`Plain`、`Rounded`、`Double`、`Thick` 或 `Custom`） |
| `.border_style(self, style: Style) -> Block` | 设置应用于边框字形与标题的样式 |
| `.style(self, style: Style) -> Block` | 设置背景与内容填充样式（`Styled`） |
| `.padding(self, padding: Margin) -> Block` | 使用 `Margin` 为内部内容设置内边距 |
| `.inner(&self, area: Rect) -> Rect` | 计算扣除边框和内边距后剩余的内部区域 |

## `Paragraph` {#paragraph}

`Paragraph` 实现了 `Widget` 与 `Styled` 协议。`TextSpan` 在 `core.term.widget` 和 `core.term` 中被重新导出为 `Span`。

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| 方法 | 作用 |
| --- | --- |
| `Paragraph.new() -> Paragraph` | 创建空段落（默认 `Wrap.NoWrap`、`Alignment.Left`、滚动偏移 `(0, 0)`） |
| `.text(self, text: List<Line>) -> Paragraph` | 设置要显示的文本行 |
| `.wrap(self, wrap: Wrap) -> Paragraph` | 选择换行模式（`NoWrap`、`WordWrap`、`CharWrap`） |
| `.alignment(self, alignment: Alignment) -> Paragraph` | 设置文本行的水平对齐方式 |
| `.block(self, block: Block) -> Paragraph` | 使用 `Block` 包裹段落 |
| `.style(self, style: Style) -> Paragraph` | 设置基础样式（`Styled`） |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | 设置 `(horizontal_offset, vertical_offset)` 滚动偏移（单位为单元格/行） |

可使用 `Line.from(spans)`、`Line.raw(text)` 或 `Line.styled(text, style)` 从带样式的文本片段构建一行，或通过 `first.then(second)` 连接两个 `TextSpan`。使用以下方法检视文本片段与文本行：

| 方法 | 返回结果 |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | 构造无样式文本片段 |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | 构造带样式文本片段 |
| `span.content(&self) -> &Text` | 指向片段 `Text` 内容的共享引用 |
| `span.style(&self) -> Style` | 片段 `Style` 的副本 |
| `span.width(&self) -> Int` | 以终端列数计的显示宽度 |
| `line.spans(&self) -> &[TextSpan]` | 按显示顺序排列的只读片段切片 |
| `line.width(&self) -> Int` | 所有片段的总显示宽度 |

## `SelectableList` {#selectablelist}

`SelectableList` 实现了 `Styled` 与 `StatefulWidget`（其中 `type State = ListState`）。`new` 与 `highlight_symbol` 均接收所有权值（`List<Line>` 与 `Text`）。

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| 方法 | 作用 |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | 从拥有所有权的 `Line` 列表项创建列表（默认高亮前缀为 `">> "`） |
| `.block(self, block: Block) -> SelectableList` | 使用 `Block` 包裹列表 |
| `.style(self, style: Style) -> SelectableList` | 设置基础样式（`Styled`） |
| `.highlight_style(self, style: Style) -> SelectableList` | 设置选中行的样式 |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | 设置绘制在选中行之前的前缀符号 |
| `ListState.new() -> ListState` | 创建未选中且偏移为 `0` 的状态 |
| `ListState.with_selected(idx: Int) -> ListState` | 创建初始选中第 `idx` 项的状态 |
| `state.next(&mut self, total: Int)` | 选中项向下移动一位，从 `total - 1` 回绕至 `0` |
| `state.previous(&mut self, total: Int)` | 选中项向上移动一位，从 `0` 回绕至 `total - 1` |
| `state.unselect(&mut self)` | 将 `selected` 清空为 `Maybe.None` |

## `Table` {#table}

列宽作为构造函数参数传入——不存在 `.widths(...)` 构建器方法。`TableRow` 在 `core.term.widget` 和 `core.term` 中被重新导出为 `Row`；`TableRow.new` 接收单元格的 `Text` 值，而 `TableCell` 用于表示单独设置样式的单元格。`Table` 实现了 `StatefulWidget`（其中 `type State = TableState`）。

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| 方法 | 作用 |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | 使用行列表与列宽约束创建表格 |
| `.header(self, row: TableRow) -> Table` | 设置可选的表头行 |
| `.footer(self, row: TableRow) -> Table` | 设置可选的表尾行 |
| `.block(self, block: Block) -> Table` | 使用 `Block` 包裹表格 |
| `.style(self, style: Style) -> Table` | 设置表格基础样式 |
| `.highlight_style(self, style: Style) -> Table` | 设置应用于选中行的样式 |
| `.highlight_symbol(self, sym: Text) -> Table` | 设置选中行的前缀符号 |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | 控制高亮前缀列的预留策略 |
| `.column_spacing(self, spacing: Int) -> Table` | 设置列间距（默认 `1`） |
| `TableRow.new(cells: List<Text>) -> TableRow` | 从文本字符串列表构造无样式行 |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | 构造统一样式的行 |
| `row.height(self, h: Int) -> TableRow` | 设置行高（以行数计，默认 `1`） |
| `row.style(self, s: Style) -> TableRow` | 设置行样式 |
| `row.bottom_margin(self, m: Int) -> TableRow` | 设置行下方的留白间距（默认 `0`） |
| `TableCell.raw(text: Text) -> TableCell` | 创建纯文本单元格 |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | 创建带样式的单元格 |
| `TableCell.from_line(line: Line) -> TableCell` | 从已有 `Line` 创建单元格 |
| `TableState.new() -> TableState` | 创建未选中的表格状态 |
| `TableState.with_selected(idx: Int) -> TableState` | 创建初始选中第 `idx` 行的表格状态 |
| `state.select(&mut self, index: Maybe<Int>)` | 设置或清除选中行 |
| `state.next(&mut self, total: Int)` | 向下移动选中行，最大钳制在 `total - 1` |
| `state.previous(&mut self)` | 向上移动选中行，最小钳制在 `0` |
| `state.first(&mut self)` | 跳转至第 `0` 行 |
| `state.last(&mut self, total: Int)` | 跳转至第 `(total - 1).max(0)` 行 |

## `TextInput` {#textinput}

`TextInput` 实现了 `Styled` 与 `StatefulWidget`（其中 `type State = TextInputState`）。`TextInputState.new()` 和 `TextInputState.with_value(value)` 均为关联构造函数。

| 方法 | 作用 |
| --- | --- |
| `TextInput.new() -> TextInput` | 创建单行文本输入框 |
| `.block(self, block: Block) -> TextInput` | 使用 `Block` 包裹输入框 |
| `.style(self, style: Style) -> TextInput` | 设置基础样式（`Styled`） |
| `.placeholder(self, text: Text) -> TextInput` | 设置内容为空时显示的占位文本 |
| `.placeholder_style(self, style: Style) -> TextInput` | 设置占位文本样式 |
| `.cursor_style(self, style: Style) -> TextInput` | 设置光标单元格样式 |
| `.selection_style(self, style: Style) -> TextInput` | 设置选区高亮样式 |
| `.mask(self, ch: Char) -> TextInput` | 使用 `ch` 遮罩每个字素簇（例如密码输入） |
| `TextInputState.new() -> TextInputState` | 创建空编辑状态（默认撤销历史上限为 `64`） |
| `TextInputState.with_value(value: Text) -> TextInputState` | 创建以 `value` 初始化的状态，光标位于末尾 |
| `state.history_cap(self, cap: Int) -> TextInputState` | 设置保留的最大撤销快照数（钳制为 `>= 1`） |
| `state.has_selection(&self) -> Bool` | 当选区锚点与光标位置不同时返回 `true` |
| `state.selection_range(&self) -> (Int, Int)` | 返回有序的 `(start, end)` 字节偏移范围 |
| `state.selected_text(&self) -> Text` | 返回选中的子串（无选区时为空串） |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | 全选文本，或将选区折叠到光标位置 |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | 在编辑历史中回退（撤销）或前进（重做） |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | 在光标处插入字符或文本（会替换当前活动选区） |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | 删除光标前或光标后的一个字素簇（或删除当前选区） |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | 删除光标前或光标后的一个词 |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | 剪切从光标到行尾或行首的内容 |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | 删除当前选区或清空整个缓冲区 |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | 移动光标；当 `extend_selection` 为 `true` 时扩展选区 |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | 组件级剪贴板辅助方法 |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | 分发标准 Emacs/readline 键位绑定；若已处理则返回 `true` |

默认键位绑定（通过 `handle_key` 处理）：

| 按键 | 操作 |
|---|---|
| Ctrl+A / Home | 移动至行首 |
| Ctrl+E / End | 移动至行尾 |
| Ctrl+B / ← | 向左移动一个字素簇 |
| Ctrl+F / → | 向右移动一个字素簇 |
| Alt+B / Ctrl+← | 向左移动一个词 |
| Alt+F / Ctrl+→ | 向右移动一个词 |
| Ctrl+K | 剪切至行尾 |
| Ctrl+U | 剪切至行首 |
| Ctrl+W / Ctrl+Backspace | 向后删除一个词 |
| Alt+D / Ctrl+Delete | 向前删除一个词 |
| Ctrl+H / Backspace | 向后删除 |
| Ctrl+D / Delete | 向前删除 |
| Ctrl+Z | 撤销 |
| Ctrl+Y | 重做 |
| Shift+方向键 | 扩展选区 |

## `TextArea` {#textarea}

`TextArea` 实现了 `Styled` 与 `StatefulWidget`（其中 `type State = TextAreaState`）。`TextAreaState.new()` 和 `TextAreaState.from_text(text)` 均为关联构造函数。

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// 方法：Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| 方法 | 作用 |
| --- | --- |
| `TextArea.new() -> TextArea` | 创建多行文本编辑器（默认 `WrapMode.NoWrap`、`tab_width: 4`） |
| `.block(self, b: Block) -> TextArea` | 使用 `Block` 包裹编辑器 |
| `.style(self, st: Style) -> TextArea` | 设置基础样式（`Styled`） |
| `.cursor_style(self, s: Style) -> TextArea` | 设置光标单元格样式 |
| `.selection_style(self, s: Style) -> TextArea` | 设置选区高亮样式 |
| `.line_numbers(self, on: Bool) -> TextArea` | 切换行号边栏显示 |
| `.line_number_style(self, s: Style) -> TextArea` | 设置行号边栏样式 |
| `.wrap(self, w: WrapMode) -> TextArea` | 设置显示换行模式 |
| `.tab_width(self, n: Int) -> TextArea` | 设置每个制表符渲染的空格数（钳制为 `>= 1`） |
| `TextAreaState.new() -> TextAreaState` | 创建空单行状态 |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | 按 `'\n'` 拆分 `text` 并将光标置于末尾 |
| `state.to_text(&self) -> Text` | 使用 `"\n"` 拼接所有行 |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | 查询是否存在选区及有序的 `(start, end)` 位置 |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | 全选整个文档或折叠选区 |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | 撤销或重做编辑历史（上限 `64` 份快照） |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | 在光标处插入文本或拆分新行 |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | 删除字素簇、合并相邻行或移除选区 |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | 移动光标并按需扩展选区 |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | 支持单行与多行的剪贴板辅助方法 |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | 处理导航、编辑、Enter、Tab、Ctrl+A/E/Z/Y 以及 Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` 实现了 `Styled` 与 `StatefulWidget`（其中 `type State = DropdownState`）。`DropdownState.new()` 和 `DropdownState.with_selected(idx)` 均为关联构造函数。

| 方法 | 作用 |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | 使用选项列表与标签格式化函数创建下拉选择组件 |
| `.placeholder(self, t: Text) -> Dropdown<T>` | 设置未选中任何项时显示的占位文本（默认 `"(select)"`） |
| `.closed_block(self, b: Block) -> Dropdown<T>` | 设置收起状态头部周围的可选 `Block` |
| `.open_block(self, b: Block) -> Dropdown<T>` | 设置展开状态弹出列表周围的 `Block` |
| `.style(self, st: Style) -> Dropdown<T>` | 设置基础样式（`Styled`） |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | 设置弹出列表中高亮项的样式 |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | 设置展开/收起箭头指示符的样式 |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | 设置占位文本样式 |
| `.search_style(self, s: Style) -> Dropdown<T>` | 设置增量搜索提示栏的样式 |
| `.max_visible(self, n: Int) -> Dropdown<T>` | 设置弹出列表中可见的最大行数（默认 `8`，钳制为 `>= 1`） |
| `.searchable(self, on: Bool) -> Dropdown<T>` | 开关不区分大小写的子串过滤功能 |
| `DropdownState.new() -> DropdownState` | 创建收起且未选中的下拉状态 |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | 创建收起且预选第 `idx` 项的下拉状态 |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | 切换、关闭或展开弹出列表（关闭时会清空搜索文本） |
| `state.selected_index(&self) -> Maybe<Int>` | 返回选中项在 `items` 中的索引 |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | 处理 Enter/Space/Escape/方向键/PageUp/PageDown/Home/End 以及搜索输入 |

## `TermSplit` {#termsplit}

`TermSplit` 在 `core.term.widget` 和 `core.term` 中被重新导出为 `Split`。它并不直接实现 `Widget`，而是通过 `layout` 计算各窗格的矩形区域，并通过 `render_divider` 绘制分隔条。窗格尺寸配置保存在 `SplitState` 中（`SplitState.ratio` 或 `SplitState.fixed`）。

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| 方法 | 作用 |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | 由垂直分隔条切分的左右窗格（默认 `min_first: 3`、`min_second: 3`） |
| `TermSplit.vertical() -> TermSplit` | 由水平分隔条切分的上下窗格 |
| `.divider_style(self, s: Style) -> TermSplit` | 设置空闲状态下分隔条的样式 |
| `.dragging_style(self, s: Style) -> TermSplit` | 设置拖拽状态下分隔条的样式 |
| `.show_divider(self, on: Bool) -> TermSplit` | 显示或隐藏分隔条 |
| `.divider_width(self, w: Int) -> TermSplit` | 设置分隔条宽度（以单元格计，默认 `1`，钳制为 `>= 0`） |
| `.min_first(self, n: Int) -> TermSplit` | 设置第一个窗格的最小尺寸 |
| `.min_second(self, n: Int) -> TermSplit` | 设置第二个窗格的最小尺寸 |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | 计算 `(first_pane, divider, second_pane)` 三个矩形区域 |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | 将分隔条绘制到分隔条矩形区域中 |
| `SplitState.ratio(r: Float) -> SplitState` | 以比例初始化第一个窗格的尺寸（钳制到 `[0.0, 1.0]`） |
| `SplitState.fixed(n: Int) -> SplitState` | 以固定单元格数初始化第一个窗格的尺寸（`>= 0`） |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | 在边界约束内按 `delta` 单元格调整分隔条位置 |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | 切换尺寸模式与对应数值 |
| `state.focus_next(&mut self)` | 在 `0` 与 `1` 之间切换 `focused_pane` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | 处理沿分割轴方向的 `Ctrl+方向键` 尺寸调整 |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | 跟踪鼠标左键在分隔条上的拖拽操作 |

## 其他组件 {#other-widgets}

其余组件均在[组件目录](../widgets/overview.md)中附有示例说明。每个组件都实现了 `Widget` 或 `StatefulWidget`，其构造函数与主要配置方法如下：

| 组件 | 协议 | 构造函数与说明 |
| --- | --- | --- |
| `TermGauge`（重新导出为 `Gauge`） | `Widget` | `TermGauge.new()` — 可链式调用 `.ratio(Float)` 或 `.percent(Int)`、`.label(TextSpan)` / `.label_text(Text)`、`.block(Block)`、`.gauge_style(Style)`、`.style(Style)`、`.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` 或 `Tabs.from_lines(titles: List<Line>)` — 可链式调用 `.select(Int)`、`.block(Block)`、`.divider(Text)`、`.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget`（`ScrollbarState`） | `Scrollbar.vertical()` 或 `Scrollbar.horizontal()`（无 `Scrollbar.new`）；`ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`、`Styled` | `Canvas.new()` — 可链式调用 `.mode(CanvasMode)`（`render` 使用的分派模式）、`.x_bounds(min: Float, max: Float)`、`.y_bounds(min: Float, max: Float)`、`.paint(shape: Heap<dyn Shape>)`（注：`.marker(Marker)` 会被存储，但目前会被 `render` 忽略） |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` 或 `Sparkline.empty()` — 可链式调用 `.data(List<Float>)`、`.max(Float)`、`.direction(SparkDirection)`、`.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` 或 `BarChart.empty()` — `Bar.new(value: Float)`、`BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget`（`TreeState`）、`Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` 或 `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget`（`MenuState`）、`Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` 或 `MenuItem.separator()` |
| `Dialog` | `StatefulWidget`（`DialogState`） | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` 或 `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget`（`SpinnerState`） | `Spinner.new(frames: SpinnerFrames)` 或快捷构造 `Spinner.dots()`、`.line()`、`.moon()`、`.earth()`、`.arrows()`、`.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`、`.warning(msg: Text)`、`.error(msg: Text)`、`.success(msg: Text)`（无 `Notification.new`） |
