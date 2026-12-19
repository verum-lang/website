---
sidebar_position: 8
title: クレートマップ
description: "Verum ドキュメント: クレートマップ。"
locale: "ja"
canonicalId: "architecture/crate-map"
canonicalSha256: "794fce59c64415ce"
slug: "/ja/docs/architecture/crate-map"
---

# クレートマップ {#crate-map}

本稿執筆時点における Verum コンパイラワークスペースの全クレート（39 メンバすべてを以下に列挙）について、目的と代表的なエントリポイントをまとめました。ワークスペースは `crates/` 配下の単一 Cargo ワークスペースであり、`Layer 0 → Layer 4` の区分はディレクトリ構成ではなくビルド依存順序を反映しています。

## レイヤ 0 — 基盤 {#layer-0-foundation}

| クレート | 目的 | 主要ファイル |
|----------|------|--------------|
| `verum_common` | 共有意味型プリミティブ（`List`、`Text`、`Map`、`Maybe` など）、ヒープレイアウト定数、アロケーションヘッダオフセット — 他のすべてのクレートから依存されます。 | `core.rs`, `layout.rs` |
| `verum_error`  | 一元化されたエラー階層: すべてのクレートから到達可能な単一の `VerumError` により、クレート横断エラーが `Box<dyn Error>` なしで合成できます。 | `error.rs` |

## レイヤ 1 — 構文解析 {#layer-1-parsing}

| クレート | 目的 | 主要ファイル |
|----------|------|--------------|
| `verum_lexer`        | `logos` によるトークン化。 | `token.rs`, `lexer.rs` |
| `verum_fast_parser`  | メインの再帰下降パーサ — ロスレスのオーバーヘッドなしに AST へ直接構築。すべてのパイプラインで使用されるアクティブなパーサです。 | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | IDE パーサ: ロスレス（`syntax_bridge::LosslessParser`）かつインクリメンタル（`IncrementalDocument`）。コンパイルパス上には存在しませんが（コンパイルパスは `verum_fast_parser`）、レガシーでもありません。`verum_lsp` がフォーマット、診断、セマンティックトークンをこの上に構築しており、`verum_types` と `verum_vbc` もこれに依存しています。11.7k 行。 | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs` |
| `verum_ast`          | AST ノード定義。 | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs` |
| `verum_syntax`       | フォーマッタ、IDE、および構造化編集ツールで使用されるロスレス（red–green）構文木インフラ。 | `lib.rs` |

## レイヤ 1.5 — 共有プロトコル型 {#layer-1-5-shared-protocol-types}

| クレート | 目的 | 主要ファイル |
|----------|------|--------------|
| `verum_protocol_types` | 基盤となるプロトコル / GAT / CBGR 述語 / 特殊化束の **型定義のみ** を含み、検証ロジックは持ちません。`verum_ast` と型/SMT クレートの間に配置され、`verum_types` と `verum_smt` の双方が循環なしに依存できるようにします。 | `lib.rs` |

## レイヤ 2 — 型システムと検証 {#layer-2-type-system-verification}

