---
sidebar_position: 8
title: "SMT 統合"
description: "verum_smt がどのように証明義務を SMT-LIB へ変換し、ソルバアダプタ間で理論をルーティングし、ポートフォリオを実行し、結果をキャッシュし、ソルバからカーネルへの信頼境界を強制するかを解説します。"
locale: "ja"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/ja/docs/architecture/smt-integration"
---

# SMT 統合 {#smt-integration}

`verum_smt` は型チェッカと SMT サブシステムとの橋渡しを担います。**Phase 3a**（契約検証）および **Phase 4**（意味解析）内の篩型 / 依存型検証器サブステップで実行されます。サブシステム内部のステージについては **[検証パイプライン](/ja/docs/architecture/verification-pipeline)** を参照してください（以下の 5.1〜5.7 は SMT サブシステム独自の番号付けであり、公開コンパイルフェーズの番号ではありません）。

:::note{title="ソルバの選択について"}
Verum の検証層は、言語レベルでは**バックエンド非依存**です。コンパイラは `SmtBackend` アダプタトレイトを通じて、ケイパビリティルータの背後にあるソルバアダプタへ証明義務をディスパッチします。コンパイラの他部分にとって重要なのはこのアダプタ契約であり、特定の外部ソルバではありません。
:::

## クイックスタート {#quick-start}

Verum の SMT トランスレータへルーティングされ、実行可能コードと並行して自動的に証明（discharge）される算術定理を実行します：

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## アーキテクチャ {#architecture}

