---
sidebar_position: 1
title: "コントリビュート"
description: "変更の提案、Issue の起票、プルリクエストの送信方法。"
locale: "ja"
canonicalId: "community/contributing"
canonicalSha256: "a3e7e883368e78a5"
slug: "/ja/docs/community/contributing"
---

# Verum へのコントリビュート {#contributing-to-verum}

ご協力いただきありがとうございます。Verum プロジェクトは、ドキュメントの修正やバグ報告から、大規模な機能の実装や研究プロトタイプまで、あらゆる規模の貢献によって成長してきました。

## はじめに {#where-to-start}

### Verum を使用していてバグを見つけた場合 {#using-verum-and-found-a-bug}

以下の情報を含めて、プロジェクトリポジトリに Issue を起票してください。
- `verum --version` の出力。
- 最小の再現コード（可能であれば 20 行以内）。
- 期待される動作と実際に起きた動作。
- ビルドコマンド、OS、CPU アーキテクチャ。

リポジトリルートにあるラベルテンプレートにより、残りの分類は自動化されます。

**コンパイラ自体がクラッシュした場合（panic または `segmentation fault`）**、ツールチェーンはすでに構造化されたレポートを `~/.verum/crashes/` 配下に出力しています。次のコマンドでレポートを添付してください。

```bash
verum diagnose bundle --scrub-paths     # 共有しても安全な tar.gz を生成
# または、`gh` CLI が設定されている場合：
verum diagnose submit --dry-run         # プレビュー後、--dry-run を外して実行
```

このレポートには、コンパイラが実行中だったフェーズ、バックトレース、正確なコマンド、およびフィルタリング済みの環境変数（シークレットに見える環境変数は自動的に伏せ字化され、`--scrub-paths` を指定すると `$HOME` が `~` に、ユーザー名が `<user>` に置換されます）が含まれます。全体のワークフローについては **[ツール → クラッシュ診断](/ja/docs/tooling/diagnostics)** を参照してください。

### 機能を提案したい場合 {#want-to-suggest-a-feature}

小規模な追加であれば、ユースケースを記載した Issue を起票してください。

言語仕様の表面、型システム、または標準ライブラリ ABI に触れる変更については、まず **RFC を作成してください**。テンプレートは `docs/rfcs/TEMPLATE.md` です（まだ存在しない場合は、整備されるまで自由形式で RFC を記述してください）。

RFC はマージ前に **2 週間のコメント期間**を経ます。大規模なもの（型システムの変更、検証モデルなど）はさらに時間がかかる場合があります。

### 何かを実装したい場合 {#want-to-implement-something}

