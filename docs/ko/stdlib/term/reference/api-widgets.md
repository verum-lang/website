---
sidebar_position: 1
title: "API 레퍼런스 — 위젯"
description: "core.term.widget에 포함된 모든 위젯의 전체 시그니처 레퍼런스입니다."
locale: "ko"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/ko/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "19개 내장 위젯 중 18개가 core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}에서 인터프리터 테스트를 통과합니다. widget/canvas는 여전히 unverified 상태이며, 네이티브 AOT 동등성은 별도로 추적됩니다."
---

# API 레퍼런스 — 위젯 {#api-reference-widgets}

19개의 모든 위젯 구조체와 그 상태 타입은 `core.term.widget`에 정의되어 있으며,
`core.term.widget.*`와 루트 모듈 `core.term.*` 모두에서 다시 내보내집니다(re-export).
이 재내보내기에서는 네 개의 타입이 더 짧은 별칭을 사용하지만, 각 말단 하위
모듈에서는 전체 이름을 그대로 유지합니다: `TextSpan` (`Span`),
`TableRow` (`Row`), `TermGauge` (`Gauge`), `TermSplit` (`Split`).
아래에서 참조하는 보조 구성 타입들(`BorderChars`,
`ScrollbarOrientation`, `CanvasMode`, `Marker`, `Shape`, `SparkDirection`,
`BarSet`, `Pos`)은 `core.term`이 아니라 `core.term.widget`에서 내보냅니다.
`core.term.app`은 위젯이 아니라 애플리케이션 프레임워크
(`Model`, `Command`, `Subscription`, 프롬프트, 접근성)를 내보냅니다. 이 문서는
고밀도 레퍼런스이며, 단계별 안내 설명은
[위젯 카탈로그](../widgets/overview.md)를 참고하십시오.

## 빠른 시작 {#quick-start}

`Block`의 내부 사각형을 계산하고 프레임이 있는 `Paragraph`를 오프스크린 `Buffer`에 렌더링합니다:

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

## 프로토콜 {#protocols}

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

`Block`은 `Widget`과 `Styled` 프로토콜을 구현합니다. 빌더 메서드는 `self`를
값으로 소비하여 `Block`을 반환하며, `inner`는 `&self`를 빌려 사용합니다.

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