```mermaid
flowchart TD
    IN[["証明義務 (型付き IR)"]]
    ES["expr_to_smtlib<br/><i>型付き IR → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>リフレクション定義の注入</i>"]
    CR["capability_router<br/><i>理論を分類 → アダプタを選択</i>"]
    A1[["アダプタ A"]]
    A2[["アダプタ B"]]
    PF["portfolio_executor"]
    CACHE[["キャッシュ + テレメトリ"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

`CACHE` より上流のすべてのボックスは `verum_smt` 内にあります。コンパイラの他部分との境界は `SmtBackend` アダプタトレイト（`backend_trait.rs` + `solver.rs`）であり、`PortfolioSolver` は `solver_adapters.rs` に、ケイパビリティメタデータは `solver_capability.rs` にあります。具象アダプタはフィーチャフラグの背後に配置されているため、検証器に一切手を加えることなく、同じコンパイルパイプラインを別のソルバセットとリンクすることができます。

## 変換 {#translation}

`expr_to_smtlib.rs` は篩式 / 契約式を走査し、SMT-LIB を出力します。

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

データ型、ジェネリクス、および篩型は、抽象アダプタ API を通じてソルバのネイティブなデータ型 / ソート系にエンコードされます — 検証器はアダプタ固有の構文を自身のコード内に埋め込むことはありません。

## 篩リフレクション {#refinement-reflection}

リフレクション対象となった関数は、宣言に加えて定義公理へと変換されます。

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

これにより、リフレクションされた定義は証明義務言語における第一級の要素となります — 篩述語からそれらの関数を呼び出すことができ、SMT アダプタは検証器が見ているのと同じ再帰構造を認識します。

## ケイパビリティルーティング {#capability-routing}

`capability_router.rs` は、各証明義務をそれが触れる理論（線形 / 非線形算術、ビットベクトル、配列、文字列、有限モデル、再帰データ型、限量子交替など）によって分類します。分類は機械的です。ルータは SMT-LIB 木を走査して各ノードに理論的寄与のタグを付与し、タグの和集合を取って証明義務のシグネチャを構築し、どのアダプタが何を証明できるかを把握しているケイパビリティテーブルでそのシグネチャを引きます。

ルータの出力は、単一の選択ではなく証明義務ごとのランク付けされたアダプタリストです — 実行器（後述）が最上位アダプタのみを実行するか、2 つのアダプタを競走させるか、ポートフォリオを実行するかを決定します。

## バックエンドスイッチャ {#backend-switcher}

`backend_switcher.rs` は、ルータのランキング上に 4 つの実行器戦略を実装します。

- **Manual** — ランキングを無視し、固定のアダプタを使用します。
- **Auto** — ランキング最上位のアダプタを使用します。軽量な証明義務におけるデフォルトです。
- **Fallback** — 最上位アダプタを試し、タイムアウト / unknown の場合はランキングを順にフォールバックします。
- **Portfolio** — 複数のアダプタを並列に競走させます。

## ポートフォリオ {#portfolio}

`portfolio_executor.rs`:

1. 利用可能なすべてのアダプタを同一の証明義務上で起動します。
2. 最初の確定的な結果、またはタイムアウトを待ちます。
3. 相互検証を行います:
   - すべてのアダプタが `unsat` を返す → 受理。
   - すべてが `sat`（反例）を返す → 拒否し、ユーザーに 1 つの反例を提示します。
   - アダプタ間で結果が食い違う（一方が `unsat`、他方が `sat`） → **不一致（disagreement）**はハードエラーとしてフラグ付けされ、暗黙に解決されることはありません。
   - タイムアウトはポリシーに従って処理されます（後述の *設定ノブ* を参照）。

`@verify(thorough)` および `@verify(certified)` で使用されます。不一致は検証判定ではなく SMT 層のバグとして扱われ、その証明義務は先に進みません。

## キャッシュ {#caching}

すべての証明義務は SMT-LIB 正規化済みフィンガープリント（SHA-256）を持ちます。証明結果はプロジェクトごとに `.verum/verify-cache` 配下へキャッシュされます。無効化ルールは次のとおりです。

- **キャッシュヒット**: 保存された結果を現在の証明義務のフィンガープリントに対して再検証します。一致すればその証明義務は短絡評価され、結果が再利用されます。
- **アダプタのアップグレード**: フィンガープリントにはアダプタバージョンが含まれるため、アダプタのアップグレードは該当するエントリのみを部分的に無効化し、バージョンが上がっていないアダプタの証明義務は保持されます。
- **コンパイラのアップグレード**: `config_hash` がフィンガープリントに関与するため、コンパイラのバージョンアップに伴い副作用としてキャッシュがクリアされます。

## テレメトリとルーティング統計 {#telemetry-routing-statistics}

アダプタの `check()` 呼び出しのたびに、ルーティング選択、結果（SAT / UNSAT / unknown）、経過時間、および理論クラスが `Session` 上の共有 `Arc<RoutingStats>` に記録されます。CLI はこのデータを次のように公開しています。

```bash
verum build --smt-stats      # 統計を .verum/state/smt-stats.json に永続化
verum smt-stats              # 人間が読みやすいレポートを表示
verum smt-stats --json       # 機械可読な JSON 出力
verum smt-stats --reset      # 表示後にクリア
```

セッションの `Context`（`verum_smt/context.rs`）は、`context.with_routing_stats(arc)` 経由でルーティング統計コレクタが設定されている場合、すべての `check()` 呼び出しで自動的に記録を行います。契約検証フェーズと篩検証器の双方が、セッションのコレクタを自動的に接続します。

## 証明探索 {#proof-search}

`proof_search.rs` は以下のタクティクスプリミティブを実装します。

- `auto` — デフォルト設定でのアダプタ呼び出し。
- `omega` — 線形整数フラグメント（Presburger 算術）。
- `ring` — 環公理の書き換え。
- `simp [rules]` — 簡約化書き換え。
- `induction` — 構造的帰納法。
- `cases` — ケース分割。

タクティクスは `tactics.rs` のコンビネータ言語を通じて合成されます。ユーザーは **[検証 → 証明](/ja/docs/verification/proofs)** で解説されている `@verify` 属性および証明 DSL サーフェスを通じてこれらをスクリプト化します。

## 証明抽出とリプレイ境界 {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` は `unsat` 応答からソルバの証明オブジェクトおよび unsat コアを要求し、それらを構造化された診断用証明ログへとパースして、検査およびキャッシュのためにその構造をエクスポートする機能をサポートします。

:::caution{title="SMT 証明書リプレイ境界"}
信頼カーネルへの規則単位での完全な SMT 証明項再構成は実装**されていません**。`verum_kernel` では、`replay_smt_cert` および `replay_smt_cert_with_obligation` が `SmtCertificate` エンベロープ（スキーマバージョン、認識済みバックエンドタグ、非空トレース、規則タグ、および呼び出し側が提供した証明義務ハッシュ）を検証したうえで、**不透明なソルバトレースを `KernelError::UnsupportedSmtCertificate` により明示的に拒否します**。

独立してリプレイされたカーネル導出を伴わない診断的・構造的検査がもたらすのは `VerificationVerdict::StructuralOnly` であり、定理の証明排出にはなりません。したがって、**SMT で排出される証明義務については、SMT ソルバは依然として信頼境界の内部に留まります**。信頼計算基盤（TCB）からソルバを取り除けるのは、`verum_proof`（`verum-native/1`）の下で閉じたネイティブ証明項として直接検査される証明のみです。詳細は **[カーネルの信頼境界](/ja/docs/architecture/trusted-kernel)** を参照してください。
:::