1. **[Issue トラッカー](https://github.com/verum-lang/verum/issues)** で進行中の作業を確認し、メンテナーと優先順位を相談してください。
2. 作業を始める前に **Issue 上で担当を宣言** し、作業の重複を防いでください。
3. **早めにドラフト PR を作成** し、タイトルに「WIP」を付けて初期の作業をプッシュし、仕上げる前にフィードバックを得てください。
4. 些細でない変更には **テストとドキュメント** が必須です。

## 開発環境のセットアップ {#development-setup}

```bash
git clone <repository-url>
cd verum
./scripts/bootstrap.sh           # Rust 1.82+、LLVM 21、バンドルされた SMT ソルバーをインストール
cargo build --release -p verum_cli
./target/release/verum --version
```

初回のブートストラップには 20〜40 分かかります（LLVM のコンパイルが大半を占めます）。

### コンパイラの作業 {#working-on-the-compiler}

```bash
cargo build -p verum_compiler
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench smt_obligations
```

クレート構成：
- `verum_lexer`、`verum_fast_parser`、`verum_ast`、`verum_types`、
  `verum_cbgr`、`verum_smt`、`verum_vbc`、`verum_codegen`、
  `verum_verification`、`verum_compiler`、`verum_cli`、`verum_lsp`、
  `verum_workbench`。

各クレートの役割については [アーキテクチャ → クレートマップ](/ja/docs/architecture/crate-map) を参照してください。

### 標準ライブラリの作業 {#working-on-the-stdlib}

```bash
cd core
# .vr ファイル（直接編集）
cd ..
cargo test -p verum_compiler --test stdlib
```

### ドキュメントサイトの作業 {#working-on-the-docs-site}

ドキュメントは website リポジトリ（別リポジトリ）で管理されています。サイトは Docusaurus プロジェクトです。

```bash
cd website
npm ci
npm run start
```

詳細は website リポジトリの README を参照してください。

## コーディング規約 {#code-standards}

### Rust（コンパイラコード） {#rust-compiler-code}

- **フォーマット**: コミット前に `cargo fmt` を実行してください。CI で検証されます。
- **リント**: `cargo clippy --all-targets --all-features -- -D warnings` が通る必要があります。
- **テスト**: ユニットテストはファイル内に `#[cfg(test)]` で記述し、統合テストは `tests/` に配置します。新しい `pub fn` にはすべて使用例付きの rustdoc コメントが必要です。
- **パニック方針**: ライブラリクレートはユーザー入力に対してパニック**してはなりません**（`Result` を伝播させてください）。バイナリクレート（`verum_cli`）は、回復不能なシステムエラー時に明確なメッセージを添えてパニックして構いません。
- **Unsafe**: 不変条件を正当化する `// SAFETY:` コメントを必ず併記してください。

### Verum（標準ライブラリ + テスト） {#verum-stdlib-tests}

- コミット前に **`verum fmt`** を実行してください。
- **`verum lint --strict`** が通る必要があります。
- 不変条件が本質的に重要な箇所には、常に**篩型**を使用してください。
- デフォルトは **`@verify(static)`** です。安全性が極めて重要な関数では `@verify(formal)` に引き上げてください。

### コミットメッセージ {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

タイプ：`feat`、`fix`、`perf`、`refactor`、`docs`、`test`、`build`、`chore`。例：

```
feat(smt): add SyGuS adapter integration

Route synthesis obligations (@verify(synthesize)) to a SyGuS-capable
adapter. The default adapter doesn't support SyGuS; the router now
checks the obligation kind at classification time and dispatches
accordingly.

Closes #1234.
```

### プルリクエストの流れ {#pull-request-flow}

1. リポジトリをフォークします。
2. ブランチを作成します：`feat/short-description` または `fix/short-description`。
3. 早めにプッシュし、ドラフトとして作成します。
4. レビューのフィードバックには追加コミットで対応し、レビュアーが変更の推移を追えるようにします。
5. 承認後、メンテナーがスカッシュマージを行います。

レビュー中に PR ブランチへ強制プッシュ（force-push）を**行わないでください**。議論のコンテキストが失われます。追加コミットを重ねる形式を推奨し、マージ時にスカッシュを行います。

### レビューチェックリスト {#review-checklist}

レビューを依頼する前に以下を確認してください。

- [ ] `cargo fmt` で差分がないこと。
- [ ] `cargo clippy -- -D warnings` が通ること。
- [ ] `cargo test --workspace` が通ること。
- [ ] コミットメッセージが規約に従っていること。
- [ ] 新しい動作に対するテストがあること。
- [ ] 公開 API の変更がドキュメント化されていること（rustdoc またはウェブサイトドキュメント）。

## ライセンス {#licensing}

Verum は **Apache-2.0 OR MIT** のデュアルライセンスです。あなたの貢献も同一条件で受け入れられます。PR を提出することにより、Developer Certificate of Origin（DCO）に準拠していることを表明したものとみなされます。

## コミュニケーション {#communication}

- **GitHub**: Issue および PR。
- **Discussions**: バグ報告ではない自由形式の質問向け。
- **Matrix**: `#verum:matrix.org`。
- **週間オフィスアワー**: 毎週木曜日 18:00 UTC（Matrix 上で開催）。
- **セキュリティ**: `security@verum-lang.org` — PGP 鍵は `SECURITY.md` にあります。

## 後方互換性 {#backwards-compatibility}

### 1.0 以前 {#before-1-0}

Verum は 1.0 以前の段階です。**破壊的変更が発生します。** 変更は最小限にとどめ、リリースノートで告知するよう努めていますが、1.0 以前の期間については semver に依拠することはできません。

### 1.0 以降 {#after-1-0}

安定した semver を適用します。`1.x` では、少なくとも 1 つのマイナーリリースにわたる非推奨化パスを経ずに `1.x-1` の API 契約を破壊することはありません。

## コアチームの意思決定プロセス {#core-team-decision-process}

- **レイジーコンセンサス**: 論争のない変更に適用されます。PR を 48 時間オープンにし、異議がなければマージします。
- **過半数決**: 言語仕様および標準ライブラリ ABI の変更については、コアメンテナー間の過半数決を行います。
- **RFC 承認**: 文法、型システム、検証モデル、または VBC（Verum バイトコード）オペコードセットを変更するあらゆる提案には RFC の承認が必要です。

## 期待される姿勢 {#expectations}

- **レビューへの応答**: アクティブなレビュー中の変更については 1 週間以内に応答してください。
- **起票した Issue の管理**: 解決した Issue は速やかにクローズし、他の作業に移った場合はステータスを更新してください。
- **新規参加者の歓迎**: Verum のエンジニアは皆、かつては初めての貢献者でした。

## 謝辞と記録 {#recognition}

貢献内容はリリースノートおよび AUTHORS ファイルに記録されます。特筆すべき貢献（特に標準ライブラリモジュールや新しい検証バックエンドへの継続的な取り組み）は、リリースブログ記事でも紹介されます。

## 関連項目 {#related}

- **[行動規範](/ja/docs/community/code-of-conduct)** — お互いに遵守する行動基準。
- **[アーキテクチャ → クレートマップ](/ja/docs/architecture/crate-map)** — 各クレートの役割。
