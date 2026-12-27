---
sidebar_position: 1
title: "アーキテクチャ概要"
description: "Verum コンパイラの階層型アーキテクチャ — VBC ファースト、ケイパビリティルーティング対応 SMT、および 2 つの意味の「ティア」の厳密な区別。"
locale: "ja"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/ja/docs/architecture/overview"
---

# アーキテクチャ概要 {#architecture-overview}

Verum は **VBC ファースト**のコンパイラです。すべてのプログラムは VBC（Verum バイトコード）へとローワリングされ、VBC は**2 つの本番実行ティア** — **Tier 0 VBC インタープリタ**または **Tier 1 LLVM AOT ネイティブコード** — によって実行されます。コンパニオンとなる **MLIR AOT** パスは、`@device(gpu)` カーネルを事前コンパイルして最終実行ファイルに埋め込まれる GPU バイナリを生成します。対話的な開発やホットリロードのために実験的な JIT エントリポイント（`verum_compiler::pipeline` の `execute_llvm_jit` および `run_mlir_jit`、それぞれ `CompilationMode::Jit` と `CompilationMode::MlirJit` でゲート制御）が存在しますが、JIT は本番実行ティアではありません。

**「ティア（Tier）」という言葉はこのコードベースで 2 つの異なる意味を持っており、この 2 つを混同することが本ページにおける最もよくある誤読です。** 実行ティアとは Tier 0（VBC インタープリタ）と Tier 1（LLVM AOT ネイティブコンパイラ）を指します。一方、CBGR（ケイパビリティ付き世代参照）ティアとは 3 種類の参照 — `&T`（実行時チェックあり）、`&checked T` および `&unsafe T`（AOT 下で参照外しチェックのオーバーヘッドがゼロ） — を指し、`verum_vbc` における `CbgrTier::Tier0/1/2` はこちらを表しています。コンパイラは 5 つの層で構成される 43 メンバの Rust ワークスペースであり、さらに型システムと SMT バックエンド間の循環依存を防ぐため、共有プロトコル型定義のみを置く薄い Layer 1.5 が設けられています。

## クイックスタート {#quick-start}

字句解析器、パーサ、篩型チェッカ、CBGR 借用チェック、そして VBC 実行というコンパイラスタック全体を横断する短い自己完結型プログラムを実行します：

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## 読み方ガイド {#reading-paths}

目的に応じて読み進めてください。

- **Verum を使いたいだけの場合:** このセクションはスキップして [言語概要](/ja/docs/language/overview) に進んでください。
- **内部構造に興味がある場合:** このページを読んだ後、[コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)、続いて [VBC バイトコード](/ja/docs/architecture/vbc-bytecode) を参照してください。
- **コンパイラ開発に貢献する場合:** このページを読んだ後、[クレートマップ](/ja/docs/architecture/crate-map) を確認し、担当領域のクレートを参照してください。
- **コンパイラの不具合をデバッグする場合:** [クレートマップ](/ja/docs/architecture/crate-map) から該当しそうなクレートを探し、`Key files` 列を辿ってください。
- **ツール（ファザー、リンター、トランスレータ）を作成する場合:** [VBC バイトコード](/ja/docs/architecture/vbc-bytecode) を参照してください — VBC が安定な中間表現です。

## 全体像 {#the-big-picture}

