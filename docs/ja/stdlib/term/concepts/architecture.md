---
sidebar_position: 1
title: "アーキテクチャ"
description: "Verum TUI フレームワークの 7 層アーキテクチャと、その構成理由。"
locale: "ja"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/ja/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "core.term のアーキテクチャ概念ガイドです。レイヤー 0–6 にわたる 33 スイートのうち 30 スイートがインタプリタ下で通過しています（raw/capabilities および app/accessibility は complete、app/command は stable、19 種類中 18 種類のウィジェットは partial）が、render/{diff, graphics} および widget/canvas は未検証のままです。"
---

# アーキテクチャ {#architecture}

`core.term` は 7 つのレイヤーに分解されています。各レイヤーは単一の責務を持ち、下位のレイヤーにのみ依存するため、プログラムに必要な抽象レベルから直接利用できます。

```mermaid
flowchart TB
    subgraph L6["レイヤー 6 — アプリケーションフレームワーク"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["レイヤー 5 — ウィジェット"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["レイヤー 4 — レイアウト"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["レイヤー 3 — レンダリング"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["レイヤー 2 — スタイル"]
      Color --> Style --> Theme
    end
    subgraph L1["レイヤー 1 — イベント"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["レイヤー 0 — Raw I/O"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## クイックスタート {#quick-start}

レイヤー 6 のイベントループを起動せずに、レイヤー 2・3・4（`Style`、`Buffer`、`Rect`）を直接組み合わせます：

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## 設計原則 {#design-principles}

1. **魔法よりも具象化。** 副作用はランタイムが解釈する値（`Command`、`Subscription`）として表現され、`update` は純粋なまま保たれます。
2. **言語機能をそのまま使う。** フレームワークは独立したランタイムや `core.sync` プリミティブを持ち込むことなく、`core.time.Instant` タイマーと合わせて `core.async` の `Poll`、`Context`、`noop_context`、`Stream`、`StreamNext`、`AsyncIterator` プロトコルの上に直接構築されています。
3. **一枚岩ではなく合成可能。** ウィジェットは `render` メソッドを持つ通常の型であり、レイアウトは `Rect` と子要素の制約またはトラックから `List<Rect>`（`GridLayout` では `List<List<Rect>>`）を計算する純粋関数です。
4. **継承よりもプロトコル。** `Widget`、`StatefulWidget`、`Styled`、`Shape` は小さなプロトコルであり、深いクラス階層の代わりに合成を用います。
5. **常に実用水準の Unicode 対応。** カーソル移動と表示幅の単位は UTF-8 バイトではなく、全体を通して書記素クラスタです。

## レイヤー 0 — Raw I/O {#layer-0-raw-i-o}

モジュール: `core.term.raw`

| ファイル | 責務 |
|---|---|
| `termios.vr` | `PosixTerminal` — macOS では `core.sys.darwin.libsystem`、Linux では直接の `ioctl`（`TCGETS`/`TCSETSF`）システムコールによる POSIX 端末状態の保存・復元 |
| `wincon.vr` | `WindowsTerminal` — `core.sys.windows.kernel32` 経由の Windows Console API / Virtual Terminal Processing |
| `escape.vr` | `EscapeWriter`、`ClearMode` — CSI / OSC / DCS ヘルパーおよびエスケープビルダー |
| `screen.vr` | 代替画面の入退出、端末サイズ取得（`get_terminal_size`）、カーソル位置問い合わせ（`query_cursor_position`） |
| `cursor.vr` | カーソル移動、位置の保存・復元、可視性、形状（`CursorShape`）、および DSR 位置問い合わせ |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`、および OSC 11 背景色問い合わせ（`query_background_color`） |
| `clipboard.vr` | OSC 52 クリップボード設定・取得（`clipboard_set`、`clipboard_get`） |

`core.term.raw` と `core.term.event.source` のいずれも libc を直接宣言していません。Linux では端末モード制御・読み書き・ポーリングが `core.sys.linux.syscall` の直接システムコール（`ioctl`、`read`、`write`、`ppoll`）を経由し、macOS では文書化された `core.sys.darwin.libsystem` 境界を経由し、Windows では `core.sys.windows.kernel32` を使用します。生成される AOT プログラムのプラットフォーム規則については [厳格なターゲット境界](/ja/docs/architecture/no-libc-architecture) を参照してください。

`RawTerminal` は `Read + Write` を拡張します。バックエンドは出力エスケープシーケンスをバッファリングするとともに、生のバイト読み取りやタイムアウト付き応答ヘルパー（`blocking_read`、`poll_read`、`query_cursor_position`、`query_background_color`）を提供します。バイト列を構造化された入力イベントへデコードする処理はレイヤー 1 の役割です。

## レイヤー 1 — イベント {#layer-1-events}

モジュール: `core.term.event`

有限状態機械ベースの入力パーサ（`InputParser`）がバイト列を構造化イベント（`Event.Key`、`Event.Mouse`、`Event.Resize`、`Event.Paste`、`Event.FocusGained`、`Event.FocusLost`）へ変換します。2 つのフロントエンドが提供されます。

* `EventStream` — 同期型。ブロッキング読み取り（`read`）またはタイムアウト付きポーリング（`poll`、`poll_result`）。
* `AsyncEventStream` — `AsyncIterator`（`for await` 用）と `Stream` を実装し、Linux・macOS・Windows のすべてで `select` アーム用の `next_event()` を提供します。

