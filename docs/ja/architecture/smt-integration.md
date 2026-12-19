---
sidebar_position: 7
title: "SMT 統合"
description: "Verum ドキュメント: SMT 統合。"
locale: "ja"
canonicalId: "architecture/smt-integration"
canonicalSha256: "e5c5aba492cc8732"
slug: "/ja/docs/architecture/smt-integration"
---

# SMT 統合 {#smt-integration}

`verum_smt` は型チェッカと SMT サブシステムとの間のブリッジです。**フェーズ 3a**（契約検証）および **フェーズ 4**（意味解析）の篩型／依存型検証サブステップ中に実行されます — サブシステム内部のステージについては **[検証パイプライン](/ja/docs/architecture/verification-pipeline)** を参照してください（以下の 5.1–5.7 は SMT サブシステム独自の番号付けであり、公開コンパイルフェーズではありません）。

:::note{title="ソルバの選択について"}
Verum の検証レイヤーは言語レベルで**バックエンド非依存**です。現在のリリースにはケイパビリティルータの背後にソルバアダプタのポートフォリオが同梱されています。インツリーの Verum ネイティブ SMT ソルバもロードマップにあり、同じアダプタトレイトに接続される予定です。以下で特定の外部ソルバが言及されている箇所はすべて、*現在の実装*としてお読みください — 基盤として重要なのは特定のソルバではなく、このサブシステムとコンパイラの他部分との間の契約です。
:::

## アーキテクチャ {#architecture}

