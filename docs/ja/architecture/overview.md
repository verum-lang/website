---
sidebar_position: 1
title: "アーキテクチャ概要"
description: "Verum コンパイラの階層型アーキテクチャ — VBC ファースト、ケイパビリティルーティング型 SMT、および 2 つの意味の「ティア」の分離。"
locale: "ja"
canonicalId: "architecture/overview"
canonicalSha256: "c847fcc92a982bea"
slug: "/ja/docs/architecture/overview"
---

# アーキテクチャ概要 {#architecture-overview}

Verum は **VBC ファースト**のコンパイラです。すべてのプログラムは VBC（Verum バイトコード）へとローワリングされ、VBC はインタープリタで実行されるか、LLVM を介してネイティブコードへコンパイルされます。これとは別の MLIR パスは `@device(gpu)` コード向けの GPU バイナリを出力し、LLVM と MLIR の双方にも JIT エントリポイント（`verum_compiler::pipeline` 内の `execute_llvm_jit`、`run_mlir_jit`）が用意されています。

**このコードベースにおいて「ティア（Tier）」は 2 つの異なる意味を持ち、これらを混同することが本ページで最もよくある誤読です。** *実行*ティアとは、インタープリタと AOT コンパイラを指します。*CBGR* ティアとは、3 種類の参照 — `&T`（実行時チェックあり）、`&checked T` および `&unsafe T`（いずれもオーバーヘッドなし） — を指し、これらが `verum_vbc` 内の `CbgrTier::Tier0/1/2` の名前となっています。コンパイラは 5 つのレイヤーで構成された Rust ワークスペースであり、型システムと SMT バックエンド間の循環依存を断ち切るために、共有プロトコル型定義のみを含む薄い Layer 1.5 が設けられています。

## 読み方ガイド {#reading-paths}

目的に応じて以下の順にお読みください。

- **Verum を使いたいだけの場合:** このセクションはスキップし、[language/overview](/ja/docs/language/overview) へ進んでください。
- **内部構造に興味がある場合:** このページを読んだ後、[コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)、続いて [VBC バイトコード](/ja/docs/architecture/vbc-bytecode) を読んでください。
- **コンパイラへコントリビュートする場合:** このページを読んだ後、[クレートマップ](/ja/docs/architecture/crate-map) を確認し、触れる領域のクレートへ進んでください。
- **コンパイラの不具合をデバッグする場合:** [クレートマップ](/ja/docs/architecture/crate-map) で該当しそうなクレートを見つけ、その `Key files` 列を辿ってください。
- **ツール（ファザー、リンター、トランスレータ）を書く場合:** [VBC バイトコード](/ja/docs/architecture/vbc-bytecode) を読んでください — VBC が安定した中間表現です。

## 全体像 {#the-big-picture}

```mermaid
flowchart TD
    SRC[["ソース (.vr)"]]

    subgraph L0["Layer 0 — 基盤"]
        L0A[verum_common · verum_error]
    end

    subgraph L1["Layer 1 — パース"]
        L1A["verum_lexer (logos) → verum_fast_parser"]
        L1B["verum_ast · verum_syntax<br/>ロスレス赤緑木"]
    end

    subgraph L15["Layer 1.5 — 共有プロトコル型"]
        L15A["verum_protocol_types<br/>共有型定義（ロジックなし）"]
    end

    subgraph L2["Layer 2 — 型システム + 検証"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>参照解析スイート（escape · NLL · Polonius · …）"]
        L2C["verum_smt<br/>ケイパビリティルーティング型 SMT レイヤー"]
        L2D["verum_verification<br/>VCGen · Hoare · タクティク"]
        L2E["verum_modules<br/>resolver · coherence · 並列ローダー"]
        L2F["verum_kernel<br/>LCF スタイル信頼カーネル"]
        L2G["verum_core<br/>型付きパイプライン IR"]
    end

    subgraph L3["Layer 3 — 実行（VBC ファースト）"]
        L3A["verum_vbc<br/>バイトコード · インタープリタ · コード生成"]
        L3B["verum_codegen<br/>LLVM (CPU) · MLIR (GPU)"]
    end

    subgraph L4["Layer 4 — オーケストレーション＆ツール"]
        L4A["verum_compiler<br/>パイプライン · derive · ハイジーン"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>Studio ワークスペース · エージェントツール"]
        L4D["verum_stdlib_precompiler<br/>ビルド時標準ライブラリアーカイブ"]
    end

    OUT[["実行可能ファイル / インタープリタ実行結果"]]

    SRC --> L0 --> L1 --> L15 --> L2
    L2 -- "型付き IR" --> L3
    L3 --> L4 --> OUT
```

