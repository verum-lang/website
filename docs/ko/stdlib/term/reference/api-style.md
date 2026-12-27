---
sidebar_position: 4
title: "API 레퍼런스 — 스타일"
description: "Color, Rgb, Hsl, Style, Modifier, Theme, ColorProfile 레퍼런스입니다."
locale: "ko"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "9b56c44cd66d4ec4"
slug: "/ko/docs/stdlib/term/reference/api-style"
status: regression-only
status_detail: "인터프리터 환경에서 core-tests/term/style/color는 회귀 테스트 전용 커버리지를 갖추고 있으며, modifier, theme, profile 스위트는 미검증 상태입니다."
---

# API 레퍼런스 — 스타일 및 색상 {#api-reference-style-color}

모든 타입은 `core.term.style`에 정의되어 있습니다. 단계별 안내는 [스타일링 및 테마](../guides/styling-theming.md)를 참고하십시오.

## 빠른 시작 {#quick-start}

16진수(hex) 색상을 파싱하고, RGB와 HSL 간 변환을 수행하며, 지각적 휘도(perceptual luminance)를 계산하고 색상 그라데이션을 생성합니다:

```verum
mount core.term.style.{Color, Hsl, Rgb};

fn main() {
    let brand = Rgb.from_hex(&"#1e88e5").unwrap();
    let hsl: Hsl = brand.to_hsl();
    let back = hsl.to_rgb();
    let grad = Rgb.gradient(brand, Rgb.new(255_u8, 255_u8, 255_u8), 4);
    let _c = Color.TrueColor(back);
    assert_eq(grad.len(), 4);
    assert(brand.luminance() > 0.0);
    print(f"term style ok: ansi256={brand.to_ansi256()}, steps={grad.len()}\n");
}
```

## `Color` {#color}

```verum
public type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)              // 0..255
    | TrueColor(Rgb)
    | FromHsl(Hsl);             // 렌더링 시 Rgb로 변환됨
```

16개의 ANSI 색상은 `Base16(Int)` 인덱스가 아니라 **배리언트**입니다. 즉, `Color.DarkRed`는 인덱스를 나타내는 상수가 아니라 생성자입니다. `Lab` 배리언트도 존재하지 않습니다. `Lab`은 지각적 색상 계산을 위해 `Rgb.to_lab()`을 통해 얻는 별도의 타입이며, 터미널에 직접 렌더링을 요청하는 색상이 아닙니다.

| 표준 ANSI 색상 | 밝은 / 연한 배리언트 |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### `Rgb` 및 `Hsl` 메서드 {#rgb-and-hsl-methods}

| 타입 | 메서드 | 시그니처 |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (`"#RRGGBB"` 또는 `"RRGGBB"`) |
| `Rgb` | `to_lab` | `fn to_lab(&self) -> Lab` |
| `Rgb` | `to_hsl` | `fn to_hsl(&self) -> Hsl` |
| `Rgb` | `lighten` | `fn lighten(&self, factor: Float) -> Rgb` |
| `Rgb` | `darken` | `fn darken(&self, factor: Float) -> Rgb` |
| `Rgb` | `lerp` | `fn lerp(&self, other: &Rgb, t: Float) -> Rgb` |
| `Rgb` | `gradient` | `Rgb.gradient(from: Rgb, to: Rgb, steps: Int) -> List<Rgb>` |
| `Rgb` | `perceptual_distance` | `fn perceptual_distance(&self, other: &Rgb) -> Float` |
| `Rgb` | `to_ansi256` | `fn to_ansi256(&self) -> Int` |
| `Rgb` | `to_base16` | `fn to_base16(&self) -> Color` |
| `Rgb` | `luminance` | `fn luminance(&self) -> Float` |
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl` (`h`는 `[0, 360)`, `s`/`l`은 `[0, 1]`) |
| `Hsl` | `to_rgb` | `fn to_rgb(&self) -> Rgb` |
| `Hsl` | `from_rgb` | `Hsl.from_rgb(rgb: &Rgb) -> Hsl` |

## `Style` {#style}

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

API 표면은 다음과 같습니다:

```text
Style.DEFAULT                                  // 모두 None / 비어 있음
Style.new() -> Style
Style.reset() -> Style                         // fg/bg/underline_color = Some(Color.Reset)
    .fg(color: Color) -> Style
    .bg(color: Color) -> Style
    .underline_color(color: Color) -> Style
    .bold()            .dim()          .italic()
    .underlined()      .slow_blink()   .rapid_blink()
    .reversed()        .hidden()       .crossed_out()
    .overlined()       .double_underlined() .curly_underlined()
    .not_bold()        .not_dim()      .not_italic()    .not_underlined()
    .patch(other: Style) -> Style              // 병합; `other`가 우선함
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style`은 `PartialEq`, `Eq` 및 `Default`를 구현합니다. OSC 8 하이퍼링크는 `Style`이 아니라 `core.term.style.hyperlink`를 통해 `TextSpan`에 연결됩니다. 아래의 [하이퍼링크](#hyperlinks)를 참고하십시오.

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier`는 `PartialEq`와 `Eq`를 구현합니다. 상수: `Modifier.NONE`, `Modifier.BOLD`, `Modifier.DIM`, `Modifier.ITALIC`, `Modifier.UNDERLINED`, `Modifier.SLOW_BLINK`, `Modifier.RAPID_BLINK`, `Modifier.REVERSED`, `Modifier.HIDDEN`, `Modifier.CROSSED_OUT`, `Modifier.OVERLINED`, `Modifier.DOUBLE_UNDERLINED`, `Modifier.CURLY_UNDERLINED`.