| クレート | 目的 | 主要ファイル |
|----------|------|--------------|
| `verum_types`        | 型推論、単一化、篩型、依存型、キュービカル型、プロトコル一貫性、網羅性検査、コンテキスト解決、カインド推論、変性、QTT 使用量追跡。 | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_checker.rs`, `core_metadata.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | 3 ティア参照解析スイート（CBGR（ケイパビリティ付き世代参照） — Capability/Bounds/Generation/Region）。`&T` 参照を Tier 0（デフォルト、実行時チェック）から Tier 1（安全性証明済み）へ昇格できるかを判定するすべてのコンパイル時解析を含みます。 | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | ケイパビリティルーティング型 SMT レイヤ: 差し替え可能なソルバアダプタトレイト上のポートフォリオエグゼキュータ、証明書ストア、証明リプレイブリッジ、篩型／依存型／網羅性バックエンド、キュービカルタクティクス、分離カーネルブリッジ。バックエンドインタフェースはソルバ非依存であり、具象アダプタはフィーチャフラグの背後に配置されます。 | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Hoare 論理、VCGen、段階的検証レベル、タクティクス評価、依存検証器、証明書リプレイ、カーネル再チェックエントリポイント。 | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_kernel`       | **LCF スタイルの信頼カーネル — TCB の唯一の構成要素。** 証明項チェッカ（`proof_checker.rs` + NbE / メタバリアント）、公理レジストリ、IOU フレームワーク引用レジストリ、正規ルール群、組み込みディスパッチ、Lean / Coq / Isabelle / Agda 向け健全性エクスポータ、差分チェッカ、分離論理、キュービカルプリミティブ。監査予算: 1 名のレビュアが 1 セッションで確認可能。 | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `soundness/` (lean / coq / isabelle / agda バックエンド + コーパスエクスポート) |
| `verum_core`         | 型付きパイプライン IR — `verum_ast` と `verum_kernel` 間の安定した契約。検証ステージが生の AST ノードから同じ IR レベルの事実を繰り返し再導出するのを防ぐために抽出されました。 | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | エラーフォーマット、スパン、ラベル、コードフレーム。 | `diagnostic.rs` |
| `verum_modules`      | モジュール解決、並列ローダ、一貫性チェッカ、cog リゾルバ、ファイルマウント処理、篩型情報伝播、可視性およびエクスポートテーブル。 | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## レイヤ 3 — 実行（VBC ファースト） {#layer-3-execution-vbc-first}

| クレート | 目的 | 主要ファイル |
|----------|------|--------------|
| `verum_vbc`     | VBC（Verum バイトコード）: 命令セット、シリアライザ／デシリアライザ、アーカイブ（`.vbca`）フォーマット、インタプリタ（Tier 0）、型付き IR からのターゲット別コード生成、単相化器、組み込み関数テーブル、FFI シム、インメモリリンカ、CBGR 実行時チェック。 | `instruction.rs`, `bytecode.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | LLVM（CPU、Tier 1）および MLIR（GPU、`@device(gpu)`）バックエンド。VBC をいずれかのパスへローワリングします。LLVM 側はシステムコールレジストリ、ターゲットトリプルによるゲート制御、レジスタ/SIMD/MMIO/割り込み IR、コード生成側ランタイムヘルパを扱い、MLIR 側は AOT、JIT、ダイアレクト配管、GPU バイナリ出力を扱います。 | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## レイヤ 4 — オーケストレーションとツール {#layer-4-orchestration-tools}

| クレート | 目的 | 主要ファイル |
|----------|------|--------------|
| `verum_compiler`    | コンパイルパイプラインのオーケストレーション: フェーズ、derive、衛生（hygiene）、アーカイブコンテキストローダ、組み込み stdlib ブートストラップ、コンテンツアドレス指定ストレージ、インクリメンタルコンパイラ、単一モジュールパス、ステージドパイプライン、lint エンジン、セマンティッククエリ、ターゲット仕様、リンカ設定、プロファイルシステム。 | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `core_loader.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | `target/precompiled-stdlib/runtime.vbca` とそのコンパニオン `core_metadata` を生成するスタンドアロンバイナリ。キャッシュされたアーカイブの blake3 チェックサムが古いときに `verum_compiler/build.rs` から起動されます。ビルドのために埋め込みアーカイブを必要とする CLI という鶏と卵の問題を避けるため、`verum_cli` の外に置かれています。 | `main.rs` |
| `verum_lsp`         | Language Server Protocol 実装（LSP 3.17）: 補完、診断、ホバー、コードアクション、セマンティックトークン、篩型検証、網羅性ヒント、CBGR ヒント、インライン値、型階層、ワークスペースインデックス、スクリプトモード構文解析。 | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `script/` |
| `verum_dap`         | Debug Adapter Protocol サーバ。 | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench` | Studio ホスト、プロジェクト解析、レビュー済みエージェント操作、およびブラウザワークスペース。 | `src/`, `ui/` |
| `verum_cli`         | コマンドラインフロントエンド（バイナリ `verum`）。すべてのサブコマンドを格納: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `audit`, `audit_gate`, `cache`, `cog_*`, `cubical`, `doc`, `doctor`, `explain`, `export`, `extract`, `fuzz`, `import`, `init`, `lex_mask`, `lint_*`, `llm_tactic`, `owl2`, `proof_*`, `property`, `publish`, `search`, `smt_check`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | ワークスペース全体のエンドツーエンド結合テストスイート。 | — |
| `verum_test_support` | クレートごとにフィクスチャを書くのではなく一度書けば済むよう、テストスイートが基盤とする共有ヘルパ。`verum_types`、`verum_smt`、`verum_verification` から依存されます。 | — |

## 適合性ランナー（`vcs/`） {#conformance-runners-vcs}