## 主要クレート一覧 {#key-crates-at-a-glance}

| クレート | 役割 |
|-------|------|
| `verum_common`         | セマンティック型プリミティブ（`List`、`Text`、`Map` など）と共有レイアウト定数。 |
| `verum_fast_parser`    | メインの再帰下降パーサー — AST へ直接構築。 |
| `verum_ast`            | AST ノード定義。 |
| `verum_syntax`         | フォーマッタおよび IDE 向けのロスレス赤緑木（red-green tree）。 |
| `verum_protocol_types` | 共有プロトコル / GAT / CBGR 述語の型定義（ロジックなし）。 |
| `verum_types`          | 型推論、単一化、篩型（refinement）、キュービカル型、依存型、網羅性検査。 |
| `verum_cbgr`           | 参照ティア解析スイート（エスケープ解析、NLL、Polonius、points-to、SMT エイリアス解析など）。 |
| `verum_smt`            | ケイパビリティルーティング型 SMT レイヤー — ソルバアダプタ間の相互検証を行うポートフォリオ実行器。 |
| `verum_verification`   | ホーア論理、検証条件生成（VCGen）、タクティク評価器、依存型検証器、証明書リプレイ。 |
| `verum_kernel`         | LCF スタイルの信頼カーネル — TCB（信頼計算基盤）の唯一の構成要素。 |
| `verum_core`           | 型付きパイプライン IR — AST とカーネル間の安定した契約。 |
| `verum_modules`        | モジュール解決、コヒーレンス検査、並列ローダー、cog リゾルバ。 |
| `verum_vbc`            | バイトコード、インタープリタ（Tier 0）、VBC コード生成、単相化、アーカイブ形式。 |
| `verum_codegen`        | LLVM（CPU）および MLIR（GPU）バックエンド。 |
| `verum_compiler`       | フェーズオーケストレーション、derive、ハイジーン、組み込み標準ライブラリ、インクリメンタルコンパイラ。 |
| `verum_lsp`            | LSP 3.17 サーバー。 |
| `verum_dap`            | Debug Adapter Protocol サーバー。 |
| `verum_workbench`      | Studio ホスト、共有プロジェクト解析、およびレビュー済みエージェント操作。 |
| `verum_cli`            | コマンドラインフロントエンド（バイナリ名 `verum`）。 |

上の表は主要コンポーネントを抜粋したものです。補助的なクレートには以下が含まれます。

- `verum_lexer`（上の図には記載、表には未記載）および `verum_stdlib_precompiler`（同様）。
- `verum_error` および `verum_diagnostics` — エラーおよび診断メッセージの型。
- `verum_parser` — ロスレスかつインクリメンタルな IDE パーサー。これはコンパイルパス（`verum_fast_parser` を経由）には**含まれず**、`verum_lsp` が利用します。
- `verum_test_support`、`verum_integration_tests`、`cvc5-sys`。
- `crates/llvm/` 配下の 7 つのインツリー LLVM / MLIR バインディングクレート（`verum_llvm{,_sys,_derive}`、`verum_mlir{,_sys,_macro}`、`verum_tblgen`） — 本プロジェクトでは `inkwell` を使用しません。
- `vcs/` 配下の 5 つのランナークレート（`vtest`、`vbench`、`vfuzz`、`isabelle_graph_import`、`meta_engines`）。

各クレートの主要ファイルとエントリポイントについては **[クレートマップ](/ja/docs/architecture/crate-map)** を参照してください。

