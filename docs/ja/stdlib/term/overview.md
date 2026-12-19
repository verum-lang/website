---
sidebar_position: 1
title: "概要"
description: "Verum TUI フレームワーク — 生のターミナルからアプリケーションランタイムまでの 7 層構造。"
locale: "ja"
canonicalId: "stdlib/term/overview"
canonicalSha256: "b47b5fafedaaa7d9"
slug: "/ja/docs/stdlib/term/overview"
---

# `core.term` — ターミナル / TUI フレームワーク {#core-term-terminal-tui-framework}

Verum の TUI フレームワークは 7 層からなるスタック構造です。各層は自己完結しており、シェルには raw モードのみ、スクリプト出力にはレンダリングエンジン、対話型アプリにはアプリケーションフレームワーク全体というように、必要な層だけを選択して利用できます。

```mermaid
flowchart TB
    L6["第 6 層 — アプリフレームワーク<br/>Model · Update · View · Subscriptions · Commands"]
    L5["第 5 層 — ウィジェットライブラリ<br/>Block · Paragraph · List · Table · Tree · Canvas · …"]
    L4["第 4 層 — レイアウトエンジン<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["第 3 層 — レンダリングエンジン<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["第 2 層 — スタイルとカラー<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["第 1 層 — イベントシステム<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["第 0 層 — 生のターミナル I/O<br/>termios · エスケープシーケンス · ケーパビリティ"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## プロダクション品質を支える特徴 {#what-makes-it-production-grade}

| 領域 | Verum `core.term` |
|---|---|
| **非同期処理** | ファーストクラス対応: `Command.Async(Future)` が `core.async` を介してランタイムへ直接投入されます。サブスクリプションはデタッチされたタスクとして実行されます。 |
| **キャンセル** | スポーンされたすべてのタスクが `CancellationToken` を監視し、`Quit` 時のクリーンアップは自動で行われます。 |
| **Unicode** | 書記素クラスタ単位のカーソルおよび幅計算（UAX #29 + UTS #51 近似）— ZWJ 絵文字、スキントーン、国旗絵文字がすべて正しく描画されます。 |
| **レイアウト** | 単なる `Constraint` だけでなく、CSS Flexbox Level 1（`flex-grow`/`shrink`/`basis`）および CSS Grid Level 1 に対応しています。 |
| **スタイル** | CIELAB 知覚ベースの適応的カラースケールダウン。TrueColor → 256 → 16 色への変換を知覚的な色ズレなく行います。 |
| **グラフィックス** | Kitty、Sixel、iTerm2、および Braille フォールバックに対応 — `TermCapabilities` から自動検出されます。 |
| **差分描画** | ダブルバッファリング、行レベルの高速スキップパス、カーソル移動の最小化、同期出力（Mode 2026）。 |
| **マウス / ペースト / フォーカス** | SGR 拡張マウス、ブラケットペースト（Mode 2004）、フォーカスイベント（Mode 1004）。 |
| **クリップボード** | OSC 52 の読み書きに対応し、`raw.clipboard` に組み込まれています。 |
| **アクセシビリティ** | OSC 133 セマンティックゾーン（Prompt / CommandInput / CommandOutput / CommandEnd / Live リージョン）。 |

## クイックスタート {#quick-start}

```verum
mount core.term.app.*;
mount core.term.widget.*;

type Model is {
    counter: Int,
};

type Msg is Increment | Decrement;

implement Model for Model {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Increment => { self.counter = self.counter + 1; none() }
            Decrement => { self.counter = self.counter - 1; none() }
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Up   => Some(Increment),
                KeyCode.Down => Some(Decrement),
                _ => None,
            },
            _ => None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Model { counter: 0 })
}
```

## リーディングマップ {#reading-map}

* **コンセプト** — [アーキテクチャ](./concepts/architecture.md)、[Elm パターン](./concepts/elm-pattern.md)、[イベントループ](./concepts/event-loop.md)、[レンダリング](./concepts/rendering.md)、[レイアウト](./concepts/layout-system.md)。
* **ウィジェット** — 最小限のサンプル付きで[すべての組み込みウィジェットの索引](./widgets/overview.md)を参照できます。
* **ガイド** — [非同期コマンドとサブスクリプション](./guides/async-commands.md)、[スタイリングとテーマ](./guides/styling-theming.md)、[レイアウトレシピ](./guides/layout-guide.md)。
* **サンプル** — [カウンター](./examples/counter.md)、[TODO アプリ](./examples/todo-app.md)、[ダッシュボード](./examples/dashboard.md)。
* **リファレンス** — 層ごとに整理された完全な API サーフェスは[リファレンスセクション](./reference/api-widgets.md)にあります。
* **比較** — [`core.term` と Ratatui、Textual、Ink、Bubble Tea の比較](./comparisons.md)。