マウスイベントは `parse_sgr_mouse` によって SGR Extended（Mode 1006、`CSI < ... M/m`）形式でデコードされます。`RawTerminal.set_mouse_capture(true)` は通常トラッキング、全イベントトラッキング、および SGR Extended エンコーディング（`?1000h`、`?1003h`、`?1006h`）を有効化し、端末が SGR 形式でマウス入力を報告するようにします。

## レイヤー 2 — スタイルと色 {#layer-2-style-color}

モジュール: `core.term.style`

`Color` は `Reset`、16 色の名前付き ANSI 基本色（`Black`〜`White` および `DarkGrey`・`Grey`）、`Ansi256(Int)`、`TrueColor(Rgb)`、`FromHsl(Hsl)` から成る直和型です。対象端末の `ColorProfile` を起動時に検出し、`adapt_color()` は単純な RGB ユークリッド距離ではなく CIELAB（`Rgb.to_lab()` による `Lab`）知覚色差を用いて端末の最良近似へ変換するため、16 色シェルでも見かけの明るさと色相が保たれます。

テーマはファーストクラスの値です。`Theme` は生の色ではなく意味的スタイルロール（`surface`、`surface_dim`、`primary`、`secondary`、`error`、`warning`、`success`、`info`、`text`、`text_muted`、`selection`、`cursor`、各種ボーダーロール）を割り当てるため、各ウィジェットを変更せずにテーマを差し替えるだけで実行時にダーク↔ライトを切り替えられます。

## レイヤー 3 — レンダリング {#layer-3-rendering}

モジュール: `core.term.render`

レンダリングエンジンはダブルバッファ方式です。フレームごとに次の手順を実行します。

1. アプリケーションがウィジェットを `next: Buffer` へ描画します。
2. `flush_diff(writer, prev, next, profile)` が端末を `prev` から `next` へ遷移させる最小限のエスケープシーケンスを出力します。
3. バッファを入れ替え、直前の `next` が次の `prev` になります。

差分アルゴリズムには 3 つの高速パスがあります。

* **行単位スキップ** — 両バッファで一致する行には 1 バイトも出力しません。
* **自然前進** — 同一行の連続セルではカーソル移動シーケンスを省略します。
* **CUF/CUB 集約** — 水平方向のカーソル移動は単一の `ESC [ n C` / `ESC [ n D` にまとめます。

フレーム全体が Mode 2026 同期出力（`begin_sync` / `end_sync`）で囲まれるため、端末は新しいフレーム全体か直前のフレーム全体のどちらかを表示し、途中のちぎれた描画状態を見せません。

## レイヤー 4 — レイアウト {#layer-4-layout}

モジュール: `core.term.layout`

用途に応じた 3 つのレイアウトエンジンを備えます。

* **`TermLayout` (`Layout`)** — `LayoutConstraint`（`Constraint`：`Length`、`Min`、`Max`、`Percentage`、`Ratio`、`Fill`）で矩形を分割する 5 パス制約ソルバ。最も高速です。
* **`FlexLayout`** — 複数行折り返し（`FlexWrap`）、`grow`、`shrink`、および `JustifyContent` / `AlignItems` / `AlignContent` の各配置モードを備えた CSS Flexbox Level 1。
* **`GridLayout`** — `GridTrack` バリアント `Fixed(Int)`、`Fr(Float)`、`MinMax(Int, Int)`、`Auto`（`Fr(1.0)` として計算）および行・列ギャップを備えた CSS Grid Level 1。

`TermLayout.split` と `FlexLayout.compute` は `List<Rect>` を返し、`GridLayout.compute` は `cells[row][col]` で添字付けされる 2 次元の `List<List<Rect>>` を返します。ウィジェット側はどのエンジンで計算されたかに関係なく通常の `Rect` 領域を受け取ります。

## レイヤー 5 — ウィジェット {#layer-5-widgets}

モジュール: `core.term.widget`

19 種類の組み込みウィジェットのうち 18 種類は `Widget`（状態なし — `render(&self, area: Rect, buf: &mut Buffer)`）または `StatefulWidget`（関連型 `type State` と `render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`）のいずれかを実装し、`TermSplit`（`core.term.widget.split`）は `layout(...)` と `render_divider(...)` を直接公開しています。一覧は [ウィジェットカタログ](../widgets/overview.md) を参照してください。

## レイヤー 6 — アプリケーションフレームワーク {#layer-6-app-framework}

モジュール: `core.term.app`

Elm アーキテクチャに基づきます。`Model`（`type Msg`、`update(&mut self, msg) -> Command<Self.Msg>`、`view(&self, frame: &mut Frame)`、および任意のデフォルトメソッド `init`、`handle_event`、`subscriptions`、`on_quit`）を `run` または `run_async` で駆動します。ランタイムは `Command` と `Subscription` を値として解釈し、`update` を純粋に保ちつつ、アクティブな `AppPlan` ノードを UI ループ上で `noop_context()` により協調的にステップ実行します。`core.term.app` は対話プロンプト（`confirm`、`select`、`input`、`multi_select`、`password`）と OSC 133 セマンティックゾーン（`SemanticZone`、`write_semantic_zone`）も提供します。

詳細は [Verum における Elm パターン](./elm-pattern.md) を参照してください。
