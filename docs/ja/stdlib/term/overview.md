---
sidebar_position: 1
title: "概要"
description: "Verum TUI フレームワーク — 生のターミナルからアプリケーションランタイムまでの 7 層構造。"
locale: "ja"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/ja/docs/stdlib/term/overview"
status: partial
status_detail: "core-tests/term 全体でインタプリタ適合性テストが通過しています：raw/capabilities および app/accessibility は complete、app/command は stable、raw/{clipboard, escape, mod}、すべての style/* サブモジュール、すべての event/* サブモジュール（keys、mouse、parser、source、stream、types）、すべての layout/* サブモジュール、render/{buffer, cell, frame, viewport}、app/{prompt, subscription}、およびウィジェットスイート（widget/canvas の partial カバレッジを含む）は partial カバレッジを持ち、render/{diff, graphics} は引き続き unverified です。"
---

# `core.term` — ターミナル / TUI フレームワーク {#core-term-terminal-tui-framework}

Verum の TUI フレームワークは 7 層スタックです。各層は自己完結しており、シェル向けに raw モードだけを使ったり、スクリプト出力向けにレンダリングエンジンを使ったり、対話型アプリ向けにアプリケーションフレームワーク全体を使ったりできます。

```mermaid
flowchart TB
    L6["レイヤー 6 — アプリフレームワーク<br/>Model · Update · View · Subscriptions · Commands"]
    L5["レイヤー 5 — ウィジェットライブラリ<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["レイヤー 4 — レイアウトエンジン<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["レイヤー 3 — レンダリングエンジン<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["レイヤー 2 — スタイル &amp; カラー<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["レイヤー 1 — イベントシステム<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["レイヤー 0 — 生ターミナル I/O<br/>termios / WinCon · エスケープシーケンス · 機能検出"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## 本番環境に適した理由 {#what-makes-it-production-grade}

| 領域 | Verum `core.term` |
|---|---|
| **非同期** | `Command.Async(Heap<dyn AppFuture<Msg>>)` と `Subscription`（`Interval`、`Every`、`Once`、`StreamSub`、`Batch`）は、アプリケーションループ内でターミナル入力と協調してステップ実行されます。 |
| **キャンセル** | `Command.Quit` または `Ctrl+C` でアクティブなコマンドおよびサブスクリプション計画のポーリングが停止され、`model.on_quit()` が実行された後、`Terminal.restore()` がカーソル・代替画面・raw モードを復元し、ループが返る際に保留中の計画が破棄されます。 |
| **Unicode** | 書記素クラスタ単位のカーソルと表示幅（UAX #11 / UAX #29 / UTS #51 近似）— CJK 全角文字、結合文字、ZWJ シーケンス、VS15/VS16 表示切り替え、国旗の地域指標文字ペアを処理します。 |
| **レイアウト** | `TermLayout`（`LayoutConstraint`）、CSS Flexbox Level 1（`FlexLayout`）、CSS Grid Level 1（`GridLayout`）に加え、ショートカットと幅ブレークポイントを備えます。 |
| **スタイル** | CIELAB 知覚ベースの適応カラーダウンスケーリング。TrueColor → 256 → 16 を視覚的なズレを抑えて変換します。 |
| **グラフィックス** | Kitty、Sixel、iTerm2、および Braille フォールバック — `TermCapabilities` から自動検出します。 |
| **差分レンダリング** | ダブルバッファリング、行単位の高速スキップ、カーソル移動の最小化、同期出力（Mode 2026）。 |
| **マウス / ペースト / フォーカス** | SGR 拡張マウス、フォーカスイベント（Mode 1004）、OSC 52 ペーストデコード、および `RawTerminal.set_bracketed_paste(Bool)`（Mode 2004 の切り替え。CSI `200~`/`201~` フレーミングは `InputParser` ではまだ解析されません）。 |
| **クリップボード** | OSC 52 の読み取りと書き込みを `core.term.raw.clipboard` に内蔵。 |
| **アクセシビリティ** | OSC 133 セマンティックゾーン（`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`）。 |

## ターミナルレイヤーの選択 {#choosing-a-terminal-layer}

| 用途 | レイヤーとモジュール | 主な API |
| --- | --- | --- |
| Elm スタイルの状態ループと非同期コマンドを備えた完全な対話型 TUI アプリ | レイヤー 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| 再利用可能な UI コンポーネント（枠線、段落、テーブル、リスト、ツリー、タブ） | レイヤー 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| レスポンシブなボックス、Flexbox、および Grid による領域分割 | レイヤー 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| ヘッドレス／オフスクリーンのセルバッファと差分ベースのレンダリング | レイヤー 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| 知覚ベースのカラーダウンスケーリング、テーマ、および OSC-8 ハイパーリンクガード | レイヤー 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| キーボード、SGR マウス、フォーカス、およびペーストイベントのパース | レイヤー 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| 生の TTY 制御、ANSI/OSC エスケープビルダー、クリップボード、機能検出プローブ | レイヤー 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## クイックスタート {#quick-start}

### 純粋なオフスクリーンウィジェットレンダリング（TTY なしで実行可能） {#pure-term-render}

ターミナル I/O を一切行わず、枠線付きの `Block` ウィジェットをインメモリの `Buffer` にレンダリングします：

```verum
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.widget.{Widget, Block, Borders};

fn main() {
    let area = Rect.new(0, 0, 24, 5);
    let mut buf = Buffer.new(area.width(), area.height());
    let block = Block.new().title("Verum TUI").borders(Borders.ALL);
    block.render(area, &mut buf);

    assert_eq(buf.width(), 24);
    assert_eq(buf.height(), 5);
}
```

### 対話型 Elm アーキテクチャアプリケーション {#interactive-term-app}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## リーディングマップ {#reading-map}

* **コンセプト** — [アーキテクチャ](./concepts/architecture.md)、[Elm パターン](./concepts/elm-pattern.md)、[イベントループ](./concepts/event-loop.md)、[レンダリング](./concepts/rendering.md)、[レイアウト](./concepts/layout-system.md)。
* **ウィジェット** — 最小サンプル付きの[組み込みウィジェット一覧](./widgets/overview.md)。
* **ガイド** — [非同期コマンドとサブスクリプション](./guides/async-commands.md)、[スタイリングとテーマ](./guides/styling-theming.md)、[レイアウトレシピ](./guides/layout-guide.md)。
* **例** — [カウンタ](./examples/counter.md)、[TODO アプリ](./examples/todo-app.md)、[ダッシュボード](./examples/dashboard.md)。
* **リファレンス** — レイヤー別に整理された完全な API サーフェスは[リファレンスセクション](./reference/api-widgets.md)にあります。
* **比較** — [Ratatui、Textual、Ink、Bubble Tea との `core.term` の比較](./comparisons.md)。
