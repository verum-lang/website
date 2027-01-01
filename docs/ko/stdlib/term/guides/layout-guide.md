---
sidebar_position: 3
title: "레이아웃 레시피"
description: "TermLayout, FlexLayout, GridLayout으로 해결하는 대표적인 레이아웃 패턴을 소개합니다."
locale: "ko"
canonicalId: "stdlib/term/guides/layout-guide"
canonicalSha256: "a47a5edd6daf84e5"
slug: "/ko/docs/stdlib/term/guides/layout-guide"
status: partial
status_detail: "core.term.layout 레시피 가이드입니다. core-tests/term/layout/{rect, flex, grid, responsive, shortcuts}가 인터프리터에서 통과하며(partial) core-tests/term/layout/constraint는 부분적으로 커버되고, 네이티브 AOT 동등성은 별도로 추적됩니다."
---

# 레이아웃 레시피 {#layout-recipes}

반복해서 사용하게 되는 10가지 핵심 레이아웃 패턴입니다.

## 빠른 시작 {#quick-start}

`TermLayout`으로 80×24 터미널 사각형을 헤더, 본문, 푸터로 분할한 뒤 `FlexLayout`과 `GridLayout`으로 본문을 세분화합니다:

```verum
mount core.collections.list.List;
mount core.term.layout.{
    LayoutConstraint, Rect, TermLayout,
    FlexLayout, FlexItem, GridLayout, GridTrack,
};

fn main() {
    let area = Rect.new(0, 0, 80, 24);
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),
            LayoutConstraint.Fill(1),
            LayoutConstraint.Length(1),
        ])
        .split(area);
    assert_eq(chunks[0].height(), 3);
    assert_eq(chunks[1].height(), 20);
    assert_eq(chunks[2].height(), 1);

    let items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(chunks[1], &items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 58);

    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cards = GridLayout.new(cols, rows).compute(&panes[1]);
    assert_eq(cards[0][0].width(), 29);
    print(f"term layout ok: {chunks[0].height()}+{chunks[1].height()}+{chunks[2].height()}\n");
}
```

## 헤더 / 본문 / 푸터 {#header-body-footer}

```verum
let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());

let (header, body, footer) = (chunks[0], chunks[1], chunks[2]);
```

단축 함수: `header_body_footer(area, 3, 1)`.

## 사이드바 + 메인 {#sidebar-main}

```verum
let chunks = TermLayout.horizontal()
    .constraints([LayoutConstraint.Length(25), LayoutConstraint.Fill(1)])
    .split(area);
```

단축 함수: `sidebar_main(area, 25)`. **크기 조절이 가능한** 사이드바에는 [`Split`](../widgets/overview.md) (`TermSplit`) 위젯을 사용하십시오.

## 균등 열 분할 {#equal-columns}

```verum
let cols = TermLayout.horizontal()
    .constraints([
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1), LayoutConstraint.Fill(1),
    ])
    .spacing(1)
    .split(area);
```

단축 함수: `equal_columns(area, 4)` (`Fill(1)`과 1셀 간격을 사용합니다. 간격이 전혀 없어야 한다면 `LayoutConstraint.Ratio(1, 4)`를 사용하거나 `.spacing(1)`을 생략하십시오).

## 가운데 정렬 박스 {#centered-box}

```verum
let pop = centered(area, 60, 20);       // area 중앙에 배치된 60×20 창
```

`FlexLayout`을 사용한 수동 수평 가운데 정렬은 다음과 같습니다 (높이도 함께 제한하려면 수직 `FlexLayout.column()`과 결합하십시오):

```verum
let rows = FlexLayout.column()
    .justify(JustifyContent.Center)
    .compute(area, &[FlexItem.new().fixed(20)]);

let centered_cols = FlexLayout.row()
    .justify(JustifyContent.Center)
    .compute(rows[0], &[FlexItem.new().fixed(60)]);
```

## 가변 중앙 영역을 가진 툴바 {#toolbar-with-flexible-middle}

