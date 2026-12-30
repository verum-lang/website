---
sidebar_position: 2
title: "스타일링 및 테마"
description: "16색 터미널을 위한 색상, 수정자(modifier), 테마 및 지각적 다운샘플링을 다룹니다."
locale: "ko"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/ko/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "core.term.style 가이드입니다. core-tests/term/style/color가 인터프리터에서 통과하며(partial), modifier, theme, profile 스위트와 네이티브 AOT 동등성은 별도의 검증이 필요합니다."
---

# 스타일링 및 테마 {#styling-themes}

Verum TUI의 모든 가시 픽셀은 `Style`을 가집니다:

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None`은 "주변 셀의 스타일을 사용함"을 의미합니다. 이를 통해 위젯이 자연스럽게 스타일을 상속하고, `Block` 테두리에는 한 스타일을, 내부 영역에는 다른 스타일을 사용할 수 있습니다.

## 빠른 시작 {#quick-start}

`Rgb.from_hex`로 24비트 16진수 색상을 파싱하고 스타일 속성이 적용된 값을 생성합니다:

```verum
mount core.term.style.{Color, Rgb, Style};

fn main() {
    let rgb = Rgb.from_hex(&"#1e90ff").unwrap();
    let style = Style.new().bold().italic().fg(Color.TrueColor(rgb));
    assert_eq(rgb.r, 30);
    assert_eq(rgb.g, 144);
    assert_eq(rgb.b, 255);
    let _s = style;
    print(f"term style ok: rgb({rgb.r},{rgb.g},{rgb.b})");
}
```

## 색상 {#colors}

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

### 16진수 파싱 {#parsing-hex}

```verum
// from_hex는 Maybe<Rgb>를 반환하므로 unwrap 또는 match를 사용하십시오. Result가 아닙니다.
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // 명시적 방식
style.fg(hex("1e90ff"))                            // 프렐류드 단축 함수
```

### 그라데이션 {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // 8등분된 List<Color>
```

## 수정자 {#modifiers}

터미널 속성의 비트셋(bitset)입니다:

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| 두 가지 표기법 | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | 단축 메서드 체이닝 |
| `Style.new().bold().underlined()` | 다른 형태는 없습니다: `add_modifier`는 메서드가 아니라 `Style`의 필드(FIELD)입니다 |

`add_modifier`는 켤 속성을, `sub_modifier`는 주변 스타일과 병합할 때 명시적으로 끌 속성을 지정합니다. 이미 굵게(bold) 설정된 블록 내부에서 일시적으로 bold를 해제할 때 유용합니다.

## 지각적 다운샘플링 {#perceptual-downsampling}

터미널의 `ColorProfile`은 시작 시 `TermCapabilities`로부터 한 번 감지되며
`Terminal.color_profile()`을 통해 노출됩니다. 사용자가 요청한 모든 색상
(24비트 RGB 포함)은 `adapt_color`를 통해 해당 프로파일로 낮춰집니다:

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["가장 가까운 팔레트 일치 항목"]
    N --> Out["Base16 / Ansi256 / 패스스루"]
```

CIELAB 단계가 중요한 이유는 RGB 유클리드 거리가 매우 어둡거나 채도가 높은 입력에서 색상 매칭을 심각하게 왜곡하기 때문입니다(시각적으로 동일한 두 색상이 RGB 공간에서는 멀리 떨어져 있을 수 있고, 전혀 다른 두 색상이 가까이 있을 수 있습니다). CIELAB은 지각적으로 거의 균일하도록 설계되었습니다.

:::caution{title="프로파일을 강제로 설정할 수 없습니다"}

`Terminal.new()`는 `detect_capabilities(...)`(`core/term/render/frame.vr`)로부터
`color_profile`을 자동 감지하며 게터인 `t.color_profile() -> ColorProfile`만
노출합니다. `set_color_profile` 세터는 없으므로 프로그램은 감지된 프로파일을
조회할 수는 있지만 `Terminal` 인스턴스에서 이를 재정의할 수는 없습니다.

개발 또는 테스트 중에는 사용하는 지점에서 색상을 낮춰야 합니다. 즉, `t.color_profile()`을 읽어 이에 맞는 팔레트를 직접 선택하거나, 대상 색 깊이에 맞게 구성한 `Style`을 통해 렌더링하십시오. 현재 터미널을 강제로 Base16 모드로 전환하는 기능은 제공되지 않습니다.

:::

## 테마 {#themes}

`Theme`은 시맨틱 역할에 색상을 할당합니다:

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

기본 제공 테마는 `Theme.dark()`와 `Theme.light()` 두 가지입니다. `Theme`의
20개 역할 필드는 모두 비공개(private)이며 `Theme`은 `PartialEq`를 구현하지
않으므로, 모델에서 현재 활성 극성(polarity)을 추적하고 `t.role(&name) -> Maybe<Style>`로
역할을 조회하십시오:

```verum
type Msg is ToggleTheme;

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        ToggleTheme => {
            self.is_dark = !self.is_dark;
            self.theme = if self.is_dark { Theme.dark() } else { Theme.light() };
            none()
        }
    }
}

fn view(&self, f: &mut Frame) {
    let t = &self.theme;
    let surface = t.role(&"surface").unwrap_or(Style.new());
    let border = t.role(&"border").unwrap_or(Style.new());
    let block = Block.new()
        .title("Dashboard")
        .borders(Borders.ALL)
        .style(surface)
        .border_style(border);
    f.render_widget(&block, f.size());
}
```

`Theme`의 역할 필드가 비공개이므로(공개 구조체 리터럴 생성자나 wither가 아직
노출되지 않음), `Color.TrueColor(Rgb.new(...))`를 사용해 `Style` 값으로
이루어진 자체 레코드로 사용자 지정 팔레트를 구성하십시오:

```verum
type BrandPalette is {
    public surface: Style,
    public primary: Style,
    public text: Style,
};

let corporate = BrandPalette {
    surface: Style.new().bg(Color.TrueColor(Rgb.new(18, 18, 24))),
    primary: Style.new().fg(Color.TrueColor(Rgb.new(0, 180, 216))),
    text:    Style.new().fg(Color.TrueColor(Rgb.new(230, 230, 240))),
};
```

## 텍스트 빌더 DSL {#the-text-builder-dsl}

인라인 스타일 구간을 작성할 때 반복적인 `Line.styled(...)` 구문을 생략할 수 있습니다:

생성자는 `Line.from(spans)`이며 `Line.new`는 존재하지 않습니다. 또한 스팬 타입은 `Span`이 아니라 `TextSpan`입니다.

```verum
mount core.term.style.text_builder.*;
mount core.term.widget.paragraph.{Line, TextSpan};

let line = Line.from([
    bold("Status: "),
    green("online"),
    TextSpan.raw(" ("),
    italic("3 peers"),
    TextSpan.raw(")"),
]);
```

`bold` / `green` / `italic` 헬퍼는 Tier 0에서 `TextSpan` 값을 반환합니다. 결과로 생성되는 수정자와 전경색에 대한 자세한 내용은 [텍스트 빌더 DSL](/ko/docs/stdlib/term/reference/api-style) 레퍼런스를 참고하십시오.

## 하이퍼링크 {#hyperlinks}

하이퍼링크는 `TextSpan.hyperlink(uri)`(`core.term.style.hyperlink`)를 통해 `TextSpan` 값에 연결하며 `HyperlinkSpan`을 반환합니다:

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

내부적으로 OSC 8을 사용합니다. OSC 8을 지원하지 않는 터미널은 이를 무시하고 텍스트를 그대로 렌더링합니다.
