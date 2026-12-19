---
sidebar_position: 2
title: コンパイルパイプライン
description: "Verum ドキュメント: コンパイルパイプライン。"
locale: "ja"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "c4024abc35d269df"
slug: "/ja/docs/architecture/compilation-pipeline"
---

# コンパイルパイプライン {#compilation-pipeline}

コンパイラは **VBC ファーストアーキテクチャ** を採用しています。すべてのプログラムは VBC（Verum バイトコード）へローワリングされ、VBC はインタプリタ実行（Tier 0）されるか、LLVM 経由でネイティブコードへコンパイル（Tier 1）されます。オーケストレーションは `verum_compiler::pipeline::Pipeline` に置かれています。

## 全体像 {#high-level-shape}

```mermaid
flowchart TD
    SRC[["ソース (.vr)"]]

    subgraph FE["フロントエンド · フェーズ 0–4"]
        direction TB
        F0["0 · 標準ライブラリ準備<br/><i>組み込み VBC、ビルド間でキャッシュ</i>"]
        F1["1 · 字句解析 → 構文解析<br/><i>verum_fast_parser</i>"]
        F2["2 · メタレジストリ + AST 登録"]
        F29["2.9 · 安全性ゲート<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · マクロ展開 + リテラル処理"]
        F3A["3a · 契約検証 (SMT)"]
        F3B["3b · 安全性ゲート再チェック"]
        F4["4 · 意味解析<br/><i>型推論 · CBGR</i>"]
        F4A["4a · 自動微分コンパイル"]
        F4B["4b · コンテキストシステム検証"]
        F4C["4c · Send/Sync 検証"]
        F4D["4d · 依存解析"]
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

## フェーズ一覧 {#phase-map}

| # | フェーズ | 並列実行? | 主要ファイル |
|---|---|---|---|
| 0   | 標準ライブラリの準備                 | ビルドごとに 1 回      | `phases/phase0_stdlib.rs` |
| 1   | 字句解析・構文解析                   | ファイル単位           | `verum_lexer`, `verum_fast_parser` |
| 2   | メタレジストリと AST 登録            | 逐次                   | `phases/meta_registry_phase.rs` |
| 2.9 | 安全性ゲート                         | モジュール単位         | `phases/safety_gate.rs` — `[safety]` 設定に基づき `unsafe` / `@ffi` を拒否 |
| 3   | マクロ展開とリテラル処理             | 逐次                   | `phases/macro_expansion.rs` |
| 3a  | 契約検証 (SMT)                       | 義務単位               | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | 安全性ゲート再チェック               | モジュール単位         | 2.9 と同じゲートを多層防御のため `phase_type_check` 内で再実行 |
| 4   | 意味解析（型 + CBGR）                | モジュール単位         | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4a  | 自動微分コンパイル                   | `@differentiable` 単位 | `phases/autodiff_compilation.rs` |
| 4b  | コンテキストシステム検証             | 関数単位               | `phases/context_validation.rs` — `[context].enabled` により制御 |
| 4c  | Send/Sync 検証                       | モジュール単位         | `phases/send_sync_validation.rs` |
| 4d  | 依存解析                             | モジュール単位         | `phases/dependency_analysis.rs` — ターゲットプロファイル強制（`no_std` / `no_alloc`） |
| 4e  | FFI 境界検証                         | モジュール単位         | `phases/ffi_boundary.rs` — `[safety].ffi` により制御 |
| 4f  | エントリポイント検出                 | ビルドごとに 1 回      | `phases/entry_detection.rs` — `fn main` またはスクリプトラッパを選択 |
| 4g  | 検証済み契約の登録                   | ビルドごとに 1 回      | `phases/verified_contract.rs`（証明側は + `phases/proof_verification.rs` / `proof_erasure.rs`） |
| 4h  | ブリッジ放電チェック                 | ブリッジ単位           | `phases/bridge_discharge_check.rs` — Diakrisis IOU 公理を放電 |
| 5   | VBC コード生成                       | 関数単位               | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | CFG 構築                             | 関数単位               | `phases/cfg_constructor.rs`（検証トラックのみ） |
| 5b  | デリゲート展開                       | 関数単位               | `phases/delegate_expansion.rs`（コンパイルトラック） |
| 6   | VBC 単相化                           | 特殊化単位             | `phases/vbc_mono.rs` |
| 6a  | 最適化（検証トラック）               | 関数単位               | `phases/mir_lowering.rs` MIR 上の `phases/optimization.rs` — 境界除去／CBGR 除去／SMT-VC 義務はここ（メインパスでは*ない*） |
| 6b  | 検証フェーズ                         | 義務単位               | `phases/verification_phase.rs` — 段階的検証勾配 + ケイパビリティルータディスパッチを駆動 |
| 7   | 実行 — Tier 0（インタプリタ）        | ターゲット単位         | `pipeline::phase_interpret` |
| 7   | 実行 — Tier 1（AOT）                 | ターゲット単位         | `pipeline::run_native_compilation`, `phases/codegen_tiers.rs` |
| 7.5 | 最終リンク                           | 逐次                   | `phases/linking.rs` + 組み込み LLD |

:::note{title="MIR はメインパイプラインには含まれません"}
コンパイラには MIR インフラが含まれていますが、それは **検証** および **高度最適化** サブシステム（SMT 義務生成、篩型認識境界除去）でのみ使用されます。メインのコンパイルパスは **TypedAST → VBC → 実行** と進み、MIR を経由することは決してありません。
:::

## フェーズ 0 — 標準ライブラリの準備 {#phase-0-stdlib-preparation}

通常のコンパイルでは、型チェックに組み込みの標準ライブラリメタデータを、コード生成に事前コンパイル済み VBC アーカイブを使用します。完全なアーカイブベースのモジュールレジストリはコンパイラプロセス内で再利用できますが、単一のインポート閉包に限定されたレジストリは完全なものとしてキャッシュされません。

明示的に選択された標準ライブラリソースツリーは現在のコンパイルセッションで構文解析および登録され、そのソースファイル ID を保持します。`verum check` は VBC を生成・実行することなく、標準ライブラリ宣言をロードして型をチェックします。

## フェーズ 1 — 字句解析・構文解析 {#phase-1-lexical-parsing}

- `verum_lexer`（logos 生成 DFA）によるトークン化。
- `verum_fast_parser` による再帰下降構文解析 → コメントと空白を保持するロスレスなグリーントリー AST。
- エントリポイント検出（`main`、`@test`、`@bench`）。

ファイル単位の構文解析はコアを跨いで並列実行されます。

## フェーズ 2 — メタレジストリと AST 登録 {#phase-2-meta-registry-ast-registration}

すべての `@derive`、タグ付きリテラルハンドラ、`@verify` 属性、およびユーザー定義の `meta fn` をグローバルな `MetaRegistry` に登録します。これによりフェーズ 3 は順序非依存となり、マクロは同じファイル内で後から定義される型を参照できます。

## フェーズ 3 — マクロ展開とリテラル処理 {#phase-3-macro-expansion-literal-processing}

- 手続き型マクロ（`@derive`、`@meta_macro` で登録された関数）。
- タグ付きリテラル構文解析（`json#`、`sql#`、`rx#`、`url#` など）。各タグはコンパイル時に内容を検証し、不正な内容は実行時エラーではなく **コンパイルエラー** になります。
- `quote` / splice / `lift` 衛生（hygiene）の強制（**[メタプログラミング](/ja/docs/language/meta/quote-and-hygiene)** を参照）。

