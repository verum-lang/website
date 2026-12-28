---
sidebar_position: 6
title: Verum.toml
description: "Verum 文件：Verum.toml。"
locale: "zh-tw"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/zh-tw/docs/reference/verum-toml"
---

# `Verum.toml` — 資訊清單參考 {#verum-toml-manifest-reference}

標準的專案資訊清單檔名為 `Verum.toml`。CLI 亦會讀取舊版小寫拼法 `verum.toml`，當兩者同時存在時會優先使用標準檔名。專案鷹架工具目前仍會建立小寫檔名。每個專案請維持單一資訊清單檔案。

本頁說明主機 CLI 所使用的結構描述。Verum 端的 [`core.cog.manifest` API](/zh-tw/docs/stdlib/cog#manifest) 採用獨立的結構描述，並非主機 CLI 所使用的剖析器。

## 快速開始 {#quick-start}

在 Verum 程式碼中為開發與發行設定檔建立模型，搭配專案的 `Verum.toml` 資訊清單使用：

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

## 最小範例 {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — 套件識別資訊 {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # 必填
version     = "0.1.0"                # 必填
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

`[cog]` 區段僅供中繼資料使用。`edition`、`profile`、`rust-min`、`readme`、`documentation` 與 `verification` **並非**可辨識欄位——對應概念皆位於以下各區段中。

## `[language]` — 語言設定檔 {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| 設定檔 | Unsafe | 相依型別 | 目標對象 |
|--------|--------|----------|----------|
| `application`（預設） | ✗ | 選擇性啟用 | 約 80% 使用者——無 `unsafe`，精化型別 + 執行期檢查 |
| `systems`               | ✓ | ✓ | 配置器、驅動程式、作業系統程式碼 |
| `research`              | ✗ | ✓ + 強制驗證 | 高度仰賴證明的程式碼（形式化證明、無 `unsafe`） |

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

請注意使用**底線**拼寫：`dev_dependencies`，而非 `dev-dependencies`。

詳細相依性欄位包含：`version`、`path`、`git`、`branch`、`tag`、`rev`、`features`、`optional` 與 `default-features`（別名 `default_features`）。未知欄位將被拒絕，包含 `ipfs`、`registry`、`package` 與 `workspace`。

若要進行原始碼發佈，`[dependencies]` 中的每個項目皆須提供明確且有效的版本需求。詳細項目會保留功能清單與兩個布林選項。即使同時指定了版本，來源欄位（`path`、`git`、`branch`、`tag`、`rev`）仍會被拒絕；發佈流程不會改寫這些欄位。明確的 `"*"` 會被接受，但缺少版本則會報錯。請參閱[Cog 套件](/zh-tw/docs/tooling/cog-packages#dependencies)。

### 版本需求 {#version-requirements}

發佈流程接受與 Cargo 相容的版本需求。

- `"1.4"` — `^1.4`（`>= 1.4.0, < 2.0.0`）。
- `"=1.4.2"` — 精確符合 1.4.2。
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`。
- `">=1.4, <2.0"` — 明確範圍。
- `0` 與 `^0` 接受穩定的 `0.x` 版本。`^0.0` 接受穩定的 `0.0.x` 版本。

可指定單一萬用字元（`*`、`x` 或 `X`），或最多 32 個以逗號分隔的比較條件。所有比較條件必須同時成立。運算子與逗號周圍允許 ASCII 空格。空字串、`||` 以及 `>=1.4 <2.0` 皆為無效寫法。請參閱[先行版本比對](/zh-tw/docs/stdlib/base#version-requirements)。

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

CLI 接受 `verum build --features gpu` 與 `--all-features`。發佈流程會保留功能宣告與相依性選項。然而，消費端對選擇性相依性、預設功能與遞移功能統一化的啟用機制尚未完全整合；宣告這些欄位並不保證所有相依邊都會被正確選取。

## `[build]` — 基本建置設定 {#build-basic-build-settings}

```toml
[build]
# 現行有效設定
windows_subsystem = "console"        # console | gui（僅限 Windows PE；CLI --windows-subsystem 可覆寫）
strict_codegen    = false            # 將錯誤等級的寬容略過升級為硬性錯誤（--strict-codegen 可覆寫）

# 前瞻性設定（會剖析與驗證，但尚未接線至建置管線）
target            = "native"         # 有效控制項：[llvm].target_triple 或 CLI --target
opt_level         = 2                # 有效控制項：[profile.<dev|release>].opt_level
incremental       = true             # 前瞻性欄位
lto               = false            # 有效控制項：[linker].lto 或 CLI --lto
codegen_units     = 16               # 前瞻性欄位
panic             = "unwind"         # 前瞻性欄位（unwind | abort）
```

:::note{title="現行與前瞻性的 [build] 欄位"}
`[build]` 區段中僅有 `windows_subsystem` 與 `strict_codegen` 已接線至建置管線。其餘欄位（`target`、`opt_level`、`incremental`、`lto`、`codegen_units` 與 `panic`）雖會由資訊清單載入器剖析並驗證，並在設為非預設值時發出除錯診斷訊息，但目前尚未影響程式碼產生。如需實際生效的控制項，請改用 `[llvm].target_triple` / `--target`、`[profile.<dev|release>].opt_level`，以及 `[linker].lto` / `--lto`。
:::

`windows_subsystem` 控制 Windows PE 可執行檔在啟動時是否配置主控台視窗（`/SUBSYSTEM:CONSOLE` 與 `/SUBSYSTEM:WINDOWS`），在非 Windows 目標上會被忽略。優先順序為 `--windows-subsystem`，其次為 `[build].windows_subsystem`，接著為 `fn main` 上的原始碼層級 `@gui` / `@console` 屬性，最後預設為 `console`。

`strict_codegen = true` 會將 VBC（Verum 位元組碼）降階期間屬於錯誤等級的寬容略過升級為硬性建置錯誤，同時仍容許不可簡化的略過項目。優先順序為 `VERUM_STRICT_CODEGEN=1`，其次為 `--strict-codegen`，接著為 `[build].strict_codegen`，最後為 `false`。

## `[profile.dev]`、`[profile.release]`、`[profile.test]`、`[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

依建置設定檔覆寫設定。共有四個子表——`[profile.dev]`、`[profile.release]`、`[profile.test]` 與 `[profile.bench]`——各自帶有相同的十個選擇性鍵值：

```toml
[profile.release]
tier             = "1"               # "0" 直譯器 | "1" AOT（接受別名）
verification     = "certified"       # 請見下方「驗證層級」表格
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # 省略則交由編譯器決定
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` 接受字串 `"0"`、`"interpreter"`、`"interp"` 表示直譯器模式，以及 `"1"`、`"aot"`、`"release"`、`"native"` 表示 AOT 模式。`cbgr_checks` 採用 kebab-case 命名，對應[三層參考模型](/zh-tw/docs/language/cbgr)：`optimized` 允許逃逸分析省略已證明安全的檢查、`proven` 僅檢查無法證明的項目，而 `audit-points` 則將檢查限制於邊界點。每個鍵值與每個子表皆為選擇性；若省略 `[profile.release]`，則退回編譯器的預設 release 設定。

### 驗證層級 — 十三種策略階梯 {#verification-levels-fourteen-strategy-ladder}

每個 `[profile.*]` 子表的 `verification` 欄位接受十四個小寫字串之一：包含文法所允許的十三種驗證策略，加上僅供工具端使用的 `none` 哨兵值。策略排列於嚴格單調遞增的 ν-序數階梯上，因此策略提升始終只朝單一方向檢查（寬鬆 → 嚴格）。

由於 `VerificationLevel` 反序列化時採用不含底線的小寫變體名稱，`[profile.*].verification` 會以無底線形式拼寫三種多字組策略（`complexitytyped`、`coherentstatic`、`coherentruntime`），而原始碼層級的 `@verify(...)` 屬性則使用文法中帶底線的拼寫（`complexity_typed`、`coherent_static`、`coherent_runtime`）。`[verify].default_strategy` 會依據九種求解器／驗證策略（`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`）進行驗證，並拒絕 `complexity_typed`、`coherent_static`、`coherent_runtime` 與 `coherent`。

| `[profile.*].verification` | `@verify(...)` 拼寫 | ν-序數 | 策略 | 適用時機 |
|----------------------------|---------------------|:------:|------|----------|
| `none` | *（僅限工具端）* | — | 不檢查（僅限工具端哨兵值——不對應 `@verify(...)` 屬性） | 永遠不會自動選取；僅供明確覆寫時使用。 |
| `runtime` | `runtime` | 0 | 執行期斷言；無形式化證明 | `application` 設定檔的預設值。 |
| `static` | `static` | 1 | 資料流 + CBGR（基於權能與世代的參考） | 無需 SMT 即可輕鬆判定的精化型別。 |
| `fast` | `fast` | 2 | 具縮減逾時上限（≤ 100 ms / 目標）的能力路由器 | 可容忍 UNKNOWN；適合反覆疊代開發。 |
| `complexitytyped` | `complexity_typed` | < ω (n) | 有界算術驗證（V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀）；多項式時間；CI ≤ 30 秒 | 密碼學協定、即時系統、嵌入式系統。 |
| `formal` | `formal` | ω | 完整 SMT 驗證（預設策略） | `research` 設定檔的預設 `dev` 設定。 |
| `proof` | `proof` | ω + 1 | 使用者策略區塊 + 核心重新檢查（涵蓋 SMT；允許歸納法） | 定理 / 基礎引理。 |
| `thorough` | `thorough` | ω · 2 | 延長逾時的組合競速；強制要求 `decreases` / `invariant` / `frame` | 捕捉遺漏的規格。 |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + 跨求解器一致性：兩個配接器必須同時傳回 UNSAT | 不一致時傳回 UNKNOWN。 |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + 證明書具體化 + 多格式匯出 | `research` 設定檔的預設 `release` 設定；`.verum-cert` 匯出（Coq / Lean / Dedukti / Metamath）所需。 |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | 弱操作連貫性——α-cert + 符號 ε-主張；複雜度為 `\|P\|·\|φ\|` 的多項式；CI ≤ 60 秒 | 需要連貫性之程式碼的正式環境備援方案。 |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | 混合式操作連貫性——α-cert + 執行期 ε-監控器；追蹤有界；CI ≤ 5 分鐘 | 混合式連貫性；可接受執行期監控。 |
| `coherent` | `coherent` | ω · 2 + 5 | 嚴格操作連貫性——α/ε 雙向檢查；單指數複雜度；CI ≤ 30 分鐘 | 需要完整操作連貫性的關鍵安全程式碼。 |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | 反向證明搜尋（程式合成）；由能力路由器派送的 SyGuS 配接器填補孔洞 | 成本無上限——僅供明確選擇性啟用。 |

**方向性** — 在以 `@verify(runtime)` 編譯的函式上標註 `@verify(proof)` 一律會被接受（寬鬆 → 嚴格，依 ν-序數單調遞增）。反向操作則需重新證明，並會遭層級推論階段拒絕。

請參閱[漸進式驗證](/zh-tw/docs/verification/gradual-verification)，以了解完整的 ν-座標排序、能力路由器派送表，以及各策略的成本與完備性權衡。

## `[verify]` — 形式化驗證 {#verify-formal-verification}

```toml
[verify]
# 基本行為
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # 寫入 .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # 前瞻性欄位：會剖析與驗證，但尚未接線

# 預算 / 剖析調整參數——工作流程請見 `docs/verification/performance.md` 與
# `docs/verification/cli-workflow.md`。
total_budget            = "120s"          # 超過此牆上時間即建置失敗
slow_threshold          = "5s"            # 標記執行時間超過此值的函式
profile_slow_functions  = true            # 提供 --profile 時啟用剖析器
profile_threshold       = "1s"            # 僅剖析執行時間超過此值的函式

# 磁碟快取
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # 逐出早於此期限的項目

# 共用 CI 快取——S3 或 Redis，跨次執行讀寫證明。
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# 前瞻性依模組覆寫（會剖析與驗證，但尚未接線至派送流程）。
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# 具名設定檔——透過 `verum verify --verify-profile <name>` 選取。
# 現行繼承順序：CLI 旗標 > 設定檔 > [verify] > 預設值。
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="前瞻性 [verify] 欄位"}
`[verify.modules."<path>"]` 與 `[verify].fail_on_divergence` 會由資訊清單載入器剖析並驗證（設定時會發出除錯追蹤訊息），但尚未接線至驗證派送管線。`[verify.profiles.<name>]` 底下的具名設定檔、`default_strategy`、`solver_timeout_ms`、`enable_telemetry`、`persist_stats` 與 `[verify.solver.*]` 皆已實際生效。
:::

各策略的逾時乘數：`fast 0.3×`、`thorough 2×`、`certified 3×`、`synthesize 5×`。

現行優先順序（最高 → 最低）：

1. CLI 旗標（`--solver`、`--timeout`、`--budget`、`--distributed-cache` 等）。
2. 若有設定 `--verify-profile <name>`，則套用對應的 `[verify.profiles.<name>]`。
3. 頂層 `[verify]`。
4. 內建預設值。

*（保留的 `[verify.modules."module.path"]` 資料表會進行剖析，但派送期間尚未採用。）*

人類可讀的時間長度單位支援 `s`、`m`、`h`、`d` 後綴（或裸整數代表秒數）。

### `[verify.solver]` — 驗證引擎調校 {#verify-solver-verification-engine-tuning}

針對 Verum 形式化驗證子系統（量詞消去、插值、靜態邊界消去、雙模擬、分離邏輯、不可滿足核心擷取、最佳化、平行組合與跨建置驗證快取）的求解器無關設定表。完整矩陣與參數作用域請參閱[架構 → SMT 整合 → 設定調整參數](/zh-tw/docs/architecture/smt-integration#configuration-knobs)。底層求解器引擎屬於編譯器內部實作，不透過特定廠商的資訊清單區段進行設定。

:::info{title="此處若拼錯鍵名會直接報錯，而非靜默忽略"}
`[verify.solver]` 及其子表在反序列化時啟用了 `deny_unknown_fields`。若誤寫為 `[verify.solver.sep-logic]`（使用連字號）或 `max_unfoldng_depth`，資訊清單剖析會直接失敗並點出錯誤鍵名，而不會靜默捨棄。

有兩項連帶影響值得注意：

* **允許部分填寫資料表。** 每個欄位皆有預設值，因此只寫 `[verify.solver.qe] simplify_level = 0` 時，該表其餘六個鍵值以及同層子表都會維持原狀不變。
* **數值僅於早期讀取一次。** `verum build` 與 `verum verify` 會在任何驗證作業開始前安裝此區塊；驗證層會拒絕後續的重複安裝，以免一個元件依照資訊清單執行而另一個元件使用預設值。
:::

```toml
[verify.solver]
# 策略派送模式
backend                 = "auto"          # auto | portfolio | capability（別名：capability-based、smart）

# 量詞消去
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# 插值
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # 若為 false，project_onto_shared 會原樣傳回輸入
max_projection_vars     = 100             # 當消去集合超過此數時，MBI 會提前終止

# 靜態驗證（邊界消去）
[verify.solver.static]
timeout_ms              = 30_000          # 全域
constraint_timeout_ms   = 100             # 單一約束條件
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# 雙模擬
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# 分離邏輯
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # 設為 false 可跳過剩餘項計算（約減少 30% 編碼器負載）

# 不可滿足核心擷取
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# 最佳化器（MaxSAT、Pareto）
[verify.solver.optimizer]
incremental             = true            # 若為 false，push/pop 為無操作 (no-op)
max_solutions           = 100             # Pareto 前緣上限；此欄位為 `Maybe<usize>`，
                                          # 因此負數哨兵值無法剖析——若要使用預設值請省略該鍵，
                                          # 預設值為 100 (`unwrap_or(100)`)，而非無上限
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# 平行組合
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # enable_lemma_exchange 的上層總開關
enable_lemma_exchange   = true            # 僅當 enable_sharing 同為 true 時生效
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# 驗證快取（跨建置重用驗證結果）
[verify.solver.cache]
max_size                = 2_000           # 項目數
max_size_bytes          = 524_288_000     # 整數位元組數 (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # std::time::Duration 資料表（30 天）
statistics_driven       = true            # 僅快取高成本查詢
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="驗證參數作用域規範"}
本區段中的每個可調參數皆連接至驗證層內的特定作用域（行程全域、單一上下文或單一查詢）。這些映射關係不可互換——若在錯誤的作用域指派參數，可能會靜默無效。驗證器會為每個鍵選取正確的作用域，而[驗證 → 求解器調校 → 參數作用域規範](/zh-tw/docs/verification/solver-tuning#parameter-scope-discipline)的操作手冊已記錄資訊清單所公開的每一個調整參數。
:::

### 總結：資訊清單如何傳遞至驗證器 {#recap-how-the-manifest-reaches-the-verifier}

在 `verum.toml` 中設定數值時的完整傳遞鏈：

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← 僅執行一次，於任何驗證作業開始前
    ↓ (verum_smt::config::effective)
子系統建構函式 (QuantifierEliminator::new, StaticVerifier,
                SeparationLogic::new, SepLogicEncoder::new)
    ↓ (由驗證器方法查詢)
內部驗證引擎設定
    ↓ (在每個新查詢上下文上依呼叫逐一接線)
單一查詢驗證器參數
```

`Default::default()` 刻意不透過已安裝的設定重導——僅 `new()` 建構函式會參考它。因此，任何請求字面預設值的測試或呼叫端，無論他處的資訊清單如何設定，仍會取得原始預設值。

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

請提供登錄檔的基礎 URL，勿包含 `/api/v1`；套件指令會自動附加 API 路徑。`publish`、`search` 與 `install` 會從使用中的資訊清單讀取此設定。由於無專案與有資訊清單支援的預設值不同，請明確設定此項目。若資訊清單無效，系統將回報錯誤而不會自動改選備用登錄檔。發佈工作流程與其限制請參閱[Cog 套件](/zh-tw/docs/tooling/cog-packages#configure-a-registry)。

## 語言特性區段 {#language-feature-sections}

九個正交區段分別控制一個子系統。每個欄位皆有合理預設值；僅需包含您想變更的項目。

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # 選擇性啟用；罕用且成本高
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
async_worker_threads = 0             # 0 = 邏輯 CPU 數量
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = 作業系統預設值
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # 供 @device(GPU) 程式碼使用的 MLIR 路徑
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

原生建置時，`[codegen]` 中的 `debug_info` 優先於所選設定檔中的 `debug`。省略 `debug_info` 時，`dev` 預設啟用偵錯資訊，`release` 預設停用偵錯資訊。指定 `none` 可明確停用。`line` 和 `full` 啟用相同的 LLVM 偵錯資訊。`debug_assertions` 獨立生效。

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=執行期, 1=meta fn, 2+=多階段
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

檔案指令（`check`、`build`、`run` 與 `verify`）會使用擁有該原始碼檔案的資訊清單，接著再套用明確的 CLI 覆寫設定。它們採用與模組載入相同的專案邊界：資訊清單所在目錄、其直接子目錄及其 `src` 目錄樹。即使從專案目錄執行指令，無關的獨立檔案仍會使用預設設定。

`unsafe_allowed = false` 亦適用於閉包、延遲執行工作以及巢狀宣告內部。`ffi = false` 會拒絕外部宣告；`ffi_boundary = "strict"` 會在缺乏 `unsafe` 的外部宣告上發出警告，而 `"lenient"` 則省略該警告。

調高 `mls_level` 會在宣告與已設定的上下文邊界上啟用機密分類檢查。這並不構成跨呼叫圖的資訊流安全證明；請參閱[機密分類邊界](/zh-tw/docs/stdlib/security/capabilities#compiler-classification-annotations)。

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC 與 LLVM AOT 必須一致
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # 選擇性 64 位元十六進位重播種子 (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

供 IDE 整合使用的偵錯配接器協定 (DAP) 設定。

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = 自動選取；於 --transport socket 時使用
show_erased_proofs = false
```

當 `dap_enabled = false` 時，`verum dap` 會拒絕啟動。

## `[linker]` — 原生連結 {#linker-native-linking}

完整的連結器控制（由 `verum_compiler` 剖析）：

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # 在所有平台上預設皆為 true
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

依設定檔範圍覆寫：

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`、`[optimization]`、`[lto]`、`[pgo]`、`[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

LLVM 後端設定與前瞻性的原生建置區段。目前僅 `[llvm]` 會由程式碼產生實際讀取；`[optimization]`、`[lto]`、`[pgo]` 與 `[cross_compile]` 會由資訊清單載入器剖析並驗證，但尚未接線至建置管線。

```toml
# 現行有效：由 LLVM 後端讀取
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # LLVM 程式碼產生的目標三元組
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # 以逗號分隔，帶有 `+`/`-` 前綴

# 前瞻性：會剖析與驗證，但尚未接線至程式碼產生
[optimization]
level    = 3           # 有效控制項：[profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # 有效控制項：[linker].lto = "thin" | "full" 或 --lto
mode    = "thin"

[pgo]
enabled      = true    # 尚未接線至 LLVM/MLIR 後端
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # 有效控制項：[llvm].target_triple 或 --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # 尚未接線
linker  = "clang"                               # 尚未接線
```

:::warning{title="前瞻性區段：[optimization]、[lto]、[pgo] 與 [cross_compile]"}
資訊清單載入器會剖析並驗證 `[optimization]`、`[lto]`、`[pgo]` 與 `[cross_compile]`（在存在非預設值時記錄診斷訊息），但這四個區段目前皆未傳遞至建置或連結器管線。請改用以下實際生效的控制項：

- **目標三元組／交叉編譯：** `[llvm].target_triple` 或 `--target <TRIPLE>`（請參閱[安裝 → 交叉編譯 Verum 程式](/zh-tw/docs/getting-started/installation#cross-compiling-verum-programs)）。
- **最佳化層級：** `[profile.<dev|release>].opt_level`。`dev` 的預設值為 `0`，`release` 的預設值為 `3`。省略 `debug_assertions` 時，僅在層級 `0` 啟用偵錯斷言。
- **LTO：** `[linker].lto = "thin" | "full"`（或 `[profile.release.linker].lto`）或 `--lto thin|full`。
- **PGO、自訂 sysroot 與自訂連結器驅動程式：** 請直接透過 `[linker].extra_flags` 或系統連結器傳遞平台旗標。
:::

現行有效的資訊清單控制項及其 CLI 對應項目（建置時期）：

| 有效 TOML 欄位 | CLI 旗標 |
|----------------|----------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` 選擇此設定檔，並保留明確指定的 `opt_level`，包括 `0`。 |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| 輸出產物 | `--emit-asm`、`--emit-llvm`、`--emit-bc`、`--emit-types`、`--emit-vbc` |

在當前建置中，CLI 旗標**一律會覆寫**現行有效的資訊清單控制項；`Verum.toml` 中的數值則是描述專案的基準設定。

## `[lint]` — Linter 原則 {#lint-linter-policy}

`[lint]` 區段驅動 `verum lint`。它支援依規則設定嚴重性、設定檔、依檔案覆寫、具名架構分層、命名慣例強制檢查，以及 Verum 特有的精化型別 / 權能 / 上下文 / CBGR 層級 / 驗證原則。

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

完整結構描述、所有調整參數、所有預設組合及優先順序堆疊，請參閱：**[參考 → Lint 設定](/zh-tw/docs/reference/lint-configuration)**。

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # 在行內顯示 CBGR 層級 / 精化型別成本
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

自動產生。鎖定所有遞移相依性的精確版本。二進位制應用程式專案應提交至版本控制；程式庫專案則可視需要決定。

## CLI 覆寫（`-Z`） {#cli-overrides-z}

任何資訊清單數值皆可在命令列直接覆寫，無須修改檔案：

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

優先順序（低 → 高）：

1. 內建預設值
2. `verum.toml` 數值
3. 高階 CLI 旗標（`--tier`、`--no-cubical`、`--cbgr`、`--gpu`）
4. `-Z KEY=VALUE` 覆寫

無效的鍵名會產生列出所有有效前綴的描述性錯誤訊息。拼字錯誤則會透過編輯距離觸發「您是不是指（did you mean）」建議。

## 檢查與驗證 {#inspecting-validating}

```bash
verum config show              # 人類可讀的解析後特性集合
verum config show --json       # 機器可讀的 JSON
verum config validate          # 有效時回傳結束碼 0，無效時回傳非零並附帶診斷訊息
```

`verum config show` 套用命令列選項後驗證 `verum.toml`。如果明確設定了 `debug_info`，指令會顯示套用 `-Z codegen.debug_info=<MODE>` 覆寫後的值。未指定時，指令會讀取 `[profile.dev].debug`，值為 `true` 時顯示 `line`，為 `false` 時顯示 `none`。對應的 JSON 欄位為 `features.codegen.debug_info`。

## 延伸閱讀 {#see-also}

- **[Cog 套件](/zh-tw/docs/tooling/cog-packages)** — 發佈機制與套件散佈說明。
- **[建置系統](/zh-tw/docs/tooling/build-system)** — 資訊清單如何驅動編譯器。
- **[CLI 指令](/zh-tw/docs/reference/cli-commands)** — 使用這些設定的 `verum` 子指令。
