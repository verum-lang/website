---
id: "page:/ja/studio"
slug: "/ja/studio"
title: "Verum Studio"
description: "ローカルおよびリモートノードでの Verum 編集、ライブ LSP 診断、インタラクティブ VBC デバッグ、Proof Infoview、CBGR 昇格、チェックポイント、およびレビュー付きエージェント協働のためのブラウザベース・グラフィカルワークスペース。"
locale: "ja"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio** は、ローカルワークステーションとリモート開発・ビルドノードの双方に向けて Verum プラットフォーム（`verum_workbench`）に直接組み込まれたブラウザベースのグラフィカルワークスペースです。マルチタブでのソース編集、ライブの言語サーバー診断、プロジェクト全体の検索と Lint、チェックポイント、インタラクティブ VBC Tier-0 デバッグ、ネイティブテスト実行、Proof Infoview と CBGR 昇格、ソースに紐づいた証明リプレイ、ATS-V アーキテクチャ検査、およびレビュー付きエージェントセッションを 1 つの統合された画面に集約しており、完全な **Dark** / **Light** テーマに対応し、CDN 依存もゼロです。

<StudioGallery hydrate="load" locale="ja" />

## Studio が存在する理由 {#why-studio-exists}

Verum はシステムプログラミング、段階的検証、アーキテクチャ型、およびローカルエージェントワークフローにまたがります。コンパイラエラーの読み取り、スクリプトの実行、`verum-source-replay` を通じた定理証明書のリプレイ、エージェントが提案した差分のレビューは、すべて厳密なソースリビジョンに依存します。

Studio は、エディタバッファ、コンパイラ解析、実行レシート、および証明エビデンスを同一の SHA-256 ソースダイジェストとプロジェクトリビジョンに紐づけて保持します。1 行でも編集すると古い計画は無効化され、過去のレシートには古いものであることが明示的にマークされるため、時代遅れのチェック結果が現在のエビデンスとして扱われることはありません。

## 主な機能 {#core-capabilities}

