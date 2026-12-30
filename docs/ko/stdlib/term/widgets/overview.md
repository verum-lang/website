---
sidebar_position: 1
title: "위젯 카탈로그"
description: "모든 내장 위젯의 한눈에 보기와 최소 사용 예제입니다."
locale: "ko"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/ko/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "core.term.widget의 19개 내장 위젯 카탈로그입니다. 19개 위젯 스위트 중 18개가 core-tests/term/widget/*에서 인터프리터 테스트를 통과하며, widget/canvas는 여전히 unverified 상태이고 네이티브 AOT 동등성은 별도로 추적됩니다."
---

# 위젯 카탈로그 {#widget-catalogue}

`core.term.widget`은 조합 가능한 19개의 위젯을 제공합니다. 그중 18개는
`Widget`(무상태) 또는 `StatefulWidget`(연관 `State` 타입 포함)을 구현하며,
`TermSplit`은 `layout`으로 패인 사각형을 계산하고 `render_divider`로 구분선을
그립니다. 또한 4개의 타입은 `core.term.widget`과 `core.term`에서 더 짧은
재내보내기 별칭을 가집니다: `TextSpan` (`Span`), `TableRow` (`Row`),
`TermGauge` (`Gauge`), `TermSplit` (`Split`).

## 빠른 시작 {#quick-start}

둥근 모서리의 `Block` 프레임과 스타일이 적용된 `Paragraph`를 조합해 헤드리스 `Buffer`에 렌더링합니다:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};
mount core.term.widget.{Block, BorderType, Borders, Line, Paragraph, Widget};

fn main() {
    let panel = Block.new()
        .title(" Logs ")
        .borders(Borders.ALL)
        .border_type(BorderType.Rounded)
        .style(Style.new().fg(Color.Cyan));
    let para = Paragraph.new()
        .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
        .block(panel);
    let mut buf = Buffer.new(30, 6);
    para.render(Rect.new(0, 0, 30, 6), &mut buf);
    assert_eq(buf.height(), 6);
    print("term widget overview ok");
}
```

## 컨테이너 및 프레이밍 {#containers-framing}

### `Block` {#block}
테두리 + 제목 + 안쪽 여백을 제공하는 범용 프레이밍 위젯입니다.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

사용자 지정 테두리를 사용하려면 `border_type`에 `BorderType.Custom { chars }`를
전달하십시오. `chars`는 각 변(`top`, `bottom`, `left`, `right`)과 각 모서리
(`top_left`, `top_right`, `bottom_left`, `bottom_right`)의 글리프를 담은
`BorderChars` 레코드로 구성합니다.

### `Split` {#split}
대화형 구분선이 있는 두 개의 패인입니다(가로 또는 세로). 크기 정보는
`SplitState` (`SplitState.ratio` 또는 `SplitState.fixed`)에 저장됩니다.

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## 텍스트 {#text}

### `Paragraph` {#paragraph}
`NoWrap`, `CharWrap` 또는 `WordWrap`을 지원하는 스타일 지정 다중 행 텍스트입니다.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## 목록 및 표 {#lists-tables}

`Model.view(&self, frame: &mut Frame)` 내부에서는 `frame.render_stateful_widget(widget, area, &mut state)`로 상태 유지 위젯을 렌더링하십시오(단위 테스트와 사용자 정의 파이프라인에서는 독립적인 `&mut Buffer`에 직접 렌더링하거나, `TermSplit.render_divider` 같은 헬퍼를 위해 `frame.buffer_mut()`를 차용할 수 있습니다).

### `SelectableList` {#selectablelist}
스크롤 가능한 단일 선택 목록입니다. `new`와 `highlight_symbol`은 소유된 값
(`List<Line>`과 `Text`)을 받습니다.

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
열별 `LayoutConstraint` 너비를 가지는 구조화된 행 표입니다. 너비는 생성자
인수로 전달하며 `.widths(…)` 빌더는 없습니다. 행 타입은 `TableRow`입니다
(`Row`로 재내보내짐).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
펼치기/접기, 연결선 및 경로 기반 선택을 지원하는 중첩 항목 트리입니다.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## 입력 {#input}

### `TextInput` {#textinput}
선택 영역, 실행 취소/다시 실행, 클립보드, 자소(grapheme) 커서 및 Emacs 키
바인딩을 지원하는 한 줄 편집기입니다.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
줄 배열 저장소, 줄 번호 및 탭 확장을 지원하는 여러 줄 편집기입니다.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
선택적 점진적 검색을 지원하는 선택 위젯입니다.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
하위 메뉴, 단축키, 비활성화된 항목 및 구분선을 지원하는 세로 메뉴입니다.

```verum
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.new("Open").shortcut("Ctrl+O"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([
        MenuItem.new("JSON"),
        MenuItem.new("CSV"),
    ]),
])
```

### `Dialog` {#dialog}
버튼이 포함된 모달 창입니다.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## 진행률 및 피드백 {#progress-feedback}

### `Gauge` {#gauge}
부드러운 진행률 막대입니다(8단계 서브셀 블록 ▏▎▍▌▋▊▉█). `TermGauge`는
`Gauge`로 재내보내지며 `.percent(Int)` 또는 `.ratio(Float)`를 받습니다.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
프레임 기반 애니메이션입니다(`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`와
`Spinner.new`를 통한 `SpinnerFrames.dots_pulse()` 지원).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
심각도 `NotificationLevel`(`Info`, `Warning`, `Error`, `Success`)을 가지는 토스트 알림입니다.

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
얇은 스크롤 표시자입니다(세로 또는 가로).

```verum
// 방향에 따라 생성자를 선택합니다. `Scrollbar.new`는 없으며,
// `ScrollbarOrientation`에는 Vertical과 Horizontal 두 배리언트가 있습니다.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## 차트 {#charts}

### `Sparkline` {#sparkline}
8단계 유니코드 블록을 사용하는 간결한 막대 차트입니다.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
막대별 레이블과 값을 가지는 그룹화된 막대 차트입니다(세로 또는 가로).

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
점자(Braille) 셀은 2×4 점, 반블록(half-block) 셀은 1×2 픽셀, 블록(block) 셀은
1개의 픽셀을 담습니다. 각 세계 좌표 범위의 양 끝이 모두 표시됩니다. 최소 x는 가장
왼쪽 픽셀에 매핑되고 최소 y는 맨 아래 픽셀에 매핑됩니다. 선분은 양 끝점을 모두
포함합니다.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

VBC(Verum 바이트코드) 인터프리터에서는 도형을 소유한 캔버스를 해제할 때, 해당
도형이 드롭되면서 `typed destruction lacks a concrete owned declaration` 오류를
보고할 수 있습니다.

## 내비게이션 {#navigation}

### `Tabs` {#tabs}
구분자가 있는 단일 행 탭 막대입니다.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

모든 위젯의 전체 생성자, 빌더 및 상태 메서드 시그니처는
[API 레퍼런스 — 위젯](../reference/api-widgets)을 참고하십시오.
