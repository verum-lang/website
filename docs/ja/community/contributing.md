---
sidebar_position: 1
title: コントリビューション
description: 変更の提案方法、Issue の起票手順、Pull Request の提出方法。
locale: "ja"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/ja/docs/community/contributing"
---

# Verum への貢献 {#contributing-to-verum}

ご協力ありがとうございます。Verum プロジェクトは、ドキュメント修正、バグ報告、適合性テスト、コンパイラや標準ライブラリの実装、研究プロトタイプなど、あらゆる規模の貢献によって成長しています。

## はじめに {#where-to-start}

### Verum を使っていてバグを見つけた場合 {#using-verum-and-found-a-bug}

プロジェクトリポジトリに次の情報を添えて Issue を起票してください。

- `verum --version` の出力。
- 最小再現コード（可能であれば 20 行以内）。
- 期待した挙動と実際の挙動。
- ビルドコマンド、OS、CPU アーキテクチャ。

**コンパイラ自体がクラッシュした場合（panic または `segmentation fault`）**、ツールチェーンは `~/.verum/crashes/` に構造化レポートを自動出力しています。次のコマンドで添付できます。

```bash
verum diagnose bundle --scrub-paths     # 共有用に安全な tar.gz を作成
# `gh` CLI が設定済みの場合:
verum diagnose submit --dry-run         # プレビュー後、--dry-run を外して実行
```

レポートにはクラッシュ時のコンパイラフェーズ、バックトレース、実行コマンド、フィルタ済み環境変数が含まれます（秘匿情報と思われる環境変数は自動で伏せられ、`--scrub-paths` を付けると `$HOME` が `~`、ユーザー名が `<user>` に置換されます）。全手順は **[ツール → クラッシュ診断](/ja/docs/tooling/diagnostics)** を参照してください。

### 機能を提案したい場合 {#want-to-suggest-a-feature}

小さな追加であれば、ユースケースを記した Issue を起票してください。

言語サーフェス、型システム、検証モデル、標準ライブラリ ABI に触れる変更は、まず**RFC を提案**してください。動機、文法への影響、型システム規則、代替案をまとめた設計 Issue または Pull Request として提出します。

RFC はマージ前に **2 週間のコメント期間**を経ます。大規模な提案（型システム変更や検証モデル変更）はさらに時間を要する場合があります。

### 何かを実装したい場合 {#want-to-implement-something}