## パイプライン概要 {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · 標準ライブラリ"]
    P1["1 · パース"]
    P2["2 · メタレジストリ"]
    P3["3 · マクロ展開"]
    P3A["3a · 契約検証 (SMT)"]
    P4["4 · 意味解析 + CBGR"]
    P4A["4a · 自動微分"]
    P4B["4b · コンテキスト"]
    P5["5 · VBC コード生成"]
    P6["6 · 単相化"]
    P7["7 · 実行<br/>Tier 0 インタープリタ · Tier 1 AOT"]
    P75["7.5 · リンク（AOT のみ）"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR はメインパイプラインには**含まれません** — SMT 検証器および高度な最適化パスを支援するためだけに存在します。フェーズの詳細については **[コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)** を参照してください。

## 現在の実装状況 {#what-s-implemented-today}

### プロダクション対応済み {#production-ready}

- データフロー感度の絞り込み（narrowing）を備えた双方向型推論。
- SMT による検証（discharge）を伴う篩型（refinement types）。`@verify(...)` は 27 通りの指定を受け付け、これらは 3 つのレベル — `runtime`、`static`、`proof` — に射影されます。`formal`、`thorough`、`certified`、`fast`、`synthesize`、`complexity_typed` および 3 つの `coherent_*` バリアントはすべて `proof` に集約され、それらが指定する詳細な戦略はレベルではなく下流の `VerifyStrategy` によってディスパッチされます（`verum_verification::level`、`VerificationLevel::from_annotation`）。
- 依存型 — Π 型、Σ 型、パス型、計算的単価性（computational univalence）。
- HoTT プリミティブおよび HIT（高次帰納型）を備えたキュービカル正規化器。
- 理論シグネチャによって検証条件を分類し、最適なソルバアダプタを選択するケイパビリティルーティング型 SMT レイヤー。高保証とマークされた検証条件は、複数のアダプタを並列実行して相互検証できます。
- 基本オペコード表＋拡張オペコード表を備えた VBC バイトコード、およびディスパッチテーブル型インタープリタ。
- ティア認識 CBGR ローワリング（`Ref` / `RefChecked` / `RefUnsafe`）を備えた LLVM AOT コード生成。
- CBGR（ケイパビリティ付き世代参照）によるメモリ安全性 — 参照ごとのティア決定に情報を供給するマルチモジュール解析スイート（エスケープ解析、NLL、Polonius、points-to、SMT エイリアス、所有権、ライフタイム、並行性など）。
- モジュールシステム: 7 つの可視性 — `public`、`public(cog)`、`public(super)`、`public(in path)`、`internal`、`protected`、およびデフォルトのプライベート（`verum_ast::decl::Visibility`） — に加え、コヒーレンス検査（orphan + overlap + 特殊化）、循環解消戦略のランキング、および並列ローディング。
- 構造化並行性: `async`、`await`、`spawn`、`nursery`、ワークスティーリング実行器。
- コンパイラがカウントするリソース型: `type affine T`（高々 1 回）および `type linear T`（ちょうど 1 回）。「ちょうど 1 回」の義務は、関数本体の末尾だけでなくすべての `return` 地点でも検査されます。関数自身のパラメータは例外とされます。これは、パラメータがムーブインによって渡され、そのスコープの末尾が破棄される場所であるためです。
- 型としてのケイパビリティ減衰: `T with [Read, Write]` は `T with [Read]` が要求される箇所に渡すことができますが、逆は不可です（`error<E411>`）。制限のない `T` は任意の制限を満たします — 制限を宣言していないため、それを渡すこと自体が減衰になります。（注: このページでは言葉が重複しています。後述の「ケイパビリティルーティング型 SMT」はソルバ選択に関するものであり、ここでのケイパビリティとは無関係です。）
- LSP 3.17 サーバー、DAP デバッグサーバー、Studio ワークスペース、REPL。
- プロジェクトのライフサイクル全体をカバーする CLI（`build`、`run`、`test`、`check`、`lint`、`fmt`、`audit`、`bench`、`doc`、`doctor`、`publish` など）。

### 新規・検証済み {#newer-but-validated}

- `@device(gpu)` によってトリガされる MLIR GPU パス（verum.tensor → linalg → gpu → PTX / HSACO / SPIR-V / Metal）。
- Coq / Lean / Dedukti / Metamath エクスポート機能を備えた Proof-carrying VBC アーカイブ。
- `@differentiable` 関数向けの自動微分（VJP）生成。
- 生産性解析を備えた余帰納型（coinductive types）。

### 実験的 {#experimental}

- MLIR を経由する CPU パス（CPU のデフォルトは引き続き LLVM）。
- 量化子インスタンス化ヒントを備えた高度な篩型リフレクション（refinement reflection）。
- `verum_verification` における分離論理（separation logic）拡張。

## システムの不変条件 {#invariants-of-the-system}

これらの不変条件は、すべてのコードパスとすべてのフェーズにわたって成立します。もし例外を見つけた場合、それはほぼ確実にバグです。

### 1. VBC が唯一の中間表現である {#1-vbc-is-the-single-intermediate}

すべてのソースプログラムは VBC にコンパイルされます。インタープリタも LLVM も検証器も、出力を生成するために AST を直接参照することはありません。VBC を迂回することはセマンティクスの断片化を招くため、設計上厳格に禁止されています。

### 2. 検証は階層を上がるにつれて単調に強化される {#2-verification-is-monotone-up-the-ladder}

ある関数が `@verify(proof)` を通過するなら、それより緩いすべてのレベル（`static`、`runtime`）も通過します。レベルを引き上げることで関数が突然有効になることはなく（無効になることしかありません）、呼び出し側は呼び出し先のより厳しい保証に依拠できます。

これは検査によって強制される性質ではなく、**設計上の性質**です。`VerificationLevel`（`Runtime`、`Static`、`Proof`）は `Ord` を導出しておらず、パイプライン内のどの処理もこの含意を確認するために緩いレベルで関数を再実行することはありません。これが成立するのは、各レベルが構成上ネストされている（緩い解析は同じ検証条件に対して真に弱い義務を課す）ためであり、名前の上では緩くても異なる問いを立てる解析があれば破綻します。これはコンパイラが自動的に強制するものではなく、実装が維持しなければならない不変条件として理解してください。

### 3. CBGR の格下げは明示的である {#3-cbgr-demotions-are-explicit}

コンパイラは `&T` を `&checked T` へ黙って**格上げ**することができます（エスケープ解析が成功した場合）。しかし黙って**格下げ**することは決してできません — Tier 2 の `&unsafe T` には、常にソースレベルでの `unsafe` ブロックが必要です。

これは `fn read(r: &unsafe Box) -> Int { r.n }` をコンパイルし、`read(&unsafe b)` として呼び出すことで検証されており、次のように拒否されます。

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

— 上記のように出力されるこの拒否メッセージにはエラーコードが付かないため、`error<E…>` でフィルタリングするゲートではこの不変条件がゼロ点と判定されてしまいます。

### 4. コンテキストは伝播するものであり、暗黙の環境ではない {#4-contexts-propagate-they-are-never-ambient}

関数の `using [...]` 句が唯一の根拠となります。呼び出し先は、呼び出し元が提供しなかったコンテキストを独自に取得することはできません。`spawn` されたタスクはデフォルトで親のコンテキストスタックを継承しますが、明示的な転送（`spawn using [...]`）を指定するとそれ以外のコンテキストはすべて破棄されます。

### 5. 隠れたメモリ割り当ては行わない {#5-no-hidden-allocation}

一意な所有者には `Heap.new(value)` を、参照カウント付き所有者には `Shared.new(value)` を使用します。コレクションは `with_capacity(n)` で記憶領域を事前確保できます。アリーナプールは独自のアロケーション API を公開しています。

### 6. 決定可能な箇所では網羅性が検査される {#6-exhaustiveness-is-checked-where-it-can-be-decided}

どのアームにもガードを持たない、バリアントまたは `Bool` に対する `match` は、すべてのケースを網羅しなければなりません。欠落がある場合は実行時パニックではなく `error<E0601>` になります。アクティブパターンは不透明（opaque）であるため、それらが唯一の選択肢である場合にはワイルドカード `_ => …` が必須です。

検査**されない**ものと、それが欠落ではなく意図的な設計である理由は次のとおりです。

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // 受理される — いずれかのアームがガードを持ち、
}                            // Shade.Blue はまったくカバーされていない

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // 受理される — Int には網羅すべき有限個の
}                            // コンストラクタ集合が存在しない
```

ガードがあると解析が不正確になり（チェッカは `Red if n > 0` が `Red` をカバーするかどうかを決定できない）、また `Int`、`Float`、`Text` には網羅すべき有限個のコンストラクタ集合が存在しません。どちらのケースも、実行時に何も一致しなければ `match` のデフォルトのフォールスルー挙動に従います。したがって、この不変条件はすべての `match` ではなく**バリアント**に関するものです。上記の 3 つのプログラムをコンパイルして検証済みです。

### 7. 計算作用は型に明示される {#7-effects-are-visible-in-the-type}

`async fn`、`throws(E)`、`using [Logger, Database, ...]` — すべての計算作用は関数型に現れます。呼び出し側は、関数本体を開かなくてもその関数が何を行うかを正確に把握できます。型システムはそれらを隠蔽することを許しません。（`print` / `assert` / `panic` などの組み込み機能には `using` 句は不要ですが、`core/context/standard.vr` に定義されたユーザー定義コンテキスト — `Logger`、`Database`、`Clock`、`Metrics`、`RateLimiter` — には必要です。）

### 8. リソース義務は推奨ではなく厳密にカウントされる {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` は高々 1 回、`type linear T` はちょうど 1 回であり、どちらもリントではなくコンパイラによって決定されます。`linear` 値をドロップすること — すなわち関数末尾または `return` に達した時点でまだ値を保持していること — は `error<E303>` になります。関数自身のパラメータは例外です。パラメータはムーブインによって到達し、そのスコープの終端が破棄される場所であるため、さらに別の場所へムーブし直すことを要求すると、典型的な消費者である `fn close(h: Handle) { }` が linear 型に対して定義できなくなってしまうからです。

