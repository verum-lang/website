---
sidebar_position: 3
title: "API 레퍼런스 — 레이아웃"
description: "Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout, Responsive 레퍼런스입니다."
locale: "ko"
canonicalId: "stdlib/term/reference/api-layout"
canonicalSha256: "e520753f07b3a8a6"
slug: "/ko/docs/stdlib/term/reference/api-layout"
status: partial
status_detail: "core-tests/term/layout/constraint의 부분 커버리지와 함께 core-tests/term/layout/{rect, flex, grid, responsive, shortcuts}가 인터프리터에서 통과하며(partial), 네이티브 AOT 동등성은 별도로 추적됩니다."
---

# API 레퍼런스 — 레이아웃 {#api-reference-layout}

모든 타입은 `core.term.layout`에 정의되어 있습니다. 단계별 사용 안내는 [레이아웃 개념 문서](../concepts/layout-system.md)를 참고하십시오.

## 빠른 시작 {#quick-start}

```verum
mount core.collections.list.List;
mount core.term.layout.rect.Rect;
mount core.term.layout.shortcuts.header_body_footer;
mount core.term.layout.responsive.{current_breakpoint, matches_breakpoint, DESKTOP};
mount core.term.layout.grid.{GridLayout, GridTrack};

fn main() {
    let screen = Rect.new(0, 0, 120, 30);
    assert(matches_breakpoint(screen.width(), &DESKTOP));
    assert_eq(current_breakpoint(screen.width()).name, "desktop");

    let (header, body, footer) = header_body_footer(screen, 3, 1);
    assert_eq(header.height(), 3);
    assert_eq(body.height(), 26);
    assert_eq(footer.height(), 1);

    let cols: List<GridTrack> = [GridTrack.Fixed(30), GridTrack.Fr(1.0)];
    let rows: List<GridTrack> = [GridTrack.Fr(1.0), GridTrack.Fr(1.0)];
    let cells = GridLayout.new(cols, rows).compute(&body);
    assert_eq(cells[0][0].width(), 30);
    assert_eq(cells[0][1].width(), 90);
    print("term api-layout quick start ok\n");
}
```

## `Rect` {#rect}

사각형은 터미널 셀의 반열린 구간(half-open range)을 나타냅니다. `Rect.new(x, y, width, height)`로 생성합니다. 원점은 부호가 있으며 수정 가능합니다. 생성자는 음수 크기를 0으로 고정(clamp)합니다. 크기는 `width()`와 `height()`로 읽습니다. `core.term.layout.rect`는 또한 `Position.new(x, y)`, `Position.origin()`, 그리고 맨해튼 거리를 구하는 `distance(&other)`를 갖춘 `Position`(`{ public x: Int, public y: Int }`)도 제공합니다.

```verum
mount core.term.layout.Rect;

fn main() {
    let viewport = Rect.new(-2, 3, 10, 5);
    let (left, right) = viewport.split_horizontal(4);
    assert_eq(left.width(), 4);
    assert_eq(right.x, 2);
    assert_eq(right.height(), 5);
    assert(!viewport.contains(8, 3));
}
```

| 연산 | 결과 |
| --- | --- |
| `left()`, `top()` | 첫 번째 셀의 좌표 |
| `right()`, `bottom()` | 배타적 끝 좌표 |
| `area()`, `is_empty()` | 셀 개수 및 어느 한 차원이 0인지 여부 |
| `contains(x, y)`, `clamp_position(x, y)` | 포함 여부 검사 또는 경계 내로 위치 제한. 빈 축은 원점으로 제한됩니다. |
| `inner(margin)`, `centered(width, height)` | 경계를 안쪽으로 축소하거나, 지정한 크기의 사각형을 내부에 가운데 정렬 |
| `intersection(&other)`, `union(&other)` | 교집합 영역 또는 경계 사각형 |
| `split_horizontal(at)`, `split_vertical(at)` | 왼쪽 또는 위쪽 가장자리로부터 제한된 오프셋에서 분할된 두 사각형 |

## `Margin` {#margin}

부호 있는 필드는 `top`, `right`, `bottom`, `left`입니다. `Margin.ZERO`, `Margin.uniform(n)`, `Margin.horizontal(n)`, `Margin.vertical(n)` 또는 `Margin.symmetric(horizontal, vertical)`을 사용하십시오. `total_horizontal()`과 `total_vertical()` 메서드는 해당 방향 양쪽 변의 합을 반환합니다.