1. **[Issue トラッカー](https://github.com/verum-lang/verum/issues)** で進行中の作業を確認し、メンテナと優先度を相談してください。
2. 作業重複を防ぐため、着手前に **Issue 上で担当を表明**してください。
3. **早めに Draft PR を作成**し、タイトルに「WIP」と付けて初期実装を共有し、仕上げる前にフィードバックを得てください。
4. 非自明な変更には**テストとドキュメント**が必須です。

## 開発環境のセットアップ {#development-setup}

前提条件：

- **Rust ツールチェーン**：`rust-toolchain.toml` に固定されています（Rust edition 2024。`cargo` を実行すると `rustup` が固定された nightly チャネルを自動導入します）。
- **LLVM 23.1.8**：`./llvm/build.sh` で `llvm/install/` 配下へローカルビルドします（`verum_llvm_sys` と `verum_codegen` がリンクします）。
- 既定のビルドでは `vendor/z3` のソースから Z3 5.5.0 をコンパイルします。オプションの cvc5 バックエンドには cvc5 1.5.0 が必要です。
- **ホスト OS**：macOS または Linux にネイティブ対応。Windows は MSVC または WSL2 経由でサポート。

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# オプション：cvc5 バックエンドを開発する場合は、そのサブモジュールも初期化します：
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # llvm/install/ にローカル LLVM 23.1.8 をビルド
cargo build --release -p verum_cli
./target/release/verum --version
```

LLVM のソース、ビルド成果物、インストール先をリポジトリの外に配置するには、ビルド前に `VERUM_LLVM_BUILD_ROOT` に絶対パスを指定します。SDK のバージョンを切り替える際は新しいディレクトリを使ってください。

### コンパイラの開発 {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

主要クレートには `verum_common`、`verum_lexer`、`verum_fast_parser`、`verum_parser`、`verum_ast`、`verum_types`、`verum_cbgr`、`verum_smt`、`verum_kernel`、`verum_vbc`、`verum_codegen`、`verum_verification`、`verum_modules`、`verum_compiler`、`verum_cli`、`verum_lsp`、`verum_dap`、`verum_workbench` が含まれます。

ワークスペース全体の構成と各クレートの責務は [アーキテクチャ → クレートマップ](/ja/docs/architecture/crate-map) を参照してください。

### 標準ライブラリと適合性スイートの開発 {#working-on-the-stdlib-and-conformance-suite}

標準ライブラリのソースは `core/` に、適合性スイートは `core-tests/` と `vcs/specs/` にあります。

```bash
# コンパイラのテストスイートから core/ 標準ライブラリ契約を検証
cargo test -p verum_compiler --test core_stdlib_validation_test

# Verum Conformance Suite (VCS) を実行
cd vcs
make test-l0 test-l1
```

### ドキュメントサイトの開発 {#working-on-the-docs-site}

公開ドキュメントは別リポジトリ `website` に置かれ、Node 24 と `pnpm` を用いて **Omnitron Lumen** と **Prism** でビルドされます。

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # ライブリロード付き Lumen 開発サーバー
pnpm check           # Lumen のコーパス・翻訳・適合性ゲートを実行
pnpm build           # 検証済み本番ビルドをフル実行
```

レジストリ設定やリリース検証ゲートの詳細は `website` リポジトリの `README.md` を参照してください。

## コーディング規約 {#code-standards}

### Rust（コンパイラコード） {#rust-compiler-code}

- **整形**：コミット前に `cargo fmt --all` を実行します。
- **警告とリント**：`RUSTFLAGS="-D warnings" cargo build --workspace --locked` および `cargo clippy --workspace --all-targets` が警告ゼロで通る必要があります。
- **テスト**：インラインの `#[cfg(test)]` ではなく `tests/` 配下に配置します。新規 `pub fn` には rustdoc コメントを付けてください。
- **意味型**：Verum 境界では Rust 標準の生のコレクションではなく `verum_common::{List, Text, Map, Set, Maybe, Shared}` を使用します。
- **有界走査**：深い再帰の回避にスタック拡張ライブラリやスレッドスタック増量を使わず、明示的な有界ワークキューや構造的に有界な処理を用います。
- **VBC 組み込み**：言語および標準ライブラリのプリミティブは、インタプリタとネイティブバックエンドで直接ローワリングされる VBC 組み込みとして実装し、プロジェクト独自の C/C++ シムは使いません。
- **パニック方針**：ライブラリクレートはユーザー入力でパニックしては**なりません**（`Result` を伝播させます）。バイナリクレート（`verum_cli`）のみ回復不能なシステムエラーを明確なメッセージ付きで報告できます。
- **Unsafe**：すべての `unsafe` ブロックに不変条件を正当化する `// SAFETY:` コメントを付けます。

### Verum（標準ライブラリ＋テスト） {#verum-stdlib-tests}

- **文法**：`grammar/verum.ebnf` に厳密に従います（`type Name is ...`、`implement`、`mount`、`Heap`、`List`、`Text`、`f"..."`、`@macro(...)` を用い、Rust 風の `!` マクロ構文は使いません）。
- コミット前に **`verum fmt`** を実行します。
- **`verum lint --deny-warnings`** が通る必要があります。
- 重要な不変条件には**篩型**を用います。
- **検証アノテーション**：プロジェクトプロファイルの既定値は `runtime`（`application` および `systems`）または `formal` / `certified`（`research`）であり、`[verify].default_strategy` の既定値は `"formal"` です。安全重要な標準ライブラリ関数には明示的に `@verify(formal)`（またはそれ以上）のアノテーションを付けてください。

### コミットメッセージ {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

種別：`feat`、`fix`、`perf`、`refactor`、`docs`、`test`、`build`、`chore`、`ci`。例：

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Pull Request の流れ {#pull-request-flow}

1. リポジトリをフォークします。
2. `feat/short-description` または `fix/short-description` ブランチを作成します。
3. 早めにプッシュして Draft にします。
4. レビュアーが進捗を追えるよう、レビュー指摘は追加コミットで対応します。
5. 長期的な履歴として独立して理解できるコミットメッセージを記述します。

レビュー中に PR ブランチへ force-push **しないでください**。議論の文脈が失われます。

### レビューチェックリスト {#review-checklist}

レビュー依頼前の確認事項：

- [ ] `cargo fmt --all -- --check` がクリーン。
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` がクリーン。
- [ ] `cargo clippy --workspace --all-targets` がクリーン。
- [ ] `cargo test --workspace --lib --bins` が通過。
- [ ] 言語または標準ライブラリの変更について `cd vcs && make test-l0 test-l1` が通過。
- [ ] コミットメッセージが規定形式に沿っている。
- [ ] 新しい挙動にテストがある。
- [ ] 公開 API の変更がドキュメント化されている（rustdoc およびウェブサイト）。

## ライセンス {#licensing}

Verum はオープンソースです（MIT / Apache-2.0 の条件についてはリポジトリの `LICENSE` ファイルおよびワークスペースの `Cargo.toml` を参照してください）。PR を提出することで Developer Certificate of Origin の遵守を表明し、プロジェクトのライセンスの下で貢献を許諾することに同意したものとみなされます。

## コミュニケーション {#communication}

- **GitHub**：Issue、Pull Request、および自由な議論向けの Discussions。
- **Zulip**：日々の技術議論やオフィスアワーは `verum-lang.zulipchat.com`。
- **セキュリティ**：脆弱性は公開 Issue ではなく `security@verum-lang.org` へ非公開で報告してください。

## 後方互換性 {#backwards-compatibility}

### 1.0 未満 {#before-1-0}

Verum は 1.0 未満です。**破壊的変更が発生します。** 最小限に抑えリリースノートで告知するよう努めますが、1.0 未満の期間中は semver に依存できません。

### 1.0 以降 {#after-1-0}

安定した semver に移行します。`1.x` は少なくとも 1 マイナーリリースの非推奨期間を置かずに `1.x-1` の API 契約を破壊しません。

## コアチームの意思決定プロセス {#core-team-decision-process}

- 異論の少ない変更は**緩やかな合意（Lazy consensus）**。PR を 48 時間公開し、反対がなければマージします。
- 言語や標準ライブラリ ABI の変更はコアメンテナ間の**過半数決**。
- 文法、型システム、検証モデル、VBC オペコード集合を変更するものは **RFC の承認**が必須です。

## 期待される姿勢 {#expectations}

- **レビューへの応答**：アクティブなレビュー中は 1 週間以内に返答してください。
- **起票した Issue の管理**：解決後は速やかにクローズし、方針が変わった場合は状況を更新してください。
- **新規参加者の歓迎**：すべての Verum 開発者はかつて初めてのコントリビュータでした。

## 功績の記載 {#recognition}

貢献はコミット履歴とリリースノートに記録されます。標準ライブラリモジュールや検証基盤への継続的な貢献など特筆すべき取り組みは、リリースブログ記事でも謝辞を掲載します。

## 関連項目 {#related}

- **[行動規範](/ja/docs/community/code-of-conduct)** — 互いに守り合う基準。
- **[アーキテクチャ → クレートマップ](/ja/docs/architecture/crate-map)** — 各クレートの役割。
