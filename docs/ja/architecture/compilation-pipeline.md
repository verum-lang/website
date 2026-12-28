---
sidebar_position: 2
title: コンパイルパイプライン
description: Verum の VBC ファーストコンパイラのエンドツーエンドフェーズ — AST への直接構文解析、メタ登録、検証、意味解析、VBC 降格、単相化、実行、およびリンク。
locale: "ja"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/ja/docs/architecture/compilation-pipeline"
---

# コンパイルパイプライン {#compilation-pipeline}

コンパイラは **VBC ファーストアーキテクチャ** を採用しています。すべてのプログラムは VBC（Verum バイトコード）へ降格され、VBC はインタプリタ実行（Tier 0）されるか、LLVM 経由でネイティブコードへコンパイル（Tier 1）されます。オーケストレーションは `verum_compiler::pipeline::CompilationPipeline` に置かれています。

## クイックスタート {#quick-start}

篩型を含む単一ファイルモジュールをコンパイルして実行し、構文解析・解決・型チェック・検証・VBC 降格・実行というパイプラインの全ステージをエンドツーエンドで動作させます：

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## フェーズ別のデバッグ {#debugging-by-phase}

| 失敗の症状 | パイプラインフェーズ | 担当クレート | 診断コマンド / フラグ |
|---|---|---|---|
| 構文エラー / 予期しないトークン / 予約語（`E071`） | Phase 1（字句解析・構文解析） | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| 不明な `@macro`、メタ評価、またはタグ付きリテラル | Phases 2–3（メタ） | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| 篩型 / `requires` / `ensures` 検証失敗（`E500`） | Phase 3a（検証） | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| 型の不一致（`E400`）、プロトコル（`E405`）、または借用（`E312`） | Phase 4（意味解析） | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| `&checked T` エスケープエラー（`E310`）または意図しない CBGR チェック | Phase 4（CBGR エスケープ） | `verum_cbgr` | `verum analyze --escape` |
| 未定義コンテキスト（`E605`）または `Send`/`Sync` 拒否 | Phases 4b–4c | `verum_types` | `verum check` |
| VBC 降格 / インタプリタトラップまたは AOT LLVM コード生成 | Phases 5–7（バックエンド） | `verum_vbc`, `verum_codegen` | `verum run --interp` vs `verum build --timings` |

## 全体像 {#high-level-shape}