## Cubical タクティクス {#cubical-tactic}

`cubical_tactic.rs` は、通常の SMT では排出できない cubical / HoTT の証明義務を処理します。

- パス簡約（Path reduction）。
- HIT 一貫性（HIT coherence）。
- トランスポート正規化（Transport normalisation）。
- Glue / unglue 簡約化。
- 圏論的書き換え（結合律、単位元律など）。

このタクティクスは証明義務をより小さなフラグメントへと分解し、決定可能な部分を SMT 層にディスパッチし、残りに cubical 書き換えシステムを適用します。

## 性能特性 {#performance-characteristics}

解決のレイテンシは、主に各証明義務が触れる理論、および設定されたタイムアウトとポートフォリオ予算に依存します。

| 理論フラグメント | 典型的なソルバプロファイル |
|---|---|
| 線形整数算術 (`LIA`) および固定幅ビットベクトル (`BV`) | デフォルトの単一アダプタパス上で高速に処理される決定可能フラグメント。 |
| 配列 + 限量子 | トリガのインスタンス化およびリフレクション定義の深さに敏感。クエリごとのタイムアウトで上限が設けられます。 |
| 文字列および非線形算術 (`NIA`) | 探索コストが大幅に高い。専用のアダプタまたはポートフォリオ競走にルーティングされます。 |
| Cubical / パス書き換え | 決定可能な部分証明義務を SMT に渡す前に `cubical_tactic.rs` によって分解されます。 |

プロジェクトにおける実際の証明義務の内訳とソルバの所要時間は、`verum build --smt-stats`、`verum smt-stats`、または `verum.toml` の `[verify].enable_telemetry` / `[verify].persist_stats` を用いて計測し、変更されていない証明義務の判定結果を `.verum/verify-cache` 経由でビルド間再利用してください。

## 設定ノブ {#configuration-knobs}

検証器は、それぞれ仕様のデフォルト値に合致する `Default` を持つ型付き設定構造体を通じて調整可能な項目を公開しています。以下で説明するフィールドは**言語レベル**のノブです — これらはアダプタ内部のソルバパラメータではなく、Verum プロジェクトの作成者が合理的に設定できる振る舞いを記述します。アダプタ固有のチューニングはアダプタ自身の設定サーフェスに属します。

### `RefinementConfig` — 篩型検証 {#refinementconfig-refinement-type-verification}

`RefinementChecker::check_with_smt` および `verify_refinement_with_assumptions` が篩部分型付けクエリ（`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`）に使用します。

| フィールド | デフォルト | 効果 |
|------------|-----------:|------|
| `enable_smt`     | `true`   | SMT パスの有効化ゲート。`false` の場合、構文のみの包摂判定（subsumption）にフォールバックします。 |
| `timeout_ms`     |   `100`  | クエリごとの予算。 |
| `enable_cache`   | `true`   | SHA-256 フィンガープリントによって検証条件 (VC) をキャッシュします。 |
| `max_cache_size` | `10 000` | キャッシュマップサイズの上限。溢れた場合は最も古いエントリから破棄されます。 |

タイムアウトは、検証器からソルバ固有のパラメータキーを直接書き込むのではなく、アダプタトレイトの型付きタイムアウトセッタを通じて SMT 層に伝達されます。

### `QEConfig` — 限量子消去 {#qeconfig-quantifier-elimination}

`QuantifierEliminator` が不変条件合成、最弱事前条件計算、および篩射影に使用します。

| フィールド | デフォルト | 効果 |
|------------|-----------:|------|
| `timeout_ms`           | `5 000` | クエリごとの予算。 |
| `use_qe_lite`          | `true`  | 線形算術 QE の高速パス。 |
| `use_qe_sat`           | `true`  | ブール演算を多く含む論理式向けの SAT 前処理付き QE。 |
| `use_model_projection` | `true`  | 非線形ケース向けのモデルベース射影。 |
| `use_skolemization`    | `true`  | スコーレム化フォールバック。 |
| `simplify_level`       |     `2` | 段階的な簡約化チェーン（`0` スキップ、`1` 簡約、`2` 簡約 + 伝播、`3+` さらにコンテキスト簡約）。 |

### `InterpolationConfig` — クレイグ補間 {#interpolationconfig-craig-interpolation}

`InterpolationEngine` が合成的検証および帰納的不変条件合成に使用します。

