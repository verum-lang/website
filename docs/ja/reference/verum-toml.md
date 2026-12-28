---
sidebar_position: 6
title: Verum.toml
description: "Verum ドキュメント: Verum.toml。"
locale: "ja"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/ja/docs/reference/verum-toml"
---

# `Verum.toml` — マニフェストリファレンス {#verum-toml-manifest-reference}

正規のプロジェクトマニフェストは `Verum.toml` です。CLI は従来の `verum.toml` という表記も読み込みますが、両方が存在する場合は正規のファイル（`Verum.toml`）を優先します。プロジェクトのひな形生成では現在も小文字の表記が書き出されます。プロジェクトごとにマニフェストは 1 つだけ保持してください。

このページではホスト CLI のスキーマについて説明します。Verum 側の [`core.cog.manifest` API](/ja/docs/stdlib/cog#manifest) は別のスキーマを持っており、ホスト CLI が使用するパーサーではありません。

## クイックスタート {#quick-start}

プロジェクトの `Verum.toml` マニフェストとあわせて、Verum コード上で開発プロファイルとリリースプロファイルの設定をモデル化します:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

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
| `application`（デフォルト） | ✗ | オプトイン | ユーザーの約 80% — `unsafe` なし、篩型 + 実行時チェック |
| `systems`               | ✓ | ✓ | アロケータ、ドライバ、OS コード |
| `research`              | ✗ | ✓ + 必須検証 | 証明中心のコード（形式証明、`unsafe` なし） |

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

### バージョン要件 {#version-requirements}

公開時のバージョン要件には Cargo 互換の構文を使えます。

- `"1.4"` — `^1.4`（`>= 1.4.0, < 2.0.0`）。
- `"=1.4.2"` — 厳密に 1.4.2。
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`。
- `">=1.4, <2.0"` — 明示的な範囲指定。
- `0` と `^0` は `0.x` の安定版を許可します。`^0.0` は `0.0.x` の安定版を許可します。

ワイルドカード（`*`、`x`、`X`）を単独で指定するか、最大 32 個の比較をカンマで区切ります。すべての比較条件を満たす必要があります。演算子やカンマの前後には ASCII の空白を入れられます。空文字列、`||`、`>=1.4 <2.0` は無効です。[プレリリースの判定規則](/ja/docs/stdlib/base#version-requirements)を参照してください。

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
# 有効な設定
windows_subsystem = "console"        # console | gui（Windows PE 専用。CLI の --windows-subsystem が優先）
strict_codegen    = false            # バグ分類の寛容スキップをハードエラーへ昇格（--strict-codegen が優先）

# 将来向け設定（パースおよび検証済み、ビルドパイプラインには未配線）
target            = "native"         # 有効な制御手段: [llvm].target_triple または CLI --target
opt_level         = 2                # 有効な制御手段: [profile.<dev|release>].opt_level
incremental       = true             # 将来向け
lto               = false            # 有効な制御手段: [linker].lto または CLI --lto
codegen_units     = 16               # 将来向け
panic             = "unwind"         # 将来向け（unwind | abort）
```

:::note{title="有効な [build] フィールドと将来向けフィールド"}
`[build]` のうちビルドパイプラインに配線されているのは `windows_subsystem` と `strict_codegen` のみです。残りのフィールド（`target`、`opt_level`、`incremental`、`lto`、`codegen_units`、`panic`）はマニフェストローダーによってパース・検証され、デフォルト以外の値が設定されるとデバッグ診断が出力されますが、コード生成にはまだ影響しません。有効な制御には `[llvm].target_triple` / `--target`、`[profile.<dev|release>].opt_level`、および `[linker].lto` / `--lto` を使用してください。
:::

`windows_subsystem` は、Windows PE 実行ファイルが起動時にコンソールウィンドウを割り当てるかどうか（`/SUBSYSTEM:CONSOLE` 対 `/SUBSYSTEM:WINDOWS`）を制御し、Windows 以外のターゲットでは無視されます。優先順位は `--windows-subsystem`、`[build].windows_subsystem`、`fn main` 上のソースレベル属性 `@gui` / `@console`、`console` の順です。

`strict_codegen = true` は、回避不能なスキップは引き続き許容しつつ、VBC ローワリング中のバグ分類の寛容スキップをハードビルドエラーへ昇格させます。優先順位は `VERUM_STRICT_CODEGEN=1`、`--strict-codegen`、`[build].strict_codegen`、`false` の順です。

## `[profile.dev]`、`[profile.release]`、`[profile.test]`、`[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

プロファイルごとのオーバーライドです。`[profile.dev]`、`[profile.release]`、`[profile.test]`、`[profile.bench]` の 4 つのサブテーブルが存在し、それぞれ同じ 10 個のオプショナルキーを持ちます。

```toml
[profile.release]
tier             = "1"               # "0" インタプリタ | "1" AOT（エイリアス可）
verification     = "certified"       # 下の「検証レベル」表を参照
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # 省略時はコンパイラが選択
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` は、インタプリタモードとして文字列 `"0"`、`"interpreter"`、`"interp"` を、AOT として `"1"`、`"aot"`、`"release"`、`"native"` を受け付けます。`cbgr_checks` はケバブケースで記述し、[3 層参照モデル](/ja/docs/language/cbgr)に対応します。`optimized` はエスケープ解析が安全性を証明できる検査を省略し、`proven` は証明できなかった箇所のみを検査し、`audit-points` は境界ポイントのみに検査を限定します。すべてのキーおよびすべてのサブテーブルは省略可能であり、`[profile.release]` が存在しない場合はコンパイラのリリースデフォルトが使用されます。

### 検証レベル — 13 段階の戦略ラダー {#verification-levels-fourteen-strategy-ladder}

すべての `[profile.*]` サブテーブルの `verification` フィールドは、14 種類の小文字文字列のいずれかを受け付けます。内訳は、文法で認められた 13 の検証戦略と、ツール側専用の `none` センチネルです。各戦略は狭義単調増加の ν 順序数ラダー上に並んでいるため、昇格は常に一方向（緩い → 厳しい）で検査されます。

`VerificationLevel` は（アンダースコアなしの）小文字のバリアント名でデシリアライズされるため、`[profile.*].verification` では 3 つの複数語戦略をアンダースコアなし（`complexitytyped`、`coherentstatic`、`coherentruntime`）で記述するのに対し、ソースレベルの `@verify(...)` 属性では文法のアンダースコア付き表記（`complexity_typed`、`coherent_static`、`coherent_runtime`）を使用します。`[verify].default_strategy` は 9 つのソルバー／検証戦略（`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`）に対して検証を行い、`complexity_typed`、`coherent_static`、`coherent_runtime`、および `coherent` は拒否します。

| `[profile.*].verification` | `@verify(...)` 表記 | ν 順序数 | 戦略 | 選択する場面 |
|----------------------------|-------------------------|:---------:|----------|--------------|
| `none` | *(ツール専用)* | — | 未検査（ツール専用のセンチネル — `@verify(...)` 属性には対応しません） | 自動選択されることはなく、明示的なオーバーライド時のみ使用します。 |
| `runtime` | `runtime` | 0 | 実行時アサーション。形式的証明なし | `application` プロファイルのデフォルトです。 |
| `static` | `static` | 1 | データフロー + CBGR（ケイパビリティ付き世代参照） | SMT なしで自明に決定可能な篩型。 |
| `fast` | `fast` | 2 | タイムアウトを短縮したケイパビリティルーター（目標あたり ≤ 100 ms） | UNKNOWN を許容する反復的な開発時。 |
| `complexitytyped` | `complexity_typed` | < ω (n) | 有界算術検証（V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀）。多項式時間、CI ≤ 30 秒 | 暗号プロトコル、リアルタイム、組み込み向け。 |
| `formal` | `formal` | ω | 完全 SMT 検証（デフォルト戦略） | `research` プロファイルのデフォルト `dev`。 |
| `proof` | `proof` | ω + 1 | ユーザータクティクブロック + 証明カーネル再検証（SMT を支配。帰納法を許容） | 定理や基礎的補題。 |
| `thorough` | `thorough` | ω · 2 | タイムアウト延長を伴うポートフォリオ競合。`decreases` / `invariant` / `frame` が必須 | 仕様の欠落を検出したいとき。 |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + クロスソルバー合意（2 つのアダプタがともに UNSAT を返す必要あり） | 不一致時は UNKNOWN。 |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + 証明書の実体化 + マルチフォーマットエクスポート | `research` プロファイルのデフォルト `release`。`.verum-cert` エクスポート（Coq / Lean / Dedukti / Metamath）に必須。 |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | 弱運用コヒーレンス — α 証明書 + 記号的 ε 主張。`\|P\|·\|φ\|` の多項式時間、CI ≤ 60 秒 | コヒーレンス必須コードの本番フォールバック。 |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | ハイブリッド運用コヒーレンス — α 証明書 + 実行時 ε モニタ。トレース有界、CI ≤ 5 分 | ハイブリッドコヒーレンス。実行時監視を許容する場合。 |
| `coherent` | `coherent` | ω · 2 + 5 | 厳密運用コヒーレンス — α/ε 双方向検査。単一指数時間、CI ≤ 30 分 | 完全な運用コヒーレンスを要する安全性クリティカルなコード。 |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | 逆証明探索（合成）。ホールはケイパビリティルーター経由の SyGuS アダプタで補完 | コストは非有界 — オプトイン専用です。 |

**方向性** — `@verify(runtime)` でコンパイルされる関数に対する `@verify(proof)` は常に受け入れられます（緩い → 厳しい、ν 順序数に関して単調）。逆方向は再証明が必要となり、レベル推論パスによって拒否されます。

完全な ν 座標順序、ケイパビリティルーターのディスパッチ表、および戦略ごとのコスト／完全性トレードオフについては、[段階的検証](/ja/docs/verification/gradual-verification)を参照してください。

## `[verify]` — 形式検証 {#verify-formal-verification}

```toml
[verify]
# 基本動作
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # .verum/state/smt-stats.json を書き出す
persist_stats         = true
fail_on_divergence    = true              # 将来向け: パースおよび検証済み、未配線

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
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# 将来向けのモジュール単位オーバーライド（パースおよび検証済み、ディスパッチには未配線）。
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# 名前付きプロファイル — `verum verify --verify-profile <name>` で選択。
# 有効な継承順序: CLI フラグ > プロファイル > [verify] > デフォルト。
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="将来向けの [verify] フィールド"}
`[verify.modules."<path>"]` および `[verify].fail_on_divergence` はマニフェストローダーによってパース・検証されますが（設定時にデバッグトレースが出力されます）、検証ディスパッチパイプラインにはまだ配線されていません。`[verify.profiles.<name>]` 配下の名前付きプロファイル、`default_strategy`、`solver_timeout_ms`、`enable_telemetry`、`persist_stats`、および `[verify.solver.*]` は有効です。
:::

戦略ごとのタイムアウト倍率: `fast 0.3×`、`thorough 2×`、`certified 3×`、`synthesize 5×`。

有効な優先順位（高い → 低い）:

1. CLI フラグ（`--solver`、`--timeout`、`--budget`、`--distributed-cache`、…）。
2. `--verify-profile <name>` が指定されている場合の有効な `[verify.profiles.<name>]`。
3. トップレベルの `[verify]`。
4. 組み込みデフォルト。

*(予約済みの `[verify.modules."module.path"]` テーブルはパースされますが、ディスパッチ時にはまだ参照されません。)*

人間が読みやすい期間表記: `s`、`m`、`h`、`d` の接尾辞（または単位なしの整数 = 秒）。

### `[verify.solver]` — 検証エンジンチューニング {#verify-solver-verification-engine-tuning}

Verum の形式検証サブシステム（量化子消去、補間、静的境界検査消去、双模倣、分離論理、unsat-core 抽出、最適化、並列ポートフォリオ、ビルド間検証キャッシュ）向けのソルバー非依存の設定テーブルです。全体のマトリクスとパラメータスコープについては、[アーキテクチャ → SMT 統合 → 設定ノブ](/ja/docs/architecture/smt-integration#configuration-knobs)を参照してください。基盤となるソルバーエンジンはコンパイラ内部実装であり、ベンダー固有のマニフェストセクションからは設定しません。

:::info{title="ここでのキーのスペルミスは警告ではなくエラーになります"}
`[verify.solver]` とそのサブテーブルは `deny_unknown_fields` でデシリアライズされます。`[verify.solver.sep-logic]`（ハイフン）や `max_unfoldng_depth` のように書くと、無視されるのではなくマニフェストのパースが失敗し、問題のあるキー名が報告されます。

知っておくべき 2 つの帰結があります:

* **部分的なテーブルで構いません。** すべてのフィールドにはデフォルト値があるため、`[verify.solver.qe] simplify_level = 0` と記述しても、そのテーブルの他の 6 つのキーと他の兄弟テーブルはそのまま維持されます。
* **値は初期に 1 度だけ読み込まれます。** `verum build` と `verum verify` は検証作業が始まる前にこのブロックを登録します。一部のコンポーネントがマニフェストで動作し、別のコンポーネントがデフォルトで動作するような事態を防ぐため、検証層は後からの再登録を拒否します。
:::

```toml
[verify.solver]
# 戦略ディスパッチモード
backend                 = "auto"          # auto | portfolio | capability（エイリアス: capability-based, smart）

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
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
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
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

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
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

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

# 検証キャッシュ（ビルド間での検証結果の再利用）
[verify.solver.cache]
max_size                = 2_000           # エントリ数
max_size_bytes          = 524_288_000     # バイト単位の整数 (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # std::time::Duration テーブル（30 日）
statistics_driven       = true            # コストの高いクエリのみキャッシュする
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="検証パラメータのスコープ規律"}
このセクションの各チューニング項目は、検証層内の特定のスコープ（プロセス全体、コンテキスト単位、またはクエリ単位）に配線されています。この対応関係は互換ではないため、誤ったスコープにパラメータを割り当てると暗黙のうちに無効になることがあります。検証器はキーごとに正しいスコープを選択し、マニフェストが公開するすべてのノブは[検証 → ソルバーチューニング → パラメータスコープ規律](/ja/docs/verification/solver-tuning#parameter-scope-discipline)の運用マニュアルに文書化されています。
:::

### まとめ: マニフェストが検証器に到達する仕組み {#recap-how-the-manifest-reaches-the-verifier}

`verum.toml` に値を設定したときの全体の連鎖は次のとおりです:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← 検証作業の前に 1 回だけ実行
    ↓ (verum_smt::config::effective)
サブシステムコンストラクタ (QuantifierEliminator::new, StaticVerifier,
                            SeparationLogic::new, SepLogicEncoder::new)
    ↓ (検証器メソッドが参照)
内部検証エンジン設定
    ↓ (新しいクエリコンテキストごとに呼び出し単位で配線)
クエリ単位の検証器パラメータ
```

`Default::default()` は意図的に登録済み設定を経由**しません**。`new()` コンストラクタのみがそれを参照します。そのため、他の場所にどのようなマニフェストがあっても、リテラルなデフォルト値を要求するテストや呼び出し元はそのままデフォルト値を受け取ります。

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

ネイティブビルドでは、`[codegen]` の `debug_info` が選択したプロファイルの `debug` より優先されます。`debug_info` を省略すると、既定では `dev` でデバッグ情報が有効になり、`release` で無効になります。`none` で明示的に無効にできます。`line` と `full` はどちらも同じ LLVM デバッグ情報を有効にします。`debug_assertions` は独立した設定です。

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
property_seed    = "0x40bcc236d2644c70" # 任意の 64 ビット 16 進リプレイシード (-Z test.property_seed=<hex>)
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
use_lld           = true             # すべてのプラットフォームでデフォルト true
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

LLVM バックエンド設定および将来向けのネイティブビルドセクションです。コード生成によって実際に参照されるのは `[llvm]` のみであり、`[optimization]`、`[lto]`、`[pgo]`、および `[cross_compile]` はマニフェストローダーによってパースおよび検証されますが、ビルドパイプラインにはまだ配線されていません。

```toml
# 有効: LLVM バックエンドが参照
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # LLVM コード生成のターゲットトリプル
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # カンマ区切り、`+`/`-` 接頭辞付き

# 将来向け: パースおよび検証済み、コード生成には未配線
[optimization]
level    = 3           # 有効な制御手段: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # 有効な制御手段: [linker].lto = "thin" | "full" または --lto
mode    = "thin"

[pgo]
enabled      = true    # LLVM/MLIR バックエンドには未配線
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # 有効な制御手段: [llvm].target_triple または --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # 未配線
linker  = "clang"                               # 未配線
```

:::warning{title="将来向けセクション: [optimization]、[lto]、[pgo]、および [cross_compile]"}
マニフェストローダーは `[optimization]`、`[lto]`、`[pgo]`、および `[cross_compile]` をパースおよび検証しますが（デフォルト以外の値が存在する場合に診断ログを出力します）、これら 4 つのセクションはいずれも現在ビルドまたはリンカのパイプラインへ供給されていません。代わりに有効な制御手段を使用してください。

- **ターゲットトリプル / クロスコンパイル:** `[llvm].target_triple` または `--target <TRIPLE>`（[インストール → Verum プログラムのクロスコンパイル](/ja/docs/getting-started/installation#cross-compiling-verum-programs)を参照）。
- **最適化レベル:** `[profile.<dev|release>].opt_level`。既定値は `dev` で `0`、`release` で `3` です。`debug_assertions` を省略すると、デバッグアサーションはレベル `0` でのみ有効になります。
- **LTO:** `[linker].lto = "thin" | "full"`（または `[profile.release.linker].lto`）、あるいは `--lto thin|full`。
- **PGO、カスタム sysroot、およびカスタムリンカドライバ:** `[linker].extra_flags` またはシステムリンカへプラットフォームフラグを直接渡してください。
:::

有効なマニフェスト制御と CLI の同等オプション（ビルド時）:

| 有効な TOML フィールド | CLI フラグ |
|-------------------|----------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` はこのプロファイルを選択します。`opt_level` に `0` を含む値を明示すると、その値を維持します。 |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| 生成物の出力 | `--emit-asm`、`--emit-llvm`、`--emit-bc`、`--emit-types`、`--emit-vbc` |

現在のビルドに対しては、CLI フラグが**常に**有効なマニフェスト制御より優先されます。`Verum.toml` の値はプロジェクトのベースラインを記述するものです。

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

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

完全なスキーマ、すべての設定ノブ、各プリセットおよび優先順位スタックについては、**[リファレンス → Lint 設定](/ja/docs/reference/lint-configuration)** を参照してください。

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

`verum config show` はコマンドラインオプションを適用してから `verum.toml` を検証します。`debug_info` が明示されている場合は、`-Z codegen.debug_info=<MODE>` による上書きも反映した値を表示します。指定がなければ `[profile.dev].debug` を参照し、`true` なら `line`、`false` なら `none` を表示します。JSON のフィールドは `features.codegen.debug_info` です。

## 関連項目 {#see-also}

- **[Cog パッケージ](/ja/docs/tooling/cog-packages)** — 配布の仕組み。
- **[ビルドシステム](/ja/docs/tooling/build-system)** — マニフェストがコンパイラをどのように駆動するか。
- **[CLI コマンド](/ja/docs/reference/cli-commands)** — これらの設定を消費する `verum` サブコマンド。