`crates/` の外部に 5 つのワークスペースメンバが存在します。これらは付属ディレクトリではなくビルドの一部であるため、ここに記載します。

| クレート | 目的 | 主要ファイル |
|----------|------|--------------|
| `vtest`  | 適合性スイートランナー。各 `.vr` 仕様の先頭にある `@test:` / `@level:` / `@tier:` ディレクティブを読み取り、それぞれが指定するフェーズ（構文解析、型チェック、検証、コンパイル、実行、またはティア間差分テスト）を実行します。 | `vcs/runner/vtest` |
| `vbench` | `L4-performance` ティア向けベンチマークランナー。 | `vcs/runner/vbench` |
| `vfuzz`  | 同一コーパスに対するファジングハーネス。 | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | 外部証明器クロスチェックパス用に Isabelle セオリーグラフをインポート。 | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | 同一入力に対して複数のエンジンを実行して比較する差分テストハーネス。 | `vcs/differential/meta_engines` |

## 外部バインディング {#external-bindings}

`crates/llvm/` サブワークスペースにはインツリーの LLVM/MLIR バインディングが含まれています — コンパイラが依存する正確な LLVM 21.x API をピン留めできるよう、Verum は `inkwell` や `melior` を **使用せず**、LLVM/MLIR サーフェスをインツリーで所有しています。

| クレート | 目的 |
|----------|------|
| `cvc5-sys`            | 外部 SMT ソルババックエンドの 1 つへの FFI バインディング（オプションでベンダリングされた静的リンクに対応）。ソルバ側アダプタはフィーチャゲートされており、SMT レイヤ自体はソルバ非依存です。 |
| `verum_llvm_sys`      | ローカルソースからビルドされる LLVM および LLD への低レベル FFI バインディング。 |
| `verum_llvm`          | 細粒度の最適化制御を備えた `verum_llvm_sys` 上の安全な Rust ラッパ。 |
| `verum_llvm_derive`   | `verum_llvm` 向け手続き型マクロ。 |
| `verum_mlir_sys`      | MLIR C API への低レベル FFI バインディング。 |
| `verum_mlir`          | `verum_mlir_sys` 上の安全な Rust バインディング。 |
| `verum_mlir_macro`    | `verum_mlir` 向け手続き型マクロ。 |
| `verum_tblgen`        | TableGen への安全な Rust バインディング。 |

現在のリリースではポートフォリオ構成として 2 つの外部 SMT バックエンド向けソルバアダプタを出荷しています。これは実装上の選択であって言語仕様上の保証ではありません — 将来のリリースではインツリーソルバへ移行し、それに応じてアダプタセットは縮小する可能性があります。

## ビルド順序 {#build-order}

`cargo` が依存 DAG を自動的に解決します。概念的な順序は次のとおりです。

```
1. verum_common, verum_error
2. verum_ast, verum_lexer, verum_syntax, verum_diagnostics
3. verum_protocol_types
4. verum_fast_parser, verum_parser
5. verum_core, verum_kernel
6. verum_types, verum_cbgr, verum_smt, verum_modules
7. verum_verification, verum_vbc
8. verum_codegen
9. verum_compiler
10. verum_stdlib_precompiler  (ビルド時ツール、verum_compiler/build.rs から起動)
11. verum_lsp, verum_dap, verum_workbench, verum_cli
```

`crates/llvm/` 配下の LLVM/MLIR サブワークスペースは独自の内部順序（`*_sys` → `*_derive` / `*_macro` → 安全ラッパ）でビルドされ、`verum_codegen` によって消費されます。`cvc5-sys` は `verum_smt` によって消費され、CVC5 ソースツリーなしでもスタブモードでコンパイルできるようフィーチャゲートされています。

## 関連項目 {#see-also}

- **[アーキテクチャ概要](/ja/docs/architecture/overview)** — クレート群がどのように 5 層パイプラインを構成するか。
- **[コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)** — 実行順のフェーズ。
- **[信頼カーネル](/ja/docs/architecture/trusted-kernel)** — TCB に含まれるものと含まれないもの、および Lean / Coq / Isabelle / Agda の再チェックをサポートしながら `verum_kernel` を小さく保つ仕組み。
- **[CBGR（ケイパビリティ付き世代参照）の内部構造](/ja/docs/architecture/cbgr-internals)** — `verum_cbgr` 内の解析スイート。
- **[VBC（Verum バイトコード）](/ja/docs/architecture/vbc-bytecode)** — `verum_vbc` の中核をなすフォーマットとインタプリタ。
