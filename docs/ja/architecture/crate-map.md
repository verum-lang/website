---
sidebar_position: 8
title: クレートマップ
description: "Verum ドキュメンテーション：クレートマップ。"
locale: "ja"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/ja/docs/architecture/crate-map"
---

# クレートマップ {#crate-map}

Verum コンパイラワークスペース内のすべてのクレート（ルートの `Cargo.toml` で宣言された全 43 メンバー）について、その役割と代表的なエントリーポイントを示します。ワークスペースはリポジトリをルートとする単一の Cargo ワークスペースであり、以下の `Layer 0 → Layer 4` の区分はディレクトリ構成ではなくビルド依存関係の順序を反映しています。

## クイックスタート {#quick-start}

`verum_lexer` と `verum_fast_parser` から `verum_types` を経て `verum_vbc` に至るまで、コンパイラクレートスタック全体を通す小さなモジュールを実行します。

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## Layer 0 — 基盤 {#layer-0-foundation}

| クレート | 目的 | 主なファイル |
|-------|---------|-----------|
| `verum_common` | 共有意味型プリミティブ（`List`、`Text`、`Map`、`Set`、`Maybe`、`Shared`）、正規の CBGR（ケイパビリティ付き世代参照）レイアウト定数、およびアロケーションヘッダオフセット — 他のすべてのコンパイラクレートが依存します。 | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | 集約されたエラー階層：すべてのクレートから到達可能な単一の `VerumError` であり、動的エラーボックス化なしでクレート間のエラーを合成できます。 | `error.rs`, `unified.rs`, `context.rs` |

## Layer 1 — 構文解析 {#layer-1-parsing}

