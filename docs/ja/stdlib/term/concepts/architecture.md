---
sidebar_position: 1
title: "アーキテクチャ"
description: "Verum TUI フレームワークの 7 層アーキテクチャと、その構成理由。"
locale: "ja"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "cc13e5c9a2acb32b"
slug: "/ja/docs/stdlib/term/concepts/architecture"
---

# アーキテクチャ {#architecture}

`core.term` は 7 つの層に分割されています。各層は単一の責務を持ち、下位の層のみに依存するため、プログラムに必要な抽象レベルから直接利用できます。

```mermaid
flowchart TB
    subgraph L6["Layer 6 — アプリケーションフレームワーク"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Layer 5 — ウィジェット"]
      W1["Block · Paragraph"]
      W2["List · Table · Tree"]
      W3["Canvas · Chart"]
      W4["Input · TextArea · Dropdown · Split"]
    end
    subgraph L4["Layer 4 — レイアウト"]
      Rect --> Constraint --> Flex --> Grid
    end
    subgraph L3["Layer 3 — レンダリング"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Layer 2 — スタイル"]
      Color --> Style --> Theme
    end
    subgraph L1["Layer 1 — イベント"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Layer 0 — Raw I/O"]
      Termios --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## 設計原則 {#design-principles}

1. **暗黙より具象化（Reification over magic）。** 副作用はランタイムによって解釈される値（`Command`、`Subscription`）として表現し、`update` を純粋に保ちます。
2. **言語機能を活用する。** フレームワークは `core.async`（チャネル、spawn、タイマー、キャンセル）および `core.sync`（アトミック、futex）の利用者であり、独自に再実装しません。
3. **一枚岩ではなく構成可能に。** ウィジェットは `render` メソッドを持つ素朴な型であり、レイアウトは `Rect` + 子要素から `List<Rect>` への純粋関数です。
4. **継承よりプロトコル。** `Widget`、`StatefulWidget`、`Styled`、`Shape` は小さなプロトコルであり、深いクラス階層をコンポジションで置き換えます。
5. **常に産業グレードの Unicode 対応。** カーソル移動と表示幅の単位には、UTF-8 バイトではなくあらゆる箇所で書記素クラスタを使用します。

## Layer 0 — Raw I/O {#layer-0-raw-i-o}

モジュール: `core.term.raw`

| ファイル | 責務 |
|---|---|
| `termios.vr` | macOS では libSystem、Linux では直接の端末 ioctl を通じた POSIX 端末状態の保存と復元 |
| `wincon.vr` | Windows Console Host / VT 有効化（`@ffi("kernel32")`） |
| `escape.vr` | `EscapeWriter` — CSI / OSC / DCS / SS3 ヘルパー |
| `screen.vr` | 代替スクリーンの開始・終了 |
| `cursor.vr` | カーソル形状 + 可視性 |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities` |
| `clipboard.vr` | OSC 52 設定・取得 |

`termios.vr` の libc 宣言は現在の実装上の依存です。`core/term/event/source.vr` でも libc の `poll` を宣言しています。ホストインタープリタのハンドラでは libc を使用できますが、生成される AOT 端末コードは[厳格なターゲット境界](/ja/docs/architecture/no-libc-architecture)（Linux では直接システムコール、macOS では許可された libSystem エントリポイント）に従う必要があります。この表は、生成された端末プログラムがすでに適合していることを証明するものではありません。

raw 層はメモリ割り当てを行わず、端末入力も読み取りません — バイト列を書き込むだけです。読み取りは Layer 1 の役割です。

## Layer 1 — イベント {#layer-1-events}

モジュール: `core.term.event`

小型のプッシュダウン FSM 入力パーサーが、バイトストリームを構造化イベント（`Event.Key`、`Event.Mouse`、`Event.Resize`、`Event.Paste`、`Event.FocusGained`、`Event.FocusLost`）へ変換します。フロントエンドは 2 つ用意されています。

