---
sidebar_position: 5
title: 레이아웃
description: "Rect, LayoutConstraint, FlexLayout, GridLayout — 상호 보완적인 세 가지 레이아웃 엔진입니다."
locale: "ko"
canonicalId: "stdlib/term/concepts/layout-system"
canonicalSha256: "98913873425fff36"
slug: "/ko/docs/stdlib/term/concepts/layout-system"
status: partial
status_detail: "core.term.layout 개념 가이드입니다. core-tests/term/layout/constraint의 부분 커버리지와 함께 core-tests/term/layout/{rect, flex, grid, responsive, shortcuts}가 인터프리터에서 통과하며(partial), 네이티브 AOT 동등성은 별도로 추적됩니다."
---

# 레이아웃 {#layout}

`core.term.layout`은 세 가지 레이아웃 엔진을 제공합니다. 이들은 서로 대체하는
관계가 아니라, 각기 다른 형태의 문제에 적합한 도구입니다. 세 엔진 모두
`Rect` 영역(`TermLayout`과 `FlexLayout`은 `List<Rect>`, `GridLayout`은 `List<List<Rect>>`)을
출력하므로, 하나의 뷰 안에서 자유롭게 중첩하고 섞어 쓸 수 있습니다.

## 빠른 시작 {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.{Margin, Rect};
mount core.term.layout.flex.{FlexLayout, FlexItem};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 80, 24).inner(Margin.uniform(1));
    assert_eq(screen.width(), 78);
    assert_eq(screen.height(), 22);

    // 고정 사이드바 + 늘어나는 주 창으로 구성된 1차원 행 레이아웃입니다.
    let flex_items: List<FlexItem> = [FlexItem.new().fixed(20), FlexItem.new().grow(1.0)];
    let panes = FlexLayout.row().gap(2).compute(screen, &flex_items);
    assert_eq(panes[0].width(), 20);
    assert_eq(panes[1].width(), 56);

    // 주 창 내부의 2차원 그리드입니다.
    let cols: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fixed(4), GridTrack.Auto];
    let cells = GridLayout.new(cols, rows).gap(2).compute(&panes[1]);
    assert_eq(cells.len(), 2);
    assert_eq(cells[0][0].width(), 27);
    assert_eq(cells[1][0].height(), 16);
    print("term layout quick start ok\n");
}
```

## `Rect` {#rect}

레이아웃 엔진은 터미널 셀 단위의 사각형을 생성하고, 위젯은 그 내부에 렌더링합니다.
원점은 왼쪽 위입니다. `x`가 증가하면 오른쪽으로, `y`가 증가하면 아래로 이동합니다.
오른쪽 경계와 아래쪽 경계는 배타적(exclusive)입니다.

```verum
mount core.term.layout.{Margin, Rect};

fn main() {
    let content = Rect.new(0, 0, 20, 8).inner(Margin.uniform(1));
    assert_eq(content.x, 1);
    assert_eq(content.width(), 18);
    assert_eq(content.height(), 6);
}
```

## `Constraint` — 선형 분할기 {#constraint-linear-splitter}

가장 단순한 엔진입니다. 크기 규칙 목록에 따라 하나의 `Rect`를 한 축을 기준으로
분할합니다. `core.term.layout`은 `LayoutConstraint`와 `TermLayout`을 정의하며,
축약 별칭인 `Constraint`와 `Layout`으로도 다시 내보냅니다.

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

let chunks = TermLayout.vertical()
    .constraints([
        LayoutConstraint.Length(3),
        LayoutConstraint.Fill(1),
        LayoutConstraint.Length(1),
    ])
    .split(frame.size());
```

솔버는 우선순위(`Length` → `Min`/`Max` → `Percentage` → `Ratio` → `Fill`)에
따라 다섯 번의 탐욕적 패스(greedy pass)로 제약 조건을 해석합니다.

- `Length(n)`은 정확히 `n` 셀을 할당받습니다(남은 공간으로 제한됨).
- `Min(n)`은 최소 `n` 셀을 보장하고, `Max(n)`은 최대 `n` 셀로 상한을 둡니다.
- `Percentage(p)`는 사용 가능한 공간의 `p / 100`을 차지합니다(`0..100` 및 남은 공간으로 제한됨).
- `Ratio(num, den)`는 앞선 패스 이후 남은 공간의 `num / den`을 차지합니다.
- `Fill(w)`은 탐욕적 배리언트입니다. 모든 `Fill` 제약이 남은 공간을 가중치 `w` 비율로 나누어 가지며, 반올림 나머지는 마지막 `Fill` 항목에 배정됩니다.

래핑이 필요 없는 1차원 분할(툴바 / 본문 / 상태 줄)에는 `TermLayout`을 사용하십시오.

## `Flex` — CSS Flexbox Level 1 {#flex-css-flexbox-level-1}

```mermaid
flowchart LR
    direction LR
    C["컨테이너 Rect"] --> Items
    Items -->|flex-grow/shrink| G["확장/축소"]
    Items -->|flex-basis| B["기준 크기"]
    Items -->|justify-content| J["주축 정렬"]
    Items -->|align-items| A["교차축 정렬"]
    A --> Out["List&lt;Rect&gt;"]
```

완전한 CSS Flexbox를 지원합니다:

* `FlexDirection`: `Row | RowReverse | Column | ColumnReverse`
* `FlexWrap`: `NoWrap | Wrap | WrapReverse`
* `JustifyContent`: `FlexStart | FlexEnd | Center | SpaceBetween | SpaceAround | SpaceEvenly`
* `AlignItems`: `Stretch | FlexStart | FlexEnd | Center | Baseline`
* `AlignContent`: `FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround`
* `FlexBasis`: `Auto | Fixed(Int) | Percentage(Int)`
* 항목별 `FlexItem` 빌더: `.fixed(n)`, `.percentage(p)`, `.grow(g)`, `.shrink(s)`, `.min(n)`, `.max(n)`, `.align(alignment)`.

확장/축소(grow/shrink) 알고리즘은 CSS 명세를 따릅니다. `min_size` 또는 `max_size`
경계에 도달한 항목은 고정(frozen)되며, 모든 항목이 고정되거나 더 이상 분배할
공간이 없을 때까지 남은 여유 공간을 고정되지 않은 항목들에 재분배합니다.

```verum
let layout = FlexLayout.row()
    .justify(JustifyContent.SpaceBetween)
    .align_items(AlignItems.Center)
    .gap(1);

let items = [
    FlexItem.new().fixed(10),
    FlexItem.new().grow(1.0),
    FlexItem.new().fixed(15),
];

let rects = layout.compute(frame.size(), &items);
```

툴바, 가로로 늘어나는 행, 줄 바꿈되는 카드 그리드 등 항목별 확장 제어가
필요한 모든 1차원 레이아웃에는 `FlexLayout`을 사용하십시오.

## `Grid` — CSS Grid Level 1 {#grid-css-grid-level-1}

CSS 스타일의 트랙 크기 조정을 지원하는 2차원 트랙입니다:

```verum
public type GridTrack is
    | Fixed(Int)            // 정확한 셀 수
    | Fr(Float)             // 남은 공간의 비율
    | MinMax(Int, Int)      // 최소 및 최대 셀 수
    | Auto;                 // 레이아웃에서 Fr(1.0)으로 처리

let grid = GridLayout.new(
        [GridTrack.Fr(1.0), GridTrack.Fr(2.0), GridTrack.Fixed(20)],
        [GridTrack.Fixed(3), GridTrack.Fr(1.0)],
    )
    .gap(1);

let area = frame.size();
let cells = grid.compute(&area);  // List<List<Rect>>, [row][col]
```

대시보드, 레이블/값 열이 있는 폼, 그리고 행과 열이 동시에 일관되게 맞아야 하는
모든 곳에 `GridLayout`(`.gap(n)`, `.column_gap(n)`, `.row_gap(n)` 포함)을 사용하십시오.

## 단축 함수 {#shortcuts}

가장 흔한 레이아웃은 `core.term.layout.shortcuts`에 미리 준비되어 있습니다:

```verum
mount core.term.layout.shortcuts.*;

let (header, body, footer) = header_body_footer(area, 3, 1);
let (sidebar, main)        = sidebar_main(area, 25);
let cols                   = equal_columns(area, 4);
let rows                   = equal_rows(area, 3);
let centered_area          = centered(area, 60, 20);  // 가운데 60×20 상자
```

백분율 기반 분할을 위한 `percentage_split(area, &pcts)`와
`percentage_rows(area, &pcts)`도 제공됩니다.

## 반응형 {#responsive}

`core.term.layout.responsive`는 네 가지 표준 너비 임계값을 가진 레코드로
`Breakpoint`를 정의합니다: `MOBILE`(`0..79`열), `TABLET`(`80..119`열),
`DESKTOP`(`120..159`열), `WIDE`(`160+`열).

```verum
mount core.term.layout.responsive.{
    Breakpoint, MOBILE, TABLET, DESKTOP, WIDE,
    current_breakpoint, matches_breakpoint, responsive,
};

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
```

`view()`에서 `matches_breakpoint` 또는 `responsive`를 사용하여 터미널 너비에
따라 다른 레이아웃을 선택하십시오:

```verum
if !matches_breakpoint(area.width(), &DESKTOP) {
    render_stacked(frame);
} else {
    render_side_by_side(frame);
}
```

터미널 크기 변경에는 `Event.Resize(ResizeEvent)`로 응답하고, 주기적인 갱신에는
`Subscription.Interval`(`core.term.app.subscription.interval`)을 사용하십시오.

## 엔진 선택 가이드 {#choosing-a-layout-engine}

| 문제 | 엔진 |
|---|---|
| "툴바 + 본문 + 상태 표시줄" | `TermLayout` (`LayoutConstraint`) |
| "두 개의 열, 오른쪽이 늘어남" | `FlexLayout` |
| "한 줄에 N개씩 카드 래핑" | `FlexWrap.Wrap`을 사용한 `FlexLayout` |
| "왼쪽 창은 30열 고정, 오른쪽은 채움" | `sidebar_main` 단축 함수 |
| "헤더 행 + 카드 그리드가 있는 대시보드" | `TermLayout` + `GridLayout` |
| "레이블 열과 입력 열이 있는 폼" | `GridLayout` |
| "크기 조절 가능한 2분할 창" | [`Split`](../widgets/overview.md) (`TermSplit`) 위젯 |