```mermaid
flowchart TD
    IN[["検証条件（型付き IR）"]]
    ES["expr_to_smtlib<br/><i>型付き IR → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>リフレクション定義を注入</i>"]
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

`CACHE` より上流のすべてのボックスは `verum_smt` 内に存在します。コンパイラの他部分との境界は `SmtBackend` アダプタトレイト（`solver_adapters.rs` + `solver_capability.rs`）です。具象アダプタはフィーチャーフラグの背後に置かれているため、検証器に触れることなく同じコンパイルパイプラインを異なるソルバセットに対してリンクできます。

## 変換 {#translation}

`expr_to_smtlib.rs` は篩（refinement）／契約式を走査し、SMT-LIB を出力します。

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

データ型、ジェネリクス、および篩型（refinement types）は、抽象アダプタ API を通じてソルバ固有のデータ型／ソート体系へとエンコードされます — 検証器自身のコードにアダプタ固有の構文が埋め込まれることはありません。

## 篩型リフレクション {#refinement-reflection}

リフレクションされた関数は、宣言と定義公理の組になります。

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

これにより、リフレクションされた定義は検証条件（VC）言語におけるファーストクラス要素となり、篩述語からそれらを呼び出せるほか、SMT アダプタは検証器が見るのと同じ再帰構造を直接認識できます。

## ケイパビリティルーティング {#capability-routing}

`capability_router.rs` は、各検証条件をそれが関与する理論（線形／非線形算術、ビットベクタ、配列、文字列、有限モデル、再帰データ型、量化子交代など）によって分類します。分類は機械的です。ルータは SMT-LIB 木を走査し、各ノードにその理論寄与タグを付与し、タグの和集合を検証条件のシグネチャとして集約したうえで、どのアダプタが何を証明できるかを保持するケイパビリティ表を引きます。

ルータの出力は単一の選択ではなく検証条件ごとのランク付けされたアダプタリストであり、実行器（後述）が最上位アダプタを単独で実行するか、2 つのアダプタを競わせるか、あるいはポートフォリオを実行するかを決定します。

## バックエンドスイッチャ {#backend-switcher}

`backend_switcher.rs` はルータのランキングの上に 4 つの実行戦略を実装しています。

- **Manual** — ランキングを無視し、固定のアダプタを使用する。
- **Auto** — ランキング最上位のアダプタを使用する。低コストな検証条件向けのデフォルト。
- **Fallback** — 最上位アダプタを試し、タイムアウトまたは `unknown` の場合はランキングに沿ってフォールバックする。
- **Portfolio** — 複数のアダプタを並列に競わせる。

## ポートフォリオ {#portfolio}

`portfolio_executor.rs`:

1. 利用可能なすべてのアダプタを同じ検証条件に対して起動する。
2. 最初の確定結果が得られるか、タイムアウトになるまで待機する。
3. 相互検証を行う:
   - すべてのアダプタが `unsat` を返す → 受理される。
   - すべてが `sat`（反例）を返す → 拒否され、ユーザーに反例が 1 つ提示される。
   - アダプタ間で結果が割れる（一方が `unsat`、他方が `sat`） → **不一致**はハードエラーとしてフラグが立てられ、暗黙に解決されることはない。
   - タイムアウトはポリシーに従って処理される（下記の *設定項目* を参照）。

`@verify(thorough)` および `@verify(certified)` で使用されます。不一致は検証の判定結果ではなく SMT レイヤーのバグとして扱われ、その検証条件は先へ進みません。

## キャッシュ {#caching}

すべての検証条件（VC）は、SMT-LIB 正規化済みのフィンガープリント（SHA-256）を持ちます。証明結果はプロジェクトごとに `target/smt-cache/` 配下にキャッシュされます。無効化ルールは次のとおりです。

- **キャッシュヒット**: 保存された結果を現在の検証条件のフィンガープリントに対して再検証し、一致すればその検証条件をショートサーキットして結果を再利用する。
- **アダプタのアップグレード**: フィンガープリントにはアダプタバージョンが含まれるため、アダプタのアップグレード時はアダプタが更新されていない検証条件を維持しつつ部分的にエントリを無効化する。
- **コンパイラのアップグレード**: `config_hash` がフィンガープリントに含まれるため、コンパイラのバージョンが上がると副作用としてキャッシュがクリアされる。

## テレメトリとルーティング統計 {#telemetry-routing-statistics}

アダプタの `check()` 呼び出しごとに、ルーティング選択、結果（SAT / UNSAT / unknown）、経過時間、および理論クラスが `Session` 上の共有 `Arc<RoutingStats>` に記録されます。CLI はこのデータを公開しています。

```bash
verum build --smt-stats      # 統計を .verum/state/smt-stats.json に永続化
verum smt-stats              # 人間が読めるレポートを出力
verum smt-stats --json       # 機械可読な JSON を出力
verum smt-stats --reset      # 出力後にクリア
```

`context.with_routing_stats(arc)` によってルーティング統計コレクタが設定されている場合、セッションの `Context`（`verum_smt/context.rs`）はすべての `check()` 呼び出しで自動記録を行います。契約検証フェーズと篩型検証器の双方がセッションのコレクタを自動的に接続します。

## 証明探索 {#proof-search}

`proof_search.rs` はタクティクプリミティブを実装しています。

- `auto` — デフォルト設定でのアダプタ呼び出し。
- `omega` — 線形整数フラグメント（Presburger 算術）。
- `ring` — 環公理による書き換え。
- `simp [rules]` — 簡約化書き換え。
- `induction` — 構造的帰納法。
- `cases` — 場合分け。

タクティクは `tactics.rs` のコンビネータ言語を通じて合成されます。ユーザーは **[検証 → 証明](/ja/docs/verification/proofs)** に記載された `@verify` 属性および証明 DSL サーフェスを通じてこれらをスクリプト化できます。

## 証明抽出 {#proof-extraction}

`proof_extraction.rs` は `unsat` 応答から証明項を抽出します。各アダプタは証明ログを出力し、トランスレータはアダプタ固有のログを Verum の証明項表現へと正規化します。これにより、**[信頼カーネル](/ja/docs/architecture/trusted-kernel)** が独立して再検証できるようになります。これによって SMT ソルバを信頼計算基盤（TCB）から切り離すことができます。

## キュービカルタクティク {#cubical-tactic}

`cubical_tactic.rs` は、通常の SMT では証明できないキュービカル / HoTT 検証条件を処理します。

- パス簡約（Path reduction）。
- HIT コヒーレンス（HIT coherence）。
- トランスポート正規化（Transport normalisation）。
- Glue / unglue の簡約化。
- 圏論的書き換え（結合律、単位元律など）。

これは検証条件をより小さな断片に分解し、決定可能な断片を SMT レイヤーへディスパッチし、残りにキュービカル書き換え系を適用します。

## パフォーマンス {#performance}

50 KLOC の Verum プロジェクトで測定された典型的な検証条件の内訳は次のとおりです。

| 理論            | 件数  | 平均時間 (ms) |  p95 |
|-----------------|------:|--------------:|-----:|
| LIA のみ        | 2 100 |             8 |   35 |
| LIA + ビットベクタ |   940 |            14 |   60 |
| LIA + 文字列    |   110 |            45 |  180 |
| 非線形          |    42 |           320 | 1800 |
| キュービカル    |    18 |           120 |  400 |

全体として、おおよそ **92 %** の検証条件が 50 ms 未満で証明（discharge）されます。

## 設定項目 {#configuration-knobs}

検証器は型付きの設定構造体を通じて調整項目を公開しており、それぞれに仕様のデフォルト値と一致する `Default` が備わっています。以下に説明するフィールドは**言語レベル**の調整項目であり、アダプタ内部のソルバパラメータではなく、Verum プロジェクトの作成者が合理的に構成できる挙動を記述しています。アダプタ固有のチューニングはアダプタ独自の設定サーフェスに属します。

### `RefinementConfig` — 篩型検証 {#refinementconfig-refinement-type-verification}

篩型の部分型付けクエリ（`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`）のために `RefinementChecker::check_with_smt` および `verify_refinement_with_assumptions` によって使用されます。

| フィールド       | デフォルト | 効果 |
|------------------|-----------:|------|
| `enable_smt`     | `true`   | SMT パスを有効化する。`false` の場合、構文のみの部分型判定（subsumption）にフォールバックする。 |
| `timeout_ms`     |   `100`  | クエリごとの時間予算。 |
| `enable_cache`   | `true`   | SHA-256 フィンガープリントによって検証条件（VC）をキャッシュする。 |
| `max_cache_size` | `10 000` | キャッシュマップサイズの上限。溢れた場合は最も古いエントリから破棄される。 |

タイムアウト値は、検証器からソルバ固有のパラメータキーを直接書き込むのではなく、アダプタトレイトの型付きタイムアウトセッタを通じて SMT レイヤーへ渡されます。

### `QEConfig` — 量化子消去 {#qeconfig-quantifier-elimination}

不変条件合成、最弱事前条件の計算、および篩型射影のために `QuantifierEliminator` によって使用されます。

| フィールド             | デフォルト | 効果 |
|------------------------|-----------:|------|
| `timeout_ms`           | `5 000` | クエリごとの時間予算。 |
| `use_qe_lite`          | `true`  | 高速パスの線形算術 QE。 |
| `use_qe_sat`           | `true`  | ブール演算が多い論理式向けの SAT 前処理付き QE。 |
| `use_model_projection` | `true`  | 非線形ケース向けのモデルベース射影。 |
| `use_skolemization`    | `true`  | スコーレム化（Skolemisation）フォールバック。 |
| `simplify_level`       |     `2` | 段階的な簡約化チェーン（`0` スキップ、`1` 簡約、`2` 簡約＋伝播、`3+` さらにコンテキスト簡約）。 |

### `InterpolationConfig` — Craig 補間 {#interpolationconfig-craig-interpolation}

合成的検証および帰納的不変条件合成のために `InterpolationEngine` によって使用されます。

| フィールド               | デフォルト   | 効果 |
|--------------------------|--------------|------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`。 |
| `strength`               | `Balanced`   | `Weakest`（Pudlák）/ `Strongest`（McMillan）/ `Balanced` / `ModelBased`。 |
| `simplify`               | `true`       | 結果に対して補間式簡約器を実行する。 |
| `timeout_ms`             | `5 000`      | クエリごとの時間予算。 |
| `quantifier_elimination` | `true`       | `false` の場合、射影は QE をスキップする — McMillan の `A ⇒ I` 側は健全性を保つが、`I ∧ B ⇒ ⊥` 側の精度は低下する。 |
| `max_projection_vars`    | `100`        | 消去対象集合がこの値を超えると MBI 射影を拒否する — 一部の理論では変数数に対して指数関数的になるため。 |

