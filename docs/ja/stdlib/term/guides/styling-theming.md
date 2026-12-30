---
sidebar_position: 2
title: スタイリングとテーマ
description: カラー、修飾子、テーマ、および 16 色端末向けの知覚的ダウンサンプリング。
locale: "ja"
canonicalId: "stdlib/term/guides/styling-theming"
canonicalSha256: "41fab901441cd7c5"
slug: "/ja/docs/stdlib/term/guides/styling-theming"
status: partial
status_detail: "core.term.style のガイドです。core-tests/term/style/color はインタプリタ下で通過しています（partial）が、modifier、theme、profile スイートおよびネイティブ AOT パリティには個別の検証が必要です。"
---

# スタイリングとテーマ {#styling-themes}

Verum TUI で表示されるすべてのピクセルは `Style` を持ちます：

```verum
public type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};
```

`None` は「周囲のセルのスタイルを使用する」ことを意味します。これによりウィジェットは自然にスタイルを継承でき、`Block` の枠線に 1 つのスタイルを使い、内部領域に別のスタイルを使うことができます。

## クイックスタート {#quick-start}

`Rgb.from_hex` で 24 ビット 16 進数カラーをパースし、スタイル属性の値を構築します：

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

## カラー {#colors}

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
    | FromHsl(Hsl);             // 描画時に Rgb に変換
```

16 種類の ANSI カラーは `Base16(Int)` のようなインデックスではなく**バリアント**です。`Color.DarkRed` はコンストラクタであり、インデックスを表す定数ではありません。`Lab` アームもありません。`Lab` は知覚処理のために `Rgb.to_lab()` を通じて得られる別の型であり、端末に描画を指示するカラーではありません。

### 16 進数文字列のパース {#parsing-hex}

```verum
// from_hex は Result ではなく Maybe<Rgb> を返すため、unwrap または match を使用します。
Color.TrueColor(Rgb.from_hex(&"#1e90ff").unwrap())     // 明示的
style.fg(hex("1e90ff"))                                // プレリュードのショートカット
```

### グラデーション {#gradients}

```verum
mount core.term.style.color_utils.hex_gradient;

let stops = hex_gradient("#0066ff", "#ff00aa", 8);   // 均等間隔の 8 色からなる List<Color>
```

## 修飾子 {#modifiers}

端末属性のビットセットです：

```
BOLD            DIM            ITALIC
UNDERLINED      DOUBLE_UNDERLINED    CURLY_UNDERLINED
SLOW_BLINK      RAPID_BLINK
REVERSED        HIDDEN
CROSSED_OUT     OVERLINED
```

| 2 通りの書き方 | |
|---|---|
| `Style.new().bold().italic().fg(Color.Yellow)` | 短縮記法 |
| `Style.new().bold().underlined()` | 他の形式はありません：`add_modifier` はメソッドではなく `Style` のフィールド（FIELD）です |

`add_modifier` は有効にする属性を指定し、`sub_modifier` は周囲のスタイルとマージするときに明示的に無効にする属性を指定します。すでに太字になっているブロック内で一時的に太字を解除したい場合などに便利です。

## 知覚的ダウンサンプリング {#perceptual-downsampling}

端末の `ColorProfile` は起動時に一度だけ `TermCapabilities` から検出され、`Terminal.color_profile()` 経由で公開されます。指定したカラーは（24 ビット RGB であってもすべて）`adapt_color` によってそのプロファイルにダウングレードされます：

```mermaid
flowchart LR
    RGB["Rgb(31,144,255)"] --> LAB["CIELAB L*a*b*"]
    LAB --> N["最近傍パレットの一致"]
    N --> Out["Base16 / Ansi256 / パススルー"]
```

CIELAB のステップが重要なのは、RGB ユークリッド距離では非常に暗い入力や彩度の高い入力に対して色検索が著しく不正確になるためです（視覚的に同じ色でも RGB 空間では遠く離れていたり、異なる色が近くに配置されていたりします）。CIELAB は知覚的にほぼ均等になるよう設計されています。

:::caution{title="プロファイルは強制できません"}

`Terminal.new()` は `detect_capabilities(...)`（`core/term/render/frame.vr`）から `color_profile` を自動検出し、ゲッターである `t.color_profile() -> ColorProfile` のみを公開します。`set_color_profile` セッターは存在しないため、プログラムはどのプロファイルが検出されたかを検査することはできますが、`Terminal` インスタンス上でプロファイルを上書きすることはできません。

開発やテストで色数を落としたい場合は、使用する側で対応してください。`t.color_profile()` を読み取って独自のパレットを選ぶか、ターゲットの色深度向けに構築した `Style` を通じて描画してください。端末を強制的に Base16 モードにすることは現在できません。

:::

## テーマ {#themes}

`Theme` はセマンティックな役割にカラーを割り当てます：

```verum
// すべての役割は `Color` ではなく完全な `Style` です。1 つの役割に前景色、
// 背景色、下線色、修飾子をまとめて持てるため、テーマは 1 つのフィールドで
// 「ミュートされたテキストは薄暗いグレーのイタリック」といった指定が可能です。
public type Theme is {
    // サーフェス
    surface: Style, surface_dim: Style, on_surface: Style,
    // インタラクティブ要素
    primary: Style, on_primary: Style, secondary: Style, on_secondary: Style,
    // セマンティック
    error: Style, warning: Style, success: Style, info: Style,
    // 枠線
    border: Style, border_focused: Style, divider: Style,
    // テキスト強調
    text: Style, text_dim: Style, text_muted: Style, text_highlight: Style,
    // 選択・カーソル
    selection: Style, cursor: Style,
};
```

`surface_alt`、`muted`、`accent` はありません。最も近い名前は `surface_dim`、`text_muted`、`primary` であり、`on_*` の役割は色付き背景の**上**に何を描画するかを表します（3 色だけのパレットでは表現できなかったペアリングです）。

組み込みのテーマは `Theme.dark()` と `Theme.light()` の 2 つです。`Theme` の全 20 個のロールフィールドは非公開であり、`Theme` は `PartialEq` を実装していません — モデル内でアクティブな極性を追跡し、`t.role(&name) -> Maybe<Style>` 経由でロールを参照してください：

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

`Theme` のロールフィールドは非公開であるため（公開の構造体リテラルコンストラクタや wither はまだ公開されていません）、`Color.TrueColor(Rgb.new(...))` を使って独自の `Style` 値のレコードとしてカスタムパレットを構築します：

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

## テキストビルダー DSL {#the-text-builder-dsl}

インラインのスタイル付きテキストの並びを作る際、`Line.styled(...)` のボイラープレートを省略できます：

コンストラクタは `Line.from(spans)` であり、`Line.new` はありません。また、スパンの型は `Span` ではなく `TextSpan` です。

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

`bold` / `green` / `italic` ヘルパーは Tier 0 で `TextSpan` 値を返します。[テキストビルダー DSL](/ja/docs/stdlib/term/reference/api-style) には、生成される修飾子と前景色に関する詳細が記載されています。

## ハイパーリンク {#hyperlinks}

ハイパーリンクは `TextSpan.hyperlink(uri)`（`core.term.style.hyperlink`）を通じて `TextSpan` 値に付与し、`HyperlinkSpan` を返します：

```verum
mount core.term.style.hyperlink;
mount core.term.widget.paragraph.TextSpan;

let link = TextSpan.styled("Verum", Style.new().fg(Color.Blue).underlined())
    .hyperlink("https://verum-lang.org");
```

内部では OSC 8 を使用します。OSC 8 をサポートしていない端末はこれを無視し、テキストをそのまま描画します。