契約リテラル（`contract#"..."`）はここで構文解析され、フェーズ 3a で検証されます。

## フェーズ 3a — 契約検証 {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB 義務  →  ソルバ  →  検証済み
```

- `contract#` リテラルから契約義務を収集します。
- `verum_smt::expr_to_smtlib` を介して SMT-LIB へ変換します。
- 関数の `@verify(...)` モードに応じて、単一ソルバまたはポートフォリオエグゼキュータへディスパッチします。
- 違反時には反例を伴ってビルドを失敗させます。

これがフェーズ 3 とフェーズ 4 の間に実行されるのは、契約の証明がフェーズ 2 で登録されたリフレクション述語を参照し得る一方で、型チェッカがアノテーション付き関数を検査する前に放電（discharge）しておく必要があるためです。

## フェーズ 4 — 意味解析 {#phase-4-semantic-analysis}

標準ライブラリの受け入れ（admission）と共通コンパイラ API は、順序付けられたソースチェック用ワーカーランナーを共有しています。チェック開始前に完全な宣言グラフが登録されます。各ソース所有者は独自の推論状態とソルバ状態を受け取り、ワーカーは宣言グラフを共有しますが推論された束縛は共有しません。複数ワーカーでチェックを行う場合も含め、独立したモジュール失敗はソース順に収集されます。