```mermaid
flowchart TD
    SRC[["ソース (.vr)"]]

    subgraph FE["フロントエンド · フェーズ 0–4"]
        direction TB
        F0["0 · 標準ライブラリ準備<br/><i>埋め込み VBC、ビルド間キャッシュ</i>"]
        F1["1 · 字句解析 → 構文解析<br/><i>verum_fast_parser</i>"]
        F2["2 · メタレジストリ + AST 登録"]
        F29["2.9 · 安全性ゲート<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · マクロ展開 + リテラル処理"]
        F3A["3a · コントラクト検証 (SMT)"]
        F3B["3b · 安全性ゲート再チェック"]
        F4["4 · 意味解析<br/><i>型推論 · CBGR</i>"]
        F4A["4a · 自動微分コンパイル"]
        F4B["4b · コンテキストシステム検証"]
        F4C["4c · Send/Sync 検証"]
        F4D["4d · 依存関係解析"]
        F4E["4e · FFI 境界検証"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["VBC バックエンド · フェーズ 5–7"]
        direction TB
        B5["5 · VBC コード生成<br/><i>verum_vbc::codegen</i>"]
        B6["6 · VBC 単相化"]
        B7{{"7 · 実行（2 モード）"}}
        B7A["インタプリタ<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → ネイティブ<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · 最終リンク（AOT のみ）"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["実行可能ファイル (AOT) / インタプリタ実行結果"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## フェーズマップ {#phase-map}

| # | フェーズ | 並列実行? | 主なファイル |
|---|---|---|---|
| 0   | 標準ライブラリ準備                       | ビルドごとに 1 回         | `phases/phase0_stdlib.rs` |
| 1   | 字句解析および構文解析                   | ファイル単位               | `verum_lexer`, `verum_fast_parser` |
| 2   | メタレジストリと AST 登録                | 逐次                       | `phases/meta_registry_phase.rs` |
| 2.9 | 安全性ゲート                             | モジュール単位             | `phases/safety_gate.rs` — `[safety]` 設定に基づき `unsafe` / `@ffi` を拒否 |
| 3   | マクロ展開とリテラル処理                 | 逐次                       | `phases/macro_expansion.rs` |
| 3a  | コントラクト検証 (SMT)                   | 証明責務単位               | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | 安全性ゲート再チェック                   | モジュール単位             | 2.9 と同じゲートを多層防御のため `phase_type_check` 内で再実行 |
| 4   | 意味解析（型 + CBGR）                    | モジュール単位             | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | アーキテクチャ型検査               | モジュール単位             | `pipeline/ats_v_phase.rs`（`CompilationPipeline::phase_ats_v`） — `verum_kernel::arch_phase` を介して `@arch_module(...)` 宣言を検査 |
| 4a  | 自動微分コンパイル                       | `@differentiable` 単位     | `phases/autodiff_compilation.rs` |
| 4b  | コンテキストシステム検証                 | 関数単位                   | `phases/context_validation.rs` — `[context].enabled` でゲート |
| 4c  | Send/Sync 検証                           | モジュール単位             | `phases/send_sync_validation.rs` |
| 4d  | 依存関係解析                             | モジュール単位             | `phases/dependency_analysis.rs` — ターゲットプロファイル強制（`no_std` / `no_alloc`） |
| 4e  | FFI 境界検証                             | モジュール単位             | `phases/ffi_boundary.rs` — `[safety].ffi` でゲート |
| 4f  | エントリーポイント検出                   | ビルドごとに 1 回          | `phases/entry_detection.rs` — `fn main` またはスクリプトランナーラッパーを選択 |
| 4g  | 検証済みコントラクト登録                 | ビルドごとに 1 回          | `phases/verified_contract.rs`（証明側は + `phases/proof_verification.rs` / `proof_erasure.rs`） |
| 4h  | ブリッジ解消チェック                     | ブリッジ単位               | `phases/bridge_discharge_check.rs` — Diakrisis IOU 公理を解消 |
| 5   | VBC コード生成                           | 関数単位                   | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | CFG 構築                                 | 関数単位                   | `phases/cfg_constructor.rs`（検証トラックのみ） |
| 5b  | デリゲート展開                           | 関数単位                   | `phases/delegate_expansion.rs`（コンパイルトラック） |
| 6   | VBC 単相化                               | 特殊化単位                 | `phases/vbc_mono.rs` |
| 6a  | 最適化（検証トラック）                   | 関数単位                   | `phases/mir_lowering.rs` MIR 上の `phases/optimization.rs` — 境界除去 / CBGR 除去 / SMT-VC 責務はここにあり、メインパス上には**ない** |
| 6b  | 検証フェーズ                             | 証明責務単位               | `phases/verification_phase.rs` — 段階的検証勾配 + ケイパビリティルーターディスパッチを駆動 |
| 7   | 実行 — Tier 0（インタプリタ）            | ターゲット単位             | `CompilationPipeline::phase_interpret`（`pipeline/interpreter.rs`） |
| 7   | 実行 — Tier 1（AOT）                     | ターゲット単位             | `CompilationPipeline::run_native_compilation`（`pipeline/interpreter.rs`）, `phases/codegen_tiers.rs` |
| 7.5 | 最終リンク                               | 逐次                       | `phases/linking.rs` + 埋め込み LLD |

:::note{title="MIR はメインパイプラインに含まれません"}
コンパイラは MIR インフラストラクチャを備えていますが、それは**検証**および**高度な最適化**サブシステム（SMT 責務生成、篩型認識境界除去）でのみ使用されます。メインのコンパイルパスは **TypedAST → VBC → 実行** と進み、MIR を経由することは決してありません。
:::

## フェーズ 0 — 標準ライブラリ準備 {#phase-0-stdlib-preparation}

通常のコンパイルでは、型検査に埋め込み標準ライブラリメタデータを、コード生成に事前コンパイル済み VBC アーカイブを使用します。完全なアーカイブベースのモジュールレジストリはコンパイラプロセス内で再利用できますが、1 つのインポート閉包に制限されたレジストリは完全なものとしてキャッシュされません。

明示的に選択された標準ライブラリソースツリーは現在のコンパイルセッションで構文解析および登録され、ソースファイル ID が保持されます。`verum check` は VBC を生成・実行することなく標準ライブラリ宣言を読み込み、型検査を行います。

## フェーズ 1 — 字句解析および構文解析 {#phase-1-lexical-parsing}

- `verum_lexer`（外部依存なし・O(1) 有界スタックフレームの独自手書きスキャナー）による字句解析。
- `verum_fast_parser` による予測再帰下降構文解析でコンパイラ AST（`verum_ast::Module`）を直接構築。
- エントリーポイントの発見（`main`、`@test`、`@bench`）。

ファイル単位の構文解析はコア間で並列化されます。

:::note{title="コンパイルパスの AST と IDE 用ロスレス構文木"}
`verum_fast_parser` はコンパイラ AST へ直接構文解析を行い、ロスレス red-green 構文木は構築**しません**。ロスレスかつインクリメンタルな red-green ツリー（`LosslessParser` および `IncrementalDocument` 経由の `verum_parser` / `verum_syntax`）は IDE/LSP 専用（`verum_lsp`）であり、コンパイルパイプラインの一部ではありません。
:::

## フェーズ 2 — メタレジストリと AST 登録 {#phase-2-meta-registry-ast-registration}

すべての `@derive`、タグ付きリテラルハンドラ、`@verify` 属性、およびユーザー定義 `meta fn` をグローバルな `MetaRegistry` に登録します。これによりフェーズ 3 は順序非依存となり、マクロは同じファイル内の後方で定義された型を参照できます。

組込みの式位置 `@name(...)` メタ関数は、単一の権威ある `verum_ast::meta_fn` レジストリに対して検証されます。このレジストリは各名前のアリティ、引数位置ごとの期待仕様、および実装ステータスを記録しています。パーサー（`verum_fast_parser`）、型チェッカー（`verum_types`）、および VBC コード生成器（`verum_vbc`）はすべてこの同じテーブルを参照します。宣言属性は別途検証されます。ステータスが `Unimplemented` である予約済みメタ関数は、型付けや暗黙の降格を行うのではなく呼び出し箇所で拒否されます。

## フェーズ 3 — マクロ展開とリテラル処理 {#phase-3-macro-expansion-literal-processing}

- 手続き型マクロ（`@derive`、`meta fn` / `meta name(...)`、`@derive_macro`、`@tagged_literal`、および `@interpolation_handler`）。
- タグ付きリテラル構文解析（`json#`、`sh#`、`sql#`、`rx#`、`url#`、…）。デフォルトの CLI パイプラインでは、`json#` と `sh#` が構文解析時の構造チェックを受け、`sh#` は自動シェル引数エスケープ付きで降格されます。その他のタグはパイプラインによる自動拒否ではなく、明示的なコンパイル時ハンドラまたはライブラリレベルのパーサを必要とします（**[タグ付きリテラル](/ja/docs/language/tagged-literals)** を参照）。
- `quote` / スプライス / `lift` のハイジーン強制（**[メタプログラミング](/ja/docs/language/meta/quote-and-hygiene)** を参照）。