## `LayoutConstraint` {#layoutconstraint}

터미널 레이아웃에는 `LayoutConstraint`와 `TermLayout`을 사용하십시오. `core.term.layout`은 단축 별칭인 `Constraint`와 `Layout`도 다시 내보내지만, 수식어 없는 `Constraint`와 `Layout`은 다른 표준 라이브러리 모듈(`core.database.sqlite.native.vtabs.protocol.Constraint`, `core.mem.Layout`, `core.math.tensor.Layout`)에도 존재합니다. 분할 축은 생성자(`TermLayout.horizontal()` 또는 `TermLayout.vertical()`)를 통해 선택하십시오.

```verum
public type LayoutConstraint is
    | Length(Int)
    | Min(Int)
    | Max(Int)
    | Percentage(Int)
    | Ratio(Int, Int)
    | Fill(Int);

public type Direction is Horizontal | Vertical;

public type Flex is Start | Center | End | SpaceBetween | SpaceAround;

public type TermLayout is {
    direction: Direction,
    constraints: List<LayoutConstraint>,
    margin: Margin,
    flex: Flex,
    spacing: Int,
};
```

| 메서드 | 효과 |
| --- | --- |
| `TermLayout.horizontal() -> TermLayout` | 너비를 열로 분할하는 수평 레이아웃 생성 |
| `TermLayout.vertical() -> TermLayout` | 높이를 행으로 분할하는 수직 레이아웃 생성 |
| `.constraints(cs: List<LayoutConstraint>) -> TermLayout` | 창별 크기 제약 조건 설정 |
| `.margin(m: Margin) -> TermLayout` | 분할 전 바깥쪽 여백 인셋 설정 |
| `.flex(f: Flex) -> TermLayout` | 여유 공간 분배 모드 설정 |
| `.spacing(n: Int) -> TermLayout` | 인접한 창 사이의 셀 단위 간격 설정 |
| `.split(&self, area: Rect) -> List<Rect>` | 5단계 우선순위 패스로 제약 조건을 풀고 제약 조건당 하나의 `Rect` 반환 |

## Flex 레이아웃 {#flex-layout}

```verum
public type FlexLayout is {
    direction: FlexDirection,
    wrap: FlexWrap,
    justify_content: JustifyContent,
    align_items: AlignItems,
    align_content: AlignContent,
    gap: Int,
};

public type FlexDirection is Row | RowReverse | Column | ColumnReverse;
public type FlexWrap is NoWrap | Wrap | WrapReverse;

public type JustifyContent is
    | FlexStart | FlexEnd | Center
    | SpaceBetween | SpaceAround | SpaceEvenly;

public type AlignItems is Stretch | FlexStart | FlexEnd | Center | Baseline;
public type AlignContent is FlexStart | FlexEnd | Center | Stretch | SpaceBetween | SpaceAround;

public type FlexBasis is Auto | Fixed(Int) | Percentage(Int);

public type FlexItem is {
    basis: FlexBasis,
    grow: Float,
    shrink: Float,
    min_size: Maybe<Int>,
    max_size: Maybe<Int>,
    align_self: Maybe<AlignItems>,
};
```

| 메서드 | 효과 |
| --- | --- |
| `FlexLayout.row() -> FlexLayout` | 기본 정렬과 줄바꿈 없음이 적용된 행 방향 flex 컨테이너 생성 |
| `FlexLayout.column() -> FlexLayout` | 열 방향 flex 컨테이너 생성 |
| `.wrap(w: FlexWrap) -> FlexLayout` | 단일 행 또는 줄바꿈 flex 행 동작 제어 |
| `.justify(j: JustifyContent) -> FlexLayout` | 주축(main axis)을 따라 남은 공간 분배 |
| `.align_items(a: AlignItems) -> FlexLayout` | 항목의 기본 교차축(cross-axis) 정렬 설정 |
| `.align_content(ac: AlignContent) -> FlexLayout` | 교차축을 따라 줄바꿈된 행들 분배 |
| `.gap(n: Int) -> FlexLayout` | 인접 항목 사이의 셀 단위 간격 설정 |
| `.compute(&self, container: Rect, items: &List<FlexItem>) -> List<Rect>` | 모든 항목에 대해 배치된 사각형 계산 |
| `FlexItem.new() -> FlexItem` | 기본 항목 생성 (`Auto` basis, `grow: 0.0`, `shrink: 1.0`) |
| `.grow(f: Float) -> FlexItem` | flex-grow 가중치 설정 |
| `.shrink(f: Float) -> FlexItem` | flex-shrink 가중치 설정 |
| `.fixed(n: Int) -> FlexItem` | `FlexBasis.Fixed(n)` 설정 |
| `.percentage(p: Int) -> FlexItem` | `FlexBasis.Percentage(p)` 설정 |
| `.min(n: Int) -> FlexItem` | 최소 주축 크기 설정 |
| `.max(n: Int) -> FlexItem` | 최대 주축 크기 설정 |
| `.align(a: AlignItems) -> FlexItem` | 이 항목의 교차축 정렬 재정의 |