`match` の**各**アーム内で値を消費することは正しく、受理されます（実行されるアームはちょうど 1 つだけだからです）。一方、あるアームで消費し、かつ `match` の後でも使用することは拒否されます（1 つの実行経路が両方に到達しうるためです）。

これは 3 つのプログラムをコンパイルすることで検証されています。すなわち、ドロップされた `linear` ローカル変数は `error<E303>: linear value 'h' must be consumed exactly once` を出し、`affine` 値に対するコミット／ロールバック型の `match` はエラーなくコンパイルされ、さらに（後述の）減衰と無制限の引数の組み合わせもエラーなくコンパイルされます。

### 9. ケイパビリティは減衰させることはできても、新たに獲得することはできない {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` は `T with [Read]` が要求される箇所に渡すことができます。逆は `error<E411>` となり、値が保持するケイパビリティと要求されたケイパビリティの名前が出力されます。制限のない `T` はあらゆる制限を満たします — 制限を宣言していない、すなわち完全な権限を持っているため、それを渡すこと自体が減衰になります。

ケイパビリティはその値で何を**行う**ことができるかを制限するものであり、その値が何**である**かを変えるものではありません。したがって、制限されたレコードも依然としてレコードであり、そのフィールドにはアクセスできます — `fn narrow(s: Store with [Read]) -> Int { s.n }` はコンパイルされ、`wide`（`[Read, Write]` を渡す）と `plain`（無制限の `Store` を渡す）の双方がエラーなくこれを呼び出せます。