コントラクトリテラル（`contract#"..."`）はここで構文解析され、フェーズ 3a で検証されます。

## フェーズ 3a — コントラクト検証 {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB 証明責務  →  ソルバー  →  検証済み
```

- `contract#` リテラルからコントラクト責務を収集します。
- `verum_smt::expr_to_smtlib` 経由で SMT-LIB へ変換します。
- 関数の `@verify(...)` モードに従って単一ソルバーまたはポートフォリオ実行器へディスパッチします。
- 違反時は反例とともにビルドを失敗させます。

コントラクトの証明はフェーズ 2 で登録されたリフレクション述語を参照し得る一方で、型チェッカーが注釈付き関数を参照する前に解消されなければならないため、これはフェーズ 3 とフェーズ 4 の間で実行されます。

## フェーズ 4 — 意味解析 {#phase-4-semantic-analysis}

標準ライブラリの受け入れと共通コンパイラ API は、順序付けられたソース検査ワーカーランナーを共有します。検査を開始する前に完全な宣言グラフが登録されます。各ソース所有者は独自の推論状態およびソルバー状態を受け取ります。ワーカーは宣言グラフを共有しますが、推論済み束縛は共有しません。独立したモジュールの失敗は、検査が複数のワーカーを使用している場合でもソース順で収集されます。

