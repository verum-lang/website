---
sidebar_position: 1
title: CLI
description: "Verum ドキュメント: CLI。"
locale: "ja"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/ja/docs/tooling/cli"
---

# `verum` — コマンドラインインターフェース {#verum-command-line-interface}

`verum` バイナリは自己完結型の単一実行ファイルであり、コンパイラ、インタプリタ、リンカ、パッケージマネージャ、LSP サーバ、フォーマッタを 1 つに統合しています。以下のサブコマンドを提供します。

## クイックスタート — 目的別のコマンド {#task-to-command}

| 目的 | コマンド |
|---|---|
| 新しいプロジェクトを作成する | `verum new my_app`（または `--template cli-app` / `web-api` / `library`） |
| 単一の `.vr` ファイルを高速に実行する（Tier 0 インタプリタ） | `verum run --interp src/main.vr` |
| バイナリをビルドせずに型チェックを行う | `verum check` |
| SMT を用いて篩型と契約を検証する | `verum verify`（デフォルトは `--mode proof`） |
| `tests/` 配下の単体テスト・プロパティテストを実行する | `verum test`（または `verum test --interp --filter <substr>`） |
| 最適化されたネイティブ AOT バイナリをビルドする（Tier 1） | `verum build --release` |
| CI でコードのフォーマットとリントを行う | `verum fmt --check && verum lint --deny-warnings` |
| ビジュアル Studio IDE を起動する | `verum studio` |

### 実行可能な CLI ターゲット {#runnable-cli-target}

このファイルを `src/main.vr` として保存する（または `verum run --interp` に直接渡す）ことで、`verum check`、`verum run --interp`、`verum build`、`verum test` のスモークテストを行えます。

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## プロジェクトのライフサイクル {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## ビルド、実行、テスト {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` はデフォルトでインタプリタを使用します。`verum run` または `verum run ./my-project` でプロジェクトを実行する場合は、マニフェストの `[codegen].tier`（デフォルトは `"aot"`）が使用されます。バックエンドを明示的に選択するには `--interp` または `--aot` を指定します。`--tier interpret` と `--tier aot` も同等の名前付きセレクタです。`--release` は、選択されたバックエンドを上書きせずにビルド設定を変更します。優先順位と設定については [実行モード](/ja/docs/architecture/runtime-tiers#selecting-the-execution-mode) を参照してください。

