---
sidebar_position: 4
title: "API リファレンス — スタイル"
description: "Color、Rgb、Hsl、Style、Modifier、Theme、ColorProfile のスタイル API リファレンス。"
locale: "ja"
canonicalId: "stdlib/term/reference/api-style"
canonicalSha256: "9b56c44cd66d4ec4"
slug: "/ja/docs/stdlib/term/reference/api-style"
status: regression-only
status_detail: "インタプリタ環境下で core-tests/term/style/color はリグレッションテストのみがカバーされており、modifier、theme、profile スイートは未検証のままとなっています。"
---

# API リファレンス — スタイルとカラー {#api-reference-style-color}

すべての型は `core.term.style` に定義されています。ガイド付きの説明は[スタイリングとテーマ](../guides/styling-theming.md)を参照してください。

## クイックスタート {#quick-start}

16 進カラーをパースし、RGB と HSL を相互変換し、知覚的輝度を計算して、カラーグラデーションを構築します：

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
    | FromHsl(Hsl);             // レンダリング時に Rgb へ変換
```

16 色の ANSI カラーは `Base16(Int)` インデックスではなく**バリアント**です。`Color.DarkRed` はインデックスを表す定数ではなくコンストラクタです。また `Lab` アームも存在しません。`Lab` は知覚的な色処理のために `Rgb.to_lab()` から取得する別の型であり、ターミナルに描画を指示する色ではありません。

| 標準 ANSI カラー | 明色バリアント |
| --- | --- |
| `Color.Black`, `Color.DarkRed`, `Color.DarkGreen`, `Color.DarkYellow`, `Color.DarkBlue`, `Color.DarkMagenta`, `Color.DarkCyan`, `Color.Grey` | `Color.DarkGrey`, `Color.Red`, `Color.Green`, `Color.Yellow`, `Color.Blue`, `Color.Magenta`, `Color.Cyan`, `Color.White` |

### `Rgb` および `Hsl` のメソッド {#rgb-and-hsl-methods}

| 型 | メソッド | シグネチャ |
| --- | --- | --- |
| `Rgb` | `new` | `Rgb.new(r: UInt8, g: UInt8, b: UInt8) -> Rgb` |
| `Rgb` | `from_hex` | `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>`（`"#RRGGBB"` または `"RRGGBB"`） |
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
| `Hsl` | `new` | `Hsl.new(h: Float, s: Float, l: Float) -> Hsl`（`h` は `[0, 360)`、`s`/`l` は `[0, 1]`） |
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

API サーフェスは次のとおりです。

```text
Style.DEFAULT                                  // すべて None / 空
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
    .patch(other: Style) -> Style              // マージ。`other` が優先
    .has_modifier(modifier: Modifier) -> Bool
    .has_fg() -> Bool
    .has_bg() -> Bool
```

`Style` は `PartialEq`、`Eq`、および `Default` を実装しています。OSC 8 ハイパーリンクは `Style` ではなく、`core.term.style.hyperlink` を介して `TextSpan` に付与されます。下記の[ハイパーリンク](#hyperlinks)を参照してください。

## `Modifier` {#modifier}

```verum
public type Modifier is { bits: UInt16 };
```

`Modifier` は `PartialEq` と `Eq` を実装しています。定数: `Modifier.NONE`、`Modifier.BOLD`、`Modifier.DIM`、`Modifier.ITALIC`、`Modifier.UNDERLINED`、`Modifier.SLOW_BLINK`、`Modifier.RAPID_BLINK`、`Modifier.REVERSED`、`Modifier.HIDDEN`、`Modifier.CROSSED_OUT`、`Modifier.OVERLINED`、`Modifier.DOUBLE_UNDERLINED`、`Modifier.CURLY_UNDERLINED`。

| メソッド | シグネチャ |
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

| メソッド | シグネチャ |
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

`adapt_color` は CIELAB 知覚距離を用いて対象プロファイル内で表現可能な最も近い色を探索します。TrueColor 入力を 16 色環境へフォールバックする際に最適な選択肢です。`core.term.style.profile`（および `core.term.style`）では、スタンドアロンの `Rgb` ヘルパー関数 `darken`、`lighten`、`lerp_color`、`gradient` もエクスポートされています。

## テキストビルダー DSL {#text-builder-dsl}

スパンの型は **`TextSpan`**（`core/term/widget/paragraph.vr`）です。単なる `Span` はまったく別の型（`core.meta` のマクロ衛生スパン）であり、ここで省略形として記述することはできません。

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

:::note{title="スパンのスタイルを検査する"}
`Style` と `Modifier` のフィールドは非公開です。スパンの解決済みスタイルは、公開クエリメソッド `has_modifier` と `has_fg` を通じて検査します。

```text
bold("x").style()           has_modifier(Modifier.BOLD)=true   has_fg()=false
green("x").style()          has_modifier(Modifier.BOLD)=false  has_fg()=true
TextSpan.raw("x").style()   has_modifier(Modifier.BOLD)=false  has_fg()=false
```

`bold` は前景色なしで `Modifier.BOLD` を設定し、`green` は修飾子なしで前景色を設定し、`TextSpan.raw` はどちらも設定しません。
:::

## カラーユーティリティ {#color-utilities}

```verum
mount core.term.style.color_utils.*;

public fn hex(h: Text) -> Color;
public fn rgb(r: Int, g: Int, b: Int) -> Color;
public fn gray(brightness: Int) -> Color;
public fn hex_gradient(from_hex: Text, to_hex: Text, steps: Int) -> List<Color>;
```

`hex` は `"#RRGGBB"` または `"RRGGBB"` を受け付け、無効な入力の場合は `Color.White` にフォールバックします（パニックしません）。`hex_gradient` は無効な端点文字列を白として扱い、`List<Color>` を返します。

## ハイパーリンク {#hyperlinks}

`core.term.style.hyperlink` は OSC 8 ターミナルハイパーリンクを提供し、`TextSpan` に `fn hyperlink(self, uri: Text) -> HyperlinkSpan` を拡張します。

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

`write_hyperlink` は `is_safe_uri_for_osc` で `uri` を検証し、C0 制御バイト（`< 0x20`）または DEL（`0x7F`）が含まれる場合は `IoErrorKind.InvalidInput` を返して、OSC 8 シーケンスの意図しない途中終了を防ぎます。