## レイヤー間のデータフロー {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr ソース"]
    RG["赤緑木<br/>ロスレス構文"]
    AST["抽象構文木 (AST)"]
    NR["名前解決済み AST"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["展開済み AST"]
    VBC["VBC モジュール"]
    OUT["実行可能ファイル / .cog アーカイブ"]
    LSP[["LSP · リネーム · フォーマット ·<br/>構造化編集"]]
    CBGR[["CBGR 解析<br/>（並列）"]]
    MONO[["単相化<br/>（並列）"]]
    T0[["インタープリタ: VBC インタープリテーション"]]
    T1[["AOT: LLVM IR → ネイティブ · MLIR → GPU"]]

    SRC -- "字句解析 + パース (L1)" --> RG
    RG -- "AST 抽出" --> AST
    RG -.-> LSP
    AST -- "解決 + モジュール" --> NR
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

各矢印は対応するクレートで実装されたコンパイラフェーズを表します。破線の矢印はメインのローワリングへ結果を供給する**並列パス**です。

## 主要な設計上の決定（とその理由） {#key-design-decisions-and-why}

### なぜ安定した IR として VBC を採用するのか？ {#why-vbc-as-the-stable-ir}

安定したバイトコードには以下の利点があります。
- ソースから実行までの**単一のローワリング**。インタープリタパスとコンパイルパスの間で分岐しません。
- インスペクタ、逆アセンブラ、ファザー、および cog 間キャッシュのための**ツーリングサーフェス**。
- **証明付き配布（Proof-carrying distribution）** — cog は VBC と任意の証明証明書を含む `.cog` アーカイブとして配布でき、検証者は Verum ソースを再パースすることなく再検証できます。

### なぜケイパビリティルーティング型 SMT を採用するのか？ {#why-capability-routed-smt}

ソルバの実装によって得意分野が異なります — 線形算術や量化子なしフラグメントに強いもの、文字列、解釈付きビットベクタ、有限モデル探索、あるいは特定の理論の組み合わせに強いものなど様々です。ケイパビリティルータは各検証条件（VC）をその理論シグネチャによって分類し、最適なアダプタへディスパッチします。また、高保証の検証条件については、ポートフォリオ実行器が複数のアダプタを並列実行して相互検証することも可能です。インターフェースはソルバ非依存であるため、検証パイプラインに一切触れることなくアダプタを差し替えられます。

### なぜ 3 つの CBGR ティアなのか？ {#why-three-cbgr-tiers}

単一のティアではトレードオフが強制されます。参照外しごとのチェックを常に支払う（Rust スタイルのライフタイム＋実行時チェック）か、プログラマに依存する（生ポインタ）かの二択になるためです。3 つのティアを設けることで、コンパイラは安全な箇所を自動的に格上げし、安全性を証明できない箇所ではプログラマに委ね、実際に必要な箇所に対してのみ安全性のコストを課すことができます。

### なぜ統合された `verum_compiler` フェーズオーケストレータなのか？ {#why-unified-verumcompiler-phase-orchestrator}

フェーズ間には非自明な依存関係があります — CBGR は型情報を必要とするだけでなくガードによる型絞り込みも必要とし、マクロ展開は新しい型を生成して型推論を再始動させることがあります。宣言的なフェーズ DAG を持つ単一のオーケストレータは、クレートごとにフェーズ実装が分散している構成よりもはるかに見通しよく推論できます。

## このセクションのドキュメント {#documents-in-this-section}

- **[コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)** — フェーズ 0 から 7.5 までの詳細。
- **[VBC バイトコード](/ja/docs/architecture/vbc-bytecode)** — オペコードマップ、モジュール形式、インタープリタ。
- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — Tier 0 インタープリタ vs Tier 1 AOT、GPU デュアルパス、非同期スケジューラ。
- **[CBGR 内部構造](/ja/docs/architecture/cbgr-internals)** — ヘッダレイアウト、ケイパビリティビット、VBC ティアオペコード、MLIR ダイアレクト。
- **[コード生成](/ja/docs/architecture/codegen)** — LLVM（CPU）および MLIR（GPU）バックエンド。
- **[SMT 統合](/ja/docs/architecture/smt-integration)** — ソルバアダプタの組み込み方法。
- **[検証パイプライン](/ja/docs/architecture/verification-pipeline)** — フェーズ 3a ＋ フェーズ 4 ソルバ内部構造。
- **[インクリメンタルコンパイル](/ja/docs/architecture/incremental-compilation)** — フィンガープリントとキャッシュ戦略。
- **[実行環境 (θ+)](/ja/docs/architecture/execution-environment)** — タスク単位の統合メモリ / ケイパビリティ / リカバリ / 並行性。
- **[クレートマップ](/ja/docs/architecture/crate-map)** — すべてのクレートの 1 行サマリー。
