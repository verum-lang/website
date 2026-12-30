---
sidebar_position: 6
title: "比較"
description: "Ratatui、Textual、Ink、Bubble Tea と core.term との比較。"
status: partial
status_detail: "core.term アーキテクチャの比較概要です。core-tests/term の 33 スイートのうち 30 スイートがインタプリタ下で通過しています（raw/capabilities および app/accessibility は complete、app/command は stable、19 種類中 18 種類のウィジェットは partial）が、render/{diff, graphics} および widget/canvas は未検証のままです。"
locale: "ja"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/ja/docs/stdlib/term/comparisons"
---

# 他の TUI フレームワークとの比較 {#comparison-with-other-tui-frameworks}

Verum の TUI スタックは実績ある端末フレームワークの設計を取り入れつつ、Verum の非同期ランタイム、CBGR メモリモデル、およびプロトコルシステムと直接統合されています。

## クイックスタート {#quick-start}

ライブ TTY を接続せずに、最小限の TEA の `update` 遷移とヘッドレスの `Buffer` スナップショットを試してみます：

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## 一覧 {#at-a-glance}

| 観点 | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| アーキテクチャ | TEA — Elm | イミディエイト | リアクティブ / CSS | React + hooks | TEA — Elm |
| レンダリング | ダブルバッファ + 差分 + 行スキップ + 同期出力 | ダブルバッファ + 差分 | 差分 + ダーティ領域 | VDOM 差分 | ダブルバッファ + 差分 |
| レイアウト | Constraint + **Flex** + **Grid** | Constraint のみ | CSS Grid / Flex | Yoga flex | Lip Gloss 手動 |
| ウィジェット | 19 種類の組み込み | 約 20 | 約 40 | Ink UI 経由で約 15 | Bubbles セット（約 15） |
| 非同期 | `task(future)` ネイティブ | 自前で `tokio` を配線 | `async def`、ネイティブ | async/await | `tea.Cmd` = `func() Msg` |
| サブスクリプション | ファーストクラス `Subscription` | 手動 | CSS ウォッチャー、リアクティブ | `useEffect` | `tea.Sub`（`Cmd` に置換） |
| キャンセル | 構造化、自動 | 手動 | 自動 | 手動 | 手動 |
| Unicode | 書記素対応；ZWJ 絵文字、国旗 | `unicode-width` 経由 | 完全 | 完全 | `runewidth` |
| マウス | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| グラフィックス | Kitty + Sixel + iTerm2 + 点字フォールバック | サードパーティ経由 | 限定的 | 非対応 | 非対応 |
| クリップボード | OSC 52 組み込み | サードパーティ経由 | `pyperclip` 経由 | `clipboardy` | `clipboard-go` |
| アクセシビリティ | OSC 133 ゾーン | 非対応 | 一部対応 | 非対応 | 非対応 |
| カラープロファイル | 自動検出 + CIELAB ダウンサンプリング | 自動検出（RGB） | CSS 変数 | Truecolor のみ | 自動検出 |
| テスト | 純粋な `update`、スナップショット `Buffer` | モック端末 | `pytest` スナップショット | `ink-testing-library` | モデルテスト |

## Verum が優れている点 {#what-verum-does-better}

- **標準搭載のグラフィックス。** `TermCapabilities` から Kitty + Sixel + iTerm2 + 点字フォールバックが自動的に選択されます。
- **構造化された非同期処理。** `task(fut)` は `Subscription` 計画と並んで UI ループ内で協調的にステップ実行される `AppFuture<Msg>` 値を受け取り、保留中の計画は終了時にポーリングを停止してクリーンに破棄されます。
- **知覚に基づく色適応。** CIELAB 色空間距離により、素朴な RGB 距離では色ずれが生じる 16 色シェル上でも忠実なフォールバックを提供します。
- **完全な Flex + Grid。** `TermLayout` 制約と並び、Verum は `Fr` 単位と `MinMax` を備えた CSS Flexbox Level 1（`FlexLayout`）および CSS Grid Level 1（`GridLayout`）を提供します。
- **エンドツーエンドの強型付け。** `Command<Msg>` と `Subscription<Msg>` は、型なしペイロードではなくアプリケーションの `Msg` 型でパラメータ化されます。

## Textual の方が充実している点 {#what-textual-does-better-today}

- **宣言的 CSS。** Textual の TCSS は専用の端末スタイリング言語です。Verum の `Theme` + `Style` ビルダーは同じスタイリングをコード内で明示的に実現します — [テーマ設定ガイド](./guides/styling-theming.md)を参照してください。
- **より豊富な組み込みウィジェットカタログ。** Textual は 40 種以上のウィジェットを提供します。Verum は 19 種の組み込みウィジェットを提供しており、追加の複合ウィジェット（`DataTable`、`Switch`、`Markdown`、`DirectoryTree`）は既存の `Widget` / `StatefulWidget` プリミティブから組み立てることができます。
- **Web デプロイ。** Textual アプリは `textual serve` 経由でブラウザ上で動作します。WASM + xterm.js を介した Verum TUI のブラウザデプロイは実装されていません。

## Ink / React スタイルが優れている点 {#what-ink-react-style-does-better}

- **コンポーネントの再利用。** React フックによりコンポーネント間でウィジェットごとの状態を軽量に共有できます。関連型 `State` を持つ Verum の `StatefulWidget` は明示的かつ静的型付きである反面、記述量が多くなります。

## 移行メモ {#migration-notes}

- **Ratatui からの移行。** レンダリング層（`Buffer`、`Frame`、`Widget`）は密接に対応しており（`Cell`、`set_string`、`set_style`、`get_mut`）、レイヤー 6 ではイミディエイトイベントループではなく TEA（`Model` / `update` / `view`）を使用します。
- **Bubble Tea からの移行。** Elm アーキテクチャはそのまま対応します：`tea.Cmd` ↔ `Command<Msg>`、`tea.Sub` ↔ `Subscription<Msg>`、`tea.Model.Update` ↔ `Model.update`、`tea.Model.View` ↔ `Model.view`。
- **Textual からの移行。** リアクティブ属性は `update` 内の明示的な `Msg` 遷移になります。CSS ルールは描画時の `Theme` + `Style` になります。タイマーウォッチャーは `core.term.app` の `interval(period, || Msg.Tick)` のような自由関数サブスクリプションになります。

### Verum における最小限の TEA モデル {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