## Grid 레이아웃 {#grid-layout}

```verum
public type GridTrack is
    | Fixed(Int)
    | Fr(Float)
    | MinMax(Int, Int)
    | Auto;

public type GridLayout is {
    columns: List<GridTrack>,
    rows: List<GridTrack>,
    column_gap: Int,
    row_gap: Int,
};
```

| 메서드 | 효과 |
| --- | --- |
| `GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout` | 명시적 열 및 행 트랙으로 그리드 생성 |
| `.column_gap(gap: Int) -> GridLayout` | 열 사이 셀 간격 설정 (`>= 0`으로 제한) |
| `.row_gap(gap: Int) -> GridLayout` | 행 사이 셀 간격 설정 (`>= 0`으로 제한) |
| `.gap(gap: Int) -> GridLayout` | 열과 행 간격을 모두 설정 (`>= 0`으로 제한) |
| `.compute(&self, area: &Rect) -> List<List<Rect>>` | 트랙을 계산하여 `[row][column]`으로 인덱싱되는 2차원 그리드 반환 |

## 단축 함수 {#shortcuts}

모든 편의 헬퍼는 `core.term.layout.shortcuts`에 있으며 `core.term.layout`에서 다시 내보내집니다. `equal_columns`는 열 사이에 1셀 간격을 적용하고, `equal_rows`는 간격을 적용하지 않습니다.

```verum
mount core.term.layout.shortcuts.*;

public fn header_body_footer(area: Rect, header_h: Int, footer_h: Int) -> (Rect, Rect, Rect);
public fn sidebar_main(area: Rect, sidebar_width: Int) -> (Rect, Rect);
public fn centered(area: Rect, width: Int, height: Int) -> Rect;
public fn equal_columns(area: Rect, n: Int) -> List<Rect>;
public fn equal_rows(area: Rect, n: Int) -> List<Rect>;
public fn percentage_split(area: Rect, percentages: &List<Int>) -> List<Rect>;
public fn percentage_rows(area: Rect, percentages: &List<Int>) -> List<Rect>;
```

## 반응형 {#responsive}

`Breakpoint`는 `public min_width: Int`와 `public name: Text`를 담는 레코드이며(`PartialEq`, `Eq`, `Clone` 및 `Debug`를 구현), 4개의 표준 티어는 애플리케이션이 그 옆에 사용자 정의 브레이크포인트를 함께 정의할 수 있도록 모듈 상수로 제공됩니다. `core.term.layout`은 `Breakpoint`, `MOBILE`, `TABLET`, `DESKTOP`, `WIDE`, `current_breakpoint`, `responsive`를 다시 내보내고, `matches_breakpoint`와 `responsive4`는 `core.term.layout.responsive`에서 가져옵니다.

```verum
public type Breakpoint is { public min_width: Int, public name: Text };

public const MOBILE:  Breakpoint = Breakpoint { min_width:   0, name: "mobile"  };
public const TABLET:  Breakpoint = Breakpoint { min_width:  80, name: "tablet"  };
public const DESKTOP: Breakpoint = Breakpoint { min_width: 120, name: "desktop" };
public const WIDE:    Breakpoint = Breakpoint { min_width: 160, name: "wide"    };

public fn current_breakpoint(width: Int) -> Breakpoint;
public fn matches_breakpoint(width: Int, bp: &Breakpoint) -> Bool;
public fn responsive<T>(width: Int, mobile: T, tablet: T, desktop: T) -> T;
public fn responsive4<T>(width: Int, mobile: T, tablet: T, desktop: T, wide: T) -> T;
```

임계값은 `mobile < 80 ≤ tablet < 120 ≤ desktop < 160 ≤ wide`입니다. 가장 넓은 경계는 160열이며, `current_breakpoint`는 가장 넓은 기준부터 내려가며 `min_width`와 비교합니다.