組み込み呼び出し元は `CommonPipelineConfig.source_threads` をゼロ以外のワーカー上限で構成します。デフォルトは 1 であり、ホストアプリケーションが並行コンパイル要求を調整できるようになっています。標準ライブラリの生成では `verum stdlib precompile --threads N` を使用します。これらの制御はソース検査を並列化しますが、VBC 降格とアーカイブ公開は逐次のままです。ワーカートレースは呼び出し元のトレースサブスクライバを保持し、ソースモジュール名を記録します。

- **双方向型推論**（`verum_types::infer`）。
- **篩型** — 可能な場合はフロー解析によって絞り込まれ、未解決の述語はこのフェーズで SMT 証明責務となります。`DependentVerifier` は独立した後続フェーズとしてではなく、意味解析のサブステップとしてここで実行されます。
- **コンテキスト句** — `using [...]` が解決され、ケイパビリティ部分型付けが検査されます。
- **CBGR 解析** — **[CBGR 内部構造](/ja/docs/architecture/cbgr-internals#compile-time-analysis-suite)** に文書化されたマルチモジュール参照解析スイートを通じて、すべての `&T` にティア注釈（managed / checked / unsafe）が付与されます。
- **キュービカルブリッジ** — `Type.Eq` 値は単一化の前に `verum_types::cubical_bridge` 経由でキュービカル項に変換されます。

後続フェーズに供給される検証結果は、ここで**フェーズ 4 篩型 / DependentVerifier サブステップ**として生成され、フェーズ 3a のコントラクトサブステップと合わせて SMT レイヤーが解消を求められるすべての項目を網羅します。ソルバー側の内部構造については **[検証パイプライン](/ja/docs/architecture/verification-pipeline)** を参照してください。

## フェーズ 4a — 自動微分コンパイル {#phase-4a-autodiff-compilation}

[autodiff フェーズ](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs) はソース AST モジュールを読み取り、サポートされている `@differentiable` 関数の計算グラフを構築して、導関数を AST 宣言として出力します。このコンパイラ変換は、インタプリタによるスカラー演算の実行時記録や MLIR GPU 降格とは別個のものです。

API については [自動微分](/ja/docs/stdlib/math#layer-6-automatic-differentiation) を、有界呼び出しの挙動については [インタプリタにおけるスカラー勾配](/ja/docs/stdlib/math#scalar-gradients-in-the-interpreter) を参照してください。インタプリタ勾配の結果は、生成された導関数コンパニオンやネイティブ微分の妥当性を検証するものではありません。

## フェーズ 4b — コンテキストシステム検証 {#phase-4b-context-system-validation}

すべての `using [...]` 句に対応する `provide` がすべての呼び出しパス上に存在することを検証し、ケイパビリティ減衰を強制し、`!Context` 否定制約（`!Network` や `!Database` など。コンパイル時の純粋性は `pure fn` 計算特性を通じて別途検査されます）によって宣言された禁止実行時コンテキストを拒否します。

また、`spawn` を越える値に対して Send/Sync 強制も実行します。

`extern "C"` / `ffi { ... }` コントラクトもここで検証されます — 境界コントラクト（`memory_effects`、`errors_via`、`@ownership`）は宣言されたシグネチャと一貫していなければなりません。

フェーズ 4a と 4b は、フェーズ 4 のコア型検査の後に並列実行されます。

## フェーズ 5 — VBC コード生成 {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` は TypedAST を関数単位で VBC（Verum バイトコード）へ降格します。標準ライブラリを含め、プログラム内のすべての関数は最終的に VBC になります。

- **オペコード**：VBC 命令セット（[VBC バイトコード](/ja/docs/architecture/vbc-bytecode) を参照）。
- **CBGR オペコード**：ティア対応降格により、Tier 0 参照には `Ref` / `RefMut`、Tier 1（コンパイラによって安全性証明済み）には `RefChecked`、Tier 2 には `RefUnsafe` を出力します。
- **キュービカル消去**：パス、トランスポート、および一価性項は恒等関数 / no-op へ降格されます（証明消去は `[codegen] proof_erasure = true` によりデフォルトで有効です）。

## フェーズ 6 — VBC 単相化 {#phase-6-vbc-monomorphization}

ジェネリック関数は具象引数型ごとに特殊化されます。重複するインスタンス化は構造ハッシングによって重複排除され、単相化キャッシュ（`[codegen] monomorphization_cache = true`）がインクリメンタルビルド間で特殊化を再利用します。

## フェーズ 7 — 実行（2 ティアモデル） {#phase-7-execution-two-tier-model}

### Tier 0 — インタプリタ実行 {#tier-0-interpretation}

`phase_interpret` は完全な安全性チェック付きで VBC を直接実行します。単一ファイルの `verum run app.vr`、`verum run --interp`、`verum test --interp`、`verum bench --interp`、デフォルトの `@property` テスト、Verum Studio での実行、およびフェーズ 2〜4 内部での `meta fn` 評価で使用されます。

### Tier 1 — AOT {#tier-1-aot}

`run_native_compilation` は `verum_codegen::llvm::VbcToLlvmLowering` 経由で VBC → LLVM IR へ降格し、LLVM の最適化パイプラインを実行してオブジェクトファイルを出力し、下記の **フェーズ 7.5 リンク** へ引き渡します。これは `verum build`、`verum run --aot`、デフォルトの `verum test` および `verum bench` の実行、または `Verum.toml` の `[codegen] tier = "aot"`（プロジェクト実行時のデフォルト。プロジェクトをインタプリタで実行するには `[codegen] tier = "interpret"` を設定するか `--interp` を渡します。明示的な CLI フラグはマニフェスト設定を上書きします）によってトリガされます。

:::note{title="LLVM 前のワーカーフェンス"}
LLVM は関数ローカル静的変数を通じてバックエンドのパスレジストリを遅延初期化します。並列フェーズプール全体でこの初期化を競合なしに保つため、パイプラインはワーカーが生成される前にメインスレッド上でターゲットを初期化し、コード生成の直前にファンアウト / ファンインのバリアを発行して、LLVM に触れる時点ですべてのワーカーが前のフェーズを完了しているようにします。これにより、サポートされているすべてのホスト上で繰り返しの AOT ビルドが決定論的になります。
:::

### デュアルパス：MLIR 経由の GPU {#dual-path-gpu-via-mlir}

`@device(GPU)` 注釈が付いた関数（またはテンソル演算がコスト閾値を超えて自動選択された関数）は、代わりに `verum_codegen::mlir::VbcToMlirGpuLowering` を経由します：VBC → `verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal。**MLIR は GPU にのみ使用されます** — CPU コードは常に LLVM を経由します。

## フェーズ 7.5 — 最終リンク（AOT のみ） {#phase-7-5-final-linking-aot-only}

Verum は**埋め込み LLD** を内蔵しており、コンパイラドライバによるリンクパスも備えています。最終的な依存関係は選択されたパスとターゲット入力に依存します。

- **AOT zero-libc コントラクト**：出力されるランタイム組込み関数は、glibc、musl、または Windows CRT を使わず、Linux/FreeBSD では直接システムコール、macOS では libSystem、Windows では kernel32/ntdll を使用しなければなりません。現在のランタイムおよびリンカパスはすべてがこの要件を満たしているわけではないため、実際の出力を監査してください。**[zero-libc アーキテクチャ](/ja/docs/architecture/no-libc-architecture)** を参照してください。
- **LLD フレーバー**：ELF（Linux、FreeBSD）、Mach-O（macOS）、COFF（Windows）。
- **LTO**：デフォルトで thin（`[linker]` / `[lto]` で設定可能）。
- **ターゲット**：x86_64、aarch64、riscv64、wasm32、および `thumbv7em` や `riscv32imac` などの組み込みプロファイル。

## 並列化戦略 {#parallelisation-strategy}

| フェーズ | 作業内容 | 粒度 |
|--------|------------------------------|--------------------------------------|
| 0      | 標準ライブラリ               | ビルドごとに 1 回                    |
| 1      | 構文解析                     | ファイル単位                         |
| 2      | メタレジストリ               | 逐次                                 |
| 3      | 展開                         | 逐次                                 |
| 3a     | コントラクト検証             | 証明責務単位（SMT プール）           |
| 4      | 意味解析 + CBGR              | モジュール単位                       |
| 4a     | 自動微分                     | `@differentiable` 関数単位           |
| 4b     | コンテキスト / FFI / Send-Sync | 関数単位                           |
| 5      | VBC コード生成               | 関数単位                             |
| 6      | 単相化                       | 特殊化単位                           |
| 7      | 実行（インタプリタまたは AOT） | ターゲット単位                     |
| 7.5    | リンク                       | 逐次（LTO はプログラム全体が必要）   |

```mermaid
flowchart TD
    P0["フェーズ 0 · 標準ライブラリ<br/><i>1 回</i>"]
    P1["フェーズ 1 · 構文解析<br/><i>ファイル単位</i>"]
    P2["フェーズ 2 · メタレジストリ<br/><i>逐次</i>"]
    P3["フェーズ 3 · 展開<br/><i>逐次</i>"]
    P3A["フェーズ 3a · コントラクト検証<br/><i>証明責務単位、SMT プール</i>"]
    P4["フェーズ 4 · 意味解析 + CBGR<br/><i>モジュール単位</i>"]
    P4A["4a · 自動微分"]
    P4B["4b · コンテキスト / FFI / Send-Sync"]
    P5["フェーズ 5 · VBC コード生成<br/><i>関数単位</i>"]
    P6["フェーズ 6 · 単相化<br/><i>特殊化単位</i>"]
    P7["フェーズ 7 · 実行<br/><i>ターゲット単位</i>"]
    P75["フェーズ 7.5 · リンク<br/><i>逐次、プログラム全体</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## インクリメンタルコンパイル {#incremental-compilation}

キャッシュ境界、無効化キー、および検査コマンドについては **[インクリメンタルコンパイル](/ja/docs/architecture/incremental-compilation)** を参照してください。単一の統合キャッシュではなく、各ステージが独自のキャッシュディレクトリと有効性チェックを使用します：

- **スクリプトバイトコードキャッシュ**（`~/.verum/script-cache/`、`verum cache` で管理）：コンパイラバイナリのコンテンツダイジェスト、ソースバイト列、依存閉包、コンパイルフラグ、およびバイトコードスキーマをキーとします。
- **ネイティブ AOT オブジェクトキャッシュ**（`target/aot-object-cache/`）：コンパイラバイナリのコンテンツダイジェスト、ソース内容、標準ライブラリ入力、ターゲット、および降格設定をキーとします。マージされたマルチモジュールプロジェクト、LTO、またはライブ IR 出力ではバイパスされます。
- **SMT 検証キャッシュ**（`.verum/verify-cache`、および `--closure-cache` 用の `target/.verum_cache/closure-hashes/`）：正規 SMT-LIB 証明責務フィンガープリントとソルバーバージョンタプルをキーとします。
- **プロジェクトローカル標準ライブラリキャッシュ**（`target/.verum-cache/core/`）：ソースツリーの標準ライブラリ入力に対してビルドする際、ローカルの標準ライブラリメタデータをキャッシュします。通常のビルドでは事前コンパイル済みアーカイブが埋め込まれます。
- **リンターダイジェストキャッシュ**（`target/lint-cache/`）：`LintConfig` およびコンパイラバージョンハッシュに加えて、ファイルごとのソースパスとバイト列をキーとします。

## パイプライン診断 {#pipeline-diagnostics}

`verum build --timings` の出力形式例：

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### コールドスタート — あなたのプログラムではない部分 {#cold-start-the-part-that-is-not-your-program}

上記のフェーズごとの数値は、*あなたのコード*にかかるコストです。これらとは別に、どの呼び出しでも標準ライブラリを利用可能にするための固定コストが発生します。コンパイラには型検査メタデータとコールグラフインデックスを含む事前コンパイル済みバイトコードアーカイブが同梱されており、あなたのソースが参照される前にこれらが読み込まれます。

この下限コストが、4 行のプログラムが 4 行分の時間でコンパイルされない理由であり、スループット数値（大規模モジュールにおける LOC/秒）と小さなプログラムのウォールクロック時間が別個の測定値である理由でもあります。双方を分けて引用し、個別に測定してください：大規模入力でのスループット、および空の `main` でのコールドスタートです。

重要な順に、この下限を動かす要因は次のとおりです：

* **プログラムが何を名前で参照するか。** ローダーはあなたのモジュールが参照する名前からコールグラフを辿り、到達したアーカイブエントリのみをデコードします。何も触れないプログラムはごく少数のエントリしか読み込みません。`List` を構築するプログラムはより多く読み込み、`mount core.*` は非常に多くを読み込みます（[モジュール](/ja/docs/language/modules) を参照）。
* **コールグラフインデックスは事前計算済み**であり、ビルド時に計算されてバイト列として読み込まれるため、呼び出しごとに再構築されることはありません。
* **型検査メタデータは初回使用時にデコードされ**、ファイルごとにはデコードされません。

ビルドの遅さを追跡している場合は、最適化する前にこの 2 つを切り分けてください。空の `main` をコンパイルして下限を確認し、次に実際のモジュールをコンパイルします。空の方で時間の大部分を占めている場合、修正すべき箇所はあなたのコードの中にはありません。

### 失敗時のパンくず情報 {#breadcrumbs-on-failure}

すべてのフェーズは RAII パンくず（`verum_error::breadcrumb`）をプッシュするため、パイプラインがパニックまたは致命的シグナルでクラッシュした場合、`~/.verum/crashes/` に出力されるレポートには、実行中だった最後のフェーズとそのフェーズ固有のコンテキスト（コンパイル中のファイル、モジュール名など）が記録されます。レポートレイアウトと `verum diagnose` ワークフローについては **[ツーリング → クラッシュ診断](/ja/docs/tooling/diagnostics)** を参照してください。

## 関連項目 {#see-also}

- **[検証パイプライン](/ja/docs/architecture/verification-pipeline)** — フェーズ 3a / フェーズ 4 の SMT 内部構造。
- **[インクリメンタルコンパイル](/ja/docs/architecture/incremental-compilation)** — フィンガープリント、キャッシュ戦略、パフォーマンス。
- **[実行環境 (θ+)](/ja/docs/architecture/execution-environment)** — メモリ / ケイパビリティ / リカバリ / 並行性が実行時にどのように統合されるか。
- **[VBC バイトコード](/ja/docs/architecture/vbc-bytecode)** — フェーズ 5 の出力。
- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — フェーズ 7 が実行対象とする Tier 0 / Tier 1 モデル。
- **[コード生成](/ja/docs/architecture/codegen)** — フェーズ 7 AOT の背後にある LLVM / MLIR の詳細。
