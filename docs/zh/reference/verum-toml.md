---
sidebar_position: 6
title: Verum.toml
description: "Verum 文档：Verum.toml。"
locale: "zh"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/zh/docs/reference/verum-toml"
---

# `Verum.toml` — 清单参考 {#verum-toml-manifest-reference}

标准的项目清单文件为 `Verum.toml`。CLI 也会读取旧式小写拼写 `verum.toml`，当两者同时存在时优先使用规范文件。项目脚手架目前仍会写入小写拼写。每个项目请仅保留一个清单文件。

本页描述宿主 CLI 使用的 schema。Verum 侧的
[`core.cog.manifest` API](/zh/docs/stdlib/cog#manifest) 拥有独立的 schema，并非宿主 CLI 所使用的解析器。

## 快速开始 {#quick-start}

在项目 `Verum.toml` 清单文件旁，用 Verum 代码建模开发与发布配置档设置：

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

## 最小示例 {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — 包标识信息 {#cog-package-identity}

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

`[cog]` 节仅用于元数据。`edition`、`profile`、`rust-min`、`readme`、`documentation` 和 `verification` **不是**可识别的字段——对应概念位于下文各节中。

## `[language]` — 语言配置档 {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| 配置档 | Unsafe | 依赖类型 | 目标受众 |
|--------|--------|----------|----------|
| `application`（默认） | ✗ | 可选启用 | 约 80% 的用户——禁止 `unsafe`，使用精化类型 + 运行时检查 |
| `systems`               | ✓ | ✓ | 分配器、驱动程序、操作系统代码 |
| `research`              | ✗ | ✓ + 强制验证 | 以证明为主的代码（形式化证明，无 `unsafe`） |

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

注意此处的**下划线**拼写：`dev_dependencies`，而不是 `dev-dependencies`。

详细依赖项字段：`version`、`path`、`git`、`branch`、`tag`、`rev`、`features`、`optional` 和 `default-features`（别名 `default_features`）。未知字段会被拒绝，包括 `ipfs`、`registry`、`package` 和 `workspace`。

若用于源码发布，`[dependencies]` 中的每一项都需要显式且有效的版本约束。详细条目会保留特性列表（feature list）以及两个布尔选项。即使存在版本号，来源字段（`path`、`git`、`branch`、`tag`、`rev`）也会被拒绝；发布过程不会重写这些字段。显式的 `"*"` 会被接受，而缺少版本号则会报错。参见[Cog 包](/zh/docs/tooling/cog-packages#dependencies)。

### 版本约束 {#version-requirements}

发布时可使用 Cargo 版本约束语法。

- `"1.4"` — `^1.4`（`>= 1.4.0, < 2.0.0`）。
- `"=1.4.2"` — 精确匹配 1.4.2。
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`。
- `">=1.4, <2.0"` — 显式范围。
- `0` 和 `^0` 允许稳定的 `0.x` 版本。`^0.0` 允许稳定的 `0.0.x` 版本。

请单独使用 通配符（`*`、`x` 或 `X`），或指定最多 32 个逗号分隔的比较条件。所有条件均须满足。运算符和逗号两侧可有 ASCII 空格。空字符串、`||` 和 `>=1.4 <2.0` 均无效。参见[预发布版匹配规则](/zh/docs/stdlib/base#version-requirements)。

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

CLI 支持 `verum build --features gpu` 和 `--all-features`。发布流程会保留特性声明与依赖选项。消费端对可选依赖、默认特性以及传递性特性统一的激活尚未完全集成；声明这些字段并不保证所有依赖边都会被正确选择。

## `[build]` — 基本构建设置 {#build-basic-build-settings}

```toml
[build]
# 有效设置
windows_subsystem = "console"        # console | gui（仅限 Windows PE；CLI --windows-subsystem 覆盖此项）
strict_codegen    = false            # 将缺陷类宽容跳过提升为硬性错误（--strict-codegen 覆盖此项）

# 前瞻性设置（会被解析和校验，但尚未接入构建管线）
target            = "native"         # 有效控制项：[llvm].target_triple 或 CLI --target
opt_level         = 2                # 有效控制项：[profile.<dev|release>].opt_level
incremental       = true             # 前瞻性
lto               = false            # 有效控制项：[linker].lto 或 CLI --lto
codegen_units     = 16               # 前瞻性
panic             = "unwind"         # 前瞻性（unwind | abort）
```

:::note{title="有效与前瞻性 [build] 字段"}
`[build]` 下仅 `windows_subsystem` 与 `strict_codegen` 已接入构建管线。其余字段（`target`、`opt_level`、`incremental`、`lto`、`codegen_units` 和 `panic`）会由清单加载器解析与校验，并在设置为非默认值时发出一条调试诊断信息，但目前尚不影响代码生成。请使用 `[llvm].target_triple` / `--target`、`[profile.<dev|release>].opt_level` 以及 `[linker].lto` / `--lto` 进行有效控制。
:::

`windows_subsystem` 控制 Windows PE 可执行文件在启动时是否分配控制台窗口（`/SUBSYSTEM:CONSOLE` 对比 `/SUBSYSTEM:WINDOWS`），在非 Windows 目标上会被忽略。优先级顺序为：`--windows-subsystem`、`[build].windows_subsystem`、`fn main` 上的源码级 `@gui` / `@console` 属性，最后默认为 `console`。

`strict_codegen = true` 会将 VBC 降级期间的缺陷类宽容跳过提升为硬性构建错误，同时保持对不可约简跳过的容忍。优先级顺序为：`VERUM_STRICT_CODEGEN=1`、`--strict-codegen`、`[build].strict_codegen`，最后默认为 `false`。

## `[profile.dev]`、`[profile.release]`、`[profile.test]`、`[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

按构建配置档进行的覆盖设置。共有四个子表——`[profile.dev]`、`[profile.release]`、`[profile.test]` 与 `[profile.bench]`——每个子表均包含相同的十个可选键：

```toml
[profile.release]
tier             = "1"               # "0" 解释器 | "1" AOT（接受别名）
verification     = "certified"       # 参见下方“验证级别”表
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # 省略则由编译器自行选择
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` 接受字符串 `"0"`、`"interpreter"`、`"interp"` 表示解释器模式，以及 `"1"`、`"aot"`、`"release"`、`"native"` 表示 AOT（预先编译）模式。`cbgr_checks` 采用短横线命名法（kebab-case），与[三层引用模型](/zh/docs/language/cbgr)对应：`optimized` 允许逃逸分析消除其可证明安全的检查，`proven` 仅检查无法证明的部分，而 `audit-points` 将检查限制在边界点。每个键和每个子表均为可选；省略 `[profile.release]` 时将回退至编译器的发布默认配置。

### 验证级别——十三级策略阶梯 {#verification-levels-fourteen-strategy-ladder}

每个 `[profile.*]` 子表中的 `verification` 字段接受十四个小写字符串之一：文法允许的十三种验证策略，加上仅用于工具侧的 `none` 哨兵值。这些策略按严格单调的 ν-序数阶梯排列，因此升级提升始终只在一个方向上检查（宽松 → 严格）。

由于 `VerificationLevel` 按小写变体名称（不含下划线）反序列化，`[profile.*].verification` 中的三个多词策略拼写不带下划线（`complexitytyped`、`coherentstatic`、`coherentruntime`），而源码级的 `@verify(...)` 属性则使用文法中的下划线拼写（`complexity_typed`、`coherent_static`、`coherent_runtime`）。`[verify].default_strategy` 会校验其值是否为九种求解器/验证策略之一（`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`），并拒绝 `complexity_typed`、`coherent_static`、`coherent_runtime` 和 `coherent`。

| `[profile.*].verification` | `@verify(...)` 拼写 | ν-序数 | 策略 | 适用场景 |
|----------------------------|---------------------|:------:|------|----------|
| `none` | *(仅限工具侧)* | — | 未检查（仅限工具侧哨兵值——不对应任何 `@verify(...)` 属性） | 永不自动选择；仅通过显式覆盖启用。 |
| `runtime` | `runtime` | 0 | 运行时断言；无形式化证明 | `application` 配置档的默认值。 |
| `static` | `static` | 1 | 数据流 + CBGR（基于能力与代际的引用） | 无需 SMT 即可平凡判定的精化类型。 |
| `fast` | `fast` | 2 | 缩短超时的能力路由器（≤ 100 ms / 目标） | 可容忍 UNKNOWN；适用于迭代开发。 |
| `complexitytyped` | `complexity_typed` | < ω (n) | 有界算术验证（V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀）；多项式时间；CI ≤ 30 s | 密码协议、实时系统、嵌入式系统。 |
| `formal` | `formal` | ω | 完整 SMT 验证（默认策略） | `research` 配置档 `dev` 的默认值。 |
| `proof` | `proof` | ω + 1 | 用户策略块 + 证明内核复检（强于 SMT；支持归纳法） | 定理 / 基础引理。 |
| `thorough` | `thorough` | ω · 2 | 延长超时的组合竞争；强制要求 `decreases` / `invariant` / `frame` | 捕获缺失的规范约束。 |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + 跨求解器一致：两个适配器必须同时返回 UNSAT | 出现分歧时返回 UNKNOWN。 |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + 证书物化 + 多格式导出 | `research` 配置档 `release` 的默认值；导出 `.verum-cert`（Coq / Lean / Dedukti / Metamath）所必需。 |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | 弱操作一致性——α-证书 + 符号 ε-断言；复杂度为 `\|P\|·\|φ\|` 的多项式级别；CI ≤ 60 s | 需要一致性的代码的生产环境回退选项。 |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | 混合操作一致性——α-证书 + 运行时 ε-监控器；受迹长度约束；CI ≤ 5 min | 混合一致性；可接受运行时监控。 |
| `coherent` | `coherent` | ω · 2 + 5 | 严格操作一致性——α/ε 双向检查；单指数级别；CI ≤ 30 min | 要求完整操作一致性的安全关键代码。 |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | 逆向证明搜索（合成）；空洞由能力路由器分派的 SyGuS 适配器填充 | 代价无界——仅限显式启用。 |

**方向** — 在以 `@verify(runtime)` 编译的函数上下文中标注 `@verify(proof)` 总是被接受的（宽松 → 严格，按 ν-序数单调递增）。反之则需要重新证明，并会被级别推断遍拒绝。

完整的 ν-坐标排序、能力路由器分派表以及各策略的代价与完备性权衡，请参阅[渐进式验证](/zh/docs/verification/gradual-verification)。

## `[verify]` — 形式化验证 {#verify-formal-verification}

```toml
[verify]
# 基本行为
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # 写入 .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # 前瞻性：已解析并校验，尚未接入管线

# 预算 / 性能分析旋钮 — 工作流请参阅 `docs/verification/performance.md` 与
# `docs/verification/cli-workflow.md`。
total_budget            = "120s"          # 超过此挂钟时间则构建失败
slow_threshold          = "5s"            # 标记慢于此阈值的函数
profile_slow_functions  = true            # 传入 --profile 时启用性能分析器
profile_threshold       = "1s"            # 仅分析超过此阈值的函数

# 磁盘缓存
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # 驱逐超过此期限的条目

# 共享 CI 缓存 — S3 或 Redis，跨运行读写证明。
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# 前瞻性按模块覆盖（已解析并校验，尚未接入分派管线）。
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# 命名配置档 — 通过 `verum verify --verify-profile <name>` 选择。
# 有效继承优先级：CLI 标志 > 配置档 > [verify] > 默认值。
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="前瞻性 [verify] 字段"}
`[verify.modules."<path>"]` 与 `[verify].fail_on_divergence` 会由清单加载器解析与校验（在设置时会输出一条调试跟踪日志），但尚未接入验证分派管线。`[verify.profiles.<name>]` 下的命名配置档、`default_strategy`、`solver_timeout_ms`、`enable_telemetry`、`persist_stats` 以及 `[verify.solver.*]` 均为有效配置。
:::

各策略的超时倍率：`fast 0.3×`、`thorough 2×`、`certified 3×`、`synthesize 5×`。

有效优先级（从高到低）：

1. CLI 标志（`--solver`、`--timeout`、`--budget`、`--distributed-cache` 等）。
2. 若设置了 `--verify-profile <name>`，则使用对应的活动 `[verify.profiles.<name>]`。
3. 顶层 `[verify]`。
4. 内置默认值。

*(保留的 `[verify.modules."module.path"]` 表会被解析，但在分派过程中尚未被读取。)*

人类可读的时长格式：`s`、`m`、`h`、`d` 后缀（或裸整数 = 秒）。

### `[verify.solver]` — 验证引擎调优 {#verify-solver-verification-engine-tuning}

面向 Verum 形式化验证各子系统（量词消去、插值、静态边界消除、互模拟、分离逻辑、不可满足核心提取、优化、并行组合求解以及跨构建验证缓存）的求解器无关配置表。完整矩阵与参数作用域请参阅[架构 → SMT 集成 → 配置旋钮](/zh/docs/architecture/smt-integration#configuration-knobs)。底层求解器引擎属于编译器内部实现，不通过特定于厂商的清单节进行配置。

:::info{title="此处的键名拼写错误会直接报错，而非被默默忽略"}
`[verify.solver]` 及其子表在反序列化时启用了 `deny_unknown_fields`。若写成 `[verify.solver.sep-logic]`（连字符）或 `max_unfoldng_depth`，将会直接导致清单解析失败并指出错误字段，而不会被静默丢弃。

有两点推论值得注意：

* **允许部分配置表。** 每个字段都有默认值，因此 `[verify.solver.qe] simplify_level = 0` 会让该表的其余六个键——以及兄弟配置表——保持原样。
* **配置值会在早期一次性读取。** `verum build` 和 `verum verify` 会在任何验证工作开始之前安装这一配置块；验证层会拒绝后续重复安装，以免出现一个组件使用清单配置而另一个组件使用默认值的分裂状态。
:::

```toml
[verify.solver]
# 策略分派模式
backend                 = "auto"          # auto | portfolio | capability（别名：capability-based、smart）

# 量词消去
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
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased（PascalCase）
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # 若为 false，project_onto_shared 原样返回输入
max_projection_vars     = 100             # 当消去变量集超过此值时 MBI 中止

# 静态验证（边界消除）
[verify.solver.static]
timeout_ms              = 30_000          # 全局
constraint_timeout_ms   = 100             # 按约束
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# 互模拟
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid（PascalCase）

# 分离逻辑
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # 设为 false 可跳过残余计算（约减少 30% 编码器开销）

# 不可满足核心提取
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# 优化器（MaxSAT、Pareto）
[verify.solver.optimizer]
incremental             = true            # 若为 false，push/pop 为空操作
max_solutions           = 100             # Pareto 前沿上限；该字段类型为
                                          # `Maybe<usize>`，因此无法解析负哨兵值——
                                          # 省略该键即可使用默认值 100
                                          # (`unwrap_or(100)`)，而非无界
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box（PascalCase）

# 并行组合求解
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # 控制 enable_lemma_exchange 的总开关
enable_lemma_exchange   = true            # 仅当 enable_sharing 同为 true 时生效
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# 验证缓存（跨构建验证结果复用）
[verify.solver.cache]
max_size                = 2_000           # 条目数
max_size_bytes          = 524_288_000     # 整数字节数（u64）
ttl                     = { secs = 2_592_000, nanos = 0 } # std::time::Duration 表（30 天）
statistics_driven       = true            # 仅缓存高代价查询
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="验证参数作用域规范"}
本节中的每个可调参数都连接到验证层内的特定作用域（进程全局、按上下文或按查询）。这种映射不可互换——在错误的作用域设置参数可能会静默变成空操作。验证器会为每个键选择正确的作用域，而[验证 → 求解器调优 → 参数作用域规范](/zh/docs/verification/solver-tuning#parameter-scope-discipline)中的操作手册记录了清单所暴露的每一个配置项。
:::

### 回顾：清单配置如何传递至验证器 {#recap-how-the-manifest-reaches-the-verifier}

当你在 `verum.toml` 中设置一个值时，完整的传递链路如下：

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← 仅安装一次，早于任何验证工作
    ↓ (verum_smt::config::effective)
子系统构造函数 (QuantifierEliminator::new, StaticVerifier,
                SeparationLogic::new, SepLogicEncoder::new)
    ↓ (由验证器方法读取)
内部验证引擎配置
    ↓ (按次调用装配到每个新查询上下文)
按次查询的验证器参数
```

`Default::default()` 刻意**不会**经由已安装的配置进行重路由——只有 `new()` 构造函数会读取它。因此无论其他地方的清单如何配置，请求字面默认值的测试或调用方仍会获得原始默认值。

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

请提供不带 `/api/v1` 的注册表基础 URL；包管理命令会自动追加 API 路径。`publish`、`search` 和 `install` 会从当前活动清单中读取该设置。请显式设置此项，因为无项目模式与清单支持模式下的默认值不同。当清单无效时会直接报错，而不会回退选择备用注册表。发布工作流及其限制请参阅[Cog 包](/zh/docs/tooling/cog-packages#configure-a-registry)。

## 语言特性节 {#language-feature-sections}

九个正交的配置节分别控制各个子系统。每个字段都有合理的默认值；只需包含你希望更改的字段即可。

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # 可选启用；罕见且开销较高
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
async_worker_threads = 0             # 0 = 逻辑 CPU 数量
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = 操作系统默认值
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # 用于 @device(GPU) 代码的 MLIR 路径
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

原生构建时，`[codegen]` 中的 `debug_info` 优先于所选配置中的 `debug`。省略 `debug_info` 时，`dev` 默认启用调试信息，`release` 默认禁用调试信息。指定 `none` 可显式禁用。`line` 和 `full` 启用相同的 LLVM 调试信息。`debug_assertions` 独立生效。

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=运行时, 1=meta fn, 2+=多阶段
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

文件级命令（`check`、`build`、`run` 和 `verify`）会使用拥有该源文件的清单，然后再应用显式的 CLI 覆盖参数。它们使用与模块加载相同的项目边界：清单所在目录、其直接子目录以及其 `src` 目录树。即使命令从项目目录中启动，不相关的独立文件也会使用默认设置。

`unsafe_allowed = false` 同样适用于闭包、延迟工作（deferred work）以及嵌套声明内部。`ffi = false` 会拒绝外部声明；`ffi_boundary = "strict"` 会为未标注 `unsafe` 的外部声明发出警告，而 `"lenient"` 则会省略该警告。

较高的 `mls_level` 会在声明和已配置的上下文边界上启用密级分类检查。这并不构成跨调用图的信息流安全证明；请参阅[分类边界](/zh/docs/stdlib/security/capabilities#compiler-classification-annotations)。

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC 与 LLVM AOT 必须结果一致
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # 可选 64 位十六进制回放种子（-Z test.property_seed=<hex>）
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

用于 IDE 集成的调试适配器协议（DAP）配置。

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = 自动选择；在使用 --transport socket 时生效
show_erased_proofs = false
```

当 `dap_enabled = false` 时，`verum dap` 会拒绝启动。

## `[linker]` — 原生链接 {#linker-native-linking}

完整的链接器控制（由 `verum_compiler` 解析）：

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # 在所有平台上均默认为 true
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

按配置档作用域覆盖：

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`、`[optimization]`、`[lto]`、`[pgo]`、`[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

LLVM 后端配置与前瞻性原生构建节。仅有 `[llvm]` 会被代码生成主动使用；`[optimization]`、`[lto]`、`[pgo]` 和 `[cross_compile]` 会由清单加载器解析并校验，但尚未接入构建管线。

```toml
# 有效：由 LLVM 后端使用
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # LLVM 代码生成的目标三元组
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # 以逗号分隔，带 `+`/`-` 前缀

# 前瞻性：已解析并校验，尚未接入代码生成
[optimization]
level    = 3           # 有效控制项：[profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # 有效控制项：[linker].lto = "thin" | "full" 或 --lto
mode    = "thin"

[pgo]
enabled      = true    # 尚未接入 LLVM/MLIR 后端
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # 有效控制项：[llvm].target_triple 或 --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # 尚未接入
linker  = "clang"                               # 尚未接入
```

:::warning{title="前瞻性配置节：[optimization]、[lto]、[pgo] 与 [cross_compile]"}
清单加载器会解析并校验 `[optimization]`、`[lto]`、`[pgo]` 和 `[cross_compile]`（当存在非默认值时会记录一条诊断日志），但目前这四个配置节均未接入构建或链接管线。请改用以下有效控制项：

- **目标三元组 / 交叉编译：**`[llvm].target_triple` 或 `--target <TRIPLE>`（参见[安装 → 交叉编译 Verum 程序](/zh/docs/getting-started/installation#cross-compiling-verum-programs)）。
- **优化级别：**`[profile.<dev|release>].opt_level`。`dev` 的默认值为 `0`，`release` 的默认值为 `3`。省略 `debug_assertions` 时，仅在级别 `0` 启用调试断言。
- **LTO：**`[linker].lto = "thin" | "full"`（或 `[profile.release.linker].lto`）或者 `--lto thin|full`。
- **PGO、自定义 sysroot 与自定义链接器驱动：**通过 `[linker].extra_flags` 或直接向系统链接器传递平台标志。
:::

有效清单控制项及其 CLI 等效项（构建期）：

| 有效 TOML 字段 | CLI 标志 |
|----------------|----------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` 选择此配置，并保留显式指定的 `opt_level`，包括 `0`。 |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| 输出产物 | `--emit-asm`、`--emit-llvm`、`--emit-bc`、`--emit-types`、`--emit-vbc` |

对于当前构建，CLI 标志**始终覆盖**有效的清单控制项；`Verum.toml` 中的值描述项目基线。

## `[lint]` — 代码检查策略 {#lint-linter-policy}

`[lint]` 节驱动 `verum lint`。它支持按规则严重性、配置档、按文件覆盖、命名架构层、命名约定强制检查，以及 Verum 特有的精化类型 / 能力 / 上下文 / CBGR 层级 / 验证策略。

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

完整 schema、全部旋钮、所有预设以及优先级栈：
**[参考 → Lint 配置](/zh/docs/reference/lint-configuration)**。

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # 在行内显示 CBGR 层级 / 精化代价提示
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

自动生成。锁定所有传递依赖的精确版本。二进制项目应将其提交到版本控制；库项目则可选。

## CLI 覆盖（`-Z`） {#cli-overrides-z}

无需编辑文件，即可在命令行中覆盖任意清单值：

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

优先级（从低到高）：

1. 内置默认值
2. `verum.toml` 中的值
3. 高层 CLI 标志（`--tier`、`--no-cubical`、`--cbgr`、`--gpu`）
4. `-Z KEY=VALUE` 覆盖

无效的键会产生描述性错误并列出所有有效前缀。拼写错误会通过编辑距离触发“你是不是想输入……”提示。

## 检查与校验 {#inspecting-validating}

```bash
verum config show              # 人类可读的已解析特性集
verum config show --json       # 机器可读的 JSON
verum config validate          # 有效时退出码为 0，无效时返回非零并输出诊断信息
```

`verum config show` 应用命令行选项后验证 `verum.toml`。如果显式设置了 `debug_info`，命令会显示应用 `-Z codegen.debug_info=<MODE>` 覆盖后的值。未指定时，命令读取 `[profile.dev].debug`，值为 `true` 时显示 `line`，为 `false` 时显示 `none`。对应的 JSON 字段为 `features.codegen.debug_info`。

## 另请参阅 {#see-also}

- **[Cog 包](/zh/docs/tooling/cog-packages)** — 分发机制说明。
- **[构建系统](/zh/docs/tooling/build-system)** — 清单如何驱动编译器。
- **[CLI 命令](/zh/docs/reference/cli-commands)** — 使用这些设置的 `verum` 子命令。