```verum
let items = [
    FlexItem.new().fixed(10),              // 왼쪽 버튼 영역
    FlexItem.new().grow(1.0),              // 중앙 — 확장됨
    FlexItem.new().fixed(15),              // 오른쪽 상태 영역
];
let rects = FlexLayout.row().gap(1).compute(area, &items);
```

## 줄바꿈되는 카드 목록 {#wrapping-cards}

```verum
FlexLayout.row()
    .wrap(FlexWrap.Wrap)
    .justify(JustifyContent.FlexStart)
    .align_content(AlignContent.FlexStart)
    .gap(1)
    .compute(area, &cards)
```

주축(main axis)이 넘치면 카드가 다음 행으로 줄바꿈됩니다.

## 레이블 열이 있는 폼 {#form-with-label-column}

```verum
let rows = GridLayout.new(
        [GridTrack.Fixed(12), GridTrack.Fr(1.0)],
        [GridTrack.Fixed(1), GridTrack.Fixed(1), GridTrack.Fixed(1)],
    )
    .gap(1)
    .compute(&area);

// rows[0] = [label_rect, input_rect]
```

## 대시보드 (헤더 + 2×2 카드) {#dashboard-header-2-2-cards}

```verum
let page = TermLayout.vertical()
    .constraints([LayoutConstraint.Length(3), LayoutConstraint.Fill(1)])
    .split(area);

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
        [GridTrack.Fr(1.0), GridTrack.Fr(1.0)],
    )
    .gap(1)
    .compute(&page[1]);

// grid[0][0], grid[0][1], grid[1][0], grid[1][1]이 네 개의 카드입니다
```

## 반응형 3열 레이아웃 {#responsive-three-column}

```verum
mount core.term.layout.responsive.{DESKTOP, matches_breakpoint};

let panes = if !matches_breakpoint(area.width(), &DESKTOP) {
    // 120열보다 좁은 경우 — 수직으로 쌓기
    TermLayout.vertical().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
} else {
    // 120열 이상 — 나란히 배치
    TermLayout.horizontal().constraints([
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Fill(1),
    ]).split(area)
};
```

## 크기 조절 가능한 분할 창 {#resizable-split-panes}

```verum
// Widget.render(&self, area: Rect, buf: &mut Buffer) 내부:
let split = TermSplit.horizontal()
    .min_first(15)
    .min_second(20);
let (left, div, right) = split.layout(area, &self.split_state);
split.render_divider(div, buf, &self.split_state);
self.sidebar.render(left, buf);
self.main.render(right, buf);

// `Model.handle_event(&self, event: Event) -> Maybe<Msg>`에서 이벤트를 변환합니다:
match event {
    Event.Mouse(me) => Maybe.Some(Msg.SplitMouse(me)),
    Event.Key(ke)   => Maybe.Some(Msg.SplitKey(ke)),
    _               => Maybe.None,
}

// `Model.update(&mut self, msg: Msg) -> Command<Msg>`에서 `self.split_state`를 변경합니다:
match msg {
    Msg.SplitMouse(me) => {
        self.split_state.handle_mouse(&split, area, me);
        none()
    }
    Msg.SplitKey(ke) => {
        self.split_state.handle_resize_key(&split, area, ke, 2);
        none()
    }
    _ => none(),
}
```

## 여백(Margin)과 안쪽 여백(Padding) {#margins-and-padding}

`Rect.inner(margin)`은 네 면을 모두 안쪽으로 줄이며, `Block.padding(margin)`은 테두리 안쪽에 패딩을 적용합니다:

```verum
let body = Block.new().borders(Borders.ALL).inner(frame.size());
let content = body.inner(Margin.symmetric(2, 1));   // 가로 2열, 세로 1행
```

`Block.inner`는 테두리가 있는 각 변마다 1셀과 구성된 `Block.padding`을 차감하며, 여기에 `body.inner(...)`를 호출하면 추가 여백이 덧씌워집니다.
