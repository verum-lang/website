---
sidebar_position: 6
title: Verum.toml
description: "Verum ドキュメント: Verum.toml。"
locale: "ja"
canonicalId: "reference/verum-toml"
canonicalSha256: "41db79294b2aa05e"
slug: "/ja/docs/reference/verum-toml"
---

# `Verum.toml` — マニフェストリファレンス {#verum-toml-manifest-reference}

正規のプロジェクトマニフェストは `Verum.toml` です。CLI は従来の `verum.toml` という表記も読み込みますが、両方が存在する場合は正規のファイル（`Verum.toml`）を優先します。プロジェクトのひな形生成では現在も小文字の表記が書き出されます。プロジェクトごとにマニフェストは 1 つだけ保持してください。

このページではホスト CLI のスキーマについて説明します。Verum 側の [`core.cog.manifest` API](/ja/docs/stdlib/cog#manifest) は別のスキーマを持っており、ホスト CLI が使用するパーサーではありません。

## 最小構成の例 {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — パッケージ識別情報 {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # 必須
version     = "0.1.0"                # 必須
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

`[cog]` セクションはメタデータ専用です。`edition`、`profile`、`rust-min`、`readme`、`documentation`、`verification` は認識されるフィールドでは**ありません**。対応する概念は、以下の各セクションに配置されます。

## `[language]` — 言語プロファイル {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| プロファイル | Unsafe | 依存型 | 対象ユーザー |
|---------|--------|-----------------|-----------------|
| `application`（デフォルト） | — | オプトイン | ユーザーの約 80% — `unsafe` なし、篩型 + 実行時チェック |
| `systems`               | ✓ | ✓ | アロケータ、ドライバ、OS コード |
| `research`              | ✓ | ✓ + 必須検証 | 証明中心のコード |

## `[dependencies]`、`[dev_dependencies]`、`[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

ハイフンではなく**アンダースコア**表記である点に注意してください（`dev-dependencies` ではなく `dev_dependencies`）。

詳細な依存関係フィールドは `version`、`path`、`git`、`branch`、`tag`、`rev`、`features`、`optional`、`default-features`（エイリアス `default_features`）です。`ipfs`、`registry`、`package`、`workspace` を含む未知のフィールドは拒否されます。

ソース公開（publication）では、`[dependencies]` のすべてのエントリに有効かつ明示的なバージョン要件が必要です。詳細エントリでは、フィーチャーリストと両方の真偽値オプションが保持されます。ソースフィールド（`path`、`git`、`branch`、`tag`、`rev`）は、`version` が指定されていても拒否されます。公開処理ではこれらを書き換えません。明示的な `"*"` は受け入れられますが、バージョンの欠落はエラーになります。[Cog パッケージ](/ja/docs/tooling/cog-packages#dependencies)を参照してください。

バージョン指定子は SemVer に従います。
- `"1.4"` — `^1.4`（`>= 1.4.0, < 2.0.0`）。
- `"=1.4.2"` — 厳密に 1.4.2。
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`。
- `">=1.4, <2.0"` — 明示的な範囲指定。

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

CLI は `verum build --features gpu` および `--all-features` を受け付けます。公開時にはフィーチャー宣言および依存関係オプションが保持されます。コンシューマー側でのオプショナル依存関係の有効化、デフォルトフィーチャー、および推移的なフィーチャー統合はまだ完全には統合されていません。これらのフィールドを宣言しても、すべての依存関係エッジが正しく選択されることが保証されるわけではありません。

## `[build]` — 基本ビルド設定 {#build-basic-build-settings}

```toml
[build]
target        = "native"             # またはターゲットトリプル
opt_level     = 2                    # 0-3
incremental   = true
lto           = false                # ここでは bool 値。戦略指定には [lto] を使用
codegen_units = 16
panic         = "unwind"             # unwind | abort
```

## `[profile.dev]`、`[profile.release]`、`[profile.test]`、`[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

プロファイルごとのオーバーライドです。各プロファイルには以下の設定を含められます。

```toml
[profile.release]
tier             = "1"               # "0" インタプリタ | "1" AOT（エイリアス可）
verification     = "certified"       # 下の「検証レベル」表を参照
opt_level        = 3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1
cbgr_checks      = "optimized"       # all | optimized | proven
```

`tier` は、インタプリタモードとして文字列 `"0"`、`"interpreter"`、`"interp"` を、AOT として `"1"`、`"aot"`、`"release"`、`"native"` を受け付けます。

### 検証レベル — 14 段階の戦略ラダー {#verification-levels-fourteen-strategy-ladder}

すべてのプロファイルの `verification` フィールド（および後述する `[verify]` の `default_strategy`）は、15 種類の小文字文字列のいずれかを受け付けます。内訳は、文法で認められた 14 の検証戦略と、ツール側専用の `none` センチネルです。各戦略は狭義単調増加の ν 順序数ラダー上に並んでいるため、昇格は常に一方向（緩い → 厳しい）で検査されます。

| 値                | ν 順序数      | 戦略                                                                                       | 選択する場面 |
|----------------------|:--------------:|------------------------------------------------------------------------------------------------|--------------|
| `none`               | —              | 未検査（ツール専用のセンチネル — `@verify(...)` 属性には対応しません）          | 自動選択されることはなく、明示的なオーバーライド時のみ使用します。 |
| `runtime`            | 0              | 実行時アサーション。形式的証明なし                                                            | `application` プロファイルのデフォルトです。 |
| `static`             | 1              | データフロー + CBGR（ケイパビリティ付き世代参照）                                                                                | SMT なしで自明に決定可能な篩型。 |
| `fast`               | 2              | タイムアウトを短縮したケイパビリティルーター（目標あたり ≤ 100 ms）                                       | UNKNOWN を許容する反復的な開発時。 |
| `complexity_typed`   | < ω (n)        | 有界算術検証（V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀）。多項式時間、CI ≤ 30 秒 | 暗号プロトコル、リアルタイム、組み込み向け。 |
| `formal`             | ω              | 完全 SMT 検証（デフォルト戦略）                                                       | `research` プロファイルのデフォルト `dev`。 |
| `proof`              | ω + 1          | ユーザータクティクブロック + 証明カーネル再検証（SMT を支配。帰納法を許容）                          | 定理や基礎的補題。 |
| `thorough`           | ω · 2          | タイムアウト延長を伴うポートフォリオ競合。`decreases` / `invariant` / `frame` が必須             | 仕様の欠落を検出したいとき。 |
| `reliable`           | ω · 2 + 1      | `thorough` + クロスソルバー合意（2 つのアダプタがともに UNSAT を返す必要あり）                       | 不一致時は UNKNOWN。 |
| `certified`          | ω · 2 + 2      | `reliable` + 証明書の実体化 + マルチフォーマットエクスポート                                 | `research` プロファイルのデフォルト `release`。`.verum-cert` エクスポート（Coq / Lean / Dedukti / Metamath）に必須。 |
| `coherent_static`    | ω · 2 + 3      | 弱運用コヒーレンス — α 証明書 + 記号的 ε 主張。`\|P\|·\|φ\|` の多項式時間、CI ≤ 60 秒 | コヒーレンス必須コードの本番フォールバック。 |
| `coherent_runtime`   | ω · 2 + 4      | ハイブリッド運用コヒーレンス — α 証明書 + 実行時 ε モニタ。トレース有界、CI ≤ 5 分            | ハイブリッドコヒーレンス。実行時監視を許容する場合。 |
| `coherent`           | ω · 2 + 5      | 厳密運用コヒーレンス — α/ε 双方向検査。単一指数時間、CI ≤ 30 分        | 完全な運用コヒーレンスを要する安全性クリティカルなコード。 |
| `synthesize`         | ≤ ω · 3 + 1    | 逆証明探索（合成）。ホールはケイパビリティルーター経由の SyGuS アダプタで補完   | コストは非有界 — オプトイン専用です。 |
| `assume`             | —              | **検証を一切行いません** — ラダーから外れる脱出口                                  | `verum audit --assumptions` で監査追跡されます。検証パイプライン外で義務が確立されている場合にのみ使用してください。 |

**方向性** — `@verify(runtime)` でコンパイルされる関数に対する `@verify(proof)` は常に受け入れられます（緩い → 厳しい、ν 順序数に関して単調）。逆方向は再証明が必要となり、レベル推論パスによって拒否されます。

完全な ν 座標順序、ケイパビリティルーターのディスパッチ表、および戦略ごとのコスト／完全性トレードオフについては、[段階的検証](/ja/docs/verification/gradual-verification)を参照してください。

## `[verify]` — 形式検証 {#verify-formal-verification}

```toml
[verify]
# 基本動作
default_strategy      = "formal"          # runtime | static | formal | fast |
                                          # thorough | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # .verum/state/smt-stats.json を書き出す
persist_stats         = true
fail_on_divergence    = true              # certified + クロス検証器間の不一致 = ビルド失敗

# 予算／プロファイリング設定 — ワークフローについては `docs/verification/performance.md` と
# `docs/verification/cli-workflow.md` を参照してください。
total_budget            = "120s"          # この実経過時間を超えるとビルドを失敗させる
slow_threshold          = "5s"            # これより遅い関数にフラグを立てる
profile_slow_functions  = true            # --profile 指定時にプロファイラを有効化する
profile_threshold       = "1s"            # これを超えた関数のみプロファイルする

# ディスクキャッシュ
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # これより古いエントリを削除する

# 共有 CI キャッシュ — S3 または Redis。実行間で証明を読み書きする。
distributed_cache       = "s3://my-bucket/verify-cache"

# モジュール単位のオーバーライド: トップレベルの [verify] より狭いスコープ。
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# 名前付きプロファイル — `verum verify --verify-profile <name>` で選択。
# 継承順序: CLI フラグ > プロファイル > [verify] > デフォルト。
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000
fail_on_divergence      = true

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

戦略ごとのタイムアウト倍率: `fast 0.3×`、`thorough 2×`、`certified 3×`、`synthesize 5×`。

優先順位（高い → 低い）:

1. CLI フラグ（`--solver`、`--timeout`、`--budget`、`--distributed-cache`、…）。
2. `--verify-profile <name>` が指定されている場合の有効な `[verify.profiles.<name>]`。
3. `[verify.modules."module.path"]` のモジュール単位オーバーライド（そのモジュールおよび子孫モジュール内の関数に適用）。
4. トップレベルの `[verify]`。
5. 組み込みデフォルト。

人間が読みやすい期間表記: `s`、`m`、`h`、`d` の接尾辞（または単位なしの整数 = 秒）。

### `[verify.solver]` — ソルバーチューニング {#verify-solver-solver-tuning}

バックエンド設定（`Z3Config`、`Cvc5Config`）および中間検証器設定への直接パススルーです。全体のマトリクスと各設定が到達するソルバーアダプタのパラメータスコープについては、[アーキテクチャ → SMT 統合 → 設定ノブ](/ja/docs/architecture/smt-integration#configuration-knobs)を参照してください。

:::info{title="ここでのキーのスペルミスは警告ではなくエラーになります"}
`[verify.solver]` とそのサブテーブルは `deny_unknown_fields` でデシリアライズされます。`[verify.solver.sep-logic]`（ハイフン）や `max_unfoldng_depth` のように書くと、無視されるのではなくマニフェストのパースが失敗し、問題のあるキー名が報告されます。

知っておくべき 2 つの帰結があります:

* **部分的なテーブルで構いません。** すべてのフィールドにはデフォルト値があるため、`[verify.solver.qe] simplify_level = 0` と記述しても、そのテーブルの他の 6 つのキーと他の 9 つのテーブルはそのまま維持されます。
* **値は初期に 1 度だけ読み込まれます。** `verum build` と `verum verify` は検証作業が始まる前にこのブロックを登録します。一部のコンポーネントがマニフェストで動作し、別のコンポーネントがデフォルトで動作するような事態を防ぐため、ソルバー層は後からの再登録を拒否します。

`[smt]`、`[smt.fallback]`、`[smt.portfolio]`、`[smt.validation]` は `verum_smt` 自身の Rust ドキュメントコメントに登場します。これらはプロジェクトマニフェストの別表記では**ありません**。そのローダー（`SmtConfig::from_toml_file`）はスタンドアロンファイルを読み込むもので、1 つのサンプルプログラムから呼ばれているだけです。`Verum.toml` における設定面は `[verify.solver.*]` です。
:::

```toml
[verify.solver]
# ソルバー選択
backend                 = "auto"          # auto | auto | portfolio | capability_router

# Z3 コンテキストチューニング — `verum_smt::z3_backend::Z3Config`
[verify.solver.z3]
enable_proofs           = true
minimize_cores          = true
enable_interpolation    = false
global_timeout_ms       = 30_000          # コンテキストレベルの上限 (Config::set_timeout_msec)
memory_limit_mb         = 8_192           # プロセス全体 (set_global_param)
enable_mbqi             = true
enable_patterns         = true
random_seed             = 42              # 再現性 (smt.random_seed)
auto_tactics            = true            # auto_config Config パラメータ

# cvc5 アダプタチューニング — `verum_smt::cvc5_backend::Cvc5Config`
# (以前は上の `[verify.solver.smt-backend]` ヘッダを繰り返していましたが、
#  異なるフィールドを持つ 2 つのバックエンドが 1 つのテーブルを共有できないため
#  重複キーエラーになっていました)
[verify.solver.cvc5]
logic                   = "ALL"           # ALL | QF_LIA | QF_LRA | QF_BV |
                                          # QF_NIA | QF_NRA | QF_AX |
                                          # QF_UFLIA | QF_AUFLIA
timeout_ms              = 30_000          # tlimit-per
incremental             = true
produce_models          = true
produce_proofs          = true
produce_unsat_cores     = true
preprocessing           = true            # preprocess-only=false
quantifier_mode         = "auto"          # none | ematching | cegqi | mbqi | auto
random_seed             = 42
verbosity               = 0               # 0–5、5 で飽和

# 量化子消去
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# 補間 (Interpolation)
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "balanced"      # weakest | balanced | strongest
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # false の場合、project_onto_shared は入力をそのまま返す
max_projection_vars     = 100             # 消去対象変数がこれを超えると MBI は中断する

# 静的検証（境界検査の消去）
[verify.solver.static]
timeout_ms              = 30_000          # グローバル
constraint_timeout_ms   = 100             # 制約あたり
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# 双模倣 (Bisimulation)
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "bounded_unfolding"  # coinduction | up_to | bounded_unfolding

# 分離論理 (Separation logic)
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # false にすると残差計算をスキップ（エンコーダ負荷約 30% 削減）

# Unsat-core 抽出
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# オプティマイザ (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # false の場合、push/pop は何もしない
max_solutions           = 100             # パレートフロントの上限。フィールドは
                                          # `Maybe<usize>` であるため負のセンチネルは
                                          # パースできない — デフォルト値の 100
                                          # (`unwrap_or(100)`) を使うにはキーを省略すること
                                          # （無制限ではない）
timeout_ms              = 30_000
enable_cores            = true
method                  = "lexicographic" # lexicographic | pareto | independent | box

# 並列ポートフォリオ
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # enable_lemma_exchange より広いゲート
enable_lemma_exchange   = true            # enable_sharing も true のときのみ有効
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# 検証キャッシュ（ビルド間での SMT 結果の再利用）
[verify.solver.cache]
max_size                = 2_000           # エントリ数
max_size_bytes          = "500MB"
ttl                     = "30d"
statistics_driven       = true            # コストの高いクエリのみキャッシュする
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="ソルバーのパラメータスコープ規律"}
このセクションの各チューニング項目は、SMT 層内の特定のスコープ（プロセス全体、コンテキスト単位、またはクエリ単位）に配線されています。この対応関係は互換ではないため、誤ったスコープにパラメータを割り当てると暗黙のうちに無効になることがあります。検証器はキーごとに正しいスコープを選択し、マニフェストが公開するすべてのノブは[検証 → ソルバーチューニング → パラメータスコープ規律](/ja/docs/verification/solver-tuning#parameter-scope-discipline)の運用マニュアルに文書化されています。
:::

### まとめ: マニフェストがソルバーに到達する仕組み {#recap-how-the-manifest-reaches-the-solver}

`verum.toml` に値を設定したときの全体の連鎖は次のとおりです:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← 検証作業の前に 1 回だけ実行
    ↓ (verum_smt::config::effective)
サブシステムコンストラクタ (QuantifierEliminator::new, StaticVerifier,
                            SeparationLogic::new, SepLogicEncoder::new)
    ↓ (検証器メソッドが参照)
バックエンド設定 (verum_smt::z3_backend::Z3Config,
                  verum_smt::cvc5_backend::Cvc5Config)
    ↓ (新しいソルバーごとに呼び出し単位で配線)
アダプタの Params / SMT-LIB オプション
```

`Default::default()` は意図的に登録済み設定を経由**しません**。`new()` コンストラクタのみがそれを参照します。そのため、他の場所にどのようなマニフェストがあっても、リテラルなデフォルト値を要求するテストや呼び出し元はそのままデフォルト値を受け取ります。

このページの以前のリビジョンでは、この連鎖内のすべてのフィールドについて「設定されても読まれない項目がないか」監査済みであると主張していました。しかし、その監査は最初の矢印より下を測定したものであり、最初の矢印そのもの（存在していなかった矢印）を測定していませんでした。

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

`/api/v1` を含まないレジストリのベース URL を指定してください。API パスはパッケージコマンドが自動的に付与します。`publish`、`search`、`install` は有効なマニフェストからこの設定を読み取ります。プロジェクトなしの場合とマニフェストありの場合でデフォルトが異なるため、明示的に設定してください。無効なマニフェストがある場合は、フォールバックレジストリを選択するのではなくエラーとして報告されます。公開ワークフローとその制限については[Cog パッケージ](/ja/docs/tooling/cog-packages#configure-a-registry)を参照してください。

## 言語機能セクション {#language-feature-sections}

9 つの直交するセクションがそれぞれ 1 つのサブシステムを制御します。すべてのフィールドには適切なデフォルト値があるため、変更したい項目のみを記述してください。

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # オプトイン。まれで高コスト
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = 論理 CPU 数
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = OS デフォルト
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # @device(GPU) コード向けの MLIR パス
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=実行時, 1=meta fn, 2+=マルチステージ
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

ファイルコマンド（`check`、`build`、`run`、`verify`）は、そのソースファイルを所有するマニフェストを使用し、その後明示的な CLI オーバーライドを適用します。これらはモジュール読み込みと同じプロジェクト境界、すなわちマニフェストのディレクトリ、その直下の子ディレクトリ、および `src` ツリーを使用します。無関係なスタンドアロンファイルでは、プロジェクトディレクトリからコマンドを起動した場合でもデフォルト設定が使われます。

`unsafe_allowed = false` はクロージャ、遅延処理、およびネストした宣言の内部にも適用されます。`ffi = false` は外部宣言（extern）を拒否します。`ffi_boundary = "strict"` は `unsafe` なしの外部宣言に対して警告を出力し、`"lenient"` はその警告を省略します。

高い `mls_level` を設定すると、宣言および構成されたコンテキスト境界に対する機密区分検査が有効になります。これはコールグラフ全体にわたる情報流セキュリティの証明ではありません。[機密区分境界](/ja/docs/stdlib/security/capabilities#compiler-classification-annotations)を参照してください。

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC と LLVM AOT の結果一致を要求
property_testing = true
proptest_cases   = 256
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

IDE 統合向けの Debug Adapter Protocol (DAP) 設定です。

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = 自動選択。--transport socket 時に使用
show_erased_proofs = false
```

`dap_enabled = false` の場合、`verum dap` は起動を拒否します。

## `[linker]` — ネイティブリンク {#linker-native-linking}

完全なリンカ制御（`verum_compiler` がパースします）:

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # Linux ではデフォルト true、それ以外では false
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

プロファイル単位のオーバーライド:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`、`[optimization]`、`[lto]`、`[pgo]`、`[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

LLVM バックエンドの微調整です。これらのセクションを使うと、`[build]` が公開している以上の粒度でネイティブコード生成器を制御できます。

```toml
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # LLVM 向けに `[build].target` を上書き
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # カンマ区切り、`+`/`-` 接頭辞付き

[optimization]
level    = 3           # 0–3。CLI の debug/release マッピングと
size_opt = false       # 異なる設定にしたい場合に `[build].opt_level` と独立して指定
inline   = true

[lto]
enabled = true
mode    = "thin"       # "thin"（高速・適度な効果）| "full"（低速・最大の効果）

[pgo]
enabled      = true
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"
sysroot = "/opt/xcode-sdks/MacOSX.sdk"
linker  = "clang"
```

**`[cross_compile]` はパースおよび検証されますが、`target` / `sysroot` / `linker` をツールチェーン呼び出しに配線する処理はまだ実装されていません** — 設定しても観測される（ビルド時に値を記したデバッグログが 1 行出力される）だけで、それ以外の効果はありません。有効なクロスコンパイル経路は `[llvm].target_triple` または `--target` CLI フラグです。`sysroot` と `linker` にはまだ動作するマニフェスト上の同等手段がないため、他のクロスコンパイルツールチェーンと同様にシステムリンカへ直接渡してください（[インストール → Verum プログラムのクロスコンパイル](/ja/docs/getting-started/installation#cross-compiling-verum-programs)を参照）。

CLI の同等オプション（ビルド時）:

| TOML フィールド | CLI フラグ |
|------------|----------|
| `[build].target`、`[llvm].target_triple` | `--target TRIPLE` |
| `[optimization].level`、`[build].opt_level` | `--release` (= 3) |
| `[lto].enabled` + `[lto].mode` | `--lto thin\|full` |
| `[build].incremental` | 有効時に `--timings` でレポートが出力される |
| 静的リンク | `--static-link` |
| シンボル削除 | `--strip` / `--strip-debug` |
| 生成物の出力 | `--emit-asm`、`--emit-llvm`、`--emit-bc`、`--emit-types`、`--emit-vbc` |

現在のビルドに対しては、CLI フラグが**常に**マニフェストより優先されます。`verum.toml` の値はプロジェクトのベースラインを記述するものです。`[cross_compile]` は例外であり、上記の注記のとおりビルドにはまだ反映されません。

## `[lint]` — リンターポリシー {#lint-linter-policy}

`[lint]` セクションは `verum lint` を駆動します。ルール単位の重大度、プロファイル、ファイル単位のオーバーライド、名前付きアーキテクチャレイヤー、命名規則の強制に加え、Verum 固有の篩型／ケイパビリティ／コンテキスト／CBGR ティア／検証ポリシーをサポートしています。

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core", "std"] }
domain = { allow_imports = ["core", "std", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

完全なスキーマ、すべての設定ノブ、各プリセットおよび優先順位スタックについては、**[リファレンス → Lint 設定](/ja/docs/reference/lint-configuration)** を参照してください。

## `[profile]` — ビルド種別ごとのコンパイル設定 {#profile-per-build-kind-compilation-settings}

ビルド種別ごとに 4 つのサブテーブルがあります（`[profile.dev]`、`[profile.release]`、`[profile.test]`、`[profile.bench]`）。それぞれ同じ 10 個のキーを持ちます。

```toml
[profile.release]
tier              = "1"          # "0" (インタプリタ) | "1" (AOT)
verification      = "static"     # none | runtime | static | fast
opt_level         = 3            # 0..3
debug             = false
debug_assertions  = false
overflow_checks   = false
lto               = true
incremental       = false
codegen_units     = 1            # 省略時はコンパイラが選択
cbgr_checks       = "optimized"  # all | optimized | proven | audit-points
```

`tier` は文字列 `"0"` または `"1"` で記述します。`"interpreter"`、`"interp"`、`"aot"`、`"release"`、`"native"` はエイリアスとして受け入れられます。`verification` は小文字、`cbgr_checks` はケバブケースで記述し、[3 層参照モデル](/ja/docs/language/cbgr)に対応します。`optimized` はエスケープ解析で証明できた検査を省略し、`proven` は証明できなかった箇所のみを検査し、`audit-points` は境界ポイントのみに検査を限定します。

すべてのキーは省略可能であり、すべてのサブテーブルも省略可能です。`[profile.release]` が存在しない場合はコンパイラのデフォルトが使用され、これが現在の `verum build --release` で使われている設定です。

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # CBGR ティア／篩型のコストをインライン表示
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

自動的に生成されます。すべての推移的依存関係の正確なバージョンを固定します。バイナリプロジェクトではコミットしてください。ライブラリでは任意です。

## CLI オーバーライド（`-Z`） {#cli-overrides-z}

マニフェストのどの値も、ファイルを編集せずにコマンドラインからオーバーライドできます。

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

優先順位（低い → 高い）:

1. 組み込みデフォルト
2. `verum.toml` の値
3. 高レベル CLI フラグ（`--tier`、`--no-cubical`、`--cbgr`、`--gpu`）
4. `-Z KEY=VALUE` オーバーライド

無効なキーを指定すると、有効なプレフィックスをすべて列挙したわかりやすいエラーが出力されます。タイプミスには編集距離による "did you mean" 候補が表示されます。

## 検査と検証 {#inspecting-validating}

```bash
verum config show              # 人間が読みやすい形式で解決済み機能セットを表示
verum config show --json       # 機械可読な JSON で出力
verum config validate          # 有効なら終了コード 0、無効なら診断付きで非 0
```

`verum config show` は、すべてのオーバーライド適用後の各フラグの実効値を表示するため、`-Z` フラグと `verum.toml` によって期待どおりの設定になっているかを確認できます。

## 関連項目 {#see-also}

- **[Cog パッケージ](/ja/docs/tooling/cog-packages)** — 配布の仕組み。
- **[ビルドシステム](/ja/docs/tooling/build-system)** — マニフェストがコンパイラをどのように駆動するか。
- **[CLI コマンド](/ja/docs/reference/cli-commands)** — これらの設定を消費する `verum` サブコマンド。