| フィールド | デフォルト | 効果 |
|------------|------------|------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`。 |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`。 |
| `simplify`               | `true`       | 結果に対して補間式簡約器を実行します。 |
| `timeout_ms`             | `5 000`      | クエリごとの予算。 |
| `quantifier_elimination` | `true`       | `false` の場合、射影は QE をスキップします — McMillan の `A ⇒ I` 側の健全性は保たれますが、`I ∧ B ⇒ ⊥` 側の精度は低下します。 |
| `max_projection_vars`    | `100`        | 消去集合がこの数を超える場合に MBI 射影を拒否します — 一部の理論では変数の数に対して指数関数的になるためです。 |

### `StaticVerificationConfig` — 境界 / 安全性検証 {#staticverificationconfig-bounds-safety-verification}

`StaticVerifier` が実行時チェックのコンパイル時除去に使用します。

| フィールド | デフォルト | 効果 |
|------------|-----------:|------|
| `timeout_ms`           | `30 000` | 検証器全体のウォールクロック上限。 |
| `constraint_timeout_ms`|    `100` | 制約ごとの予算。 |
| `enable_proofs`        |  `true`  | 証明生成を要求します。 |
| `enable_unsat_cores`   |  `true`  | 最小 unsat コアを抽出します。 |
| `minimize_cores`       |  `true`  | 反復処理により最小コアを探索します。 |
| `enable_caching`       |  `true`  | 証明キャッシュのルックアップ。 |
| `max_cache_size`       | `10 000` | 証明キャッシュのエントリ数上限。 |
| `auto_tactics`         |  `true`  | アダプタの自動タクティクス選択を使用します。 |
| `memory_limit_mb`      |  `4096`  | プロセス全体のメモリ上限。 |

### `SubsumptionConfig` — 篩部分型付け {#subsumptionconfig-refinement-subtyping}

`SubsumptionChecker` によって内部的に使用されます。

| フィールド | デフォルト | 効果 |
|------------|-----------:|------|
| `cache_size`     | `10 000` | 包摂結果キャッシュの LRU 上限。 |
| 包摂クエリタイムアウト | `100` ms | `SubsumptionConfig` におけるクエリごとの予算。`[verify].solver_timeout_ms` または `RefinementConfig.timeout_ms` が変更されるたびに即座に反映されるよう動的に更新されます。 |

### `BisimulationConfig` — 余帰納的相互模倣 {#bisimulationconfig-coinductive-bisimulation}

