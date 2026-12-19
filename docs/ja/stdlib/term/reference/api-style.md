---
sidebar_position: 4
title: "API リファレンス — スタイル"
description: "Color、Rgb、Hsl、Style、Modifier、Theme、ColorProfile のスタイル API リファレンス。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "d90eb992974f41db"
slug: "/ja/docs/stdlib/term/reference/api-style"
---

# API リファレンス — スタイルとカラー {#api-reference-style-color}

すべての型は `core.term.style` に定義されています。ガイド付きの説明は[スタイリングとテーマ](../guides/styling-theming.md)を参照してください。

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
    | FromHsl(Hsl);             // レンダリング時に Rgb へ変換
```

16 色の ANSI カラーは `Base16(Int)` インデックスではなく**バリアント**です。`Color.DarkRed` はインデックスを表す定数ではなくコンストラクタです。また `Lab` アームも存在しません。`Lab` は知覚的な色処理のために `Rgb.to_lab()` から取得する別の型であり、ターミナルに描画を指示する色ではありません。

| | |
|---|---|
| `// よく使う定数` |  |
| `Color.Black  Color.DarkRed` |  |
| `Color.DarkGreen  Color.DarkYellow` |  |
| `Color.DarkBlue Color.DarkMagenta Color.DarkCyan  Color.Grey` |  |
| `Color.DarkGrey Color.Red` |  |
| `Color.Green` |  |
| `Color.Yellow` |  |
| `Color.Blue` |  |
| `Color.Magenta  Color.Cyan` |  |
| `Color.White` |  |

```verum
Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" または "RRGGBB"

Hsl.new(h: Float, s: Float, l: Float) -> Hsl    // h は [0,360]、s/l は [0,1]
Hsl.to_rgb(&self) -> Rgb
Hsl.lighten(&self, f: Float) -> Hsl
Hsl.darken(&self, f: Float) -> Hsl
```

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

API サーフェスは次のとおりです。

```text
Style.DEFAULT                                 // すべて None / 空
Style.new() -> Style
    .fg(c: Color) -> Self
    .bg(c: Color) -> Self
    .underline_color(c: Color) -> Self
    .bold()       .italic()     .dim()
    .underlined() .reversed()   .crossed_out()
    .not_bold()   .not_italic() .not_underlined()   // sub_modifier セット
    .has_modifier(m: Modifier) -> Bool
    .patch(other: Style) -> Style             // マージ。`other` が優先
    .hyperlink(url: &Text) -> Self
```

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

| | |
|---|---|
| `Modifier.NONE` |  |
| `Modifier.BOLD` |  |
| `Modifier.DIM` |  |
| `Modifier.ITALIC` |  |
| `Modifier.UNDERLINED` |  |
| `Modifier.DOUBLE_UNDERLINED Modifier.CURLY_UNDERLINED` |  |
| `Modifier.SLOW_BLINK` |  |
| `Modifier.RAPID_BLINK` |  |
| `Modifier.REVERSED` |  |
| `Modifier.HIDDEN` |  |
| `Modifier.CROSSED_OUT` |  |
| `Modifier.OVERLINED` |  |
| `fn contains(&self, m: Modifier) -> Bool` |  |
| `fn union(&self, m: Modifier)` |  |
| `-> Modifier` |  |
| `fn intersect(&self, m: Modifier) -> Modifier` |  |
| `fn difference(&self, m: Modifier) -> Modifier` |  |


## `Theme` {#theme}

```verum
// すべてのロールは `Color` ではなく完全な `Style` です。各ロールは前景色、背景色、
// 下線色、修飾子をまとめて保持するため、テーマは 1 つのフィールドで
// 「ミュートされたテキストは薄暗いグレーのイタリック」といった指定ができます。
public type Theme is {
    // サーフェス
    surface: Style, surface_dim: Style, on_surface: Style,
    // インタラクティブ
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // セマンティック
    error: Style, warning: Style, success: Style, info: Style,
    // ボーダー
    border: Style, border_focused: Style, divider: Style,
    // テキスト強調
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // 選択
    selection: Style, cursor: Style,
};
```

`surface_alt`、`muted`、`accent` といったフィールドはありません。近い名前は `surface_dim`、`text_muted`、`primary` であり、`on_*` ロールは色付き背景の**上に**何を描画するかを指定します。これは 3 つの名前のパレットでは表現できない組み合わせです。

| | |
|---|---|
| `Theme.dark()  -> Theme` |  |
| `Theme.light() -> Theme` |  |


## `ColorProfile` {#colorprofile}

```verum
public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;

public fn adapt_color(c: Color, profile: ColorProfile) -> Color;
```

`adapt_color` は CIELAB 知覚距離を用いて対象プロファイル内で表現可能な最も近い色を探索します。TrueColor 入力を 16 色環境へフォールバックする際に最適な選択肢です。

## テキストビルダー DSL {#text-builder-dsl}

スパンの型は **`TextSpan`**（`core/term/widget/paragraph.vr`）です。単なる `Span` はまったく別の型（`core.meta` のマクロ衛生スパン）であり、ここで省略形として記述することはできません。

```verum
mount core.term.style.text_builder.*;

bold(t: Text) -> TextSpan
italic(t: Text) -> TextSpan
dim(t: Text) -> TextSpan
underlined(t: Text) -> TextSpan
crossed_out(t: Text) -> TextSpan
reversed(t: Text) -> TextSpan

fg(t: Text, c: Color) -> TextSpan       bg(t: Text, c: Color) -> TextSpan
red(t: Text) -> TextSpan    green(t: Text) -> TextSpan    blue(t: Text) -> TextSpan
yellow(t: Text) -> TextSpan cyan(t: Text) -> TextSpan     magenta(t: Text) -> TextSpan
white(t: Text) -> TextSpan  grey(t: Text) -> TextSpan
```

:::note{title="インタプリタのスタイル制御"}
記録されているコントロールでは、修飾子の変更、前景色、およびスタイルなしの生スパンが明確に区別されます。

```text
bold("x")            add_modifier.bits=1  has_fg=false
green("x")           add_modifier.bits=0  has_fg=true
TextSpan.raw("x")    add_modifier.bits=0  has_fg=false
Modifier.BOLD.bits=1
```

何もせず解決するだけのヘルパーであれば 3 つすべてに同じスタイルを与えてしまいますが、`bold` は厳密に `Modifier.BOLD` のみを設定して色を設定せず、`green` は色のみを設定して修飾子を設定せず、`raw` はどちらも設定しません。
:::

## カラーユーティリティ {#color-utilities}

```verum
mount core.term.style.color_utils.*;

fn hex(s: &Text) -> Color               // 解析エラー時はパニック
fn hex_gradient(a: &Text, b: &Text, steps: Int) -> List<Rgb>
```