### `StaticVerificationConfig` — 境界・安全性検証 {#staticverificationconfig-bounds-safety-verification}

実行時チェックのコンパイル時除去のために `StaticVerifier` によって使用されます。

| フィールド             | デフォルト | 効果 |
|------------------------|-----------:|------|
| `timeout_ms`           | `30 000` | 検証器全体のウォールクロック時間。 |
| `constraint_timeout_ms`|    `100` | 制約ごとの時間予算。 |
| `enable_proofs`        |  `true`  | 証明生成を要求する。 |
| `enable_unsat_cores`   |  `true`  | 最小 UNSAT コアを抽出する。 |
| `minimize_cores`       |  `true`  | 最小コアを見つけるために反復する。 |
| `enable_caching`       |  `true`  | 証明キャッシュのルックアップ。 |
| `max_cache_size`       | `10 000` | 証明キャッシュエントリ数の上限。 |
| `auto_tactics`         |  `true`  | アダプタの自動タクティク選択を使用する。 |
| `memory_limit_mb`      |  `4096`  | プロセス全体のメモリ上限。 |

### `SubsumptionConfig` — 篩型の部分型付け {#subsumptionconfig-refinement-subtyping}

`SubsumptionChecker` によって内部的に使用されます。

| フィールド       | デフォルト | 効果 |
|------------------|-----------:|------|
| `cache_size`     | `10 000` | 部分型判定（subsumption）結果キャッシュの LRU 上限。 |
| `smt_timeout_ms` |    `100` | クエリごとの時間予算。`RefinementConfig.timeout_ms` の変更が即座に反映されるよう動的に更新される。 |