`BisimulationChecker` が有限観測チェックに使用します。展開上限または未解決の再帰クロージャは `Unknown` を返します。型スキーマは最大不動点や生産性の証明を確立しません。明示的な型付きモデルについては、[型付きモデル上の余帰納法](../verification/solver-tuning.md#coinduction-over-a-typed-model) を参照してください。

| フィールド | デフォルト | 効果 |
|------------|------------|------|
| `max_depth`                 |        `100` | 再帰的デストラクタ展開の厳密な上限。 |
| `timeout_ms`                |     `30 000` | クエリごとの予算。 |
| `generate_counterexamples`  |       `true` | `false` の場合、反例スロットを空のままにして整形コストを節約します。 |
| `infinite_strategy`         | `BoundedUnfolding` | `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid` のいずれか。 |

### `SepLogicConfig` — 分離論理 {#seplogicconfig-separation-logic}

`SepLogicEncoder` がヒープ形状の検証に使用します。

| フィールド | デフォルト | 効果 |
|------------|-----------:|------|
| `entailment_timeout_ms`   | `5 000` | 伴意（entailment）ごとの予算。 |
| `max_unfolding_depth`     |    `10` | 再帰述語展開の上限。 |
| `enable_frame_inference`  | `true`  | `infer_frame` の有効化ゲート。`false` の場合、型付き失敗を返すため、伴意の妥当性のみを必要とする呼び出し元は残余計算をスキップできます。 |

### `UnsatCoreConfig` — 最小 unsat コア抽出 {#unsatcoreconfig-minimal-unsat-core-extraction}

`UnsatCoreExtractor` によって使用されます。

| フィールド | デフォルト | 効果 |
|------------|-----------:|------|
| `minimize`         |    `true` | 反復処理により最小コアを探索します。 |
| `quick_extraction` |   `false` | 最小性の代わりに速度を優先します。 |
| `max_iterations`   |     `100` | 最小化反復回数の上限。 |
| `timeout_ms`       |  `10 000` | 抽出ごとの予算。 |
| `proof_based`      |   `false` | 仮定追跡（assumption-tracking）ではなくアダプタの証明 API を使用します。 |

### `ParallelConfig` — ポートフォリオ + キューブ・アンド・コンカー {#parallelconfig-portfolio-cube-and-conquer}

`ParallelSolver` がマルチ戦略 / マルチスレッド解決に使用します。

| フィールド | デフォルト | 効果 |
|------------|------------|------|
| `num_workers`               | `cpus()`    | スレッド数。 |
| `strategies`                | `default_strategies()` | ワーカーごとの戦略リスト。 |
| `timeout_ms`                | `30 000`    | 全体タイムアウト。 |
| `enable_sharing`            | `true`      | ワーカー間交換全体のマスターゲート。 |
| `enable_lemma_exchange`     | `true`      | 機能単位のゲート。`enable_sharing` も `true` の場合にのみ有効になります。 |
| `race_mode`                 | `true`      | 最初に確定結果を出したワーカーが他のワーカーを終了させます。 |
| `lemma_exchange_interval_ms`|       `500` | ワーカーが学習節（learned clauses）を交換する頻度。 |
| `max_lemmas_per_exchange`   |        `10` | 1 回の交換ラウンドあたりのペイロードサイズ上限。 |
| `enable_cube_and_conquer`   |     `false` | 探索空間の分割。 |
| `cubes_per_worker`          |         `4` | 分割目標数。 |

### `OptimizerConfig` — MaxSAT / パレート最適化 {#optimizerconfig-maxsat-pareto-optimisation}

`SmtOptimizer` がソフト制約の最適化に使用します。

| フィールド | デフォルト | 効果 |
|------------|------------|------|
| `incremental`    | `true`             | `push` / `pop` スコープ操作の有効化ゲート。`false` の場合、push / pop は no-op になります（スタックの均衡が保たれるよう対で処理されます）。 |
| `max_solutions`  | `Some(100)`        | パレートフロント列挙の上限 — 無制限ではなく有界です。 |
| `timeout_ms`     | `30 000`           | クエリごとの予算。 |
| `enable_cores`   | `true`             | ソフト制約のデバッグ用に unsat コアを抽出します。 |
| `method`         | `Lexicographic`    | `Lexicographic` / `Pareto` / `Independent` / `Box` のいずれか。 |

### `CacheConfig` — 検証結果キャッシュ {#cacheconfig-verification-result-cache}

`VerificationCache` がビルド間での SMT 結果の再利用に使用します。

| フィールド | デフォルト | 効果 |
|------------|------------|------|
| `max_size`              | `2 000`       | LRU エントリ上限。 |
| `max_size_bytes`        | `500 MB`      | メモリ容量上限。 |
| `ttl`                   | `30 days`     | 結果の有効期限。 |
| `statistics_driven`     | `true`        | `false` の場合はすべてキャッシュし、`true` の場合は自明なクエリでキャッシュが汚染されないよう、クエリごとの作業統計（決定回数 / 競合回数 / 経過時間）で挿入をゲート制御します。 |
| `min_decisions_to_cache`| `1 000`       | 統計駆動ゲートの閾値。 |
| `min_conflicts_to_cache`| `100`         | 統計駆動ゲートの閾値。 |
| `min_solve_time_ms`     | `100`         | 統計駆動ゲートの閾値。 |

## 配線層 {#wiring-layers}

呼び出し元が個別にオプトアウトできるため、同じ概念的な設定であっても複数の層にわたって配線が必要になる場合があります。検証器は、調整可能な項目を伝播させる際に次の階層に従います。

```text
呼び出し元の意図 (CLI フラグ / verum.toml / @verify 属性)
    ↓
セッションレベルのオプション (CompilerOptions)
    ↓
フェーズ設定 (例: VerificationPhaseConfig)
    ↓
サブシステム設定 (例: RefinementConfig)
    ↓
アダプタトレイトのセッタ (型付き。生のソルバパラメータキーは使用しない)
```

あるノブがドキュメントに記載されているにもかかわらず、この連鎖のいずれかの層が欠落している場合、そのフィールドは**不活性（inert）**になります — すなわち設定可能に見えるにもかかわらず下位層がその変更を無視してしまいます。検証器の CI はすべての設定フィールドに対して発火・非発火の対になる分岐テストを固定しており、不完全な配線はオプションが静かに無視されるのではなく、明確なテスト失敗として検出されます。

## 関連項目 {#see-also}

- **[検証 → SMT ルーティング](/ja/docs/verification/smt-routing)** — ユーザー向けのルーティングポリシー。
- **[検証 → 篩リフレクション](/ja/docs/verification/refinement-reflection)** — どの関数がリフレクションされ、何に変換されるか。
- **[検証 → 証明](/ja/docs/verification/proofs)** — タクティクス DSL。
- **[リファレンス → verum.toml](/ja/docs/reference/verum-toml)** — マニフェストのフィールドがこれらの設定にどのように対応するか。