| 메서드 | 동작 |
| --- | --- |
| `Block.new() -> Block` | `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left`, `Margin.ZERO` 설정으로 블록을 생성합니다. |
| `.title(self, title: Text) -> Block` | 상단 테두리 제목을 설정합니다. |
| `.title_alignment(self, align: Alignment) -> Block` | 제목 정렬을 설정합니다 (`Left`, `Center`, `Right`). |
| `.borders(self, borders: Borders) -> Block` | 테두리를 그릴 변을 선택합니다 (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL` 또는 `.union(other)`). |
| `.border_type(self, bt: BorderType) -> Block` | 테두리 선 글리프를 선택합니다 (`None`, `Plain`, `Rounded`, `Double`, `Thick` 또는 `Custom`). |
| `.border_style(self, style: Style) -> Block` | 테두리 글리프와 제목에 적용할 스타일을 설정합니다. |
| `.style(self, style: Style) -> Block` | 배경 및 콘텐츠 채우기 스타일을 설정합니다 (`Styled`). |
| `.padding(self, padding: Margin) -> Block` | 내부 콘텐츠에 `Margin`만큼 안쪽 여백을 적용합니다. |
| `.inner(&self, area: Rect) -> Rect` | 테두리와 패딩을 제외한 나머지 내부 영역을 계산합니다. |

## `Paragraph` {#paragraph}

`Paragraph`는 `Widget`과 `Styled` 프로토콜을 구현합니다. `TextSpan`은
`core.term.widget`과 `core.term`에서 `Span`으로 재내보내집니다.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| 메서드 | 동작 |
| --- | --- |
| `Paragraph.new() -> Paragraph` | 빈 문단을 생성합니다 (`Wrap.NoWrap`, `Alignment.Left`, 스크롤 `(0, 0)`). |
| `.text(self, text: List<Line>) -> Paragraph` | 표시할 줄 목록을 설정합니다. |
| `.wrap(self, wrap: Wrap) -> Paragraph` | 줄바꿈 모드를 선택합니다 (`NoWrap`, `WordWrap`, `CharWrap`). |
| `.alignment(self, alignment: Alignment) -> Paragraph` | 가로 줄 정렬을 설정합니다. |
| `.block(self, block: Block) -> Paragraph` | 문단을 `Block`으로 감쌉니다. |
| `.style(self, style: Style) -> Paragraph` | 기본 스타일을 설정합니다 (`Styled`). |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | 셀/줄 단위의 `(horizontal_offset, vertical_offset)`을 설정합니다. |

`Line.from(spans)`, `Line.raw(text)`, `Line.styled(text, style)`로 스타일이 적용된
구간들로부터 한 줄을 구성하거나, `first.then(second)`로 두 `TextSpan` 값을 연결할 수
있습니다. 스팬과 줄을 조회하려면 다음 메서드를 사용하십시오:

| 메서드 | 결과 |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | 스타일이 없는 텍스트 구간을 생성합니다. |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | 스타일이 적용된 텍스트 구간을 생성합니다. |
| `span.content(&self) -> &Text` | 해당 구간의 `Text`에 대한 공유 참조를 반환합니다. |
| `span.style(&self) -> Style` | 해당 구간의 `Style` 복사본을 반환합니다. |
| `span.width(&self) -> Int` | 터미널 열 기준 표시 너비를 반환합니다. |
| `line.spans(&self) -> &[TextSpan]` | 표시 순서대로 정렬된 구간의 읽기 전용 슬라이스를 반환합니다. |
| `line.width(&self) -> Int` | 모든 구간에 걸친 전체 표시 너비를 반환합니다. |

## `SelectableList` {#selectablelist}

`SelectableList`는 `Styled`와 `type State = ListState`를 가지는
`StatefulWidget`을 구현합니다. `new`와 `highlight_symbol` 모두 소유된 값
(`List<Line>`과 `Text`)을 받습니다.

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| 메서드 | 동작 |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | 소유된 `Line` 항목으로 목록을 생성합니다 (기본 기호 `">> "`). |
| `.block(self, block: Block) -> SelectableList` | 목록을 `Block`으로 감쌉니다. |
| `.style(self, style: Style) -> SelectableList` | 기본 스타일을 설정합니다 (`Styled`). |
| `.highlight_style(self, style: Style) -> SelectableList` | 선택된 행에 적용할 스타일을 설정합니다. |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | 선택된 행 앞에 그릴 접두사를 설정합니다. |
| `ListState.new() -> ListState` | 오프셋 `0`에서 아무것도 선택되지 않은 상태를 생성합니다. |
| `ListState.with_selected(idx: Int) -> ListState` | 인덱스 `idx` 항목이 선택된 상태를 생성합니다. |
| `state.next(&mut self, total: Int)` | 선택을 한 칸 아래로 이동하며, `total - 1`에서 `0`으로 순환합니다. |
| `state.previous(&mut self, total: Int)` | 선택을 한 칸 위로 이동하며, `0`에서 `total - 1`로 순환합니다. |
| `state.unselect(&mut self)` | `selected`를 `Maybe.None`으로 초기화합니다. |

## `Table` {#table}

열 너비는 생성자 인수로 전달하며, `.widths(...)` 빌더는 제공되지 않습니다.
`TableRow`는 `core.term.widget`과 `core.term`에서 `Row`로 재내보내집니다.
`TableRow.new`는 셀의 `Text` 값을 받고, `TableCell`은 개별적으로 스타일이 지정된
셀을 나타냅니다. `Table`은 `type State = TableState`를 가지는 `StatefulWidget`을
구현합니다.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| 메서드 | 동작 |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | 행 목록과 열 제약 조건으로 표를 생성합니다. |
| `.header(self, row: TableRow) -> Table` | 선택적 헤더 행을 설정합니다. |
| `.footer(self, row: TableRow) -> Table` | 선택적 푸터 행을 설정합니다. |
| `.block(self, block: Block) -> Table` | 표를 `Block`으로 감쌉니다. |
| `.style(self, style: Style) -> Table` | 기본 표 스타일을 설정합니다. |
| `.highlight_style(self, style: Style) -> Table` | 선택된 행에 적용할 스타일을 설정합니다. |
| `.highlight_symbol(self, sym: Text) -> Table` | 선택된 행의 접두사를 설정합니다. |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | 강조 표시 열 공간 예약 방식을 제어합니다. |
| `.column_spacing(self, spacing: Int) -> Table` | 열 사이의 셀 간격을 설정합니다 (기본값 `1`). |
| `TableRow.new(cells: List<Text>) -> TableRow` | 텍스트 문자열 목록으로 스타일 없는 행을 구성합니다. |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | 균일한 스타일이 적용된 행을 구성합니다. |
| `row.height(self, h: Int) -> TableRow` | 줄 단위의 행 높이를 설정합니다 (기본값 `1`). |
| `row.style(self, s: Style) -> TableRow` | 행 스타일을 설정합니다. |
| `row.bottom_margin(self, m: Int) -> TableRow` | 행 아래쪽 여백을 설정합니다 (기본값 `0`). |
| `TableCell.raw(text: Text) -> TableCell` | 일반 텍스트 셀을 생성합니다. |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | 스타일이 적용된 셀을 생성합니다. |
| `TableCell.from_line(line: Line) -> TableCell` | 기존 `Line`으로부터 셀을 생성합니다. |
| `TableState.new() -> TableState` | 선택 항목이 없는 표 상태를 생성합니다. |
| `TableState.with_selected(idx: Int) -> TableState` | 인덱스 `idx` 행이 선택된 표 상태를 생성합니다. |
| `state.select(&mut self, index: Maybe<Int>)` | 선택된 행을 설정하거나 해제합니다. |
| `state.next(&mut self, total: Int)` | 아래로 이동하며 `total - 1`에서 멈춥니다. |
| `state.previous(&mut self)` | 위로 이동하며 `0`에서 멈춥니다. |
| `state.first(&mut self)` | `0`번 행으로 이동합니다. |
| `state.last(&mut self, total: Int)` | `(total - 1).max(0)`번 행으로 이동합니다. |

## `TextInput` {#textinput}

`TextInput`은 `Styled`와 `type State = TextInputState`를 가지는
`StatefulWidget`을 구현합니다. `TextInputState.new()`와
`TextInputState.with_value(value)`는 모두 연관 생성자입니다.

| 메서드 | 동작 |
| --- | --- |
| `TextInput.new() -> TextInput` | 한 줄 텍스트 입력 위젯을 생성합니다. |
| `.block(self, block: Block) -> TextInput` | 입력 위젯을 `Block`으로 감쌉니다. |
| `.style(self, style: Style) -> TextInput` | 기본 스타일을 설정합니다 (`Styled`). |
| `.placeholder(self, text: Text) -> TextInput` | 값이 비어 있을 때 표시할 텍스트를 설정합니다. |
| `.placeholder_style(self, style: Style) -> TextInput` | 플레이스홀더 스타일을 설정합니다. |
| `.cursor_style(self, style: Style) -> TextInput` | 커서 셀 스타일을 설정합니다. |
| `.selection_style(self, style: Style) -> TextInput` | 선택 영역 강조 스타일을 설정합니다. |
| `.mask(self, ch: Char) -> TextInput` | 각 자소(grapheme)를 `ch` 문자로 마스킹합니다 (예: 비밀번호 입력). |
| `TextInputState.new() -> TextInputState` | 빈 편집기 상태를 생성합니다 (기본 실행 취소 상한 `64`). |
| `TextInputState.with_value(value: Text) -> TextInputState` | `value`로 초기화되고 커서가 끝에 위치한 상태를 생성합니다. |
| `state.history_cap(self, cap: Int) -> TextInputState` | 보관할 최대 실행 취소 스냅샷 수를 설정합니다 (`>= 1`로 제한). |
| `state.has_selection(&self) -> Bool` | 앵커(anchor)와 커서 위치가 다르면 `true`를 반환합니다. |
| `state.selection_range(&self) -> (Int, Int)` | 정렬된 `(start, end)` 바이트 오프셋을 반환합니다. |
| `state.selected_text(&self) -> Text` | 선택된 부분 문자열을 반환합니다 (선택이 없으면 빈 문자열). |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | 전체 텍스트를 선택하거나 선택을 커서 위치로 축소합니다. |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | 편집 이력을 뒤로 또는 앞으로 한 단계 이동합니다. |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | 커서 위치에 삽입합니다 (활성 선택 영역이 있으면 대체). |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | 커서 앞 또는 뒤의 자소 하나(또는 선택 영역)를 삭제합니다. |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | 커서 앞 또는 뒤의 단어를 삭제합니다. |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | 커서에서 줄 끝 또는 줄 시작까지 삭제하고 해당 텍스트를 반환합니다. |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | 선택 영역을 제거하거나 전체 버퍼를 비웁니다. |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | 캐럿을 이동하며, `extend_selection`이 `true`이면 선택 영역을 확장합니다. |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | 위젯 수준의 클립보드 도우미입니다. |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | 표준 Emacs/readline 키 바인딩을 처리하고, 처리된 경우 `true`를 반환합니다. |

기본 키 바인딩(`handle_key` 기준):

| 키 | 동작 |
|---|---|
| Ctrl+A / Home | 줄 시작으로 이동 |
| Ctrl+E / End | 줄 끝으로 이동 |
| Ctrl+B / ← | 한 자소 왼쪽으로 이동 |
| Ctrl+F / → | 한 자소 오른쪽으로 이동 |
| Alt+B / Ctrl+← | 한 단어 왼쪽으로 이동 |
| Alt+F / Ctrl+→ | 한 단어 오른쪽으로 이동 |
| Ctrl+K | 줄 끝까지 삭제 |
| Ctrl+U | 줄 시작까지 삭제 |
| Ctrl+W / Ctrl+Backspace | 앞 단어 삭제 |
| Alt+D / Ctrl+Delete | 뒤 단어 삭제 |
| Ctrl+H / Backspace | 앞 문자 삭제 |
| Ctrl+D / Delete | 뒤 문자 삭제 |
| Ctrl+Z | 실행 취소 |
| Ctrl+Y | 다시 실행 |
| Shift+arrow | 선택 영역 확장 |

## `TextArea` {#textarea}

`TextArea`는 `Styled`와 `type State = TextAreaState`를 가지는
`StatefulWidget`을 구현합니다. `TextAreaState.new()`와
`TextAreaState.from_text(text)`는 연관 생성자입니다.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// 메서드: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| 메서드 | 동작 |
| --- | --- |
| `TextArea.new() -> TextArea` | 여러 줄 편집기를 생성합니다 (`WrapMode.NoWrap`, `tab_width: 4`). |
| `.block(self, b: Block) -> TextArea` | 편집기를 `Block`으로 감쌉니다. |
| `.style(self, st: Style) -> TextArea` | 기본 스타일을 설정합니다 (`Styled`). |
| `.cursor_style(self, s: Style) -> TextArea` | 커서 셀 스타일을 설정합니다. |
| `.selection_style(self, s: Style) -> TextArea` | 선택 영역 강조 스타일을 설정합니다. |
| `.line_numbers(self, on: Bool) -> TextArea` | 줄 번호 여백(gutter) 표시를 전환합니다. |
| `.line_number_style(self, s: Style) -> TextArea` | 줄 번호 여백 스타일을 설정합니다. |
| `.wrap(self, w: WrapMode) -> TextArea` | 화면 줄바꿈 모드를 설정합니다. |
| `.tab_width(self, n: Int) -> TextArea` | 탭당 렌더링되는 공백 수를 설정합니다 (`>= 1`로 제한). |
| `TextAreaState.new() -> TextAreaState` | 빈 단일 줄 상태를 생성합니다. |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | `text`를 `'\n'` 기준으로 분할하고 커서를 끝에 둡니다. |
| `state.to_text(&self) -> Text` | 각 줄을 `"\n"`으로 이어 붙입니다. |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | 선택 여부 및 정렬된 `(start, end)` 위치를 조회합니다. |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | 문서 전체를 선택하거나 선택을 해제합니다. |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | 편집 이력을 이동합니다 (최대 `64`개 스냅샷). |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | 커서 위치에 텍스트를 삽입하거나 줄을 나눕니다. |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | 자소 삭제, 줄 병합 또는 선택 영역 제거를 수행합니다. |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | 선택 확장 옵션을 포함해 커서를 이동합니다. |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | 단일 줄 및 여러 줄에 걸친 클립보드 도우미입니다. |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | 탐색, 편집, Enter, Tab, Ctrl+A/E/Z/Y 및 Ctrl+Home/End를 처리합니다. |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>`는 `Styled`와 `type State = DropdownState`를 가지는
`StatefulWidget`을 구현합니다. `DropdownState.new()`와
`DropdownState.with_selected(idx)`는 연관 생성자입니다.

| 메서드 | 동작 |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | 항목 목록과 레이블 포매터로 선택 위젯을 생성합니다. |
| `.placeholder(self, t: Text) -> Dropdown<T>` | 선택된 항목이 없을 때 표시할 텍스트를 설정합니다 (기본값 `"(select)"`). |
| `.closed_block(self, b: Block) -> Dropdown<T>` | 닫힌 헤더 주위에 적용할 선택적 `Block`을 설정합니다. |
| `.open_block(self, b: Block) -> Dropdown<T>` | 열린 팝업 목록 주위에 적용할 `Block`을 설정합니다. |
| `.style(self, st: Style) -> Dropdown<T>` | 기본 스타일을 설정합니다 (`Styled`). |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | 강조 표시된 팝업 항목의 스타일을 설정합니다. |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | 열림/닫힘 꺾쇠(chevron) 표시자의 스타일을 설정합니다. |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | 플레이스홀더 스타일을 설정합니다. |
| `.search_style(self, s: Style) -> Dropdown<T>` | 점진적 검색 프롬프트 스타일을 설정합니다. |
| `.max_visible(self, n: Int) -> Dropdown<T>` | 팝업에 한 번에 표시할 행 수를 설정합니다 (기본값 `8`, `>= 1`로 제한). |
| `.searchable(self, on: Bool) -> Dropdown<T>` | 대소문자를 구분하지 않는 부분 문자열 필터링을 전환합니다. |
| `DropdownState.new() -> DropdownState` | 닫혀 있고 아무것도 선택되지 않은 드롭다운 상태를 생성합니다. |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | 인덱스 `idx` 항목이 미리 선택된 닫힌 상태를 생성합니다. |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | 팝업을 열거나 닫습니다 (닫을 때 검색 텍스트가 초기화됩니다). |
| `state.selected_index(&self) -> Maybe<Int>` | `items`에서 선택된 항목의 인덱스를 반환합니다. |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Enter/Space/Escape/화살표/PageUp/PageDown/Home/End 및 검색 입력을 처리합니다. |

## `TermSplit` {#termsplit}

`TermSplit`은 `core.term.widget`과 `core.term`에서 `Split`으로 재내보내집니다.
`Widget`을 직접 구현하지 않고, `layout`으로 패인 사각형을 계산한 뒤
`render_divider`로 구분선을 그립니다. 패인 크기 정보는 `SplitState`
(`SplitState.ratio` 또는 `SplitState.fixed`)에 저장됩니다.

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| 메서드 | 동작 |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | 세로 구분선으로 나뉜 좌/우 패인을 생성합니다 (`min_first: 3`, `min_second: 3`). |
| `TermSplit.vertical() -> TermSplit` | 가로 구분선으로 나뉜 상/하 패인을 생성합니다. |
| `.divider_style(self, s: Style) -> TermSplit` | 평상시 구분선 스타일을 설정합니다. |
| `.dragging_style(self, s: Style) -> TermSplit` | 드래그 중일 때의 구분선 스타일을 설정합니다. |
| `.show_divider(self, on: Bool) -> TermSplit` | 구분선을 표시하거나 숨깁니다. |
| `.divider_width(self, w: Int) -> TermSplit` | 셀 단위의 구분선 두께를 설정합니다 (기본값 `1`, `>= 0`으로 제한). |
| `.min_first(self, n: Int) -> TermSplit` | 첫 번째 패인의 최소 크기를 설정합니다. |
| `.min_second(self, n: Int) -> TermSplit` | 두 번째 패인의 최소 크기를 설정합니다. |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | `(first_pane, divider, second_pane)` 사각형을 계산합니다. |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | 구분선 사각형 영역에 구분선을 그립니다. |
| `SplitState.ratio(r: Float) -> SplitState` | `[0.0, 1.0]` 범위로 제한된 첫 번째 패인 비율로 초기화합니다. |
| `SplitState.fixed(n: Int) -> SplitState` | 고정된 첫 번째 패인 셀 수(`>= 0`)로 초기화합니다. |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | 허용 범위 내에서 구분선 위치를 `delta` 셀만큼 조정합니다. |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | 크기 조절 모드와 값을 전환합니다. |
| `state.focus_next(&mut self)` | `focused_pane`을 `0`과 `1` 사이에서 전환합니다. |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | 분할 축을 따른 `Ctrl+Arrow` 크기 조절을 처리합니다. |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | 구분선 위에서의 왼쪽 마우스 버튼 드래그를 추적합니다. |

## 기타 위젯 {#other-widgets}

나머지 위젯들은 [위젯 카탈로그](../widgets/overview.md)에서 예제와 함께
설명합니다. 각 위젯은 `Widget` 또는 `StatefulWidget`을 구현하며, 생성자와 주요
설정 메서드는 다음과 같습니다:

| 위젯 | 프로토콜 | 생성자 및 참고 사항 |
| --- | --- | --- |
| `TermGauge` (`Gauge`로 재내보내기) | `Widget` | `TermGauge.new()` — `.ratio(Float)` 또는 `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` 체이닝 |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` 또는 `Tabs.from_lines(titles: List<Line>)` — `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` 체이닝 |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` 또는 `Scrollbar.horizontal()` (`Scrollbar.new` 없음); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — `.mode(CanvasMode)`(`render`가 사용하는 디스패치 모드), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` 체이닝 (참고: `.marker(Marker)`는 저장되지만 현재 `render`에서는 무시됩니다) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` 또는 `Sparkline.empty()` — `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` 체이닝 |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` 또는 `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` 또는 `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` 또는 `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` 또는 `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` 또는 단축 메서드 `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (`Notification.new` 없음) |