明示的に指定されたインタプリタ実行ファイルは、コンパイラがキャッシュ済みバイトコードを再利用する場合を含め、自身のエントリポイントを選択します。プロジェクト内の複数のモジュールが `main` を宣言している場合は、実行したい `main` を含むファイルを指定してください。[エントリポイント](/ja/docs/getting-started/project-structure#entry-points) を参照してください。

### スクリプトの呼び出し {#script-invocation}

**単一ファイルスクリプト**では、`#!` シェバン行またはインラインの `// /// script` メタデータブロックを使用することで、`fn main()` で囲まずにトップレベル文を記述できます。`run` サブコマンドなしの `verum file.vr` および `./file.vr` による直接実行には先頭バイトの `#!` シェバンが必要であり、デフォルトでインタプリタを使用します。スクリプトをネイティブコードにコンパイルするには `verum run --aot file.vr`（または `// /// script` フロントマターの `[profile] tier = 1`）を使用します。ワンライナーやパイプラインには `verum -e '<code_or_expr>'` または標準入力からの `verum -` を利用できます。

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # OS レベルのシェバン実行（先に chmod +x を実行）
$ verum hello.vr                # `run` なしの短縮呼び出し（#! が必要）
$ verum -e '21 * 2'             # インライン式（42 を自動出力）
$ echo 'print(42);' | verum -   # 標準入力からスクリプトを実行
```

シェバンのない `.vr` ファイルには明示的な `verum run` 形式を使用する必要があります。短縮形式を呼び出すと、`verum run` の使用を案内する実行可能なアドバイスが表示されます。完全な仕様、フロントマターのスキーマ、および終了コードの伝播は **[入門 → スクリプトモード](/ja/docs/getting-started/script-mode)** に記載されています。

#### 権限フラグ {#permission-flags}

スクリプトの権限フラグを設定するには、明示的な `verum run` 形式を使用します。これらのフラグはフロントマター宣言を補強します。

```bash
verum run --allow=<scope>[=<target>] script.vr  # 単一の許可を追加
verum run --allow-all script.vr               # すべての権限を許可
verum run --deny-all script.vr                # 権限セットを空に設定
```

`--allow` は複数回指定できます。`--allow=net=api.example.com:443 --allow=fs:read=./data` とすると両方が設定されます。`--allow-all` と `--deny-all` は排他的であり、繰り返し指定された `--allow` フラグを上書きします。

短縮呼び出し `verum script.vr ...` でファイル名の後に続く引数はスクリプトに渡されます。ランナーフラグを設定する場合は `verum run` を使用してください。

明示的な権限フラグを指定すると、フロントマターがなくてもポリシーが適用されます。明示的な空の権限配列および `--deny-all` は強制された空の許可セットを選択し、宣言とフラグの両方を省略した場合は従来の無制限実行が維持されます。権限モードと許可内容は VBC（Verum バイトコード）および AOT キャッシュの識別子に含まれます。

ファイルシステムの `fs:read` と `fs:write` 権限は字句的パス正規化を伴って個別に強制され、`env` 権限は読み取り・書き込み・`env.vars()` の列挙を制御し、`net` 権限は `*.domain` ワイルドカードサブドメインをサポートします。ランタイム境界テーブル外の未分類な生 FFI シンボルは引き続き FFI ゲートをバイパスするため、これらのランタイム制御は信頼できないコードに対する OS レベルの隔離を置き換えるものではありません。[スクリプト権限と強制の制限](/ja/docs/getting-started/script-mode#enforcement-limits) を参照してください。

`verum test` と `verum bench` は開発者向けのテスト環境を構成しており、統合シュリンク機能付きプロパティベーステスト、パラメータ化テスト、決定論的シードリプレイ、CI 出力形式（JUnit / TAP / SARIF）、Criterion スタイルの時間予算ベンチマークを備えています。完全なガイドは **[ツール → テスト](/ja/docs/tooling/testing)**、PBT の詳細は **[ツール → プロパティテスト](/ja/docs/tooling/property-testing)** を参照してください。

## 標準ライブラリのコンパイル {#standard-library-compilation}

開発中に個別のモジュールをチェックするには、修飾されたファイルモジュール名を渡します。コンパイラはターゲットに応じて選択されたソースツリー全体に対してインポートを解決し、指定されたモジュールの本体を型検査します。

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

デフォルトでは、チェックにはホストプラットフォームが使用されます。別のプラットフォーム向けに `@cfg` で有効化される宣言や関数本体を選択するには `--target` を使用します。たとえば、macOS 上で Linux 向けソースをチェックできます。

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

ターゲットによって除外されたモジュールはチェックに失敗します。ソースチェックはアーカイブを公開せず、ターゲットコードも実行しません。

すべてのモジュールをチェックしてアーカイブとそのメタデータを生成するには、フルビルドを実行します。

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` は独立したソース受入ワーカー数を制限します。逐次受入を行う場合は `1` を指定し、コンパイラの利用可能並列数のデフォルトを使用する場合はオプションを省略します。0 および非整数値は拒否されます。このワーカー予算はすべてのコンパイルフェーズを並列化するわけではありません。各ワーカーは独自の推論状態を保持し、宣言は不変なプロジェクトスナップショットを通じて共有されます。ソース診断メッセージは元の順序を保ち、選択されたソースツリー内のファイルを指します。あるメソッドが失敗しても、コンパイラは同じ実装内の他の有効なメソッドのチェックを継続します。各診断メッセージは原因となったメソッドを指します。

複数のモジュールが同一の関連ソース範囲を報告した場合、失敗サマリにはそのファイル、行、利用可能な場合は診断コード、および影響を受けたモジュール数が表示されます。たとえば、複数のフィールドアクセスエラーが同じ可視性宣言に行き着くことがあります。個々のエラーは、引き続きコンパイラが拒否した使用箇所を示します。

ソース受入に失敗が 1 つでもあると、アーカイブの公開は阻止されます。正常なプロダクション呼び出しでは、アーカイブ、型メタデータ、シンボルグラフ、およびそれらの検証レシートが書き出されます。`--target` を指定する場合、アーカイブ生成元のビルドターゲットと一致している必要があります。

`Modules with unavailable operations` は、利用できない組み込み命令（intrinsic）またはメタ関数をコンパイラが検出した一意なソースモジュール数を数えます。1 つのアーカイブメンバに複数のソースモジュールが含まれる場合があります。この数値がゼロでなくてもビルドはアーカイブを公開できますが、報告された操作に到達するとパニックが発生します。

`--verbose` を指定すると、`verum stdlib precompile` は公開後に標準エラー出力へレポート行を書き出します。先頭の `[stdlib-unavailable] `（末尾のスペースを含む）を取り除き、残りの行を JSON として解析します。`affected_modules` フィールドが上記の件数を示します。`operations` の各エントリは、ソース `module`、ソースファイル内の 0 始まりのバイト `offset`、囲んでいる `function`（または `<top-level>`）、および `operation` を識別します。空配列は、このビルドで該当箇所が見つからなかったことを意味します。プロジェクトを実行して、使用されるコードパスを確認してください。

Rust ツールチェーンをビルドする際は、`VERUM_PRECOMPILE_THREADS` に同じ正のワーカー数を設定して自動標準ライブラリコンパイルを制御できます。このスケジューリング設定によって、古いアーカイブが有効になったり、意味チェックが無効化されたりすることはありません。

## アーキテクチャクエリとティア同一性 {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # このコードは何を実行できるか？
verum diff-tiers FILE [--json]        # 両ティアの結果が一致するか？
```

**`verum arch query`** は、ATS-V-2 の推論優先原則におけるマシン向けクエリに答えます。すなわち、モジュールの*推論された*ケイパビリティサーフェス（行多相解決かつ推移的 — ヘルパーの `Network` はコールグラフを通じてモジュールサーフェスに到達し、マウントされた呼び出し先もモジュール境界を越えて解決されます）、宣言されている場合は `@arch_module` *ピン*、および両者の双方向判定 — **エスカレーション**（コードがピンを超過している）と **デッドライト**（ピン留めされているが行使されていない） — を返します。関数ごとのサマリには開いた行変数（名前付きケイパビリティ保持パラメータ）が含まれ、未解決のローカル呼び出しは*推測せずそのまま表面化*されます。`--json` は、コーディングエージェントが ask → patch → diff サイクルで消費する追記専用の機械向けスキーマを出力します。すべてのアトムはその由来（`computed`、または extern ピンおよびプロトコル `@max_shape` 宣言の引用元）を保持します。

**`verum diff-tiers`**はプログラムを 2 回実行します。同じ入力を使い、各実行の書き込み先を分けてください。両方の実行経路を確認でき、どちらも終了コード `0` で終了し、`stdout` がバイト単位で一致した場合にのみ `identical` と判定します。それ以外は `DIVERGENT` と判定し、終了コード `3` を返します。`--json` レポートの `reason` に理由、各実行の `route` に実行経路が表示されます。出力が異なる場合は最初に差がある行とバイトオフセットも確認できます。

## バイナリシェイプマニフェスト {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # このバイナリは何を行うと主張しているか？
```

すべての AOT バイナリには**シェイプマニフェスト**が埋め込まれています。これはマジックタグ付きの JSON ブロックであり、スキーマバージョン、ビルドツールチェーン、およびコンパイラが判定したプログラムのケイパビリティサーフェス（ピン留めおよび推論済み）を保持します。`verum inspect` はこれを**コンパイラなしで** — どこにあるどの Verum バイナリからでも — 読み出すため、デプロイ済み成果物に対してビルドから何年経っても「何を行えるか？」を照会できます。Verum 以外のバイナリは推測されることなく診断メッセージとともに拒否されます（終了コード 1）。

## 検証と解析 {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` は協調する 2 つのエンジンを実行します。高速テキストスキャンパス（Rust 風記法の誤用、コンテキスト宣言の欠落、CBGR（ケイパビリティ付き世代参照）のホットパスなどの 20 ルール）と、AST 駆動パス（篩型やその他 Verum 固有の構造的証拠に基づくルール）です。組み込みルール一式については **[リファレンス → Lint ルール](/ja/docs/reference/lint-rules)**、設計については **[アーキテクチャ → Lint エンジン](/ja/docs/architecture/lint-engine)**、pre-commit / CI / 移行レシピについては **[クックブック → Linter レシピ](/ja/docs/cookbook/linter-recipes)** を参照してください。

検証モードは **[検証 → 段階的検証](/ja/docs/verification/gradual-verification)** に記載されている戦略に対応しています。

### 監査サブコマンド — `verum audit` {#audit-subcommands}

`verum audit` はプロジェクト全体の信頼境界チェックツールです。**52 のゲート**（9 つのバンドに整理された 51 の個別ゲートと `--bundle` アグリゲータ）に加え、ゲート修飾フラグ（`--no-coord`、`--docker`、`--backend`、および `--strict`）を提供しています。各ゲートは人間が読める形式と構造化 JSON 出力（`target/audit-reports/*.json` 配下）の両方を出力し、JSON はアーカイブ利用のため `schema_version` で固定されています。述語レベルの形式化については [検証 → 健全性ゲート](../verification/soundness-gates.md)、ワークフローについては [ATS-V → 監査プロトコル](../architecture-types/audit-protocol.md) を参照してください。

#### カーネル健全性バンド（13 ゲート） {#kernel-soundness-band-13-gates}

| フラグ | 検証対象 |
|--------|----------|
| `--kernel-rules` | 信頼基盤の推論規則一覧（引用付きで 1 行 1 規則） |
| `--kernel-recheck` | プロジェクト内のすべての定理を信頼基盤に対して再検査 |
| `--kernel-soundness` | 抽象規則インベントリを検査し、Lean および Coq のスキーマファイルを出力します。レポートには未サポート操作と欠落したモデル判定が列挙されます。外部ツール実行と Rust 対応関係の証拠は別個に扱われます。 |
| `--trust-extension-report` | 各規則のスキーマ状態、未検証フレームワーク参照、明示的認容、実行可能な拒否、または欠落したモデル判定を列挙します。[フレームワーク公理](/ja/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | それぞれのエクスポートに対して Lean、Coq、Isabelle を実行します。Lean と Coq はサポートされる規則スキーマを検査し、Isabelle は構造的フラグメントをカバーします。`SchemaElaborated` 結果は、ツールが生成されたスキーマを受理したことを意味します。`--backend` で証明器を選択し、`--strict` は選択された各証明器が利用可能であることを要求します。[外部証明器による検証](/ja/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | 標準証明書バッテリーを Rust と Lean 実行可能ファイルの両方で実行し、各入力に対する受理/拒否判定を比較します。[差分 Lean チェッカー](/ja/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | kernel_v0 の Verum セルフホストマニフェストとファイルシステムの整合性 |
| `--kernel-intrinsics` | カーネル組み込み命令レジストリ — すべての `kernel_*` ディスパッチエントリ |
| `--kernel-discharged-axioms` | 組み込み命令の証拠インベントリ。`structural_only`、証明解消数ゼロ、未検証義務に対しては非ゼロ |
| `--differential-kernel` | 標準 24 証明書バッテリーに対する N-way 一致ゲート。デフォルトのカーネルレジストリ — Slot A（双方向 + WHNF）、Slot B（クロージャ + レベル索引付きクォートによる評価による正規化）、Slot C（マニフェスト駆動メタ健全性検証器） — を通じてすべての証明書を実行し、満場一致の受理/拒否を検証します。`--differential-lean-checker` と相補的です。あちらが信頼基盤カーネルを別言語の独立した Lean 再実装と比較するのに対し、このゲートは同一プロセス内で構造的に異なる 3 つのアルゴリズムを同一バッテリー上で比較します。[three-kernel-differential](/ja/docs/architecture/three-kernel-differential) を参照してください。 |
| `--differential-kernel-fuzz` | 標準バッテリーのシード名簿に対するプロパティベースのミューテーションファジング。各反復でシードを選択し、11 バリアントの文法（宇宙持ち上げ、部分項スワップ、束縛変数ドメイン書き換え、関数適用注入、自由変数代入）から長さ 1〜3 のミューテーション連鎖をサンプリングして適用し、デフォルトカーネルレジストリ（Slot A / B / C）に通します。不一致は貪欲 1 要素削除によって最小失敗ケースへ自動シュリンクされます。監査レポートにはミューテーションごとのヒット数 + シードごとのヒット数 + 連鎖長分布が含まれ、ゲート通過時にサンプリングバイアスを観測できます。[property-fuzz](/ja/docs/architecture/property-fuzz) を参照してください。 |
| `--reflection-tower` | 宣言されたフットプリントと有限リフレクションサンプル（定理の証明ではなく構造的診断） |
| `--codegen-attestation` | パスごとのコード生成カーネル解消ステータス |

#### ATS-V（アーキテクチャ型）バンド（6 ゲート） {#ats-v-architectural-types-band-6-gates}

| フラグ | 検証対象 |
|--------|----------|
| `--arch-discharges` | 46 パターンのアンチパターンカタログ（`ATS-V-AP-001`..`ATS-V-AP-046`） |
| `--arch-coverage` | アノテーション密度 + Shape 欠落レポート |
| `--arch-corpus` | アノテーション付き cog のライフサイクル別インベントリ |
| `--counterfactual` | Shape に対する非破壊シナリオバッテリー |
| `--adjunctions` | アーキテクチャ随伴の検出（4 つの標準ペア） |
| `--yoneda` | ATS-V 仕様 §20.7 に基づく米田同値チェッカー |

#### フレームワークと引用バンド（10 ゲート） {#framework-citation-band-10-gates}

| フラグ | 検証対象 |
|--------|----------|
| `--framework-axioms` | すべての `@framework(name, "citation")` マーカー（グループ化） |
| `--framework-conflicts` | 既知の非互換フレームワークペア |
| `--framework-soundness` | 公理ごとの K-FwAx 分類（`sound` / `trivial-placeholder`） |
| `--foundation-profiles` | cog ごとの基盤プロファイルインベントリ |
| `--accessibility` | `@accessibility(λ)` なしの enact / EpsilonOf |
| `--soundness-iou` | 未解決規則をカテゴリ別に列挙し、明示的認容、未検証参照、未サポート操作、モデル外のネイティブ検査を区別します。 |
| `--dependent-theorems <axiom>` | 下流への影響を調べる apply-graph ウォーカー |
| `--apply-graph` | 依存関係解決と未検証定理インベントリ（解決は適用の証明ではありません） |
| `--bridge-discharge` | 証明本体内の `apply kernel_*_strict(args)` 呼び出しを走査し、`verum_kernel::dispatch_intrinsic` を介してリテラル引数呼び出しをリプレイ |
| `--bridge-admits` | ブリッジマーカーの認容とそれらの引用 IOU |

#### 衛生と一貫性バンド（7 ゲート） {#hygiene-coherence-band-7-gates}

| フラグ | 検証対象 |
|--------|----------|
| `--hygiene` | 自己参照表層形式の分類（因数分解レポート） |
| `--hygiene-strict` | 自由関数内の生の `self` を拒否（CI ゲート） |
| `--coord` | 定理ごとの `(Framework, ν, τ)` MSFS 座標（依存関係監査をスキップする座標専用モード） |
| `--coord-consistency` | 定理ごとの引用座標上限（supremum）ゲート |
| `--coherent` | 定理ごとの `@verify(coherent*)` α-cert ⟺ ε-cert ステータス |
| `--epsilon` | ε-プリミティブごとにグループ化されたすべての `@enact(epsilon = …)` マーカー |
| `--proof-honesty` | 定理ごとの証明本体形状分類 |

#### クロスフォーマットとエクスポートバンド（3 ゲート） {#cross-format-export-band-3-gates}

| フラグ | 検証対象 |
|--------|----------|
| `--round-trip` | 定理ごとの 108.T ラウンドトリップ状態（Decidable / SemiDecidable / Undecidable） |
| `--cross-format` | クロスフォーマットカバレッジマトリックス（Lean / Coq / Dedukti / Metamath / Isabelle） |
| `--owl2-classify` | OWL 2 サブクラス閉包 + 循環 / 非交違反 |

#### 機械化とカバレッジバンド（6 ゲート） {#mechanisation-coverage-band-6-gates}

| フラグ | 検証対象 |
|--------|----------|
| `--htt-roadmap` | Lurie HTT 機械化カバレッジのステータス |
| `--ar-roadmap` | Adámek-Rosický 機械化カバレッジのステータス |
| `--manifest-coverage` | すべての `verum.toml` マニフェストフィールドを監査し、コンパイラへの組み込み状態（`load-bearing` / `partial` / `forward-looking`）を報告 |
| `--mls-coverage` | `.vr` ソース全体のマルチレベルセキュリティカバレッジ（`@declassify` 境界、機密分類された関数およびパラメータ、シンクコンテキストのコンシューマ）を監査 |
| `--verify-ladder` | cog ごとの検証戦略ラダー列挙 |
| `--ladder-monotonicity` | 検証ラダー上の ν-順序数単調性検査 |

#### ツールバンド（2 ゲート） {#tooling-band-2-gates}

| フラグ | 検証対象 |
|--------|----------|
| `--proof-term-library` | 標準証明項サンプルのインベントリ |
| `--signatures` | クロスフォーマットラウンドトリップ署名監査 |

#### ゲート修飾フラグ {#gate-modifier-flags}

これらのフラグは独立した監査ゲートとして動作するのではなく、特定の監査モードを修飾します：

| フラグ | 修飾対象 | 効果 |
|--------|----------|------|
| `--no-coord` | 引数なしの `verum audit` | 引数なしの `verum audit` が依存関係監査と並行してデフォルトで実行する定理ごとの座標パスをスキップします。特定の監査ゲートフラグが設定されている場合は無視されます。 |
| `--docker` | `--cross-format-roundtrip` | ホストの `PATH` バイナリではなくコンテナイメージ内で外部証明ツールを実行します（`VERUM_FOREIGN_TOOL_BACKEND=docker` と同等）。 |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | 呼び出す証明器バックエンドを選択します（複数回指定可能、デフォルトは `all`）。 |
| `--strict` | `--external-prover-replay` | ハードエラーだけでなく利用できない証明器がある場合にもゲートを失敗させます。 |

#### プリコンパイル済み標準ライブラリとレジストリバンド（4 ゲート） {#precompiled-stdlib-registry-band-4-gates}

| フラグ | 検証対象 |
|--------|----------|
| `--stdlib-layers` | 組み込み標準ライブラリアーカイブに対する runtime / proof / meta レイヤ分類 |
| `--proof-archive` | 組み込みアーカイブの `theorems` テーブルをデコードし、各解消レシートを再検査 |
| `--cross-format-roundtrip` | 定理ごとの Coq / Lean 4 エクスポートと外部ツールによるラウンドトリップ検査 |
| `--attribute-registry` | コンパイラが認識するすべてのアトリビュートをその対象とアリティ付きで出力 |

#### ドメイン固有ディスパッチャバンド {#domain-specific-dispatcher-band}

特化型ディスパッチャは、既存のケイパビリティルータ基盤（新たな FFI サーフェスなし）を通じて特定の述語形状を振り分け、検証判定へマッピングされる構造化結果を生成します。これらのディスパッチャは個別の `verum audit` CLI フラグの背後ではなく自動的に実行されます（`verum audit` に `--count-o-dispatch` オプションは存在しません）:

| ディスパッチャ | ルーティング先 |
|----------------|----------------|
| `verum_smt::count_o_dispatch` | 篩境界コンテキスト内の OWL 2 `count_o_unbounded` 述語 → SMT 有限モデル探索（[検証 → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity) を参照）。 |

#### アグリゲータ（1 ゲート） {#aggregator-1-gate}

| フラグ | 検証対象 |
|--------|----------|
| `--bundle` | 設定された監査を集約します。サマリはコーパス内の全定理の証明書ではありません |

`--format plain`（デフォルト）は人間が読める出力を生成します。`--format json` は CI ダッシュボードや `audit-reports/*.json` アーカイブに適した安定した機械可読スキーマを出力します。各サブコマンドは個別に渡すこともできます（例：`verum audit --framework-axioms`）。実際に含まれるゲートについてはバンドルレポートを確認してください。

組み込み命令、リフレクション、および apply-graph 証明ゲートは、構造的証拠を証明ステータスとは別に報告します。未検証の義務が残っている場合は非ゼロを返します。肯定的な診断メッセージも参考文献エントリも、ネイティブ証明項を提供するものではありません。[証明誠実性監査](../verification/proof-honesty.md) を参照してください。

### 検証プロファイリングと予算 — `verum verify` {#verification-profiling--budgets}

既定値は `--mode proof` です。`thorough` と `certified` はそれぞれ対応する戦略を選びます。ファイル指定時は `compare`、`cubical` と `dependent` でも証明の処理を実行します。プロジェクトの `runtime` モードは契約を証明せずにチェックします。 ファイル別レポートと終了コードは[検証ガイド](../verification/cli-workflow.md)を参照してください。

| フラグ | 目的 |
|--------|------|
| `--profile` | 解析、証明の準備、検証にかかった時間をそれぞれ表示します。 |
| `--profile-obligation` | `--profile` を有効にし、失敗した検査も含めて所要時間の長い順に最大 10 件を表示します。 |
| `--budget DURATION` | プロジェクトの時間枠を `120s`、`2m`、`1h`、または秒数で指定します。`FILE` を指定した場合は警告が表示され、時間枠は適用されません。プロジェクトを `--mode runtime` で比較なしに検査すると、通常のテキストが出力され、`--budget` と `--export` は無視されます。 |
| `--export PATH` | `--profile` を有効にし、レポートを JSON で保存します。単一ファイルの例は `verum verify src/main.vr --export report.json` です。プロジェクトのレポートでは、ファイルごとの結果を `files[].status` に記録します。証明戦略は通常 `mode` に記録されますが、`mode` が `compare` の場合は `comparison_strategy` に記録されます。 |
| `--distributed-cache URL` | S3 / Redis 共有証明キャッシュ（例：`s3://bucket/verify-cache`）。 |
| `--verify-profile NAME` | プロジェクトの `verum.toml` にある `[verify.profiles]` からプロファイルを選びます。 |
| `--diff GIT_REF` | `--diff` で変更ファイルを列挙しても、検証対象がそのファイルだけに限定される保証はありません。個別に検証する場合はファイルのパスを指定します。 |
| `--dump-smt DIR` | すべての SMT-LIB クエリを `DIR/<function>-<idx>.smt2` にダンプします。 |
| `--check-smt-formula FILE` | 生の `.smt2` ファイルを構成済みソルバへ送り、`sat/unsat/unknown` を出力します。位置引数の `FILE` は無視されます。 |
| `--solver-protocol` | すべてのソルバ送受信を `[→]` / `[←]` プレフィックス付きで標準エラー出力にログ出力します。 |
| `--lsp-mode` | `--lsp-mode` または `VERUM_LSP_MODE` を指定すると、診断が 1 行に 1 件ずつ JSON で出力されます。`--export` と通常の終了コードも有効です。 |
| `--interactive-tactic` | `--interactive` と同じプロジェクトの対話セッションを開きます。`FILE` を省略してください。 |
| `--smt-proof-preference FORMAT` | 形式名（既定値 `verum-native`、ほかに `canonical` と `alethe`）を検証します。証明書は書き出しません。 |
| `--closure-cache` | プロジェクトで `--closure-cache` を指定すると、定理の検証結果をキャッシュするよう要求します。`--closure-cache-root PATH` はディレクトリも指定します。同じ[入力](../tooling/incremental-cache.md)で比較し、実際のキャッシュヒットを確認してから高速化の要因を判断してください。 |
| `--closure-cache-root PATH` | プロジェクトの定理キャッシュの場所を指定し、`--closure-cache` も有効にします。 |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) はプロジェクトの戦略ディスパッチャーを個別に実行します。`theorems[].verdict` の `open` と `timeout` は失敗です。`dispatch_pending` は `thorough` と `certified` では失敗、その他の戦略では参考情報です。義務が解消されたことを示すのは `closed` だけです。宣言された戦略に `thorough` または `certified` があれば、保留中の定理は `pending_strict` に 1 件だけ加算されます。`totals` の `dispatch_pending` には `pending_strict` が含まれます。`hard_failures` が正なら終了コードは `105` です。`hard_failures = open + timeout + pending_strict`。 |
| `--ladder-format plain\|json` | `--ladder` の出力形式。JSON は CI / IDE 連携に適しています。 |

`[verify]` 内のマニフェスト対応キー：`total_budget`、`slow_threshold`、`distributed_cache`、`cache_dir`、`cache_max_size`、`cache_ttl`、`profile_slow_functions`、`profile_threshold`、`profiles.<name>.*`。常に CLI フラグがマニフェストを上書きします。

## タクティクカタログ {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

標準の 15 コンビネータカタログ + 12 代数法則を表示します。IDE 補完、ドキュメント生成器、および CI シェイプピン留めで使用されます。完全なガイドは **[ツール → タクティクカタログ](/ja/docs/tooling/tactic-catalogue)** を参照してください。

## 証明ドラフト作成 {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

フォーカスされた証明状態に対する次ステップのタクティク候補をランク付けして提示します。LSP / REPL のホバーパネルを駆動します。完全なガイドは **[ツール → 証明ドラフト作成](/ja/docs/tooling/proof-drafting)** を参照してください。

## 証明修復 {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`<K>` には `refine-depth`、`positivity`、`universe`、`fwax-not-prop`、`adjunction`、`type-mismatch`、`unbound-name`、`apply-mismatch`、`tactic-open` のいずれかを指定します。

型付き証明およびカーネルエラー向けの構造化修復提案エンジンです。完全なガイドは **[ツール → 証明修復](/ja/docs/tooling/proof-repair)** を参照してください。

## クロージャハッシュ増分キャッシュ {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

定理ごとのクロージャハッシュキャッシュ（`target/.verum_cache/closure-hashes/`）の検査・制御インターフェースです。実運用の読み書きは `verum verify --closure-cache` フラグが行い、このサブコマンドはアドホックな検査および CI スクリプト用です。完全なガイドは **[ツール → 増分キャッシュ](/ja/docs/tooling/incremental-cache)** を参照してください。

## 外部システム定理のインポート {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Coq / Lean 4 / Mizar / Isabelle のソースファイルを読み込み、インポートされた定理ごとに `proof by axiom;` で admit された宣言を 1 つずつ持つ Verum `.vr` スケルトンを出力し、`@framework(<system>, "<source>:<line>")` によって元のソースへ帰属させます。なお、`verum export` は現在外部証明ターゲット（`coq`、`lean`、`dedukti`、`agda`、`metamath`）を拒否することに注意してください。完全なワークフローおよび `axiom` スケルトンの注意点については **[ツール → 外部システムインポート](/ja/docs/tooling/foreign-import)** を参照してください。

## LLM タクティクプロトコル {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

LCF スタイルのフェイルクローズ LLM 証明提案ツールです。LLM はフォーカスされたゴールに対してタクティク列を提案できますが、コミット前にカーネルがすべてのステップを再検査し、拒否された場合は提案全体を破棄します。すべての呼び出しはモデル ID + プロンプトハッシュ + 補完ハッシュをキーとする追記専用監査証跡に記録されるため、ログから証明を再現できます。完全なガイドは **[ツール → LLM タクティクプロトコル](/ja/docs/tooling/llm-tactic)** を参照してください。

## 証明 REPL {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

証明 REPL ステートマシン用の非対話バッチドライバです。シェルからタクティクの適用、`undo` / `redo` による移動、ヒントの取得、Graphviz DOT 形式での証明木出力をすべて実行でき、すべてのステップで完全なカーネルレベルのフィードバックが得られます。カーネルが拒否した場合は非ゼロ終了します（CI 連携向け）。完全なガイドは **[ツール → 証明 REPL](/ja/docs/tooling/proof-repl)** を参照してください。

## Cog 配布レジストリ {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

これらのコマンドは JSON 検証マニフェストのローカルカタログを管理します。`publish` と `verify` はエンベロープに格納されたハッシュ文字列からチェーンハッシュを再計算します。ソースファイルやビルド出力のハッシュ計算、構成証明（attestation）の認証、再現性の確立は行いません。

既存の名前とバージョンにおいて、記録されているチェーンハッシュと異なる場合は拒否されます。同一のチェーンハッシュはノーオペレーションとして受理され、送信された説明・タグ・構成証明が異なっていても保存済みのマニフェストは変更されません。`consensus` はファイルシステムルート間で記録済みチェーンハッシュを比較します。

これらのコマンドと制限事項については [ローカル cog マニフェストレジストリ](/ja/docs/tooling/cog-registry) を参照してください。ソースアーカイブの公開には別の [cog パッケージワークフロー](/ja/docs/tooling/cog-packages) を使用します。

## SMT 証明書リプレイ {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

SMT 証明書の検査およびアダプタレポートです。カーネル専用アダプタは整合性と構造を検査しますが、論理的妥当性を確立したり、ソルバを信頼コンピューティング基盤から除外したりするものではありません。外部推論リプレイアダプタはサポートされていません。両方のリプレイコマンドはレポートを出力し、証明権限が欠如している場合は失敗します（`--require-consensus` なしのクロスチェックを含みます）。結果の意味と制限については [SMT 証明書検査](/ja/docs/tooling/cert-replay) を参照してください。

## 継続的ベンチマーク {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

9 つの標準指標（カーネル行数、コンパイル速度、ピークメモリ、クロスフォーマットエクスポートカバレッジ、タクティクライブラリカバレッジ、信頼多様化、LLM タクティク受入率など）について Coq / Lean4 / Isabelle / Agda と直接比較するコマンド群です。Markdown 出力では、各指標の首位セルが強調表示されます。完全なガイドは **[ツール → 継続的ベンチマーク](/ja/docs/tooling/benchmarking)** を参照してください。

## 自動論文ドキュメント生成 {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

プロジェクト内のすべての `theorem`、`lemma`、`corollary`、および `axiom` 宣言を走査し（`--public` を指定した場合は `public` 宣言のみ）、コーパスから直接 Markdown / LaTeX / HTML をレンダリングします。ソース二重管理問題（`paper.tex` + Verum コーパス）を解消し、コーパスそのものが論文ドラフトとなります。完全なガイドは **[ツール → 自動論文生成](/ja/docs/tooling/auto-paper)** を参照してください。

## プロファイリング — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

最初のコマンドは現在の cog のチェック時間を計測します。2 番目は 1 つのファイルをチェックし、表示されるものと同じレポートを保存します。最後は静的コストモデルを名前付き関数に限定します。プロジェクトレポートでは、同名の 2 つの関数を区別できるよう関数名にモジュール名が修飾されます。

遅いチェックを調査するにはコンパイラタイミングを使用します。参照を検査してベンチマーク対象を選ぶには CBGR モデルを使用します。実行時処理と証明検証にはそれぞれ独自の計測手段があります。

## ドキュメントと診断 {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # 例: verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # 検証バックエンド
verum smt-stats [--json] [--reset]     # 前回セッションのルーティングテレメトリ
```

`verum explain` は診断メッセージに表示された通りのコード（`error<E400>: type mismatch` の `E400`）を受け付けます。先頭の `E` は省略可能なので、`verum explain 400` でも動作します。コードは原因に応じたバンドに分類されています。

| バンド | 意味 | 例 |
|--------|------|-----|
| `E0xx` | 構文解析 | `E001` 予期しないトークン |
| `E1xx` | 名前解決 | `E100` 未定義変数、`E102` 引数の個数不一致 |
| `E2xx` | モジュール | `E201` 循環インポート |
| `E3xx` | メモリとライフタイム | `E305` 未初期化値、`E310` ムーブ後の使用 |
| `E4xx` | 型 | `E400` 型の不一致、`E404` 不明なメンバ、未解決の型、またはプロトコル実装の欠落 |
| `E5xx` | 検証 | `E502` 篩述語が偽 |
| `E6xx` | コンテキスト | `E600` コンテキストが提供されていない |
| `E8xx` | FFI | `E800` 外部呼び出し規約 |
| `E9xx` | 内部エラー | `E900` 内部コンパイラエラー |

レコードフィールドの修正方法や空リストへ要素型を与える方法を確認するには `verum explain E404` を実行してください。レコードフィールドのスペルミスでは、診断メッセージがラベルを指します。コンパイラは選択された型上の可視フィールドを考慮し、同じ近さの名前が複数ある場合は編集候補を省略します。

`--stdin-filepath` を使って標準入力からドラフトを実行すると、診断メッセージにはコンパイラが検査したテキストが表示されます。ディスク上のファイルは変更されません。同一セッション内で 1 つの位置が複数の異なるリビジョンを指す可能性がある場合、コンパイラはソース抜粋なしで位置のみを出力します。

プロジェクトチェックが失敗すると 1 つのサマリが出力されます。メッセージが一致していても、異なる行にある 2 つのエラーは別々の位置を持ちます。

`source dependencies changed while loading` のようなメッセージは、以前の型検査が異なるモジュールレジストリに依存していた宣言を指しています。メッセージ内の変更されたルックアップ、モジュールエイリアス、またはカタログを確認してください。競合する宣言（conflicting declaration）とは、1 つの修飾名に対して 2 つの定義が提示されたことを意味します。競合する呼び出し可能な宣言では、`--interp`（Tier 0）および `--aot`（Tier 1）の双方で、人間可読な（`pretty`）出力と構造化（`--format json`）診断出力の両方に双方の物理ソース位置 `file:line:column` が報告され、競合する呼び出し可能名は内部関数識別子を露出させずに 1 度だけ引用されます。コンパイラは矛盾する結果のいずれも再利用しません。クリーンなプロジェクトでこれが発生した場合は、バグ報告にインポート、ターゲット、CLI バージョン、および正確な診断メッセージを含めてください。

先頭のゼロは省略せず保持してください。`verum explain E0801` は、ネイティブビルド向けにジェネリックコードを特殊化する際の失敗を説明します。具象型と要求されるプロトコルについては最初のメッセージを確認してください。無効なバイトコード範囲が報告された場合は、現在のコンパイラで該当ライブラリを再ビルドしてください。`E801` は ABI 不一致を指し、`E613` は未宣言のコンテキスト要件を識別します。

実行時型のチェックや値のドロップ中にネイティブコンパイルが失敗した場合、メッセージは関数、VBC 命令、およびレジスタを識別することがあります。命令インデックスはその関数内で 0 から始まります。たとえば、`IsType` は実行時に値の型同一性をテストします。同一性の欠落とは、ターゲット上でそのテストをどのように実行するかコンパイラが決定できなかったことを意味します。報告にはメッセージ全体とターゲットを含めてください。ナビゲーションには利用可能なソース位置を使用してください。

型付きコールバックの場合、`CallClosureTyped` は呼び出し箇所とコールバックを保持するレジスタを識別します。コンパイラがその呼び出しに対して特定の関数を選択した場合、メッセージにプロデューサとしてその関数名も記載されることがあります。未解決のシグネチャとは、コンパイラがネイティブコード向けにコールバックの完全な型を確立できなかったことを意味します。このエラーを報告する際は、コールバック宣言と呼び出し箇所で使用された型を含めてください。

## クラッシュレポート {#crash-reports}

ツールチェーンはパニックや致命的シグナルを構造化レポートとして `~/.verum/crashes/` 配下に記録します。完全なワークフローは **[ツール → クラッシュ診断](/ja/docs/tooling/diagnostics)** を参照してください。コマンド自体は以下の通りです。

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## インタラクティブ実行 {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio`（エイリアス `verum playground`）のデフォルトは `--host 127.0.0.1`、`--port 0`（エフェメラルポート）です。リモートノード、LAN/VPN、または HTTPS リバースプロキシ経由でのホスティングには、`--host`（`VERUM_STUDIO_HOST`）、`--port`、`--public-origin`（`VERUM_STUDIO_PUBLIC_ORIGIN`）、および任意の事前共有 `--token`（`VERUM_STUDIO_TOKEN`、空白を含まない印字可能文字 24 文字以上）を指定します。Bearer トークン認証は常に必須であり、ループバック外へバインドする場合は HTTPS リバースプロキシ、WireGuard/Tailscale、または SSH ポートフォワーディングで TLS を終端してください。詳細は **[Verum Studio — ローカルおよびリモートノードホスティング](./studio.md#local-and-remote-node-hosting)** を参照してください。

## パッケージング {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Cog プリコンパイルと再現性（`verum cog`） {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` は、ローカル cog のソースツリー（`--cog-dir` またはカレントディレクトリの `Verum.toml` から）をコンパイルし、`--out` で上書きされない限り `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca` に `.vbca` アーカイブを出力します。

`verum cog reproduce` は、参照用の `.vbca` アーカイブがそのソースをローカルでプリコンパイルした結果とバイト単位で同一であることを検証します。ローカルソースツリー（`--source-dir` + `--reference-vbca`）、ローカルソース tarball（`--source-tar` + `--reference-vbca`）、またはリモートレジストリ指定（`<name>@<version> [--registry URL]`）の 3 つのモードで動作します。比較完了後に一時ビルドディレクトリを保持するには `--keep-workdir` を渡します。

## ワークスペース {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## アーキテクチャ型システム（`verum arch`） {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

これらのコマンドは、人間が読みやすい CLI 出力と並べて、コーディングエージェント向けの構造化された機械可読サーフェスを提供します（デュアルオーディエンス設計）。

| サブコマンド | 提供内容 |
|---|---|
| `query`   | 「このパスのコードは何を行えるか？」— 推論されたケイパビリティサーフェス（行多相解決、推移的）、`@arch_module` ピン、および両者の判定。`--json` は追記専用の機械契約です。 |
| `explain` | cog に対する構造化アーキテクチャ型情報：`Shape` + アンチパターン違反 + 提案。 |
| `catalog` | 安定コード `ATS-V-AP-NNN` 付きのアンチパターンカタログ。46 エントリ（`ATS-V-AP-001`..`ATS-V-AP-046`）。カタログテーブルに絞った `verum audit --arch-discharges` と同等です。 |
| `check`   | 1 つの `.vr` ファイルに対する ATS-V 不変条件検査：構文解析し、すべてのモジュール宣言を走査し、`@arch_module(...)` を読み取り、カタログを実行して違反を報告します。アノテーションのないモジュールは自明に（vacuously）通過します。 |

カーネル推論規則の一覧には `verum audit --kernel-rules` を使用してください。カタログ本体については **[アーキテクチャ型 → アンチパターン概要](/ja/docs/architecture-types/anti-patterns)** を参照してください。

## Cubical / HoTT プリミティブ（`verum cubical`） {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

型付き Cubical / HoTT プリミティブ（Path / Refl / J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence + 他 7 種）、計算規則レジストリ、および面論理式バリデータのインベントリです。Verum における基盤中立（foundation-neutral）なキュービカル型理論のアーキテクチャ基盤となります。**[ツール → Cubical](/ja/docs/tooling/cubical)** を参照してください。

## ナレッジベースのインポート（`verum import`） {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

`verum export` の逆操作です。外部のナレッジベース形式を読み込み、対応する型付きアトリビュートを持つ `.vr` ファイルを出力します。OWL 2 Functional-Style Syntax をサポートしており、`verum export --to owl2-fs` とラウンドトリップします。

Coq / Lean4 / Mizar / Isabelle の定理インポートについては上記の `verum foreign-import` を参照してください。

## プログラム抽出（`verum extract`） {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

プロジェクト内で `@extract` / `@extract_witness` / `@extract_contract` が付与された宣言を走査し、各宣言をアトリビュートの `ExtractTarget` におけるプログラム抽出パイプラインへ送り、ターゲットごとのファイルを `<output>/<decl>.{vr,ml,lean,v}` に出力します。デフォルトの出力ディレクトリは `extracted/` です。**[検証 → プログラム抽出](/ja/docs/verification/program-extraction)** を参照してください。

## 証明項の検証 {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` は可搬なネイティブチェッカー（`proof_checker`）経由で `.vproof` JSON 証明書（`{ term, claimed_type, metadata }`）を再検証します。項が主張された型を持つ場合に限り終了コード 0 で終了します。チェッカーは 17 個の型付け規則および変換規則（`T-Var`..`T-Conv`、ならびに `T-Data`、`T-Construct`、`T-Induct`、および `T-Let` を含み、宇宙多相を伴う Π、Σ、Id、一階帰納型、透過的ローカル定義をカバー）を実装しています。すべての `Universe(n)` を `Universe(n + N)` にシフトして証明書を再検証するには、`--meta-mode`（`--meta-lift 1` と同等）または `--meta-lift N` を渡します。

`elaborate-proof` は `<FILE>` 内のすべての `theorem`、`lemma`、および `corollary` を走査し、エラボレートされた宣言ごとに `<theorem-name>.vproof` ファイルを `<output-dir>`（デフォルト：`<source-dir>/elaborated/`）に出力します。出力は `check-proof` で消費できます。`--allow-empty` を指定しない場合、証明書を 1 つも生成しない全スキップ実行は非ゼロで終了します。

## スクリプトモードキャッシュ（`verum cache`） {#script-mode-cache-verum-cache}

```bash
verum cache path                 # キャッシュルートを表示
verum cache list                 # ハッシュ別のエントリ一覧
verum cache show <ENTRY>         # エントリの詳細
verum cache gc [--max-size BYTES]  # 指定サイズ未満になるまで LRU で追い出し
verum cache clear                # すべて消去
```

スクリプトモードの VBC キャッシュは `~/.verum/script-cache/` に保存されます。そのキーにはソースバイト列、実行可能ファイルの内容ダイジェスト、標準ライブラリ識別子、コンパイラバージョン、および実行フラグが含まれます。キャッシュ検索時には記録されたソース依存関係も検証されます。バージョン、ファイルサイズ、タイムスタンプが同じままでもコンパイラのバイト列が変化すればエントリは無効化され、同一の実行可能ファイルをコピーした場合はその識別子が維持されます。実行可能ファイルは実行中に変更されてはなりません。その内容識別子を読み取れない場合、スクリプト実行はバージョン情報のみのキーを再利用せずエラーを報告します。

`gc` は予算未満になるまで最も長くアクセスされていないエントリを追い出し、`clear` はすべてを削除します。

## ヘルスチェックと診断（`verum doctor`） {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Verum インストールの健全性検査です。ホームディレクトリが書き込み可能であることを確認し、スクリプトキャッシュとコンテンツストアを調査し、カレントディレクトリの `verum.lock` を解析し、権限文法サーフェスを検査します。`--json` はスクリプト処理向けに NDJSON を出力し、`--strict` は失敗だけでなく警告時にも非ゼロ終了します。

パニックや致命的シグナルのクラッシュレポートについては、上記の [`verum diagnose`](#crash-reports) コマンド群を参照してください。

## VBC アーカイブ検査（`verum vbc-version`） {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

単一の `.vbc` モジュールに対しては、デフォルトコマンドは固定ヘッダを読み取り、マジックナンバー、バージョン、セクションオフセット、ハッシュ、およびこのツールチェーンとの互換性を報告します。1 行の `key=value` フィールドで出力するには `--raw` を使用します。ヘッダチェックは関数本体の検証は行いません。

`.vbca` アーカイブに対しては、クエリを 1 つ選択します。各クエリはアーカイブ順でモジュールを読み込み、圧縮メンバと非圧縮メンバの両方をサポートします。

- `--dump-fn` は、名前に部分文字列を含むすべての関数のバイト列とデコード済み命令を出力します。バイトコードを持たない宣言には `EMPTY BODY` と表示されます。
- `--string` は各モジュール内の数値文字列 ID を検索します。ID はモジュール内でローカルです。逆アセンブリからメソッド ID を読み取る場合は、その関数を含むモジュールの行を使用してください。
- `--find-strings` はリテラルや診断メッセージを含むすべての文字列テーブルから大文字・小文字を区別して部分文字列を検索します。JSON レポートには `is_stdlib`、`module_count`、`modules_scanned`、`string_count`、`match_count`、および `matches` 配列が含まれます。各一致項目には `module`、`id`、`text` が含まれます。一致なしで検索が成功した場合は `matches` に空配列が返されます。
  `archive_blake3` は、圧縮の有無を含め、アーカイブ全体のバイト列から計算したハッシュです。標準ライブラリのビルド記録にある `archive=` の値と照合できます。

文字列クエリはすべてのバイトコードを検証します。`--dump-fn` はメンバハッシュを検査し、一致する関数本体のみをデコードします。検査に失敗するとコマンドはエラーで終了します。すでに出力された行を利用する前に終了ステータスを確認してください。JSON レポートは走査が完了した後にのみ出力されます。

## Git フック（`verum hooks`） {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

現在のプロジェクトの Git フックを管理します。`install` サブコマンドは `verum lint --since HEAD --severity error` + `verum fmt --check` を `.git/hooks/pre-commit` に組み込みます。生成される各フックにはヘッダマーカーが付与されるため、`uninstall` はツールが書き込んだファイルのみを対象とし、`status` はフックがインストールされているか、またそれがツールによるものかを報告します。

## シェル補完（`verum completions`） {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

指定されたシェル用の補完スクリプトを出力します。シェルの補完パス（例：`~/.zsh/completions/_verum`）に配置すると、すべての `verum` サブコマンドとフラグのタブ補完が有効になります。

## サービス {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` は、`Content-Length` フレーミングを用いた JSON-RPC により、stdio 上でマシン向けの Agent Protocol を提供します（`stdout` にはプロトコルフレームのみが出力されます）。

## 設定 {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # verum.toml のタイポチェック

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # エイリアス

verum clean [--all]
verum version [--verbose]
```

`config show` は `verum.toml` + CLI 上書きを解決し、有効な設定 — 「実際に何がコンパイルされるか」の唯一の情報源 — を出力します。マニフェストスキーマについては **[リファレンス → verum.toml](/ja/docs/reference/verum-toml)** を参照してください。

`typed-ir` は 1 つのソースファイルに対するバージョン付き型付き AST をエクスポートします。`owl2-fs` はプロジェクトオントロジーをエクスポートし、オプションのプロビナンスサイドカーには定理の証明ではなく由来情報が記録されます。

外部証明形式 `lean`、`coq`、`dedukti`、`agda`、`metamath` は認識されますが、エクスポータが元のステートメントと証明を厳密に保持しないため、ファイルの作成や置換を行う前に拒否されます。`export-proofs` も同じ制限を持ちます。別のネイティブ証明経路については **[検証 → 証明エクスポート](/ja/docs/verification/proof-export)** を参照してください。

## グローバルおよび共通コンパイルフラグ {#global-and-shared-compilation-flags}

```
--verbose / -v          # 詳細出力（グローバル）
--quiet / -q            # 不要な出力を抑制（グローバル）
--color auto|always|never
--tier interpret|aot|check  # 実行ティアを上書き
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # マニフェスト / 言語機能の上書き
-D <lint>               # lint を拒否（`verum build`）
-W <lint>               # lint で警告（`verum build`）
-A <lint>               # lint を許可（`verum build`）
-F <lint>               # lint を禁止（`verum build`）
```

`--tier`、`--cbgr`、および `-Z` は、コンパイルおよび設定系のサブコマンド（`build`、`run`、`test`、`bench`、`check`、`fmt`、`lint`、`doc`、`repl`、`lsp`、`dap`、`config show`、`config validate`）で指定できます。`-D`、`-W`、`-A`、および `-F` は `verum build` での lint レベルを制御します。

## 環境変数 {#environment-variables}

```
VERUM_HOME=~/.verum               # ツールチェーンルート
VERUM_LOG=debug                   # ログレベル
VERUM_REGISTRY_TOKEN=...          # パッケージ公開用のベアラートークン
```

SMT ルーティング統計は、環境変数ではなく `verum build --smt-stats` または
`verum.toml` の `[verify].enable_telemetry` / `[verify].persist_stats` で有効化します
（`.verum/state/smt-stats.json` に永続化されます）。

`verum package publish` は認証情報ファイルより先に `VERUM_REGISTRY_TOKEN` を読み込みます。認証と公開要件については [Cog パッケージ](/ja/docs/tooling/cog-packages#publishing) を参照してください。

## 設定ファイル {#configuration-files}

- **`verum.toml`** — プロジェクトマニフェスト（[verum.toml](/ja/docs/reference/verum-toml) を参照）。
- **`target/.verum-cache/core/`** — プリコンパイル済み標準ライブラリ（stdlib）コアキャッシュ。
- **`target/.verum-check-cache/v1.bin`** — インクリメンタル型チェックキャッシュ。
- **`target/aot-object-cache/`** — AOT オブジェクトファイルキャッシュ。
- **`target/.verum_cache/closure-hashes/`** — クロージャハッシュ検証キャッシュ。
- **`.verum/verify-cache`** — 永続的な SMT 検証キャッシュ。

## 関連項目 {#see-also}

- **[ビルドシステム](/ja/docs/tooling/build-system)** — 各コマンド呼び出しがパイプラインにどのように渡されるか。
- **[Cog パッケージ](/ja/docs/tooling/cog-packages)** — `verum package` のワークフロー。
- **[リファレンス → CLI コマンド](/ja/docs/reference/cli-commands)** — すべてのフラグを含むコマンド別完全リファレンス。
