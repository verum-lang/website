---
sidebar_position: 4
title: 描画
description: セル、バッファ、差分計算、同期出力 — 1 つのフレームが端末バイト列になるまで。
locale: "ja"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/ja/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "core.term.render の概念ガイドです。core-tests/term/render/viewport およびヘッドレス Buffer へのウィジェットレンダリングはインタプリタ下で通過しています（partial）が、core-tests/term/render/{diff, graphics} は未検証のままです。"
---

# 描画 {#rendering}

`Frame` は `Buffer` への書き込み専用ビューです。`Buffer` は `y * width + x` でインデックス付けされたフラットな `List<RenderCell>` です（`core.term.render` は `RenderCell` を `Cell` として再エクスポートします）。各セルには拡張書記素クラスタ（UTF-8 テキスト）とその `Style` が格納されます。

```verum
public type RenderCell is {
    grapheme: Text,    // UAX #29 拡張クラスタ（例: "a", "ñ", "漢"）
    style:    Style,
    skip:     Bool,    // 全角クラスタの 2 番目のセル
};
```

## クイックスタート {#quick-start}

ヘッドレスの `Buffer` を確保し、セル座標にスタイル付きテキストを書き込んで境界を検証します：

```verum
mount core.term.render.{Buffer};
mount core.term.style.{Style};

fn main() {
    let mut buf = Buffer.new(20, 4);
    buf.set_string(2, 1, &"Verum TUI", Style.new());
    assert_eq(buf.width(), 20);
    assert_eq(buf.height(), 4);
    assert(buf.in_bounds(2, 1));
    print(f"term render ok: {buf.width()}x{buf.height()}");
}
```

## ダブルバッファリング {#double-buffering}

`Terminal` は 2 つのバッファを所有します：

```mermaid
flowchart LR
    V[model.view] -->|write| Next["next: Buffer"]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T["端末バイト列"]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev["prev: Buffer"]
```

* `model.view(frame)` が `next` を埋めます。
* `flush_diff` は `prev` と `next` をセル単位で走査し、実際の端末上で `prev → next` へ遷移するための最小限のエスケープシーケンスを出力します。
* バッファがスワップされ、古い `next` が新しい `prev` になります。

直接描画を行うモデルの場合は、`terminal.begin_frame()?` を呼び出して描画バッファをクリアし、端末のリサイズを反映させます。ビューに `terminal.frame_mut()` を渡し、その後 `terminal.present()?` を呼び出して変更を書き出し、要求されたカーソル位置を適用します。`terminal.draw(callback)` はこれらと同じ 3 つのステップを実行します。

`terminal.init()?` の後、`terminal.restore()` を呼び出すとカーソルが復元され、代替画面から戻り、元の入力設定が復元されます。復元処理は取得済みの各ステップを実行し、最初の I/O エラーを返します。エラー発生後に再試行できます。すでに成功した復元を再度呼び出しても端末出力は発生しません。

## 差分アルゴリズム {#diff-algorithm}

`flush_diff` には 3 つの高速パスがあります：

| 高速パス | トリガー | 出力バイト列 |
|---|---|---|
| **行スキップ** | `prev` と `next` で行全体が等しい | 0 |
| **自然な前進** | 次のセルが `(cursor_x + 1, cursor_y)` | 0（セルのみ） |
| **単一 CUF/CUB** | 同一行内での水平移動 | `ESC [ n C` または `ESC [ n D` |
| フォールバック | その他のあらゆる移動 | 絶対座標 `CUP (y;x)` |

スタイル遷移は結合されます。同じスタイルを持つ連続したセルは 1 つの SGR シーケンスを共有します。修飾子が*解除*される場合（例：太字から非太字への遷移）、アルゴリズムは `CSI 0 m` を出力してリセットしてからターゲットのスタイルを再設定します。ほとんどの端末には 1 バイトの「太字解除」SGR がないためです。

## 同期出力（Mode 2026） {#synchronized-output-mode-2026}

フレーム全体が次のようにラップされます：