```mermaid
flowchart TD
    SRC[["ソース (.vr)"]]

    subgraph L0["Layer 0 — 基盤"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Layer 1 — 構文解析"]
        L1A["コンパイルパス: verum_lexer (ネイティブスキャナー) → verum_fast_parser → verum_ast"]
        L1B["IDE パス: verum_parser · verum_syntax (ロスレス赤緑木)"]
    end

    subgraph L15["Layer 1.5 — 共有プロトコル型"]
        L15A["verum_protocol_types<br/>共有型定義（ロジックなし）"]
    end

    subgraph L2["Layer 2 — 型システム + 検証"]
        L2A["verum_types<br/>推論 · 単一化 · 篩 · cubical"]
        L2B["verum_cbgr<br/>参照解析スイート（エスケープ · NLL · Polonius · …）"]
        L2C["verum_smt<br/>ケイパビリティルーティング対応 SMT 層"]
        L2D["verum_verification<br/>VCGen · Hoare · タクティクス"]
        L2E["verum_modules<br/>解決器 · 一貫性 · 並列ローダ"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>可搬 verum-native/1 チェッカ · LCF 信頼コア"]
        L2G["verum_core<br/>型付きパイプライン IR"]
    end

    subgraph L3["Layer 3 — 実行（VBC ファースト）"]
        L3A["verum_vbc<br/>バイトコード · Tier 0 インタープリタ · コード生成"]
        L3B["verum_codegen<br/>Tier 1 LLVM AOT (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Layer 4 — オーケストレーションとツール"]
        L4A["verum_compiler<br/>パイプライン · derive · ハイジーン"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>Studio ワークスペース · エージェントツール"]
        L4D["verum_stdlib_precompiler<br/>ビルド時標準ライブラリアーカイブ"]
    end

    OUT[["実行可能ファイル / インタープリタ実行結果"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "型付き IR" --> L3
    L3 --> L4 --> OUT
```

## 主要クレート一覧 {#key-crates-at-a-glance}

| クレート | 役割 |
|----------|------|
| `verum_common`         | セマンティック型プリミティブ（`List`、`Text`、`Map` など）と共有レイアウト定数。 |
| `verum_fast_parser`    | メインの再帰下降パーサ — コンパイルパス上で直接 AST を構築します。 |
| `verum_ast`            | AST ノード定義およびメタ関数レジストリ。 |
| `verum_syntax`         | フォーマッタおよび IDE 向けのロスレス赤緑木（コンパイルパス上にはありません）。 |
| `verum_protocol_types` | 共有のプロトコル / GAT / CBGR 述語型定義（ロジックなし）。 |
| `verum_types`          | 型推論、単一化、篩型、cubical 型、依存型、網羅性検査、計算特性。 |
| `verum_cbgr`           | 参照ティア解析スイート（エスケープ解析、NLL、Polonius、points-to、SMT エイリアスなど）。 |
| `verum_smt`            | ケイパビリティルーティング対応 SMT 層 — ソルバアダプタ間の相互検証を行うポートフォリオ実行器。 |
| `verum_verification`   | Hoare 論理、VCGen、タクティクス評価器、依存型検証器、証明書リプレイ。 |
| `verum_proof`          | 独立した `#![forbid(unsafe_code)]` の可搬な `verum-native/1` デュアル置換 + NbE 証明書チェッカ。 |
| `verum_kernel`         | `verum_proof` をラップし、メタチェッカ、公理、証明器エクスポータを備えた LCF スタイルの信頼証明カーネルコア。 |
| `verum_source_proof`   | プロセス外のソース証明エラボレーションおよび境界付きリプレイワーカー（`verum-source-replay`）。 |
| `verum_core`           | 型付きパイプライン IR — AST とカーネル間の安定な契約。 |
| `verum_modules`        | モジュール解決、一貫性検査、並列ローダ、cog 解決器。 |
| `verum_vbc`            | バイトコード、インタープリタ（Tier 0）、VBC コード生成、単相化、アーカイブ形式。 |
| `verum_codegen`        | LLVM AOT（CPU、Tier 1）+ MLIR AOT（GPU）バックエンド。 |
| `verum_compiler`       | フェーズオーケストレーション、derive、ハイジーン、組み込み標準ライブラリ、インクリメンタルコンパイラ。 |
| `verum_lsp`            | LSP 3.17 サーバ。 |
| `verum_dap`            | Debug Adapter Protocol サーバ。 |
| `verum_workbench`      | Studio ホスト、共有プロジェクト解析、レビュー付きエージェント操作。 |
| `verum_cli`            | コマンドラインフロントエンド（バイナリ名 `verum`）。 |