* `EventStream` — 同期的、ブロッキングまたはタイムアウト付きポーリング。
* `AsyncEventStream` — `for await` 向けに `AsyncIterator` を実装。Linux と macOS では `select` アーム用の `next_event()` も提供します。

マウスイベントは既定で SGR Extended (1006) 形式で解析されます。パーサーは X10、Xterm normal、urxvt エンコーディングも解釈できます。

## Layer 2 — スタイルと色 {#layer-2-style-color}

モジュール: `core.term.style`

`Color` は `Base16 | Ansi256 | Rgb | Hsl | Lab` の直和型です。ターゲット端末の `ColorProfile` は起動時に一度検出され、`adapt_color()` は素朴な RGB ユークリッド距離ではなく CIELAB 知覚距離を用いて `Color` を端末の最良近似色へ変換するため、16 色シェルでも見かけの明るさと色相が保たれます。

テーマはファーストクラスです。`Theme` は生の色ではなく意味的ロール（`surface`、`primary`、`accent`、`error`、`success`、`muted`）を割り当てるため、アプリケーションは各ウィジェットに触れることなくテーマを差し替えるだけで実行時にダーク↔ライトを切り替えられます。

## Layer 3 — レンダリング {#layer-3-rendering}

モジュール: `core.term.render`

レンダリングエンジンはダブルバッファ方式です。各フレームでは次の処理を行います。

1. アプリケーションがウィジェットを `next: Buffer` に描画する。
2. `flush_diff(prev, next)` が、端末を `prev` から `next` へ遷移させる最小限のエスケープシーケンスを出力する。
3. バッファをスワップし、前の `next` が新しい `prev` になる。

差分アルゴリズムには 3 つの高速パスがあります。

* **行単位スキップ** — 両バッファで同一の行はバイトを一切出力しない。
* **自然進行** — 同じ行内の連続セルではカーソル移動コマンドが不要。
* **CUF/CUB 集約** — 水平方向のカーソルジャンプは単一の `ESC [ n C` / `ESC [ n D` にまとめられる。

フレーム全体は Mode 2026 同期出力で囲まれるため、端末には完全な新フレームまたは完全な旧フレームのいずれかが表示され、途切れた中間状態は決して表示されません。

## Layer 4 — レイアウト {#layer-4-layout}

モジュール: `core.term.layout`

用途に応じて 3 つのレイアウトエンジンを備えています。

* **`Constraint`** — `Length`、`Percentage`、`Ratio`、`Min`、`Max`、`Fill` によって矩形を分割する線形ソルバー。最速です。
* **`Flex`** — 複数行折り返し、`flex-grow`、`flex-shrink`、およびすべての `justify-content` / `align-items` / `align-content` バリアントを含む完全な CSS Flexbox Level 1。
* **`Grid`** — `fr` 単位、`minmax()`、自動トラックを備えた CSS Grid Level 1。

3 つとも `List<Rect>` を返すため、どのエンジンを選ぶかという実装詳細はウィジェット側に漏れません。

## Layer 5 — ウィジェット {#layer-5-widgets}

モジュール: `core.term.widget`

すべてのウィジェットは `Widget`（ステートレス — `(self, Rect, Buffer)` の純粋関数）または `StatefulWidget`（関連型 `State` を持つ）のいずれかを実装します。現在ライブラリは 20 種類のウィジェットを提供しています。全一覧は[ウィジェット一覧](../widgets/overview.md)を参照してください。

## Layer 6 — アプリケーションフレームワーク {#layer-6-app-framework}

モジュール: `core.term.app`

Elm アーキテクチャを採用しています：`Model`、`update(msg) -> Command`、`view(frame)`、`subscriptions() -> Subscription`。ランタイムは `Command` と `Subscription` を値として解釈します — `update` は純粋であり、すべての副作用は具象化されて構造化キャンセル付きの非同期ランタイム上で実行されます。

詳細は [Verum における Elm パターン](./elm-pattern.md)を参照してください。
