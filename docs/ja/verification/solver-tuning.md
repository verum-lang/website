---
sidebar_position: 31
title: ソルバチューニング
description: SMT ソルバをチューニングするための完全リファレンス — すべての設定フィールド、デフォルト値、パラメータスコープ、および一般的なワークフロー向けのコピー＆ペースト可能なレシピ。
locale: "ja"
canonicalId: "verification/solver-tuning"
canonicalSha256: "42f7d102f436a138"
slug: "/ja/docs/verification/solver-tuning"
---

# ソルバチューニング {#solver-tuning}

このページは検証ソルバの**オペレータ向けマニュアル**です。設定可能なすべてのノブ、その働き、および特定のワークフロー目標においてどの組み合わせを選ぶべきかを解説します。

関数単位のタイムアウトを設定したいだけであれば、`@verify(thorough)` を使えば十分であり、これ以上読む必要はありません。CI でメモリを制限したり、SMT 層の量化子戦略を設定したり、停止した証明をデバッグしたりする必要がある場合は、このページをブックマークしてください。

---

## このページの読み方 {#how-to-read-this-page}

各サブセクションでは、検証スタック内の**1つの設定構造体**を扱います。それぞれについて以下を示します。

- **所有者（Owner）** — その構造体を所有するサブシステム。
- **設定場所（Where it's set）** — マニフェストセクション、CLI フラグ、または `@verify` 属性。
- **デフォルト値（Default）** — `Default::default()` から得られる値。
- **効果（Effect）** — 値を変更したときに実際に起きること。
- **接続スコープ（Wiring scope）** — フィールドが到達するソルバアダプタのパラメータスコープ（global、Config、または Solver）。なぜこれが重要なのかは [スコープ規律](#parameter-scope-discipline) を参照してください。

列挙されたすべてのフィールドが、対応するソルバ呼び出しを制御します。

:::info{title="マニフェスト設定"}
`[verify.solver]` とそのサブテーブルは `deny_unknown_fields` でデシリアライズされます。綴り誤りのキーやテーブルがあるとパースが失敗し、問題のある箇所が報告されます。部分的なテーブルでも問題ありません — すべてのフィールドにはデフォルト値があるため、1つのキーを設定しても兄弟フィールドや他のテーブルはそのまま維持されます。

サブテーブル名は構造体に従います: `[verify.solver.qe]`、`[verify.solver.sep_logic]`、`[verify.solver.z3]`、`[verify.solver.cvc5]`、`[verify.solver.static]` などです。

このページのうち2つのセクションは異なる理由によりその公開面から外れており、どちらも該当箇所にその旨が明記されています。`RefinementConfig` は `[verify.solver.refinement]` を **v0.4 向けに計画中** としており、`SubsumptionConfig` はマニフェスト上の場所を一切持ちません — 直接設定するのではなく `RefinementConfig` を経由して到達します。
:::

---

## チューニングの3つの層 {#three-layers-of-tuning}

ソルバをチューニングすると、値は入れ子になった3つの層を流れます。

```
verum.toml [verify.*]            ← 永続的なプロジェクトポリシー
   ↓
CLI フラグ (--solver, --timeout)  ← 呼び出しごとのオーバーライド
   ↓
@verify(strategy) 属性           ← 関数ごとのオーバーライド
```

**最も具体的な**層が優先されます。完全な優先順位（高 → 低）は次のとおりです。

1. CLI フラグ（`verum verify --timeout 60s`）
2. アクティブなマニフェストプロファイル（`--verify-profile <name>` 指定時の `[verify.profiles.<name>]`）
3. モジュールごとのマニフェストオーバーライド（`[verify.modules."<path>"]`）
4. トップレベルの `[verify]` / `[verify.solver]`
5. 関数上の `@verify(strategy)` 属性
6. 組み込みデフォルト

層 4（マニフェスト）内では、以下の構造体が権威あるスキーマとなります。

---

## RefinementConfig — 篩型の部分型付け {#refinementconfig-refinement-type-subtyping}

**所有者**: `verum_types::refinement::RefinementChecker`。

**設定場所**: `[verify]` / `[verify.solver]`（トップレベルのタイムアウトノブ）。構造化された形式は `[verify.solver.refinement]`（v0.4 向けに計画中）に置かれます。

**使用場面**: 型チェッカーが篩型の部分型付け `T{φ1} <: T{φ2}` を証明するたび — すなわち、関数の引数、戻り値型、`let` 束縛など、篩型が現れるあらゆる場所。

| フィールド | デフォルト | 効果 |
|-------|--------:|--------|
| `enable_smt` | `true` | `false` の場合、構文のみの包摂判定（subsumption）にフォールバックします — 高速ですが保守的です（SMT を必要とする妥当なプログラムを拒否します）。 |
| `timeout_ms` | `100` | クエリごとの SMT ソルバ予算。仕様は篩チェックに 10〜500 ms を定めており、この範囲外の値は型チェック時に警告を発生させます。 |
| `enable_cache` | `true` | SHA-256 フィンガープリントによって検証条件をメモ化します。無効にすると全体の検証時間が約 30% 増加します。 |
| `max_cache_size` | `10 000` | LRU 上限。各エントリは約 512 B であるため、10 k エントリで約 5 MB になります。 |

**レシピ — 高速な IDE フィードバック**:

```toml
[verify.solver.refinement]
timeout_ms       = 50      # 100 ms は入力中のフィードバックには遅すぎる
enable_cache     = true
max_cache_size   = 50_000  # キャッシュを大きくして再利用を増やす
```

**レシピ — 厳格な CI**:

```toml
[verify.solver.refinement]
timeout_ms       = 5_000   # 余裕を持たせる; CI ではレイテンシより正確性を重視
```

---

## QEConfig — 量化子除去 {#qeconfig-quantifier-elimination}

**所有者**: `verum_smt::quantifier_elim::QuantifierEliminator`。

**使用箇所**: 不変条件合成、最弱事前条件（weakest-precondition）計算、篩型射影。

| フィールド | デフォルト | 効果 |
|-------|--------:|--------|
| `timeout_ms` | `5 000` | QE 呼び出しごとのソルバ予算。 |
| `max_iterations` | `10` | 反復的 QE 用に予約（計画中）。 |
| `use_qe_lite` | `true` | 最初にソルバの `qe-light` タクティクを試行します — 線形算術に対して高速です。 |
| `use_qe_sat` | `true` | QE の前にブール演算の多い論理式を SAT 前処理します。 |
| `use_model_projection` | `true` | 非線形ケース向けのモデルベース射影。 |
| `use_skolemization` | `true` | QE-lite + 射影が失敗したときのスコーレム関数フォールバック。 |
| `simplify_level` | `2` | 以下のチェーン表を参照してください。 |

`simplify_level` は段階的に強化されるソルバタクティクチェーンに対応付けられます。

| レベル | チェーン |
|-------|-------|
| `0` | `skip`（恒等変換 — 書き換えなし） |
| `1` | `simplify` |
| `2`（デフォルト） | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

レベルが高いほど、より小さく読みやすい不変条件が得られますが、より多くの時間を費やします。独自の簡約器を持つ下流のリライタへ QE の結果を直接渡したい場合には、`0` が有用です。

---

## InterpolationConfig — クレイグ補間 {#interpolationconfig-craig-interpolation}

**所有者**: `verum_smt::interpolation::InterpolationEngine`。

**使用箇所**: 合成的検証（難しいゴールを A ⇒ I、I ∧ B ⇒ ⊥ に分割）、帰納的不変条件合成（補間式を不変条件候補として使用）。

| フィールド | デフォルト | 効果 |
|-------|---------|--------|
| `algorithm` | `MBI` | 選択肢: `McMillan`（証明ベース、最強）、`Pudlak`（双対、最弱）、`Dual`（両者の結合）、`Symmetric`（McMillan/Pudlak の偏りを回避）、`MBI`（モデルベース、ソルバネイティブ）、`PingPong` / `Pogo`（特化型）。 |
| `strength` | `Balanced` | `Weakest`（Pudlák）/ `Strongest`（McMillan）/ `Balanced` / `ModelBased`。 |
| `simplify` | `true` | 返却前に結果に対して `simplify` を実行します。 |
| `timeout_ms` | `Some(5 000)` | 補間ごとのソルバ予算。`None` = 無制限（オフライン実行専用）。 |
| `proof_based` | `false` | 証明ベースフォールバック用に予約。 |
| `model_based` | `true` | MBI フォールバックヒント用に予約。 |
| `quantifier_elimination` | `true` | `false` の場合、MBI の `project_onto_shared` は QE をスキップして元の論理式を返します。McMillan の正しさ（`A ⇒ I`）は保たれますが、`I ∧ B ⇒ ⊥` 側の性質は劣化します。 |
| `max_projection_vars` | `100` | 除去集合がこれより大きい場合に MBI 射影を拒否します — 一部の理論では指数関数的になるためです。 |

**レシピ — 大規模ヒープ**:

```toml
[verify.solver.interpolation]
algorithm              = "MBI"
quantifier_elimination = false   # エンコーダの負荷を約 30% 削減
max_projection_vars    = 50      # 爆発する前に早めに打ち切る
```

---

## StaticVerificationConfig — 境界 / 安全性 {#staticverificationconfig-bounds-safety}

**所有者**: `verum_smt::static_verification::StaticVerifier`。

**使用箇所**: 実行時検査のコンパイル時除去（`enable_bounds_elimination = true` を伴う `verum build`）。

| フィールド | デフォルト | 効果 |
|-------|--------:|--------|
| `timeout_ms` | `30 000` | ベリファイアパス全体に対するグローバルなウォールクロック上限。 |
| `constraint_timeout_ms` | `100` | 制約ごとのソルバ予算 — グレースフルデグラデーションを引き起こします（制約は除去されずに実行時 CFG に残ります）。 |
| `enable_proofs` | `true` | ソルバに証明生成を要求します。 |
| `enable_unsat_cores` | `true` | 診断用に極小 unsat コアを抽出します。 |
| `minimize_cores` | `true` | 反復して*極小（minimal）*コアを探索します（高コスト）。 |
| `enable_caching` | `true` | 実行をまたいだ証明キャッシュ参照。 |
| `max_cache_size` | `10 000` | 証明キャッシュの LRU 上限。 |
| `enable_parallel` | `false` | 予約 — 現在のソルバアダプタのコンテキストは Send/Sync ではありません。 |
| `num_workers` | `cpus().max(4)` | 予約。下限が 4 であるため、2 コアのマシンでも 4 と記録されます。 |
| `auto_tactics` | `true` | ソルバ構築時にソルバのタクティク自動選択を使用します。 |
| `memory_limit_mb` | `Some(4096)` | プロセス全体のメモリ上限 — なぜこれがソルバごとではなくグローバルなのかについては [パラメータスコープ規律](#parameter-scope-discipline) を参照してください。 |

---

## Z3Config — Z3 コンテキストチューニング {#z3config-z3-context-tuning}

**所有者**: `verum_smt::z3_backend::Z3ContextManager`（構造体は `verum_smt::z3_backend::Z3Config`）。

**設定場所**: `[verify.solver.z3]`。

:::note{title="同じ名前を共有する2つの構造体"}
`Z3Config` は2か所で宣言されています。`verum_smt::config` のマニフェストスキーマ側のコピー（8 フィールド）と、`verum_smt::z3_backend` の実装側のコピー（10 フィールド — `enable_interpolation` と `global_timeout_ms` が追加されています）です。`SmtConfig::to_switcher_config` が前者を後者へ変換します。以下の表はソルバが実際に読み取る実装側のものです。
:::

| フィールド | デフォルト | 効果 | 接続スコープ |
|-------|---------|--------|--------------|
| `enable_proofs` | `true` | 証明ログ生成。 | Config |
| `minimize_cores` | `true` | `unsat_core` 抽出に渡されます。 | Solver Params |
| `enable_interpolation` | `false` | 補間時にソルバの MBI タクティクを有効化します。 | タクティクディスパッチ |
| `global_timeout_ms` | `Some(30 000)` | コンテキストレベルのタイムアウト。 | Config (`set_timeout_msec`) |
| `memory_limit_mb` | `Some(8192)` | プロセス全体のメモリ上限。 | **Global** (`memory_max_size`) |
| `enable_mbqi` | `true` | モデルベース量化子インスタンス化。 | Solver Params（クエリごと） |
| `enable_patterns` | `true` | パターンベース量化子インスタンス化。 | Solver Params（クエリごと） |
| `random_seed` | `None` | 再現性シード。 | **Global** (`smt.random_seed`) |
| `num_workers` | `cpus().max(4)` | （`ParallelConfig` へ転送されます。） | — |
| `auto_tactics` | `true` | 自動タクティク選択。 | Config (`auto_config`) |

**レシピ — 再現可能な CI**:

```toml
[verify.solver.smt-backend]
random_seed   = 42
auto_tactics  = false   # ヒューリスティックによる非決定性を排除
```

---

## Fixedpoint エンジン — ホーン節と再帰関係 {#fixedpoint-engine-horn-clauses-and-recursive-relations}

Rust 統合 API `verum_smt::fixedpoint::FixedPointEngine` は、ホーン節（Horn clause）に対して Z3 の fixedpoint エンジンを使用します。関係を登録するとその宣言がエンジンに転送され、共有ハンドルが返されます。宣言はビットベクタ幅や名前付きソートを含め、正確な引数型を保持します。事実はリテラル値を保持し、ホーン節は宣言された変数を全称束縛してその制約を保持します。`RecursivePredicate.vars`、`DatalogRule.vars`、および `CHC.vars` はそれらの束縛変数を明示的に宣言し、未宣言の記号定数は拒否されます。すべての再帰的前提とガードが含意に関与します。再帰的定義は規則が組み込まれる前に完全に検証されます。関係を登録しただけでは事実は一切追加されません。したがって、初期値（シード）のない再帰サイクルは最小不動点において何も導出しません。

導出可能性クエリでは、`Sat` はクエリされたアトムが登録済み規則から導かれることを意味し、`Unsat` は導かれないことを意味します。`Unknown` は判定不能であり、証明義務を解消するために使用してはなりません。エンジンおよびリソース制限は `set_params` に渡す Z3 パラメータを通じて設定します。ソルバの回答は、カーネルによって検査された証明証明書ではありません。

`validate_solution` は、提案された完全な解釈を、すべての元の規則、背景アサーション、および与えられたグローバル性質に対して検査します。各関係は、登録された引数の順序で明示的かつ相異なる記号パラメータを持ちます。その本体はそれらのパラメータ上の量化子なしの理論式でなければならず、再帰的述語参照、未束縛記号、隠れた関数定義は拒否されます。欠落した解釈や未知の解釈、一致しない引数型はエラーとなります。偽の背景アサーションは、すべての証明を空虚にする前提として仮定されるのではなく、義務として検査されます。

検証には新しいソルバが使用され、否定されたすべての義務が充足不能である場合にのみ受理されます。`validate_solution_with_config` はこの検査のために `ContextConfig` を受け取り、unknown の結果はその理由をエラーとして保持します。受理によって確立されるのは帰納的過大近似（inductive overapproximation）であり、最小不動点やソースプログラムの正しさではありません。生のクエリ回答は別途公開され、空の解へと変換されることはありません。`x >= 0` のような述語本体は、無条件のグローバル不変条件ではなく、その関係の状態に関する性質です。

`RecursiveProgramVerifier.verify_recursive_program` は、明示的な `RecursiveProgram`（関係宣言、ホーン規則、および全称量化された `VerificationCondition` 値）を検査します。各条件は入力、出力、中間変数を束縛し、到達可能な関係仮説とパス制約を指定して、要求されるアサーションを述べます。すべての関係は規則の前に登録されるため、相互再帰が可能です。欠落した定義や安全性条件、未知の関係、未束縛変数、一致しない型はエラーとなります。意図的に空にする関係には、明示的な偽ガード規則が必要です。

ベリファイアは各アサーションの否定を新しい違反関係へとローワリングします。すべての違反が到達不能な場合にのみ `Verified` を返し、そうでなければ失敗した条件のインデックスと生のバックエンド回答を伴って `Refuted` を返します。リソース枯渇を含め、unknown の結果はエラーになります。各呼び出しは新しいエンジンを使用するため、以前のモデルや失敗した登録が後続の検査に影響を与えることはありません。`verify_recursive_program_with_params` は fixedpoint エンジンとリソースパラメータを受け取ります。デフォルトの呼び出しは SPACER と標準のソルバタイムアウトを使用します。

これは供給されたモデルに対する部分正当性です。呼び出し元は、その規則が実際のプログラムを網羅していること、およびその条件が意図されたコントラクトを表現していることを確立しなければなりません。停止性は明示的な自己呼び出しモデルとランキング関数に対する別個の検査であり、どちらの結果もソースとの対応を確立したり、カーネル検査済みの証明書を供給したりするものではありません。

これは Rust のソルバ統合 API であり、Verum のソースアノテーションではありません。

---

## Cvc5Config — cvc5 アダプタチューニング {#cvc5config-cvc5-adapter-tuning}

**所有者**: `verum_smt::cvc5_backend::Cvc5Backend`（構造体は `verum_smt::cvc5_backend::Cvc5Config`）。

**設定場所**: `[verify.solver.cvc5]`。

デフォルトのビルドではネイティブ CVC5 バックエンドは提供されておらず、`Cvc5Backend::new` は `NotAvailable` を報告します。ネイティブ CVC5 統合は未完成であり、これらのフィールドを設定しても動作可能なバックエンドや独立したソルバ検証が確立されるわけではありません。サポートされているソルバ実行には Z3 バックエンドを使用してください。

| フィールド | デフォルト | アダプタオプション | 効果 |
|-------|---------|-------------|--------|
| `logic` | `ALL` | `:logic` | 閉じた集合から選ばれる SMT-LIB ロジック名 — `ALL`、`QF_LIA`、`QF_LRA`、`QF_BV`、`QF_NIA`、`QF_NRA`、`QF_AX`、`QF_UFLIA`、`QF_AUFLIA`。認識されない名前は暗黙に無視されるのではなく、設定変換時に拒否されます。 |
| `timeout_ms` | `Some(30 000)` | `tlimit-per` | クエリごとのタイムアウト。 |
| `incremental` | `true` | `incremental` | Push/pop サポート。 |
| `produce_models` | `true` | `produce-models` | SAT 結果 + モデル。 |
| `produce_proofs` | `true` | `produce-proofs` | UNSAT 結果 + 証明ログ。 |
| `produce_unsat_cores` | `true` | `produce-unsat-cores` | UNSAT + コア。 |
| `preprocessing` | `true` | `preprocess-only=false` | `false` の場合、アダプタは前処理後に停止します — 計測には有用ですが、本番環境では決して使用しないでください。 |
| `quantifier_mode` | `Auto` | `quant-mode` | `None` / `EMatching` / `CEGQI` / `MBQI` / `Auto`。 |
| `random_seed` | `None` | `seed` | 再現性。 |
| `verbosity` | `0` | `verbosity` | 0〜5。5 で飽和します。 |

**量化子モードのチューニング**: アダプタの `Auto` ヒューリスティックはゴールごとに選択を行います。ゴールの形状に関する確実な情報がある場合はモードを固定してください。

| モード | 最適な用途 |
|------|----------|
| `EMatching` | 基礎インスタンス証明（ほとんどの篩義務）。 |
| `CEGQI` | 反例ガイド合成（Counterexample-guided synthesis）。 |
| `MBQI` | モデルベース。パターンが疎な場合に有効です。 |
| `None` | 量化子なし断片のみ — 最速です。 |

---

## SubsumptionConfig — 篩型部分型付けの内部設定 {#subsumptionconfig-refinement-subtyping-internals}

**所有者**: `verum_smt::subsumption::SubsumptionChecker`。

| フィールド | デフォルト | 効果 |
|-------|--------:|--------|
| `cache_size` | `10 000` | 結果キャッシュの LRU 上限。 |
| `smt_timeout_ms` | `100` | クエリごとのソルバ予算。`RefinementConfig.timeout_ms` の変更が即座に反映されるよう、`RefinementSmtBackend::set_timeout_ms` によって**動的に更新**されます。 |

これは内部構造体であり、通常は直接設定しません — `RefinementConfig.timeout_ms` がここに伝播します。

---

## ガード付き遷移上のランキング関数 {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` は、明示的な記号パラメータ、ドメイン述語、ガード付き後続引数、および `ContextConfig` を受け取ります。ドメインが非負整数ランクと候補の追加制約の両方を含意することを証明します。すべての遷移について、ドメインとパスガードは、同時の後続引数がドメイン内に留まり、かつランクを真に減少させることを含意しなければなりません。追加制約は証明されるものであり、反例を隠すために仮定されることはありません。

否定された各義務に対する `Unsat` のみが成功とみなされます。`false` は候補ランクを反駁するものであり、非停止性を証明するものではありません。ソルバの `Unknown` および不正な形式のモデルはエラーを返します。パラメータは相異なる記号定数でなければならず、すべての後続値は対応する正確なソートを持たなければなりません。リソース設定は各義務に適用されます。

`RecursiveProgramVerifier::verify_termination` は、関数の明示的パラメータとガード付き自己呼び出しに対して同じチェッカーを使用します。これらは Rust のモデル API であり、任意のソース本体、省略された再帰エッジ、相互再帰、整数オーバーフローセマンティクス、またはカーネルリプレイを保証するものではありません。ソースアダプタは関連するすべての遷移を供給し、介在する実行を考慮する必要があります。

### 構造化ループ本体の検査 {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` は、明示的なエントリ述語、不変条件、本体、終了条件、および事後条件を検査します。初期化はエントリ述語と宣言されたスカラー型から導かれなければなりません。保存性（preservation）は実際の後続状態における不変条件を検査し、終了十分性は事後条件を検査します。`verify_termination_in_domain` は同じ本体ローワリングと共有ランキングベリファイアを使用して、非負性、ドメイン閉包性、および真の減少を証明します。呼び出し元は指定されたドメインへのエントリも確立しなければなりません。

サポートされる本体は、`Int` 式および `Bool` 式、逐次代入、単純なスコープ付きローカル束縛、ブロック、条件分岐から構成されます。すべての代入は直前の状態を読み取ります。分岐は型付き条件式を通じて合流（マージ）され、経路の組み合わせを列挙することなく両経路を保持します。ブロック末尾およびシャドウイングされた束縛はレキシカルな意味を保持します。実行される加算、減算、乗算、および符号反転は、すべての中間ステップにおいて符号付き 64 ビット境界内に収まらなければなりません。分岐条件とブール短絡条件がこれらの安全性義務をガードします。仕様項は有界なソース状態に対する数学的整数算術を使用します。

未知の名前、非互換な型、およびサポートされないエフェクトはエラーを返します。呼び出し、参照や集約型のミューテーション、ネストしたループ、早期制御移譲、パターンガード、除算、剰余、およびビット演算は追加のセマンティクスを必要とするため拒否されます。レガシーな `verify_loop_invariant` API は型以外のエントリ仮定を供給せず、`verify_termination` はドメイン制限も終了条件も供給しません。どちらも候補不変条件やランクから欠落した仮定を推論することはありません。これらの Rust API はサポートされた AST 断片を検証するものであり、任意のコンパイラ出力を保証したりカーネル証明書を生成したりするものではありません。

### スカラーフレーム条件 {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` は同じ検査済みソース遷移を使用して、`modifies` リストに含まれないすべての状態変数がリターン時に元の値を保持していることを証明します。ネストしたブロック、分岐、スコープ付きローカル変数、および中間算術安全性を含む本体全体を検査します。利便性 API である `verify_frame_condition` は、エントリ時に宣言された型のみを仮定します。`modifies` リスト内の未知の名前はエラーとなり、すべての変数に変更を許可しても本体の検証はバイパスされません。証明された義務のみが成功となり、反例および判定不能なソルバ結果はエラーになります。

これはサポートされたスカラー断片に対する事後状態フレームです。一時的な書き込みの後に元の値へ復元する処理はこれを満たすことができます。これは書き込みフットプリント、ヒープエイリアシング、または並行干渉の保証ではありません。呼び出しやメモリ効果は、これらの API が受理できるようになる前に独自の検査済みセマンティクスを必要とします。

---

## BisimulationConfig — 余帰納的等価性 {#bisimulationconfig-coinductive-equivalence}

**所有者**: `verum_smt::coinductive::BisimulationChecker`。

**スコープ**: Rust の式レベル観測チェッカー。ソース型スキーマだけでは最大不動点や生産性（productivity）を確立できません。

| フィールド | デフォルト | 効果 |
|-------|--------:|--------|
| `max_depth` | `100` | 再帰的デストラクタ展開のハード上限。上限到達時は `Unknown` を返します。 |
| `timeout_ms` | `30 000` | クエリごとのソルバ予算。 |
| `generate_counterexamples` | `true` | `false` の場合、反例スロットを `None` のままにして整形処理を省略します — ブール値の回答のみが必要な場合に有用です。 |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` は有限の観測を検査します（上限到達は判定不能）。`CoinductiveHypothesis` は未解決の再帰的観測を解消できません。`GreatestFixpoint` は解決済みモデルを必要とし、式のみの API では `Unknown` を返します。`Hybrid` はこれらの制限を保持します。 |

### 型付きモデル上の余帰納法 {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` は、対になった記号状態上の候補関係 `R` を検査します。左右の状態表現は異なるソートを持つことができ、各初期状態と後続状態はそれぞれの側のソートを保持しなければなりません。すべての観測ペアは一致するソートを持たなければなりません。

モデルは初期状態、観測ペア、および後続ペアを供給します。`verify(ContextConfig)` は次の義務を解消します。

1. 初期ペアが `R` に属すること。
2. `R` 内のすべてのペアが、**すべての**観測ペアについて等しい観測を持つこと。
3. `R` 内のすべてのペアのすべての後続ペアが `R` に属すること。

後ろの2つの義務を合わせると `R ⊆ F(R)` となります。ここで `F` は観測の等価性と、その関係引数へのすべての後続ペアの所属とを連言で結びます。その引数は正の位置にのみ出現するため、`F` は単調です。すると余帰納法により、初期ペアが `F` の最大不動点に属することが導かれます。式は両方の記号状態に依存でき、これは独立した実装の仮定ではなく、それらの結合された振る舞いのモデルです。

各義務は、その否定が充足可能かどうかを問い合わせることで検査されます。`Unsat` のみがそれを解消します。`CandidateRefuted` は失敗した義務を特定し、利用可能な場合はソルバの反例を含みます。候補の失敗は、初期状態が非等価であることを証明するものではありません。`Unknown` は判定不能のままであり、設定されたリソースポリシーが各ソルバクエリに適用されます。

これは供給されたモデルに関する定理を確立します。観測と後続状態を実際のソース実行に結び付けること、生産性を証明すること、および Verum 証明カーネルで証拠をリプレイすることは別個の義務です。式のみのチェッカーはその対応関係を自動的に構築しません。

---

## SepLogicConfig — 分離論理 {#seplogicconfig-separation-logic}

**所有者**: `verum_smt::separation_logic::SepLogicEncoder`。

**使用箇所**: ヒープ形状検証（連結リスト、木、グラフ述語）。

| フィールド | デフォルト | 効果 |
|-------|--------:|--------|
| `entailment_timeout_ms` | `5 000` | 伴意（entailment）ごとのソルバ予算。 |
| `max_unfolding_depth` | `10` | 再帰述語展開（`ListSeg`、`TreePred`）の上限。 |
| `enable_frame_inference` | `true` | `infer_frame` をゲート制御します。`false` の場合は型付き失敗を返すため、伴意の妥当性のみを必要とする呼び出し元は残余計算をスキップできます（大規模ヒープでエンコーダ負荷を約 30% 削減）。 |
| `enable_symbolic_execution` | `true` | 予約 — エンコーダでまだデフォルト有効化されていない機能。 |
| `enable_caching` | `true` | 予約 — エンコーディングキャッシュ基盤は存在しますが、まだ読み取られていません。 |

---

## UnsatCoreConfig — 極小コア抽出 {#unsatcoreconfig-minimal-core-extraction}

**所有者**: `verum_smt::unsat_core::UnsatCoreExtractor`。

**使用箇所**: 篩型エラー報告（どの節が矛盾しているか？）、証明探索デバッグ。

| フィールド | デフォルト | 効果 |
|-------|--------:|--------|
| `minimize` | `true` | 反復して*極小（minimal）*コアを探索します。 |
| `quick_extraction` | `false` | 極小性の代わりに速度を優先します — ソルバが見つけた最初の unsat コアを返します。 |
| `max_iterations` | `100` | 極小化反復回数の上限。 |
| `timeout_ms` | `Some(10 000)` | 抽出ごとのソルバ予算 — `unsat_core: true` を設定するのと同じ `Params` に畳み込まれます。 |
| `proof_based` | `false` | 仮定追跡の代わりにソルバの proof API を使用します — 低速ですがより精密です。 |

---

## ParallelConfig — ポートフォリオ + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

**所有者**: `verum_smt::parallel::ParallelSolver`。

**使用箇所**: `@verify(thorough)` および `@verify(certified)` モード — 複数のソルバワーカーが同じゴールの解消を競います。

| フィールド | デフォルト | 効果 |
|-------|--------:|--------|
| `num_workers` | `cpus()` | ワーカースレッド数。 |
| `strategies` | `default_strategies()` | ワーカーごとの戦略リスト（ロジック、タクティク、シード）。 |
| `timeout_ms` | `Some(30 000)` | グローバルタイムアウト。 |
| `enable_sharing` | `true` | **上位ゲート** — ワーカー間の*あらゆる*交換を行うには true でなければなりません。 |
| `enable_lemma_exchange` | `true` | 機能別ゲート。`enable_sharing` も true の場合にのみ有効です。 |
| `race_mode` | `true` | 最初に終了したワーカーが他のワーカーを終了させます。 |
| `lemma_exchange_interval_ms` | `500` | ワーカーが学習済み節を交換する頻度。 |
| `max_lemmas_per_exchange` | `10` | ラウンドごとのペイロードサイズ上限。 |
| `enable_cube_and_conquer` | `false` | 探索空間の分割。 |
| `cubes_per_worker` | `4` | 分割目標数。 |

**レシピ — 決定論的検証**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # 相互通信なし
race_mode       = false   # 全ワーカーが終了する; 安定した結果
num_workers     = 1       # 完全な再現性のためのシングルスレッド
```

---

## OptimizerConfig — MaxSAT / パレート {#optimizerconfig-maxsat-pareto}

**所有者**: `verum_smt::optimizer::Z3Optimizer`。

**使用箇所**: 理論を法とする最適化（ベストエフォート篩、重み付きソフト制約ソルビング）。

| フィールド | デフォルト | 効果 |
|-------|---------|--------|
| `incremental` | `true` | `push` / `pop` スコープ操作をゲート制御します。`false` の場合、push/pop は no-op になります（スタックのバランスが保たれるよう対になっています）。 |
| `max_solutions` | `Some(100)` | パレートフロント列挙の上限。無制限ではありません — 100 より広いフロントは切り捨てられます。 |
| `timeout_ms` | `Some(30 000)` | クエリごとのソルバ予算。 |
| `enable_cores` | `true` | ソフト制約デバッグ用に unsat コアを抽出します。 |
| `method` | `Lexicographic` | `Lexicographic`（優先度付き）/ `Pareto`（フロンティア）/ `Independent` / `Box`（バウンディングボックス）。 |

---

## CacheConfig — 検証結果キャッシュ {#cacheconfig-verification-result-cache}

**所有者**: `verum_smt::verification_cache::VerificationCache`。

**使用箇所**: ビルドをまたいだ SMT 結果の再利用（`target/smt-cache/`）。

| フィールド | デフォルト | 効果 |
|-------|--------:|--------|
| `max_size` | `2 000` | エントリ数上限。 |
| `max_size_bytes` | `500 MB` | メモリ上限。 |
| `ttl` | `30 days` | 結果の有効期限。 |
| `statistics_driven` | `true` | `false` の場合、すべてをキャッシュします。`true` の場合、ソルバ統計に基づいて挿入をゲート制御します。 |
| `min_decisions_to_cache` | `1 000` | SMT 決定数がこれ以上 → キャッシュ。 |
| `min_conflicts_to_cache` | `100` | 衝突数がこれ以上 → キャッシュ。 |
| `min_solve_time_ms` | `100` | 経過時間がこれ以上 → キャッシュ。 |
| `distributed_cache` | `None` | S3/Redis URL によるオプトイン分散キャッシュ。 |

統計駆動キャッシュは、`VerificationCache::insert_with_stats` を経由する呼び出し元に対してのみ発動します。デフォルトの `get_or_verify` パスは無条件の `insert` を使用するため、上記の統計しきい値は呼び出し元が明示的に統計を提供する場合にのみ適用されます。

---

## パラメータスコープ規律 {#parameter-scope-discipline}

SMT 層には、**互換性のない**3つの異なるパラメータスコープが存在します — 同じパラメータキーであっても同様です。

| スコープ | API | 持続性 |
|-------|-----|-------------|
| Global | `smt-backend::set_global_param(k, v)` | プロセス全体。最新の呼び出しが優先されます。 |
| Config | `Config::set_param_value(k, v)` | コンテキスト構築時に適用されます。 |
| Solver | `Params::set_u32 / set_bool` + `Solver::set_params(&p)` | ソルバごと。 |

キーごとの経験的に検証されたルールは次のとおりです。

| キー | Global | Config | Solver |
|-----|:------:|:------:|:------:|
| `memory_max_size` | ✅ | ❌ 暗黙に無視 + ヘルプ出力 | ❌ クエリを誤ルーティング |
| `smt.random_seed` | ✅ | 部分的 | ✅ |
| `auto_config` | ✅ | ✅ | ❌ |
| `proof` | ✅ | ✅ (`set_proof_generation`) | ❌ |
| `timeout` | 部分的 | ✅ (`set_timeout_msec`) | ✅ (`set_u32`) |
| `unsat_core` | ❌ | ✅ | ✅ — タイムアウトと同じ `Params` 値に畳み込む必要あり |
| `quant-mode`（アダプタ） | 該当なし | 該当なし | ✅ (`smt_solver_set_option` 経由) |

:::warning{title="直感を信じないでください"}
どのスコープでも設定できそうに見えるパラメータが、実際にはそうでないことが頻繁にあります。アダプタの暗黙無視（silent-ignore）動作により、誤った選択をすると「設定が動いているように見える」にもかかわらず高負荷時にだけ露呈する障害モードを引き起こします（`memory_max_size` が典型例です。これを `Config` に設定するとビルドは成功しますがアダプタはその制限を無視し、`Solver` に設定するとアダプタは簡単なクエリを誤ルーティングします）。

ベリファイアに新しいパラメータを追加する場合は、コミットする前に各スコープで**経験的に検証**してください。ベリファイアの監査スイートには、この方法で接続されたすべてのパラメータに対する回帰テストが含まれています。
:::

### ソルバパラメータ呼び出しは破壊的 {#solver-parameter-calls-are-destructive}

アダプタ境界での微妙な落とし穴として、稼働中のソルバインスタンスにパラメータセットを適用すると、現在のパラメータ状態が*上書き*されます。ベリファイアはソルバごとのすべての調整項目をクエリごとに単一のバッチ適用へと畳み込むため、連続する2つの呼び出しが互いの設定を誤って消去することはありません。監査スイートにはこの畳み込み動作を固定する回帰テストがあります。

---

## 一般的なワークフロー {#common-workflows}

### レイテンシ重視（IDE / 入力中） {#latency-sensitive-ide-on-type}

```toml
[verify.solver.refinement]
timeout_ms       = 50

[verify.solver.qe]
timeout_ms       = 500
simplify_level   = 1   # より低コスト

[verify.solver.cache]
max_size         = 100_000   # より大きな再利用ウィンドウ
ttl              = "7d"
```

### CI / 本番ビルド {#ci-production-builds}

```toml
[verify.solver.refinement]
timeout_ms       = 5_000

[verify.solver.smt-backend]
random_seed      = 42        # 再現可能な失敗
auto_tactics     = false
memory_limit_mb  = 16_384

[verify.solver.parallel]
enable_sharing   = false     # 決定性
race_mode        = false
num_workers      = 1
```

### 深い証明デバッグ {#deep-proof-debugging}

```toml
[verify.solver.smt-backend]
verbosity        = 3          # ソルバトレース出力

[verify.solver.unsat_core]
minimize         = true
proof_based      = true       # 低速だが精密
timeout_ms       = 60_000

[verify.solver.optimizer]
incremental      = false      # スコープ再利用なし — クエリごとにクリーンな状態
```

### 超保守的（研究 / 論文成果物） {#ultra-conservative-research-paper-artefacts}

```toml
[verify]
default_strategy = "certified"
fail_on_divergence = true

[verify.solver.refinement]
timeout_ms       = 30_000

[verify.solver.smt-backend]
enable_proofs    = true
random_seed      = 42

[verify.solver.parallel]
enable_sharing   = false
race_mode        = false

[verify.solver.unsat_core]
proof_based      = true
```

---

## テレメトリと検査 {#telemetry-inspection}

`--smt-stats` を付けてビルドした後、各設定が実際に何を達成したかを検査します。

```bash
verum smt-stats              # 人間が読みやすい形式
verum smt-stats --json       # 機械可読形式
verum smt-stats --reset
```

出力には、理論ごとのルーティング回数、p50/p95 レイテンシ、キャッシュヒット率、および戦略ごとの内訳が含まれます。マニフェストをコミットする前に、チューニング変更が期待通りの効果をもたらしたことを検証するために使用してください。

---

## 関連項目 {#see-also}

- **[アーキテクチャ → SMT 統合](/ja/docs/architecture/smt-integration)** — 設定がセッションからソルバへどのように流れるか。
- **[リファレンス → verum.toml](/ja/docs/reference/verum-toml)** — `[verify]` スキーマの全体像。
- **[検証 → SMT ルーティング](./smt-routing.md)** — 理論ごとのバックエンド選択ロジック。
- **[検証 → パフォーマンス](./performance.md)** — 戦略間のコストと完全性のトレードオフ。
- **[検証 → CLI ワークフロー](./cli-workflow.md)** — 呼び出しごとのオーバーライドと予算管理。