上記の表は主要コンポーネントを抜粋したものです。補助クレートには以下が含まれます。

- `verum_lexer`、`verum_ast_derive`、`verum_stdlib_precompiler`
- `verum_error` および `verum_diagnostics` — エラー型および診断型
- `verum_parser` — `verum_lsp`、`vtest`、および統合テストで使用されるロスレスかつインクリメンタルな IDE パーサ（`verum_fast_parser` を直接通るコンパイルパス上にはありません）
- `verum_test_support`、`verum_integration_tests`
- `crates/llvm/` 配下の 7 つのインツリー LLVM / MLIR バインディングクレート（`verum_llvm{,_sys,_derive}`、`verum_mlir{,_sys,_macro}`、`verum_tblgen`）— 本プロジェクトは `inkwell` や `melior` を使用しません
- `verum_smt` の背後に配置された 2 つの内部 SMT ソルババインディングクレート（`cvc5-sys`、`z3-src`）
- `vcs/` 配下の 5 つのランナークレート：`vtest`、`vbench`、`verum_vfuzz`（`vfuzz`）、`isabelle_graph_import`、`meta_engines`

ワークスペース全体の完全なクレートマップと主要ファイル・エントリポイントについては、**[クレートマップ](/ja/docs/architecture/crate-map)** を参照してください。