組み込み側の呼び出し元は `CommonPipelineConfig.source_threads` を非ゼロのワーカー上限で設定します。デフォルトは 1 であり、ホストアプリケーションが並行コンパイル要求を調整できるようになっています。標準ライブラリの生成では `verum stdlib precompile --threads N` を使用します。これらの設定はソースチェックを並列化しますが、VBC ローワリングとアーカイブ公開は逐次のままです。ワーカートレースは呼び出し元のトレーシングサブスクライバを保持し、ソースモジュール名を記録します。

- **双方向型推論**（`verum_types::infer`）。
- **篩型** — 可能な箇所ではフロー解析によって狭められ、未解決の述語はこのフェーズで SMT 義務になります。`DependentVerifier` は独立した後のフェーズではなく、意味解析のサブステップとしてここで実行されます。
- **コンテキスト節** — `using [...]` を解決し、ケイパビリティの部分型付けをチェックします。
- **CBGR 解析** — すべての `&T` に対して、**[CBGR（ケイパビリティ付き世代参照）の内部構造](/ja/docs/architecture/cbgr-internals#compile-time-analysis-suite)** に記載されたマルチモジュール参照解析スイートを通じてティアアノテーション（managed / checked / unsafe）を付与します。
- **キュービカルブリッジ** — `Type.Eq` 値を単一化の前に `verum_types::cubical_bridge` 経由でキュービカル項へ変換します。

後続のフェーズへ渡される検証結果はここで **フェーズ 4 篩型 / DependentVerifier サブステップ** として生成され、フェーズ 3a の契約サブステップと合わせて、SMT レイヤが放電を求められる対象すべてを網羅します。ソルバ側の内部構造については **[検証パイプライン](/ja/docs/architecture/verification-pipeline)** を参照してください。

## フェーズ 4a — 自動微分コンパイル {#phase-4a-autodiff-compilation}

[自動微分フェーズ](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs) はソース AST モジュールを読み取り、サポートされる `@differentiable` 関数の計算グラフを構築して、導関数を AST 宣言として出力します。このコンパイラ変換は、インタプリタによるスカラ算術の実行時記録や MLIR GPU ローワリングとは別個のものとして扱われます。

API については [自動微分](/ja/docs/stdlib/math#layer-6-automatic-differentiation)、境界付きの呼び出し挙動については [インタプリタにおけるスカラ勾配](/ja/docs/stdlib/math#scalar-gradients-in-the-interpreter) を参照してください。インタプリタの勾配結果は、生成された導関数コンパニオンやネイティブ微分を検証するものではありません。

## フェーズ 4b — コンテキストシステム検証 {#phase-4b-context-system-validation}

すべての `using [...]` 節に対して、あらゆる呼び出しパス上で対応する `provide` が存在することを検証し、ケイパビリティ減衰を強制し、`!IO` 形式の否定制約で宣言された禁止コンテキストを拒否します。

また、`spawn` を越える値に対する `Send`/`Sync` の強制も実行します。

`extern "C"` / `ffi { ... }` 契約もここで検証されます — 境界契約（`memory_effects`、`errors_via`、`@ownership`）は宣言されたシグネチャと整合している必要があります。

フェーズ 4a と 4b は、フェーズ 4 のコア型チェックの後に並列実行されます。

## フェーズ 5 — VBC コード生成 {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` は TypedAST を関数単位で VBC（Verum バイトコード）へとローワリングします。標準ライブラリを含むプログラム内のすべての関数が最終的に VBC になります。

- **オペコード**: VBC 命令セット — 250 個の主要オペコード（拡張サブオペコードテーブルを含めると 1113 個）（[VBC（Verum バイトコード）](/ja/docs/architecture/vbc-bytecode) を参照）。
- **CBGR オペコード**: ティア認識ローワリングにより、Tier 0 参照には `Ref` / `RefMut`、Tier 1（コンパイラによる安全性証明済み）には `RefChecked`、Tier 2 には `RefUnsafe` を出力します。
- **キュービカル消去**: パス、トランスポート、ユニヴァレンス項は恒等写像 / no-op にローワリングされます（証明消去はデフォルトで `[codegen] proof_erasure = true` により有効です）。

## フェーズ 6 — VBC 単相化 {#phase-6-vbc-monomorphization}

ジェネリック関数は具象引数型ごとに特殊化されます。重複するインスタンス化は構造ハッシュによって重複排除され、単相化キャッシュ（`[codegen] monomorphization_cache = true`）がインクリメンタルビルド間で特殊化結果を再利用します。

## フェーズ 7 — 実行（2 ティアモデル v2.1） {#phase-7-execution-two-tier-model-v2-1}

### Tier 0 — インタプリタ実行 {#tier-0-interpretation}

`phase_interpret` は完全な安全性チェック付きで VBC を直接実行します。`verum run`（デフォルト）、`verum test`、`verum bench`、Studio 実行、およびフェーズ 2–4 内の `meta fn` 評価で使用されます。

### Tier 1 — AOT {#tier-1-aot}

`run_native_compilation` は `verum_codegen::llvm::VbcToLlvmLowering` を介して VBC → LLVM IR へとローワリングし、LLVM の最適化パイプラインを実行してオブジェクトファイルを出力し、以下の **フェーズ 7.5 リンク** へ引き渡します。`verum build`、`verum run --aot`、または `[profile.release] tier = "1"` によってトリガされます。

:::note{title="LLVM 前のワーカフェンス"}
LLVM は関数ローカルな static 変数を通じてバックエンドパスレジストリを遅延初期化します。並列フェーズプール全体でこの初期化を競合なしに保つため、パイプラインはワーカーが生成される前にメインスレッド上でターゲットを初期化し、コード生成の直前でファンアウト／ファンインバリアを発行して、LLVM に触れる時点で全ワーカーが前段フェーズを完了していることを保証します。これにより、サポートされるすべてのホスト上で AOT ビルドの反復再現性が保たれます。
:::

### デュアルパス: MLIR 経由の GPU {#dual-path-gpu-via-mlir}

`@device(GPU)` がアノテーションされた関数（またはテンソル演算がコストしきい値を超えて自動選択された場合）は、代わりに `verum_codegen::mlir::VbcToMlirGpuLowering` を経由します: VBC → `verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal。**MLIR は GPU にのみ使用されます** — CPU コードは常に LLVM を経由します。

## フェーズ 7.5 — 最終リンク（AOT のみ） {#phase-7-5-final-linking-aot-only}

Verum には **組み込み LLD** が含まれており、コンパイラドライバリンクパスも備えています。最終的な依存関係は、選択されたパスとターゲット入力に依存します。

- **AOT libc 非依存契約**: 出力されるランタイム組み込み関数は、Linux/FreeBSD では直接システムコール、macOS では libSystem、Windows では kernel32/ntdll を使用し、glibc、musl、または Windows CRT に依存してはなりません。現在のランタイムおよびリンカパスはすべてがこの要件を満たしているわけではないため、実際の出力を監査してください。**[libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture)** を参照してください。
- **LLD フレーバー**: ELF（Linux、FreeBSD）、Mach-O（macOS）、COFF（Windows）。
- **LTO**: デフォルトは thin（`[linker]` / `[lto]` で設定可能）。
- **ターゲット**: x86_64、aarch64、riscv64、wasm32、さらに `thumbv7em` や `riscv32imac` などの組み込みプロファイル。

## 並列化戦略 {#parallelisation-strategy}

| フェーズ | 作業内容                   | 粒度                                 |
|----------|----------------------------|--------------------------------------|
| 0        | stdlib                     | ビルドごとに 1 回                    |
| 1        | 構文解析                   | ファイル単位                         |
| 2        | メタレジストリ             | 逐次                                 |
| 3        | 展開                       | 逐次                                 |
| 3a       | 契約検証                   | 義務単位（SMT プール）               |
| 4        | 意味解析 + CBGR            | モジュール単位                       |
| 4a       | 自動微分                   | `@differentiable` 関数単位           |
| 4b       | コンテキスト / ffi / Send-Sync | 関数単位                         |
| 5        | VBC コード生成             | 関数単位                             |
| 6        | 単相化                     | 特殊化単位                           |
| 7        | 実行（インタプリタまたは AOT） | ターゲット単位                   |
| 7.5      | リンク                     | 逐次（LTO はプログラム全体が必要）   |

```mermaid
flowchart TD
    P0["フェーズ 0 · stdlib<br/><i>1 回</i>"]
    P1["フェーズ 1 · 構文解析<br/><i>ファイル単位</i>"]
    P2["フェーズ 2 · メタレジストリ<br/><i>逐次</i>"]
    P3["フェーズ 3 · 展開<br/><i>逐次</i>"]
    P3A["フェーズ 3a · 契約検証<br/><i>義務単位、SMT プール</i>"]
    P4["フェーズ 4 · 意味解析 + CBGR<br/><i>モジュール単位</i>"]
    P4A["4a · 自動微分"]
    P4B["4b · コンテキスト / ffi / Send-Sync"]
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

戦略の全体像については **[インクリメンタルコンパイル](/ja/docs/architecture/incremental-compilation)** を参照してください。要点は以下のとおりです。

- **フィンガープリント**: 関数ごとのソース + 型 + 依存関係 + 設定ハッシュ。
- **キャッシュ場所**: `target/.verum-cache/{functions,stdlib,smt}/`。
- **ヒット率**: 50 K-LOC プロジェクトで 1 関数を編集した後のリビルドが 10–15 倍高速化。

## パイプライン診断 {#pipeline-diagnostics}

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, smt-backend)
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

上記のフェーズ別数値は *あなたのコード* にかかるコストです。それとは別に、すべての呼び出しは標準ライブラリを利用可能にするための固定コストを支払います。コンパイラは型チェックメタデータとコールグラフインデックスを含む事前コンパイル済みバイトコードアーカイブを同梱しており、それらはあなたのソースが参照される前にロードされます。

この下限（floor）があるために、4 行のプログラムが 4 行分の時間でコンパイルされるわけではなく、スループット値（大規模モジュールでの LOC/秒）と小さなプログラムの実経過時間（wall-clock）は異なる測定値となります。両方を引用し、別々に計測してください。大きな入力ではスループットを、空の `main` ではコールドスタートを計測します。

重要な順に、この下限を動かす要因は次のとおりです。

* **プログラムが名前で参照するもの。** ローダはあなたのモジュールが参照する名前からコールグラフを辿り、到達したアーカイブエントリのみをデコードします。何も触れないプログラムは数個しかエントリをロードせず、`List` を構築するプログラムはそれより多くロードし、`mount core.*` は非常に多くをロードします（[モジュール](/ja/docs/language/modules) を参照）。
* **コールグラフインデックスは事前計算済み** であり、ビルド時に生成されてバイト列として読み込まれるため、呼び出しごとに再構築されることはありません。
* **型チェックメタデータは初回使用時にデコード** され、ファイル単位ではデコードされません。

遅いビルドを調査している場合は、最適化する前にこの 2 つを切り分けてください。空の `main` をコンパイルして下限を確認し、その後に実際のモジュールをコンパイルします。空のプログラムが時間の大部分を占めている場合、原因はあなたのコード側にはありません。

### 失敗時のブレッドクラム {#breadcrumbs-on-failure}

各フェーズは RAII ブレッドクラム（`verum_error::breadcrumb`）をプッシュするため、パイプラインがパニックまたは致命的シグナルでクラッシュした場合、`~/.verum/crashes/` に出力されるレポートには最後に実行中だったフェーズとそのフェーズ固有のコンテキスト（コンパイル中のファイル、モジュール名など）が記載されます。レポートのレイアウトと `verum diagnose` ワークフローについては **[ツール → クラッシュ診断](/ja/docs/tooling/diagnostics)** を参照してください。

## 関連項目 {#see-also}

- **[検証パイプライン](/ja/docs/architecture/verification-pipeline)** — フェーズ 3a / フェーズ 4 の SMT 内部構造。
- **[インクリメンタルコンパイル](/ja/docs/architecture/incremental-compilation)** — フィンガープリント、キャッシュ戦略、パフォーマンス。
- **[実行環境 (θ+)](/ja/docs/architecture/execution-environment)** — メモリ／ケイパビリティ／リカバリ／並行性が実行時にどのように統合されるか。
- **[VBC（Verum バイトコード）](/ja/docs/architecture/vbc-bytecode)** — フェーズ 5 の出力。
- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — フェーズ 7 が実行対象とする Tier 0 / Tier 1 モデル。
- **[コード生成](/ja/docs/architecture/codegen)** — フェーズ 7 AOT の背後にある LLVM / MLIR の詳細。
