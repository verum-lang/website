---
sidebar_position: 6
title: "比較"
description: "Ratatui、Textual、Ink、Bubble Tea と core.term との比較。"
locale: "ja"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "09e1440dab4b32a4"
slug: "/ja/docs/stdlib/term/comparisons"
---

# 他の TUI フレームワークとの比較 {#comparison-with-other-tui-frameworks}

Verum の TUI スタックは成熟した選択肢が揃う領域の後発であり、既存フレームワークの優れた点を柔軟に取り入れつつ、いくつかの明確な設計判断によって差別化しています。

## 一覧 {#at-a-glance}

| 観点 | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| アーキテクチャ | TEA — Elm | イミディエイト | リアクティブ / CSS | React + hooks | TEA — Elm |
| レンダリング | ダブルバッファ + 差分 + 行スキップ + 同期出力 | ダブルバッファ + 差分 | 差分 + ダーティ領域 | VDOM 差分 | ダブルバッファ + 差分 |
| レイアウト | Constraint + **Flex** + **Grid** | Constraint のみ | CSS Grid / Flex | Yoga flex | Lip Gloss 手動 |
| ウィジェット | 20 種類の組み込み | 約 20 | 約 40 | Ink UI 経由で約 15 | Bubbles セット（約 15） |
| 非同期 | `task(future)` ネイティブ | 自前で `tokio` を配線 | `async def` ネイティブ | async/await | `tea.Cmd` = `func() Msg` |
| サブスクリプション | ファーストクラス `Subscription` | 手動 | CSS ウォッチャー・リアクティブ | `useEffect` | `tea.Sub`（非推奨 — 現在は `Cmd`） |
| キャンセル | 構造化・自動 | 手動 | 自動 | 手動 | 手動 |
| Unicode | 書記素対応（ZWJ 絵文字、国旗） | `unicode-width` 経由 | 完全対応 | 完全対応 | `runewidth` |
| マウス | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| グラフィックス | Kitty + Sixel + iTerm2 + 点字フォールバック | サードパーティ経由 | 限定的 | 非対応 | 非対応 |
| クリップボード | OSC 52 組み込み | サードパーティ経由 | `pyperclip` 経由 | `clipboardy` | `clipboard-go` |
| アクセシビリティ | OSC 133 ゾーン | 非対応 | 一部対応 | 非対応 | 非対応 |
| カラープロファイル | 自動検出 + CIELAB ダウンサンプリング | 自動検出（素朴） | CSS 変数 | Truecolor のみ | 自動検出 |
| テスト | 純粋な `update`、スナップショット `Buffer` | モック端末 | `pytest` スナップショット | `ink-testing-library` | モデルテスト |

## Verum が優れている点 {#what-verum-does-better}

* **標準で使えるグラフィックス。** Kitty + Sixel + iTerm + 点字フォールバックを 1 回の関数呼び出し（`create_graphics_renderer(caps, writer)`）で利用できます。
* **構造化された非同期処理。** `task(future)` は `core.async` を支える同一ランタイム上で起動され、キャンセル処理が自動的に配線されます。
* **知覚に基づく色適応。** CIELAB 距離により 16 色シェルでも自然なフォールバックが得られます。素朴な RGB 距離（Ratatui、Bubble Tea）ではこれができません。
* **完全な Flex + Grid。** Ratatui は `Constraint` のみを提供しますが、Verum は CSS Flex Level 1 に加え、`fr` 単位や `minmax()` を備えた CSS Grid Level 1 を提供します。
* **エンドツーエンドの強い型付け。** Verum の `Command<Msg>` は型パラメータ化されています。Bubble Tea の場合は `interface{}` ペイロードを伴う `func() tea.Msg` です。

## Textual が（現時点で）優れている点 {#what-textual-does-better-today}

* **宣言的 CSS。** Textual の TCSS は端末スタイリング言語として最も記述性に優れています。Verum の `Theme` + `Style` ビルダーも表現力では同等ですが、静的なスキンの簡潔さでは及びません。これはロードマップ上にあります — [テーマ設定ガイド](./guides/styling-theming.md)を参照してください。
* **40 種類以上のウィジェット。** Textual のウィジェットライブラリは業界最大規模です。Verum は実戦的な 20 種類のウィジェットを提供しており、不足している多くのもの（`DataTable`、`Switch`、`TabbedContent`、`Markdown`、`DirectoryTree`）は既存プリミティブから 200 行未満で組み立てられます。
* **Web デプロイ。** Textual アプリは `textual serve` を通じてブラウザ上で動作します。Verum のこの経路は WASM + xterm.js を経由する予定ですが、まだ出荷されていません。

## Ink / React スタイルが優れている点 {#what-ink-react-style-does-better}

* **コンポーネントの再利用。** React フックを使うとウィジェットごとの状態をコンポーネント間で容易に共有できます。Verum の関連型 `State` を持つ `StatefulWidget` も同等の機能を提供しますが、定型コードが多くなります。

## 移行メモ {#migration-notes}

* **Ratatui からの移行。** レンダリング層（`Buffer`、`Frame`、`Widget`）は `Cell`、`set_string`、`set_style`、`get_mut` などほぼ 1 対 1 で対応しているため、ウィジェットの移植はおおむね構文の置き換えで済みます。`app` 層は異なります（イミディエイト方式に対して TEA）が、Ratatui アプリで `tokio` + ステートマシンを使っていたならすでに TEA に半分近づいています。
* **Bubble Tea からの移行。** Elm アーキテクチャがそのまま対応します。`tea.Cmd` ↔ `Command`、`tea.Sub` ↔ `Subscription`、`tea.Model.Update` ↔ `Model.update`、`tea.Model.View` ↔ `Model.view`。最大の違いは、Verum のコマンドが `interface{}` ではなく `Msg` で型付けされている点です。
* **Textual からの移行。** リアクティブな属性は `update` 内の明示的な `Msg` 遷移になります。CSS ルールはレンダリング時の `Theme` + `Style` になります。タイマーウォッチャーは `Subscription.interval` になります。