## パイプライン概要 {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · 標準ライブラリ"]
    P1["1 · 構文解析 (verum_fast_parser)"]
    P2["2 · メタレジストリ"]
    P3["3 · マクロ展開"]
    P3A["3a · 契約検証 (SMT)"]
    P4["4 · 意味解析 + CBGR"]
    P4A["4a · 自動微分"]
    P4B["4b · コンテキスト"]
    P5["5 · VBC コード生成"]
    P6["6 · 単相化"]
    P7["7 · 実行<br/>Tier 0 インタープリタ · Tier 1 AOT"]
    P75["7.5 · リンク (AOT のみ)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR はメインパイプラインには**含まれません** — SMT 検証器および高度な最適化パスを支援するためだけに存在します。フェーズの詳細は **[コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)** を参照してください。

## 機能の成熟度 {#capability-maturity}

### 本番対応 {#production}

- データフロー感応の絞り込み（narrowing）を備えた双方向型推論。
- SMT による証明排出を伴う篩型。`@verify(...)` は 27 通りの表記を受け付け、`runtime`、`static`、`proof` の 3 つのレベルに射影されます。`formal`、`thorough`、`certified`、`fast`、`synthesize`、`complexity_typed` および 3 つの `coherent_*` バリアントはすべて `proof` に集約され、それらが指定する詳細な戦略はレベルではなく後段の `VerifyStrategy` によってディスパッチされます（`verum_verification::level`、`VerificationLevel::from_annotation`）。
- 依存型 — Π 型、Σ 型、パス型、計算的一価性（computational univalence）。
- HoTT プリミティブおよび HIT を備えた Cubical 正規化器。
- 理論シグネチャによって証明義務を分類し最適なソルバアダプタを選択する、ケイパビリティルーティング対応 SMT 層。高保証とマークされた証明義務は、複数のアダプタを並列実行して相互検証できます。
- ディスパッチテーブル型 Tier 0 インタープリタを備えた VBC バイトコード。
- ティア認識型 CBGR ローワリング（`Ref` / `RefChecked` / `RefUnsafe`）と、プロジェクト作成の C/C++ シムを一切含まない直接的な LLVM IR / `.ll` 組み込みモジュールを備えた Tier 1 LLVM AOT コード生成。
- 参照ごとのティア決定を供給する、マルチモジュール構成の CBGR メモリ安全性解析スイート（エスケープ解析、NLL、Polonius、points-to、SMT エイリアス、所有権、ライフタイム、並行性など）。
- モジュールシステム：7 段階の可視性 — `public`、`public(cog)`、`public(super)`、`public(in path)`、`internal`、`protected`、およびデフォルトの非公開（`verum_ast::decl::Visibility`） — に加え、一貫性検査（オーファン + 重複 + 特殊化）、循環解消戦略ランキング、並列ロードを備えます。
- 構造化並行性：`async`、`await`、`spawn`、`nursery`、ワークスティーリング実行器。
- コンパイラが使用回数をカウントするリソース型：`type affine T`（最大 1 回）および `type linear T`（厳密に 1 回）。厳密に 1 回という義務は関数本体の末尾だけでなくすべての `return` でも検査されます。ただし関数自身のパラメータはムーブインによって渡され、そのスコープ終了が破棄地点となるため免除されます。
- 型としてのケイパビリティ減衰：`T with [Read, Write]` は `T with [Read]` が要求される箇所に渡すことができますが、その逆はできません（`error<E411>`）。無制限の `T` は任意の制限を満たします — 制限が指定されていないため、それを渡すこと自体が減衰となります。なお、ここでの「ケイパビリティ」という語は、SMT ソルバの理論ルーティングを指す「ケイパビリティルーティング対応 SMT」とは別の意味である点に注意してください。
- LSP 3.17 サーバ、DAP デバッグサーバ、Studio ワークスペース、REPL。
- プロジェクトのライフサイクル全体（build、run、test、check、lint、fmt、audit、bench、doc、doctor、publish など）をカバーする CLI。

### 検証済み {#validated}

- `@device(gpu)` によってトリガされる MLIR GPU AOT パス（`verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal）。
- `verum-native/1` デュアル置換 + NbE リプレイ（`verum_proof`）を備えた証明書付き VBC アーカイブ。`verum export` は `typed-ir` と `owl2-fs` をサポートし、外部証明支援系の定理エクスポートをフェイルクローズで拒否する（終了コード `106`）一方、`verum audit --kernel-soundness` および `--external-prover-replay` は Lean、Coq、Isabelle（構造フラグメント）、および Agda（インベントリ）向けに抽象的な 38 ルールのカーネル健全性スキーマカタログをエクスポートします。
- `@differentiable` 関数のための自動微分（VJP）生成。
- 生産性解析を備えた余帰納型（coinductive types）。

### 実験的 {#experimental}

- 対話的なホットリロードワークフロー向けの実験的 JIT 実行モード（LLVM `ExecutionEngine` 経由の `CompilationMode::Jit` および MLIR `ExecutionEngine` 経由の `CompilationMode::MlirJit`）— 本番実行ティアではありません。
- MLIR 経由の CPU パス（本番の CPU バックエンドは引き続き LLVM です）。
- 限量子インスタンス化ヒントを用いた高度な篩型リフレクション。
- `verum_verification` における分離論理の拡張。

## システムの不変条件 {#invariants-of-the-system}

これらの不変条件はすべてのコードパスおよびすべてのフェーズにわたって成立します。もし例外を見つけた場合、それはほぼ確実にバグです。

### 1. VBC が唯一の中間表現である {#1-vbc-is-the-single-intermediate}

すべてのソースプログラムは VBC へとコンパイルされます。Tier 0 インタープリタも Tier 1 LLVM AOT バックエンドも、プログラムを実行するために生の AST を直接消費することはありません。VBC を迂回することはティア間で意味論を断片化させるため、設計方針として禁止されています。

### 2. 検証は上位レベルに向かって単調である {#2-verification-is-monotone-up-the-ladder}

ある関数が `@verify(proof)` を通過するならば、より緩いすべてのレベル（`static`、`runtime`）も通過します。レベルを引き上げることで関数が突然有効になることはなく、無効になることだけがあるため、呼び出し側は呼び出し先のより厳しい保証に依拠することができます。

これは設計上の性質であり、実行時の再チェックではありません。`VerificationLevel`（`Runtime`、`Static`、`Proof`）は `Ord` を derive しておらず、パイプライン内のどこにもこの含意を確認するために緩いレベルで関数を再実行する処理はありません。この性質は、レベルが構成上入れ子になっており、より緩い解析が同一の検証条件 (VC) に対して厳密に弱い義務であること、そしてすべての検証パスがその単調性を保存することによって成り立っています。

### 3. CBGR の格下げは明示的である {#3-cbgr-demotions-are-explicit}

コンパイラは、エスケープ解析が成功した場合に `&T` を `&checked T` へと暗黙に**昇格（promote）**させることができます。しかし、暗黙に**格下げ（demote）**することは決してありません — Tier 2 の `&unsafe T` には常にソースレベルでの `unsafe` ブロックが必要です。

`fn read(r: &unsafe Cell) -> Int { r.n }` をコンパイルし、`unsafe` ブロックの外から `read(&unsafe c)` のように呼び出すと拒否されます。

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. コンテキストは伝播し、暗黙的（ambient）にはならない {#4-contexts-propagate-they-are-never-ambient}

関数の `using [...]` 節が権威を持ちます。呼び出し先は、呼び出し元が提供していないコンテキストを勝手に取得することはできません。スポーンされたタスクはデフォルトで親のコンテキストスタックを継承しますが、明示的なフォワーディング（`spawn using [...]`）を指定するとそれ以外のすべてが破棄されます。

### 5. 隠れたヒープ割り当てを行わない {#5-no-hidden-allocation}

一意な所有者には `Heap.new(value)` を、参照カウント付き所有者には `Shared.new(value)` を使用します。コレクションは `with_capacity(n)` でストレージを事前確保できます。アリーナプールは独自の割り当て API を公開しています。

### 6. 網羅性は決定可能な箇所で検査される {#6-exhaustiveness-is-checked-where-it-can-be-decided}

どのアームにもガードを持たない、バリアント型または `Bool` に対する `match` はすべてのケースを網羅しなければなりません。欠落しているケースがある場合は、実行時パニックではなく `error<E0601>` が発生します。アクティブパターンは不透明であるため、それらが唯一の選択肢である場合はワイルドカード `_ => …` が必要になります。

意図的に網羅性が検査されないケースの例を以下に示します。

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // 受理される — アームにガードがあり、
}                            // Shade.Blue はまったくカバーされていない

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // 受理される — Int には網羅すべき
}                            // 有限のコンストラクタ集合がない
```

ガードがあると静的なカバレッジが不正確になり（チェッカは一般に `Red if n > 0` が `Red` をカバーするかどうかを決定できない）、`Int`、`Float`、および `Text` には列挙可能な有限のコンストラクタ集合が存在しません。網羅性検査は、有限の直和型および `Bool` に対するガードなしの `match` に特化して適用されます。

### 7. 計算特性とコンテキストは型に現れる {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum は直交する 2 つのメカニズムを明確に分離し、その両方をすべての関数シグネチャに露出させます。

- **コンテキストシステム（実行時依存性注入）** — `context` で宣言し、`provide` で導入し、`using [Logger, Database, ...]` で要求します。`core/context/standard.vr` にある標準ライブラリコンテキスト（`Logger`、`Database`、`Auth`、`Config`、`Cache`、`Metrics`、`Tracer`、`Clock`、`FileSystem`、および `core/context/random.vr` から再エクスポートされる `Random`）およびユーザー定義コンテキストが暗黙的（ambient）になることはなく、呼び出し箇所では必要な実行時依存関係がすべてシグネチャ上に現れます。
- **計算特性（コンパイル時副作用追跡）** — `Pure`、`IO`、`Async`、`Fallible`、および `Mutates` は、実行時オーバーヘッドゼロでコンパイル時に追跡され（`verum_types/src/computational_properties.rs`）、`async fn` や `throws(E)` などのシグネチャに現れます。

`print`、`assert`、`panic` などの組み込みプリミティブは `using [...]` 節を必要としませんが、ユーザー定義コンテキストおよび標準ライブラリコンテキストは常にそれを必要とします。

### 8. リソース義務は推奨ではなくカウントされる {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` は最大 1 回、`type linear T` は厳密に 1 回であり、どちらもリントではなくコンパイラによって強制されます。`linear` 値をドロップすること — すなわち `linear` 値を保持したまま関数の末尾や `return` に到達すること — は、`error<E303>: linear value '...' must be consumed exactly once` を引き起こします。関数自身のパラメータは免除されます。パラメータはムーブインによって渡され、そのスコープの終了地点が破棄される場所であるため、これにより `fn close(h: Handle) { }` のような標準的な消費関数が記述できるようになります。

`match` の各アームで値を消費することは、厳密に 1 つのアームのみが実行されるため受理されます。一方、あるアームで消費した後に `match` の後ろで再度使用することは拒否されます。

### 9. ケイパビリティは手放すことはできるが、後から獲得することはできない {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` は `T with [Read]` が要求される箇所に渡すことができます。その逆は `error<E411>` となり、値が保持しているケイパビリティと要求されたケイパビリティが報告されます。無制限の `T` は任意の制限を満たします — 制限が何ら指定されていない（すなわち全権限を持つ）ため、それを渡すこと自体が減衰となります。

ケイパビリティは値に対して何が許可されるかを制限するものであり、値そのものを変えるわけではありません。したがって、制限されたレコードも引き続きレコードであり、そのフィールドにはアクセスできます — `fn narrow(s: Store with [Read]) -> Int { s.n }` はコンパイルでき、`Store with [Read, Write]` または無制限の `Store` のどちらを渡す呼び出し元も問題なく適合します。

## 層を跨ぐデータフロー {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr ソース"]
    RG["赤緑木<br/>ロスレス構文 (verum_parser · verum_syntax)"]
    AST["抽象構文木<br/>(verum_lexer · verum_fast_parser)"]
    NR["名前解決済み AST"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["展開済み AST"]
    VBC["VBC モジュール"]
    OUT["実行可能ファイル / .cog アーカイブ"]
    LSP[["verum_lsp · リネーム · 整形 ·<br/>構造化編集"]]
    CBGR[["CBGR 解析<br/>(並列)"]]
    MONO[["単相化<br/>(並列)"]]
    T0[["Tier 0: VBC インタープリタ"]]
    T1[["Tier 1 AOT: LLVM IR → ネイティブ · MLIR → GPU"]]

    SRC -- "AST への直接パース (コンパイルパス)" --> AST
    SRC -. "ロスレスインクリメンタルパース (IDE パス)" .-> RG
    RG -.-> LSP
    AST -- "名前解決 + モジュール" --> NR
    NR -- "型推論" --> TA
    TA -.-> CBGR
    TA -- "篩型 + SMT" --> VA
    VA -- "マクロ展開<br/>+ ハイジーン" --> EA
    EA -.-> MONO
    EA -- "VBC ローワリング" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

コンパイルパスは `verum_lexer` と `verum_fast_parser` を通じて、赤緑木を一切割り当てずに `.vr` ソースを直接 AST へと構文解析します。ロスレス赤緑木（`verum_parser` / `verum_syntax`）は、`verum_lsp`、フォーマット処理、およびインクリメンタルなエディタ操作専用の別個の IDE ブランチ上で動作します。コンパイルパイプライン内の破線矢印は、ローワリングへと合流する並列パスを示しています。

## 主要な設計判断とその理由 {#key-design-decisions-and-why}

### なぜ VBC を安定な IR とするのか {#why-vbc-as-the-stable-ir}

安定なバイトコードにより以下が得られます。
- ソースから実行までの**単一のローワリング**。インタープリタ実行パスとコンパイル実行パスの間で分岐が生じません。
- インスペクタ、逆アセンブラ、ファザー、および cog 間キャッシュのための**ツーリングサーフェス**。
- **証明書付き配布（Proof-carrying distribution）** — cog は VBC と任意の証明証明書を含む `.cog` アーカイブとして配布されます。検証器は Verum ソースを再構文解析することなく再検証できます。

### なぜケイパビリティルーティング対応 SMT なのか {#why-capability-routed-smt}

異なるソルバ実装にはそれぞれ異なる得意分野があります — 線形算術や限量子なしフラグメントに強いものもあれば、文字列、解釈付きビットベクトル、有限モデル探索、あるいは特定の理論の組み合わせに強いものもあります。ケイパビリティルータは各証明義務を理論シグネチャによって分類し、それに最も適したアダプタへとディスパッチします。また、高保証の証明義務に対してはポートフォリオ実行器が複数のアダプタを並列実行して相互検証を行うこともできます。インターフェースはソルバ非依存であるため、検証パイプラインに触れることなくアダプタを入れ替えることができます。

### なぜ 3 つの CBGR ティアなのか {#why-three-cbgr-tiers}

単一のティアではトレードオフが避けられません。あらゆる箇所で参照外しごとのチェックコストを支払うか、あるいは生ポインタに対して手動のライフタイム安全性を強いるかのどちらかになります。3 つのティアを設けることで、エスケープ解析が安全性を証明できる箇所ではコンパイラが自動的に昇格を行い、参照がエスケープする箇所ではデフォルトで実行時の世代チェックを維持し、安全性チェックのコストを本当に必要な箇所にだけ課すことができます。

### なぜ統合された `verum_compiler` フェーズオーケストレータなのか {#why-unified-verumcompiler-phase-orchestrator}

フェーズ間には自明ではない依存関係があります — CBGR は型情報を必要とするだけでなく、ガードによる型の絞り込み結果も必要とし、マクロ展開は新たな型を生成して型推論を再始動させることがあります。宣言的なフェーズ DAG を持つ単一のオーケストレータは、クレートごとに分散したフェーズ実装よりもはるかに推論と保守が容易です。

## このセクションのドキュメント {#documents-in-this-section}

- **[コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)** — フェーズ 0 から 7.5 までの詳細。
- **[VBC バイトコード](/ja/docs/architecture/vbc-bytecode)** — オペコードマップ、モジュール形式、インタープリタ。
- **[実行時ティア](/ja/docs/architecture/runtime-tiers)** — Tier 0 インタープリタと Tier 1 AOT、GPU デュアルパス、非同期スケジューラ。
- **[CBGR 内部構造](/ja/docs/architecture/cbgr-internals)** — ヘッダレイアウト、ケイパビリティビット、VBC ティアオペコード、MLIR ダイアレクト。
- **[コード生成](/ja/docs/architecture/codegen)** — LLVM AOT（CPU）および MLIR AOT（GPU）バックエンド。
- **[組み込み関数と ABI 契約](/ja/docs/architecture/intrinsic-and-abi-contracts)** — VBC 組み込みディスパッチ権威、C シムゼロのローワリング、返却参照および FFI バイトバッファ契約。
- **[標準ライブラリリングアーキテクチャ](/ja/docs/architecture/stdlib-ring-architecture)** — 階層化された `core/` 標準ライブラリリングと依存境界。
- **[No-libc アーキテクチャ](/ja/docs/architecture/no-libc-architecture)** — Tier 1 AOT の OS 境界とリンク監査ルール。
- **[信頼カーネル](/ja/docs/architecture/trusted-kernel)** — `verum_proof`、`verum_kernel`、および TCB 境界。
- **[SMT 統合](/ja/docs/architecture/smt-integration)** — ソルバアダプタの接続方法。
- **[検証パイプライン](/ja/docs/architecture/verification-pipeline)** — Phase 3a + Phase 4 ソルバ内部構造。
- **[インクリメンタルコンパイル](/ja/docs/architecture/incremental-compilation)** — フィンガープリントとキャッシュ戦略。
- **[実行環境 (θ+)](/ja/docs/architecture/execution-environment)** — タスクごとの統合メモリ / ケイパビリティ / リカバリ / 並行性。
- **[クレートマップ](/ja/docs/architecture/crate-map)** — 43 のワークスペースクレートすべての主要ファイルとビルド順序。