| 메서드 | 시그니처 |
| --- | --- |
| `new` | `Modifier.new() -> Modifier` |
| `union` | `fn union(self, other: Modifier) -> Modifier` |
| `intersection` | `fn intersection(self, other: Modifier) -> Modifier` |
| `difference` | `fn difference(self, other: Modifier) -> Modifier` |
| `symmetric_difference` | `fn symmetric_difference(self, other: Modifier) -> Modifier` |
| `insert` | `fn insert(self, other: Modifier) -> Modifier` |
| `remove` | `fn remove(self, other: Modifier) -> Modifier` |
| `contains` | `fn contains(&self, flag: Modifier) -> Bool` |
| `is_empty` | `fn is_empty(&self) -> Bool` |


## `Theme` {#theme}

```verum
// 모든 역할은 `Color`가 아니라 완전한 `Style`입니다. 각 역할은 전경색,
// 배경색, 밑줄 색상 및 수정자를 함께 담고 있으므로, 테마는 하나의 필드에서
// "흐린 텍스트는 어두운 회색 기울임꼴"처럼 표현할 수 있습니다.
public type Theme is {
    // 표면(Surfaces)
    surface: Style, surface_dim: Style, on_surface: Style,
    // 대화형 요소(Interactive)
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // 시맨틱 상태(Semantic)
    error: Style, warning: Style, success: Style, info: Style,
    // 테두리(Borders)
    border: Style, border_focused: Style, divider: Style,
    // 텍스트 강조(Text emphasis)
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // 선택 영역(Selection)
    selection: Style, cursor: Style,
};
```

`surface_alt`, `muted` 또는 `accent` 필드는 없습니다. 가장 가까운 이름은 각각 `surface_dim`, `text_muted`, `primary`이며, `on_*` 역할은 색이 채워진 배경 위에 무엇을 그릴지 지정합니다. 이는 3개 이름 팔레트로는 표현할 수 없었던 조합입니다.

| 메서드 | 시그니처 |
| --- | --- |
| `dark` | `Theme.dark() -> Theme` |
| `light` | `Theme.light() -> Theme` |
| `auto_detect` | `Theme.auto_detect(bg_color: Maybe<Rgb>) -> Theme` |
| `role` | `fn role(&self, name: &Text) -> Style` |


## `ColorProfile` {#colorprofile}

```verum
public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;

public fn adapt_color(color: Color, profile: ColorProfile) -> Color;
```

`adapt_color`는 CIELAB 지각 거리를 사용하여 대상 프로파일에서 가장 가까운 표현 가능한 색상을 찾습니다. 이는 트루컬러 입력을 16색 환경으로 폴백할 때 적합한 선택입니다. `core.term.style.profile`(및 `core.term.style`)은 독립형 `Rgb` 헬퍼인 `darken`, `lighten`, `lerp_color`, `gradient`도 내보냅니다.

## 텍스트 빌더 DSL {#text-builder-dsl}

스팬 타입은 **`TextSpan`**(`core/term/widget/paragraph.vr`)입니다. 수식어 없는 `Span`은 전혀 다른 타입(`core.meta`의 매크로 위생 스팬)이므로 여기에 작성하는 것은 단축 표기가 아닙니다.

```verum
mount core.term.style.text_builder.*;

public fn bold(text: Text) -> TextSpan;
public fn italic(text: Text) -> TextSpan;
public fn dim(text: Text) -> TextSpan;
public fn underlined(text: Text) -> TextSpan;
public fn crossed_out(text: Text) -> TextSpan;
public fn reversed(text: Text) -> TextSpan;

public fn fg(text: Text, color: Color) -> TextSpan;
public fn bg(text: Text, color: Color) -> TextSpan;
public fn red(text: Text) -> TextSpan;
public fn green(text: Text) -> TextSpan;
public fn blue(text: Text) -> TextSpan;
public fn yellow(text: Text) -> TextSpan;
public fn cyan(text: Text) -> TextSpan;
public fn magenta(text: Text) -> TextSpan;
public fn white(text: Text) -> TextSpan;
public fn grey(text: Text) -> TextSpan;
```

:::note{title="스팬 스타일 검사"}
`Style`과 `Modifier`는 필드를 비공개(private)로 유지합니다. 스팬의 해석된 스타일은 공개 조회 메서드인 `has_modifier`와 `has_fg`를 통해 확인하십시오:

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold`는 전경색 없이 `Modifier.BOLD`를 설정하고, `green`은 수정자 없이 전경색을 설정하며, `TextSpan.raw`는 둘 다 설정하지 않습니다.
:::

## 색상 유틸리티 {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex`는 `"#RRGGBB"` 또는 `"RRGGBB"` 형식을 받으며 잘못된 입력에 대해서는 패닉 없이 `Color.White`로 폴백합니다. `hex_gradient`는 잘못된 끝점 문자열을 기본값인 흰색으로 처리하고 `List<Color>`를 반환합니다.

## 하이퍼링크 {#hyperlinks}

`core.term.style.hyperlink`는 OSC 8 터미널 하이퍼링크를 제공하며 `TextSpan`을 `fn hyperlink(self, uri: Text) -> HyperlinkSpan`으로 확장합니다:

```verum
public type HyperlinkSpan is {
    span: TextSpan,
    uri: Text,
};

public fn is_safe_uri_for_osc(uri: &Text) -> Bool;
public fn write_hyperlink(
    writer: &mut (dyn EscapeWriter),
    uri: &Text,
    text: &Text,
) -> IoResult<()>;
```

`write_hyperlink`는 `is_safe_uri_for_osc`로 `uri`를 검증하며, C0 제어 바이트(`< 0x20`) 또는 DEL(`0x7F`)이 포함된 경우 `IoErrorKind.InvalidInput`을 반환하여 OSC 8 시퀀스가 조기에 종료되는 것을 방지합니다.