| クレート | 目的 | 主なファイル |
|-------|---------|-----------|
| `verum_lexer`        | 外部依存なし・O(1) 有界スタックフレームの独自手書きスキャナーによる字句解析、および IDE ツール向けのロスレス・トリビア字句解析を提供します。 | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | メインの再帰下降パーサー — ロスレスツリーのオーバーヘッドなしで AST へ直接構文解析します。コンパイルパイプラインで使用されるアクティブなパーサーです。 | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | IDE 用パーサー：ロスレス（`syntax_bridge::LosslessParser`）かつインクリメンタル（`IncrementalDocument`）。コンパイルパス上にはなく（コンパイルは `verum_fast_parser` が担当）、`verum_lsp` によるフォーマット・診断・セマンティックトークンのほか、`vtest` および統合テストで使用されます。 | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | AST ノード定義、メタ関数レジストリ（`meta_fn.rs`）、および構造的ソース定義エンコーディングを提供します。 | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | `verum_ast` の定義識別用に、浅く構造的に有界なフィールドエンコーダを生成する手続き型マクロクレート（`#[derive(DefinitionNode)]`）です。 | `lib.rs` |
| `verum_syntax`       | フォーマッタ、IDE、および構造化編集ツールが使用するロスレス（red–green）構文木インフラストラクチャです。 | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Layer 1.5 — 共有プロトコル型 {#layer-1-5-shared-protocol-types}

| クレート | 目的 | 主なファイル |
|-------|---------|-----------|
| `verum_protocol_types` | 基盤となるプロトコル / GAT / CBGR 述語 / 特殊化束の**型定義のみ**を提供し、検証ロジックは含みません。`verum_ast` と型/SMT クレート群の間に配置されており、`verum_types` と `verum_smt` が循環依存なしに双方から依存できるようになっています。 | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Layer 2 — 型システムと検証 {#layer-2-type-system-verification}

| クレート | 目的 | 主なファイル |
|-------|---------|-----------|
| `verum_types`        | 型推論、単一化、篩型、依存型、キュービカル型、プロトコル一貫性、網羅性、コンテキスト解決、計算特性、カインド推論、変性、QTT 使用量追跡、およびシャード化 `VRMETA2` メタデータ索引付けを担います。 | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | 3 ティア参照解析スイート（CBGR（ケイパビリティ付き世代参照） — Counter-Based Generation Reference）。`&T` 参照を Tier 0（デフォルト、実行時チェック）から Tier 1（安全性証明済み）へ昇格できるかを判定するすべてのコンパイル時解析を含みます。 | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | ケイパビリティルーティング対応 SMT レイヤー：プラガブルなソルバーアダプタ・トレイト上のポートフォリオ実行器、証明書ストア、証明リプレイブリッジ、篩型/依存型/網羅性バックエンド、キュービカルタクティク、分離カーネルブリッジ。バックエンドインターフェースはソルバー非依存であり、具象アダプタはフィーチャーフラグの背後に配置されています。 | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | ホーア論理、VCGen、段階的検証レベル、タクティク評価、依存検証器、証明書リプレイ、カーネル再チェックエントリーポイントを提供します。 | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | コンパイラおよび SMT ソルバーへの依存がゼロの、移植可能な `#![forbid(unsafe_code)]` ネイティブ証明項チェッカーです。`verum-native/1`（および `verum-native-funext/1`）の二重代入（`proof_checker.rs`）+ NbE（`proof_checker_nbe.rs`）証明書チェッカー、有界リプレイ承認およびワーカープロセス分離、Lean エクスポート、およびスタンドアロンバイナリ `verum-proof` を所有します。 | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **LCF スタイルの信頼証明カーネルコア。** `verum_proof` の二重代入 + NbE チェッカー（`proof_checker.rs`、`proof_checker_nbe.rs`）を再エクスポートし、メタ宇宙リフトチェッカー、証明木、公理レジストリ、正規ルールバッテリー、差分カーネルレジストリ、組込みディスパッチ、ATS-V アーキテクチャ型検査、分離論理、および Lean、Coq、Isabelle（構造フラグメント）、Agda（インベントリ）向けに抽象的な 38 ルールのカーネル健全性スキーマカタログを出力する健全性スキーマ・エクスポータを提供します（終了コード `106` で外部証明支援系の定理エクスポートをフェイルクローズで拒否する `verum export` とは別個です）。監査バジェット：1 人のレビュアーが 1 セッションで監査可能な規模。 | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | プロセス外ソース証明検証およびスコープ付きエラボレーション（`verum-source-replay` バイナリ）。正確な Verum ソースを `verum_fast_parser` 経由で移植可能な `verum_proof` ネイティブ判定へエラボレートし、リソース制限付きホストワーカープロセス内で非信頼リプレイを実行します。 | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | 型付きパイプライン IR — `verum_ast` と `verum_kernel` の間の安定したコントラクトであり、検証ステージが生の AST ノードから事実を再導出するのではなく単一の IR を共有できるよう切り出されています。 | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | エラーフォーマット、スパン、ラベル、コードフレーム、およびリッチ診断レンダラを提供します。 | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | モジュール解決、並列ローダー、一貫性チェッカー、cog リゾルバ、file-mount 処理、篩情報の伝播、可視性およびエクスポートテーブルを担います。 | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Layer 3 — 実行（VBC ファースト） {#layer-3-execution-vbc-first}

| クレート | 目的 | 主なファイル |
|-------|---------|-----------|
| `verum_vbc`     | VBC（Verum バイトコード）：命令セット、シリアライザ/デシリアライザ、アーカイブ（`.vbca`）形式、インタプリタ（Tier 0）、型付きソース/IR からの VBC コード生成、単相化器、組込みレジストリ、FFI マーシャリング/トランポリン、インメモリリンカ、CBGR（ケイパビリティ付き世代参照）実行時チェック。 | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | LLVM（CPU、Tier 1 AOT）および MLIR（GPU、`@device(gpu)`）バックエンド。VBC を直接 LLVM IR（および埋め込み `.ll` 組込みモジュール — C/C++ シムはゼロ）または MLIR GPU ダイアレクトへ降格します。LLVM 側はターゲットトリプルによるゲーティング、システムコールレジストリ、レジスタ/SIMD/MMIO/割り込み IR、およびランタイム IR ヘルパーを扱い、MLIR 側は AOT GPU バイナリ出力、ダイアレクト配管、および実験的 JIT を扱います。 | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Layer 4 — オーケストレーションとツール {#layer-4-orchestration-tools}

| クレート | 目的 | 主なファイル |
|-------|---------|-----------|
| `verum_compiler`    | コンパイルパイプラインのオーケストレーション：フェーズ、derive、ハイジーン、アーカイブコンテキストローダー、埋め込み標準ライブラリブートストラップ、`VRMETA2` メタデータサイドカーの読み込み、コンテントアドレスストレージ、インクリメンタルコンパイラ、単一モジュールパス、ステージ化パイプライン、リントエンジン、セマンティッククエリ、ターゲット仕様、リンカ設定、プロファイルシステム。 | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | `target/precompiled-stdlib/runtime.vbca` とその `VRMETA2` メタデータコンパニオンを生成するスタンドアロンバイナリです。キャッシュされたアーカイブの BLAKE3 チェックサムが古い場合、`verum_compiler/build.rs` から呼び出されます。ビルドに埋め込みアーカイブを必要とする CLI の鶏と卵問題を避けるため、`verum_cli` の外に配置されています。 | `main.rs` |
| `verum_lsp`         | Language Server Protocol 実装（LSP 3.17）：補完、診断、ホバー、コードアクション、セマンティックトークン、篩検証、網羅性ヒント、CBGR（ケイパビリティ付き世代参照）ヒント、インライン値、型階層、ワークスペースインデックス、スクリプトモード構文解析。 | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Debug Adapter Protocol サーバー。 | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Studio ホスト、プロジェクト解析、レビュー済みエージェント操作、プロセス外ソース証明統合、およびブラウザワークスペース UI。 | `src/`, `ui/` |
| `verum_cli`         | コマンドラインフロントエンド（バイナリ `verum`）。すべてのサブコマンドを格納：`build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | ワークスペース全体のエンドツーエンド統合テストスイート。 | `lib.rs` |
| `verum_test_support` | テストスイートが基盤とする共有ヘルパー群。フィクスチャやタイミングハーネスをクレートごとではなく一度だけ記述するために使用します。 | `lib.rs` |

## 適合性ランナー（`vcs/`） {#conformance-runners-vcs}

5 つのワークスペースメンバーは `crates/` の外に配置されています。別リポジトリではなく、Cargo ワークスペースビルドの一部です。

| クレート | 目的 | 主なファイル |
|-------|---------|-----------|
| `vtest`  | 適合性スイートランナー。各 `.vr` 仕様ファイルの先頭にある `@test:` / `@level:` / `@tier:` ディレクティブを読み取り、それぞれが指定するフェーズ（構文解析、型検査、検証、コンパイル、実行、またはティア間の差分実行）を実行します。 | `vcs/runner/vtest` |
| `vbench` | `L4-performance` ティア向けのベンチマークランナー。 | `vcs/runner/vbench` |
| `verum_vfuzz`（`vfuzz` バイナリ） | 適合性コーパスに対するプロパティベースファジングハーネス。 | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | 外部証明器クロスチェックパス向けに Isabelle の理論グラフをインポートします。 | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | 同一入力に対してコンパイル時メタ実行エンジンを比較する差分ハーネス。 | `vcs/differential/meta_engines` |

## 外部バインディング {#external-bindings}

`crates/llvm/` サブワークスペースにはツリー内 LLVM/MLIR バインディングが含まれています — Verum は `inkwell` や `melior` を使用**しません**。コンパイラが依存する LLVM 23.1.8 API を厳密に固定できるよう、LLVM/MLIR サーフェスはツリー内で管理されています。

| クレート | 目的 |
|-------|---------|
| `verum_llvm_sys`      | ローカルソースからビルドされる LLVM および LLD への低レベル FFI バインディング。 |
| `verum_llvm`          | きめ細かな最適化制御を備えた `verum_llvm_sys` 上の安全な Rust ラッパー。 |
| `verum_llvm_derive`   | `verum_llvm` 用の手続き型マクロ。 |
| `verum_mlir_sys`      | MLIR C API への低レベル FFI バインディング。 |
| `verum_mlir`          | `verum_mlir_sys` 上の安全な Rust バインディング。 |
| `verum_mlir_macro`    | `verum_mlir` 用の手続き型マクロ。 |
| `verum_tblgen`        | TableGen への安全な Rust バインディング。 |

さらに 2 つのワークスペースメンバー（`crates/cvc5-sys` および `crates/z3-src`。上記の表に挙げた 41 クレートと合わせてワークスペース合計は 43 メンバーとなります）が、`verum_smt` によって専ら消費される内部 SMT ソルバーバインディングを提供します。公開検証レイヤーは引き続きソルバー非依存であり、言語仕様を特定の外部ソルバーベンダーに結び付けません。

## ビルド順序 {#build-order}

`cargo` が依存関係 DAG を自動解決します。概念的な順序は次のとおりです。

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (ビルド時ツール、verum_compiler/build.rs から呼び出される)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

`crates/llvm/` 配下の LLVM/MLIR サブワークスペースは独自の内部順序（`*_sys` → `*_derive` / `*_macro` → 安全ラッパー）でビルドされ、`verum_codegen`（および `verum_mlir` は `verum_vbc`）によって消費されます。

## 関連項目 {#see-also}

- **[アーキテクチャ概要](/ja/docs/architecture/overview)** — クレート群が 5 層パイプラインをどのように構成するか。
- **[コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)** — 実行順の各フェーズ。
- **[信頼カーネル](/ja/docs/architecture/trusted-kernel)** — TCB に含まれるものと含まれないもの、および Lean、Coq、Isabelle（構造フラグメント）、Agda（インベントリ）向けに抽象的な 38 ルールのカーネル健全性スキーマカタログをエクスポートしつつ `verum_proof` と `verum_kernel` が検査コアを小さく保つ仕組み（終了コード `106` で外部証明支援系の定理エクスポートを拒否する `verum export` とは別個です）。
- **[CBGR 内部構造](/ja/docs/architecture/cbgr-internals)** — `verum_cbgr` 内部の解析スイート。
- **[VBC バイトコード](/ja/docs/architecture/vbc-bytecode)** — `verum_vbc` の中核をなすフォーマットとインタプリタ。