```
ESC [ ? 2026 h   (同期更新の開始)
 … すべての差分 …
ESC [ ? 2026 l   (終了)
```

対応端末はシーケンス全体をバッファリングし、アトミックにコミットするか古いフレームのまま維持するため、ティアリングが発生しません。非対応端末は DECSET/DECRST プライベートモードシーケンス（`?2026h` / `?2026l`）を無視し、最初から存在しなかったかのように描画します。

## セル幅（Unicode） {#cell-widths-unicode}

`RenderCell.width()`（`Cell.width()` としても利用可能）は `grapheme_width()` によって計算されます。これは UAX #11 と UTS #51 を近似したものです：

* **0 列** — 結合記号（Mn/Me、多くの用字系）、ZWJ、異体字セレクタ、BiDi 制御文字、ソフトハイフン。
* **2 列** — East Asian Wide / Fullwidth、CJK 統合漢字、ハングル音節文字、Extended_Pictographic。
* **絵文字表示の上書き** — 絵文字ベース + `U+FE0F`（VS16）は強制的に 2 列になります。絵文字ベース + `U+FE0E`（VS15）は 1 列に戻ります。
* **国旗** — クラスタ内で隣接する 2 つの地域指標記号（Regional Indicator Symbol）は、合わせて 2 列として描画されます。

全角クラスタは隣接する 2 つのセルを占有します。2 番目のセルには `skip` がマークされ、差分レンダラが半端なグリフの断片を出力しないようにします。

## ビューポートモード {#viewport-modes}

```verum
// `core.term.render` から `Viewport`（`RenderViewport` のエイリアス）として再エクスポートされる
public type Viewport is
    | Fullscreen                       // 端末全体を占有
    | Inline { public height: Int }    // 下端 `height` 行、上部はスクロールバック
    | Fixed { public area: Rect };     // 埋め込み用の明示的な矩形
```

`core.term.render.viewport` は、フルスクリーン、インライン、および固定領域の描画ジオメトリをモデル化するために `Viewport`（`RenderViewport`）を定義しています。現在、`Terminal.new()` は常に `Fullscreen` を初期化し、`Terminal.enter()` は無条件で代替画面に入ります。インラインおよび固定領域のセッションは、`RawTerminal` と `Buffer` / `flush_diff` を用いて直接管理する必要があります。

## グラフィックスプロトコル {#graphics-protocols}

モジュール：`core.term.render.graphics`

```verum
public type GraphicsRenderer is protocol {
    fn render_image(&mut self, @noescape data: &[Byte], format: ImageFormat, area: Rect) -> IoResult<()>;
    fn clear_images(&mut self, area: Rect) -> IoResult<()>;
};

public fn create_graphics_renderer(
    caps: &TermCapabilities,
    w: &mut (dyn EscapeWriter),
) -> Heap<dyn GraphicsRenderer>;
```

`create_graphics_renderer` は次を自動選択します：

1. **Kitty グラフィックスプロトコル**（base64 APC、優先）
2. **Sixel** — RGB24 ピクセルを受け付けます。その他のフォーマットは、レンダラが制御シーケンスを書き込む前に `IoErrorKind.Unsupported` を返します。
3. **iTerm2 インライン画像**（OSC 1337）
4. **点字フォールバック**（U+2800..U+28FF、あらゆる環境で動作）

## パフォーマンス調整のポイント {#performance-knobs}

* **メモリ割り当て。** `Buffer.new(w, h)` はサイズ `w * h` の `List<RenderCell>` を 1 つ割り当てます。リサイズは稀です。フレームごとに使い捨ての `Buffer` を生成するのは避け、フレームのバッファをインプレースで変更してください。
* **スタイル適用の順序。** `buf.set_style(rect, style)` はすべてのセルにパッチを当てます。2 回目のパスを省くため、可能な限り `Buffer.set_string` や `RenderCell.set_char` にターゲットのスタイルを直接渡してください。
* **行スキップの感度。** アプリが毎フレームまったく同じ内容を描画する場合、行レベルの高速パスにより出力バイト数はゼロになり、ループはフレーム予算全体にわたって `poll` でブロックします。
