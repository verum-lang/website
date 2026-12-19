---
id: "page:/ja/studio"
slug: "/ja/studio"
title: "Verum Studio"
description: "Verum ソースコードの編集、ライブ LSP 診断、プロジェクト全体の Lint、ソースに紐づいた証明リプレイ、ATS-V インスペクション、およびレビュー付きエージェント協働を行うためのローカルグラフィカルワークスペース。"
locale: "ja"
canonicalId: "page:/studio"
canonicalSha256: "6cd860abd0de6417"
---

# Verum Studio {#verum-studio}

**Verum Studio** は、Verum プラットフォーム（`verum_workbench`）に直接組み込まれたローカルのブラウザベース・グラフィカルワークスペースです。ソース編集、ライブの言語サーバー診断、プロジェクト全体の Lint、境界付き実行レシート、ソースに紐づいた証明リプレイ、ATS-V アーキテクチャ検査、およびレビュー付きエージェントセッションを 1 つの統合された画面に集約しており、完全な **Dark** / **Light** テーマに対応し、CDN 依存もゼロです。

<StudioGallery hydrate="load" locale="ja" />

## Studio が存在する理由 {#why-studio-exists}

Verum はシステムプログラミング、段階的検証、アーキテクチャ型、およびローカルエージェントワークフローにまたがります。コンパイラエラーの読み取り、スクリプトの実行、`verum-source-replay` を通じた定理証明書のリプレイ、エージェントが提案した差分のレビューは、すべて厳密なソースリビジョンに依存します。

Studio は、エディタバッファ、コンパイラ解析、実行レシート、および証明エビデンスを同一の SHA-256 ソースダイジェストとプロジェクトリビジョンに紐づけて保持します。1 行でも編集すると古い計画は無効化され、過去のレシートには古いものであることが明示的にマークされるため、時代遅れのチェック結果が現在のエビデンスとして扱われることはありません。

## 主な機能 {#core-capabilities}

| ワークスペース画面 | 検査・実行の対象 | リファレンス |
| --- | --- | --- |
| **エクスプローラー＆Git レビュー** | 遅延読み込みディレクトリツリー、パスフィルタ（`Cmd/Ctrl+P`）、Git インデックス／作業ツリーバッジ（`M`、`A`、`D`、`R`、`??`）、および読み取り専用のステージ済み／作業差分レビュー | [プロジェクトのナビゲート](/ja/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **共有 LSP エディタ** | 同一の `verum lsp` ワーカーで動作する内蔵エディタ：未保存バッファのライブ診断、ホバーでのシグネチャ表示、補完、フォーマット、定義へ移動（`F12`）、クイックフィックス（`Cmd/Ctrl+.`）、およびシンボル名変更（`F2`） | [言語解析](/ja/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **プロジェクト Lint ＆診断** | 完全一致フレーズ検索、重要度フィルタ、コピー可能な診断レポート、および単一アンドゥ可能な編集プレビューを備えたワークスペース全体のリンター | [プロジェクト Lint のレビュー](/ja/docs/tooling/studio#review-project-lint) |
| **証明＆CBGR（ケイパビリティ付き世代参照）インスペクタ** | ライブ Proof Infoview、誠実性チェック、およびワンクリックの安全な昇格（`&T → &checked T`）を備えた CBGR リファレンスヒートマップ | [証明エビデンスの検査](/ja/docs/tooling/studio#inspect-proof-evidence) |
| **インタラクティブ VBC（Verum バイトコード）デバッガ** | ガターでのブレークポイント、ステップオーバー／ステップイン／ステップアウト実行、ライブコールスタック、変数＆レジスタ表示、および CBGR テレメトリバー | [スクリプトの探索](/ja/docs/tooling/studio#explore-a-script) |
| **ソースに紐づいた証明リプレイ** | 論理定理（`verum-source-pi-id/1`）および有限関数契約に対して `verum-source-replay` を実行し、証明義務の範囲とチェッカーバンドルを表示 | [証明エビデンスの検査](/ja/docs/tooling/studio#inspect-proof-evidence) |
| **構造＆ATS-V** | `using` コンテキスト、`requires`/`ensures` 句、`@arch_module` カーネル解釈とデフォルト値、および機械可読なドキュメントエビデンスパケットを含む AST 宣言ツリー | [プロジェクト構造](/ja/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **実行＆ランタイム診断** | 設定可能なウォールタイム予算、権限モード、`verum.runtime-report/2` メソッドディスパッチ／CBGR／タスクスナップショット、および永続化された `.verum-studio/runs/` レシートを使用して CLI 経由でスクリプトやモジュールを実行 | [ランタイム診断](/ja/docs/tooling/studio#inspect-runtime-diagnostics) |
| **レビュー付きエージェント協働** | ローカルの Codex または Antigravity（`agy acp`）プロバイダを接続し、Author／Reviewer の役割分離、ディスパッチ前の明示的な計画検査、メールボックスハンドオフ、および検証済みアクション順序トレースを提供 | [エージェントとの協働](/ja/docs/tooling/studio#work-with-an-agent) |
| **キーボードファースト＆デュアルテーマ** | コマンドパレット（`Cmd/Ctrl+Shift+P`）、再割り当て可能なショートカットレジストリ（`F1`）、System / Light / Dark テーマ、および下書きを破棄しないライブの英語／ロシア語インターフェース切り替え | [キーボードコマンド](/ja/docs/tooling/studio#keyboard-commands) |

## クイックスタート {#quick-start}

Verum リポジトリからスタンドアロンの Studio ホストおよびネイティブソース証明ワーカーをビルドします：

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

出力されたループバック URL をブラウザで開きます。起動 URL には現在のブラウザタブに保存され、すべての API 呼び出しで検証されるセッション固有の認証情報が含まれています。Studio を含む CLI ビルドでは `verum studio DIRECTORY`（および `verum playground`）も利用できます。

:::note{title="セキュリティおよび実行境界"}
Verum Studio は、シングルユーザーのローカルエンジニアリング向けにループバックインターフェース（`127.0.0.1`）のみにバインドします。送信された Verum プログラムはローカル OS アカウントの権限で実行されます。ウォールタイムおよびストリームの予算はリソース制限であり、OS レベルのサンドボックスではありません。信頼できるコードのみを開いて実行してください。
:::

## ライトテーマとダークテーマの同等性 {#light-and-dark-theme-parity}

Verum Studio のすべてのパネル（Explorer、CodeMirror エディタ、Diagnostics、Proof Evidence、Structure、Diff Review、Command Palette、Settings）は、**System**、**Light**、および **Dark** モードをサポートする単一のセマンティック CSS トークンテーブル上に構築されています。上記のライブキャプチャギャラリーにある **Compare both** ボタンを使用して Light と Dark の同等性を並べて確認するか、任意のキャプチャをクリックしてフルスクリーンで詳しく確認してください。

## 関連ドキュメント {#continue-reading}

- [Verum Studio 完全リファレンスマニュアル](/ja/docs/tooling/studio) — ショートカット、証明リプレイ契約、ランタイム診断、エージェントの役割、および標準ライブラリビルドの比較
- [ネイティブ証明リプレイ（`verum-native/1`）](/ja/docs/tooling/native-proof-replay) — 証明ワーカーが使用する厳密な二重代入 + NbE カーネル規則
- [Language Server Protocol（`verum lsp`）](/ja/docs/tooling/lsp) — 共有コンパイラ解析サービス
- [CLI ＆ ツール](/ja/docs/tooling/cli) — コマンドラインでのビルド、チェック、検証、およびティア同等性ワークフロー