| ワークスペース画面 | 検査・実行の対象 | リファレンス |
| --- | --- | --- |
| **エクスプローラー、検索＆Git** | ファイル CRUD 対応の遅延読み込みディレクトリツリー、パスフィルタ（`Cmd/Ctrl+P`）、ドッキング可能なワークスペース検索（`Cmd/Ctrl+Shift+F`、正規表現／単語単位／大文字小文字／パスフィルタ）、Git バッジ（`M`、`A`、`D`、`R`、`??`）、差分レビュー、ステージ、アンステージ、およびコミット | [プロジェクトのナビゲート](/ja/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **共有 LSP エディタ** | 優先度付き高速／低速キューを備えた `verum lsp` 駆動のマルチタブエディタ：セマンティックハイライト（`&checked`/`&unsafe`/`deprecated`/`async`）、折りたたみ、インレイヒント、シグネチャヘルプ、コール／型階層、シンボル、参照、クイックフィックス（`Cmd/Ctrl+.`）、およびアトミックな複数ファイル名前変更（`F2`） | [言語解析](/ja/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **チェックポイント＆ライブプッシュ** | 差分プレビュー、複数タブ復元、および自動適用前スナップショットを備えたワークスペースチェックポイント（`.verum-studio/checkpoints/`）と、認証付き SSE（`GET /events`）によるライブ更新 | [チェックポイントとワークスペース検索](/ja/docs/tooling/studio#checkpoints-and-workspace-search) |
| **プロジェクト Lint ＆ネイティブテスト** | フレーズ検索、重要度フィルタ、および単一アンドゥ可能な編集プレビューを備えたワークスペース全体のリンターと、統合されたネイティブテストランナー | [プロジェクト Lint のレビュー](/ja/docs/tooling/studio#review-project-lint) |
| **Proof Infoview ＆ CBGR ヒートマップ** | ソルバー非依存のタクティク提案、インラインタクティク REPL、および公理／未証明依存警告を備えたインタラクティブ Proof Infoview（`Alt+Shift+P`）と、ワンクリックの安全な昇格（`&T → &checked T`、`Alt+Shift+C`）を備えた CBGR リファレンスヒートマップ（`Alt+Shift+E`） | [Proof Infoview と CBGR ヒートマップ](/ja/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **インタラクティブ VBC デバッガ** | ガターでのブレークポイント（`F9`）、ステップ実行（`F5`/`F10`/`F11`/`Shift+F11`）、ライブコールスタック、CBGR 参照ピル付きの変数およびレジスタ表示、式評価器、キャプチャ済みコンソール、および CBGR テレメトリを備えた Tier-0 デバッガ | [インタラクティブ VBC デバッガ](/ja/docs/tooling/studio#interactive-vbc-debugger) |
| **ソースに紐づいた証明リプレイ** | 論理定理（`verum-source-pi-id/1`）および有限関数契約に対して `verum-source-replay` を実行し、証明義務の範囲とチェッカーバンドルを表示 | [証明エビデンスの検査](/ja/docs/tooling/studio#inspect-proof-evidence) |
| **構造＆ATS-V** | `using` コンテキスト、`requires`/`ensures` 句、`@arch_module` カーネル解釈とデフォルト値、同期検証ゲート、および機械可読なドキュメントエビデンスパケットを含む AST 宣言ツリー | [プロジェクト構造](/ja/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **実行＆ランタイム診断** | 設定可能なウォールタイム予算、権限モード、`verum.runtime-report/2` メソッドディスパッチ／CBGR／タスクスナップショット、および永続化された `.verum-studio/runs/` レシートを使用して CLI 経由でスクリプトやモジュールを実行 | [ランタイム診断](/ja/docs/tooling/studio#inspect-runtime-diagnostics) |
| **レビュー付きエージェント協働** | Codex または Antigravity（`agy acp`）プロバイダを接続し、Author／Reviewer の役割分離、同期提案検証、ディスパッチ前の明示的な計画検査、メールボックスハンドオフ、および検証済みアクション順序トレースを提供 | [エージェントとの協働](/ja/docs/tooling/studio#work-with-an-agent) |
| **ローカル＆リモートノードホスティング** | SSH トンネリングに対応した安全な `127.0.0.1` ループバックデフォルト、LAN／Tailscale／WireGuard への直接バインド（`--host`、`--port`）、HTTPS リバースプロキシのオリジン固定（`--public-origin`）、および必須の定数時間 Bearer トークン認証（`--token`） | [ローカルおよびリモートノードでのホスティング](/ja/docs/tooling/studio#local-and-remote-node-hosting) |
| **キーボードファースト＆デュアルテーマ** | コマンドパレット（`Cmd/Ctrl+Shift+P`）、再割り当て可能なショートカットレジストリ（`F1`）、フォントサイズとリガチャー制御、System / Light / Dark テーマ、および下書きを破棄しないライブの英語／ロシア語インターフェース切り替え | [キーボードコマンド](/ja/docs/tooling/studio#keyboard-commands) |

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

出力された URL をブラウザで開きます。デフォルトでは、Studio は `127.0.0.1` にバインドし、すべての `/api` および `/events` リクエストで検証される新規の 256 ビット CSPRNG セッション認証情報を生成します。Studio を含む CLI ビルドでは `verum studio [WORKSPACE]`（エイリアス `verum playground`）も利用できます。

`verum studio` およびスタンドアロンの `verum-studio` はどちらも、`--host`（`VERUM_STUDIO_HOST`）、`--port`、`--public-origin`（`VERUM_STUDIO_PUBLIC_ORIGIN`）、および `--token`（`VERUM_STUDIO_TOKEN`、24 文字以上）を通じて、リモート開発、ビルド、または GPU ノード上でのホスティングをサポートしています。

```bash
# リモートノード上の HTTPS リバースプロキシ配下で実行
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

SSH ポートフォワーディング、WireGuard／Tailscale への直接バインド、およびリバースプロキシの設定手順については、[ローカルおよびリモートノードでのホスティング](/ja/docs/tooling/studio#local-and-remote-node-hosting)を参照してください。

:::note{title="セキュリティおよび実行境界"}
Verum Studio はデフォルトで厳格な DNS リバインディング保護とともに `127.0.0.1` にバインドし、すべての `/api` および `/events` リクエストで定数時間の Bearer トークン認証を必須とし、クロスオリジン CSRF を拒否します。リモートノードでホスティングする場合は、HTTPS リバースプロキシ、WireGuard、Tailscale、または SSH トンネルを介して TLS を終端してください。送信された Verum プログラムはホスト OS アカウントの権限で実行されます。ウォールタイムおよびストリームの予算はリソース制限であり、OS レベルのサンドボックスではありません。信頼できるコードのみを開いて実行してください。
:::

## ライトテーマとダークテーマの同等性 {#light-and-dark-theme-parity}

Verum Studio のすべてのパネル（Explorer、CodeMirror エディタ、Diagnostics、Proof Evidence、Structure、Diff Review、Command Palette、Settings）は、**System**、**Light**、および **Dark** モードをサポートする単一のセマンティック CSS トークンテーブル上に構築されています。上記のライブキャプチャギャラリーにある **Compare both** ボタンを使用して Light と Dark の同等性を並べて確認するか、任意のキャプチャをクリックしてフルスクリーンで詳しく確認してください。

## 関連ドキュメント {#continue-reading}

- [Verum Studio 完全リファレンスマニュアル](/ja/docs/tooling/studio) — ショートカット、証明リプレイ契約、ランタイム診断、エージェントの役割、および標準ライブラリビルドの比較
- [ネイティブ証明リプレイ（`verum-native/1`）](/ja/docs/tooling/native-proof-replay) — 証明ワーカーが使用する厳密な二重代入 + NbE カーネル規則
- [Language Server Protocol（`verum lsp`）](/ja/docs/tooling/lsp) — 共有コンパイラ解析サービス
- [CLI ＆ ツール](/ja/docs/tooling/cli) — コマンドラインでのビルド、チェック、検証、およびティア同等性ワークフロー