### `BisimulationConfig` — 余帰納的双模倣 {#bisimulationconfig-coinductive-bisimulation}

有限観測チェックのために `BisimulationChecker` によって使用されます。展開上限または未解決の再帰クロージャは `Unknown` を返します。型スキーマは最大不動点や生産性証明を確立しません。明示的な型付きモデルについては、[モデルレベルの余帰納法](../verification/solver-tuning.md#coinduction-over-a-typed-model) を参照してください。

| フィールド                  | デフォルト         | 効果 |
|-----------------------------|--------------------|------|
| `max_depth`                 |        `100`       | 再帰デストラクタ展開の厳格な上限。 |
| `timeout_ms`                |     `30 000`       | クエリごとの時間予算。 |
| `generate_counterexamples`  |       `true`       | `false` の場合、フォーマット処理を省くため反例スロットを空のままにする。 |
| `infinite_strategy`         | `BoundedUnfolding` | `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid` のいずれか。 |

### `SepLogicConfig` — 分離論理 {#seplogicconfig-separation-logic}

ヒープ形状検証のために `SepLogicEncoder` によって使用されます。

| フィールド                | デフォルト | 効果 |
|---------------------------|-----------:|------|
| `entailment_timeout_ms`   | `5 000`    | 伴意（entailment）ごとの時間予算。 |
| `max_unfolding_depth`     |    `10`    | 再帰述語展開の上限。 |
| `enable_frame_inference`  | `true`     | `infer_frame` を制御する。`false` の場合、伴意の妥当性のみを必要とする呼び出し側が残余計算をスキップできるよう、型付き失敗を返す。 |

### `UnsatCoreConfig` — 最小 UNSAT コア抽出 {#unsatcoreconfig-minimal-unsat-core-extraction}

`UnsatCoreExtractor` によって使用されます。

| フィールド         | デフォルト | 効果 |
|--------------------|-----------:|------|
| `minimize`         |    `true` | 最小コアを見つけるために反復する。 |
| `quick_extraction` |   `false` | 最小性を犠牲にして速度を優先する。 |
| `max_iterations`   |     `100` | 最小化反復回数の上限。 |
| `timeout_ms`       |  `10 000` | 抽出ごとの時間予算。 |
| `proof_based`      |   `false` | 仮定追跡（assumption-tracking）の代わりにアダプタの証明 API を使用する。 |

### `ParallelConfig` — ポートフォリオ＋分割統治（cube-and-conquer） {#parallelconfig-portfolio-cube-and-conquer}

マルチ戦略／マルチスレッド探索のために `ParallelSolver` によって使用されます。

| フィールド                  | デフォルト            | 効果 |
|-----------------------------|-----------------------|------|
| `num_workers`               | `cpus()`              | スレッド数。 |
| `strategies`                | `default_strategies()` | ワーカーごとの戦略リスト。 |
| `timeout_ms`                | `30 000`              | グローバルタイムアウト。 |
| `enable_sharing`            | `true`                | すべてのワーカー間情報交換を制御するマスターゲート。 |
| `enable_lemma_exchange`     | `true`                | 機能別ゲート。`enable_sharing` も `true` の場合にのみ有効。 |
| `race_mode`                 | `true`                | 最初に確定結果を出したワーカーが他のワーカーを終了させる。 |
| `lemma_exchange_interval_ms`|       `500`           | ワーカー間で学習節を交換する頻度。 |
| `max_lemmas_per_exchange`   |        `10`           | 1 回の交換ラウンドあたりのペイロードサイズ上限。 |
| `enable_cube_and_conquer`   |     `false`           | 探索空間の分割。 |
| `cubes_per_worker`          |         `4`           | 分割ターゲット数。 |

### `OptimizerConfig` — MaxSAT / パレート最適化 {#optimizerconfig-maxsat-pareto-optimisation}

ソフト制約最適化のために `SmtOptimizer` によって使用されます。

| フィールド       | デフォルト         | 効果 |
|------------------|--------------------|------|
| `incremental`    | `true`             | `push` / `pop` スコープ操作を制御する。`false` の場合、push / pop はノーオペレーションになる（スタックの均衡を保つよう対になっている）。 |
| `max_solutions`  | `Some(100)`        | パレートフロンティア列挙の上限 — 無制限ではなく有界。 |
| `timeout_ms`     | `30 000`           | クエリごとの時間予算。 |
| `enable_cores`   | `true`             | ソフト制約のデバッグ用に UNSAT コアを抽出する。 |
| `method`         | `Lexicographic`    | `Lexicographic` / `Pareto` / `Independent` / `Box` のいずれか。 |

### `CacheConfig` — 検証結果キャッシュ {#cacheconfig-verification-result-cache}

ビルドを跨いだ SMT 結果の再利用のために `VerificationCache` によって使用されます。

| フィールド              | デフォルト    | 効果 |
|-------------------------|---------------|------|
| `max_size`              | `2 000`       | LRU エントリ上限。 |
| `max_size_bytes`        | `500 MB`      | メモリ上限。 |
| `ttl`                   | `30 days`     | 結果の有効期限。 |
| `statistics_driven`     | `true`        | `false` の場合はすべてキャッシュする。`true` の場合は、自明なクエリでキャッシュが汚染されないよう、クエリごとの作業統計（決定回数 / 競合回数 / 経過時間）に基づいて挿入を制御する。 |
| `min_decisions_to_cache`| `1 000`       | 統計駆動ゲートのしきい値。 |
| `min_conflicts_to_cache`| `100`         | 統計駆動ゲートのしきい値。 |
| `min_solve_time_ms`     | `100`         | 統計駆動ゲートのしきい値。 |

## レイヤー間の配線 {#wiring-layers}

呼び出し側は独立してオプトアウトできるため、同じ概念上の設定を複数のレイヤーで配線する必要が生じる場合があります。検証器は調整項目を通す際、次の階層に従います。

```text
呼び出し側の意図（CLI フラグ / verum.toml / @verify 属性）
    ↓
セッションレベルのオプション（CompilerOptions）
    ↓
フェーズ設定（例: VerificationPhaseConfig）
    ↓
サブシステム設定（例: RefinementConfig）
    ↓
アダプタトレイトのセッタ（型付き。生のソルバパラメータキーは不可）
```

設定項目が文書化されていてもこの連鎖のどこかのレイヤーが欠けている場合、そのフィールドは**不活性（inert）**になります — 設定可能に見えても下位レイヤーがその変更を無視してしまいます。検証器の CI はすべての設定フィールドを対になった発火／非発火ブランチで固定しているため、不完全な配線は静かに無視されるオプションではなく、テストの明確な失敗として検出されます。

## 関連項目 {#see-also}

- **[検証 → SMT ルーティング](/ja/docs/verification/smt-routing)** — ユーザー向けのルーティングポリシー。
- **[検証 → 篩型リフレクション](/ja/docs/verification/refinement-reflection)** — どの関数がリフレクションされ、何になるか。
- **[検証 → 証明](/ja/docs/verification/proofs)** — タクティク DSL。
- **[リファレンス → verum.toml](/ja/docs/reference/verum-toml)** — マニフェストフィールドがこれらの設定にどう対応するか。
