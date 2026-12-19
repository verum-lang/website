---
sidebar_position: 6
title: Verum.toml
description: "Verum 文档：Verum.toml。"
locale: "zh"
canonicalId: "reference/verum-toml"
canonicalSha256: "41db79294b2aa05e"
slug: "/zh/docs/reference/verum-toml"
---

# `Verum.toml` — 清单参考 {#verum-toml-manifest-reference}

标准的项目清单文件为 `Verum.toml`。CLI 也会读取旧式小写拼写 `verum.toml`，当两者同时存在时优先使用规范文件。项目脚手架目前仍会写入小写拼写。每个项目请仅保留一个清单文件。

本页描述宿主 CLI 使用的 schema。Verum 侧的
[`core.cog.manifest` API](/zh/docs/stdlib/cog#manifest) 拥有独立的 schema，并非宿主 CLI 所使用的解析器。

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
| `application`（默认） | — | 可选启用 | 约 80% 的用户——禁止 `unsafe`，使用精化类型 + 运行时检查 |
| `systems`               | ✓ | ✓ | 分配器、驱动程序、操作系统代码 |
| `research`              | ✓ | ✓ + 强制验证 | 以证明为主的代码 |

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

版本说明符遵循 SemVer：
- `"1.4"` — `^1.4`（`>= 1.4.0, < 2.0.0`）。
- `"=1.4.2"` — 精确匹配 1.4.2。
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`。
- `">=1.4, <2.0"` — 显式范围。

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
target        = "native"             # 或目标三元组
opt_level     = 2                    # 0-3
incremental   = true
lto           = false                # 此处为布尔值；策略配置请使用 [lto]
codegen_units = 16
panic         = "unwind"             # unwind | abort
```

## `[profile.dev]`、`[profile.release]`、`[profile.test]`、`[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

按构建配置档进行的覆盖设置。每个配置档包含：

```toml
[profile.release]
tier             = "1"               # "0" 解释器 | "1" AOT（接受别名）
verification     = "certified"       # 参见下方“验证级别”表
opt_level        = 3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1
cbgr_checks      = "optimized"       # all | optimized | proven
```

`tier` 接受字符串 `"0"`、`"interpreter"`、`"interp"` 表示解释器模式，以及 `"1"`、`"aot"`、`"release"`、`"native"` 表示 AOT（预先编译）模式。

### 验证级别——十四级策略阶梯 {#verification-levels-fourteen-strategy-ladder}

每个配置档中的 `verification` 字段（以及下文 `[verify]` 中的 `default_strategy`）接受十五个小写字符串之一：文法允许的十四种验证策略，加上仅用于工具侧的 `none` 哨兵值。这些策略按严格单调的 ν-序数阶梯排列，因此升级提升始终只在一个方向上检查（宽松 → 严格）。

| 值                   | ν-序数         | 策略                                                                                           | 适用场景 |
|----------------------|:--------------:|------------------------------------------------------------------------------------------------|----------|
| `none`               | —              | 未检查（仅限工具侧哨兵值——不对应任何 `@verify(...)` 属性）                                     | 永不自动选择；仅通过显式覆盖启用。 |
| `runtime`            | 0              | 运行时断言；无形式化证明                                                                       | `application` 配置档的默认值。 |
| `static`             | 1              | 数据流 + CBGR（基于能力与代际的引用）                                                          | 无需 SMT 即可平凡判定的精化类型。 |
| `fast`               | 2              | 缩短超时的能力路由器（≤ 100 ms / 目标）                                                        | 可容忍 UNKNOWN；适用于迭代开发。 |
| `complexity_typed`   | < ω (n)        | 有界算术验证（V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀）；多项式时间；CI ≤ 30 s                       | 密码协议、实时系统、嵌入式系统。 |
| `formal`             | ω              | 完整 SMT 验证（默认策略）                                                                      | `research` 配置档 `dev` 的默认值。 |
| `proof`              | ω + 1          | 用户策略块 + 证明内核复检（强于 SMT；支持归纳法）                                              | 定理 / 基础引理。 |
| `thorough`           | ω · 2          | 延长超时的组合竞争；强制要求 `decreases` / `invariant` / `frame`                               | 捕获缺失的规范约束。 |
| `reliable`           | ω · 2 + 1      | `thorough` + 跨求解器一致：两个适配器必须同时返回 UNSAT                                        | 出现分歧时返回 UNKNOWN。 |
| `certified`          | ω · 2 + 2      | `reliable` + 证书物化 + 多格式导出                                                             | `research` 配置档 `release` 的默认值；导出 `.verum-cert`（Coq / Lean / Dedukti / Metamath）所必需。 |
| `coherent_static`    | ω · 2 + 3      | 弱操作一致性——α-证书 + 符号 ε-断言；复杂度为 `\|P\|·\|φ\|` 的多项式级别；CI ≤ 60 s             | 需要一致性的代码的生产环境回退选项。 |
| `coherent_runtime`   | ω · 2 + 4      | 混合操作一致性——α-证书 + 运行时 ε-监控器；受迹长度约束；CI ≤ 5 min                             | 混合一致性；可接受运行时监控。 |
| `coherent`           | ω · 2 + 5      | 严格操作一致性——α/ε 双向检查；单指数级别；CI ≤ 30 min                                          | 要求完整操作一致性的安全关键代码。 |
| `synthesize`         | ≤ ω · 3 + 1    | 逆向证明搜索（合成）；空洞由能力路由器分派的 SyGuS 适配器填充                                  | 代价无界——仅限显式启用。 |
| `assume`             | —              | **不执行任何验证**——脱离阶梯的逃生通道                                                         | 通过 `verum audit --assumptions` 进行审计跟踪；仅当义务已在验证管线之外确立时使用。 |

**方向** — 在以 `@verify(runtime)` 编译的函数上下文中标注 `@verify(proof)` 总是被接受的（宽松 → 严格，按 ν-序数单调递增）。反之则需要重新证明，并会被级别推断遍拒绝。

完整的 ν-坐标排序、能力路由器分派表以及各策略的代价与完备性权衡，请参阅[渐进式验证](/zh/docs/verification/gradual-verification)。

## `[verify]` — 形式化验证 {#verify-formal-verification}

```toml
[verify]
# 基本行为
default_strategy      = "formal"          # runtime | static | formal | fast |
                                          # thorough | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # 写入 .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # certified + 跨验证器分歧 = 构建失败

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

# 按模块覆盖：作用域比顶层 [verify] 更窄。
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# 命名配置档 — 通过 `verum verify --verify-profile <name>` 选择。
# 继承优先级：CLI 标志 > 配置档 > [verify] > 默认值。
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000
fail_on_divergence      = true

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

各策略的超时倍率：`fast 0.3×`、`thorough 2×`、`certified 3×`、`synthesize 5×`。

优先级（从高到低）：

1. CLI 标志（`--solver`、`--timeout`、`--budget`、`--distributed-cache` 等）。
2. 若设置了 `--verify-profile <name>`，则使用对应的活动 `[verify.profiles.<name>]`。
3. `[verify.modules."module.path"]` 中的按模块覆盖（适用于位于该模块及其子模块中的函数）。
4. 顶层 `[verify]`。
5. 内置默认值。

人类可读的时长格式：`s`、`m`、`h`、`d` 后缀（或裸整数 = 秒）。

### `[verify.solver]` — 求解器调优 {#verify-solver-solver-tuning}

直接透传至后端配置（`Z3Config`、`Cvc5Config`）以及中间验证器配置——完整矩阵以及每项设置所触及的求解器适配器参数作用域，请参阅[架构 → SMT 集成 → 配置旋钮](/zh/docs/architecture/smt-integration#configuration-knobs)。

:::info{title="此处的键名拼写错误会直接报错，而非被默默忽略"}
`[verify.solver]` 及其子表在反序列化时启用了 `deny_unknown_fields`。若写成 `[verify.solver.sep-logic]`（连字符）或 `max_unfoldng_depth`，将会直接导致清单解析失败并指出错误字段，而不会被静默丢弃。

有两点推论值得注意：

* **允许部分配置表。** 每个字段都有默认值，因此 `[verify.solver.qe] simplify_level = 0` 会让该表的其余六个键——以及其他九个表——保持原样。
* **配置值会在早期一次性读取。** `verum build` 和 `verum verify` 会在任何验证工作开始之前安装这一配置块；求解器层会拒绝后续重复安装，以免出现一个组件使用清单配置而另一个组件使用默认值的分裂状态。

`verum_smt` 自身的 Rust 文档注释中出现了 `[smt]`、`[smt.fallback]`、`[smt.portfolio]` 和 `[smt.validation]`。它们并**不是**项目清单中的替代写法：那个加载器（`SmtConfig::from_toml_file`）读取的是独立文件，且仅由一个示例程序调用。在 `Verum.toml` 中，正确的配置表面是 `[verify.solver.*]`。
:::

```toml
[verify.solver]
# 求解器选择
backend                 = "auto"          # auto | auto | portfolio | capability_router

# Z3 上下文调优 — `verum_smt::z3_backend::Z3Config`
[verify.solver.z3]
enable_proofs           = true
minimize_cores          = true
enable_interpolation    = false
global_timeout_ms       = 30_000          # 上下文级上限 (Config::set_timeout_msec)
memory_limit_mb         = 8_192           # 进程全局 (set_global_param)
enable_mbqi             = true
enable_patterns         = true
random_seed             = 42              # 可复现性 (smt.random_seed)
auto_tactics            = true            # auto_config Config 参数

# cvc5 适配器调优 — `verum_smt::cvc5_backend::Cvc5Config`
# （此处曾重复了上方的 `[verify.solver.smt-backend]` 表头，
#  这会导致重复键错误：字段不同的两个后端不能共享同一个表）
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
verbosity               = 0               # 0–5，在 5 处饱和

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
strength                = "balanced"      # weakest | balanced | strongest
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
infinite_strategy       = "bounded_unfolding"  # coinduction | up_to | bounded_unfolding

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
method                  = "lexicographic" # lexicographic | pareto | independent | box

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

# 验证缓存（跨构建 SMT 结果复用）
[verify.solver.cache]
max_size                = 2_000           # 条目数
max_size_bytes          = "500MB"
ttl                     = "30d"
statistics_driven       = true            # 仅缓存高代价查询
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="求解器参数作用域规范"}
本节中的每个可调参数都连接到 SMT 层内的特定作用域（进程全局、按上下文或按查询）。这种映射不可互换——在错误的作用域设置参数可能会静默变成空操作。验证器会为每个键选择正确的作用域，而[验证 → 求解器调优 → 参数作用域规范](/zh/docs/verification/solver-tuning#parameter-scope-discipline)中的操作手册记录了清单所暴露的每一个配置项。
:::

### 回顾：清单配置如何传递至求解器 {#recap-how-the-manifest-reaches-the-solver}

当你在 `verum.toml` 中设置一个值时，完整的传递链路如下：

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← 仅安装一次，早于任何验证工作
    ↓ (verum_smt::config::effective)
子系统构造函数 (QuantifierEliminator::new, StaticVerifier,
                SeparationLogic::new, SepLogicEncoder::new)
    ↓ (由验证器方法读取)
后端配置 (verum_smt::z3_backend::Z3Config,
          verum_smt::cvc5_backend::Cvc5Config)
    ↓ (按次调用装配到每个新求解器实例)
适配器参数 / SMT-LIB 选项
```

`Default::default()` 刻意**不会**经由已安装的配置进行重路由——只有 `new()` 构造函数会读取它。因此无论其他地方的清单如何配置，请求字面默认值的测试或调用方仍会获得原始默认值。

本页的早期修订版曾声称已对链路中的每个字段完成“已设置但从未读取”的审计。那次审计实际衡量的是第一条箭头之后的路径，而没有检验第一条箭头本身——而恰恰是那第一条箭头当时并不存在。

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
use_lld           = true             # 在 Linux 上默认为 true，其他平台默认为 false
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

LLVM 后端精细调优。这些配置节让你可以在 `[build]` 所暴露设置之外进一步控制原生代码生成器。

```toml
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # 为 LLVM 覆盖 `[build].target`
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # 以逗号分隔，带 `+`/`-` 前缀

[optimization]
level    = 3           # 0–3，当你需要偏离 CLI 的 debug/release 映射时
size_opt = false       # 与 `[build].opt_level` 正交
inline   = true

[lto]
enabled = true
mode    = "thin"       # "thin"（快，中等收益）| "full"（慢，最大收益）

[pgo]
enabled      = true
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"
sysroot = "/opt/xcode-sdks/MacOSX.sdk"
linker  = "clang"
```

**`[cross_compile]` 会被解析并校验，但目前尚无任何逻辑将 `target` / `sysroot` / `linker` 接入工具链调用**——设置该节仅会被观测到（构建时会输出一条记录这些值的调试日志），除此之外不会产生任何效果。当前有效的交叉编译路径是 `[llvm].target_triple` 或 `--target` CLI 标志；`sysroot` 和 `linker` 尚无可用的清单等效项——请像对任何其他交叉编译工具链那样将它们传给你的系统链接器（参见[安装 → 交叉编译 Verum 程序](/zh/docs/getting-started/installation#cross-compiling-verum-programs)）。

CLI 等效项（构建期）：

| TOML 字段 | CLI 标志 |
|-----------|----------|
| `[build].target`、`[llvm].target_triple` | `--target TRIPLE` |
| `[optimization].level`、`[build].opt_level` | `--release`（= 3） |
| `[lto].enabled` + `[lto].mode` | `--lto thin\|full` |
| `[build].incremental` | `--timings` 在启用时触发报告 |
| 静态链接 | `--static-link` |
| 符号剥离 | `--strip` / `--strip-debug` |
| 输出产物 | `--emit-asm`、`--emit-llvm`、`--emit-bc`、`--emit-types`、`--emit-vbc` |

对于当前构建，CLI 标志**始终覆盖**清单配置；`verum.toml` 中的值描述项目基线。`[cross_compile]` 是例外——如上所述，它目前尚未传递到构建流程中。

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

完整 schema、全部旋钮、所有预设以及优先级栈：
**[参考 → Lint 配置](/zh/docs/reference/lint-configuration)**。

## `[profile]` — 按构建类型划分的编译设置 {#profile-per-build-kind-compilation-settings}

四个子表，分别对应一种构建类型：`[profile.dev]`、`[profile.release]`、`[profile.test]`、`[profile.bench]`。每个子表都包含相同的十个键。

```toml
[profile.release]
tier              = "1"          # "0"（解释器）| "1"（AOT）
verification      = "static"     # none | runtime | static | fast
opt_level         = 3            # 0..3
debug             = false
debug_assertions  = false
overflow_checks   = false
lto               = true
incremental       = false
codegen_units     = 1            # 省略则由编译器自行选择
cbgr_checks       = "optimized"  # all | optimized | proven | audit-points
```

`tier` 写作字符串 `"0"` 或 `"1"`；`"interpreter"`、`"interp"`、`"aot"`、`"release"` 和 `"native"` 是受支持的别名。`verification` 使用小写；`cbgr_checks` 使用短横线命名法（kebab-case），与[三层引用模型](/zh/docs/language/cbgr)相对应——`optimized` 允许逃逸分析消除其可证明安全的部分，`proven` 仅检查无法证明的部分，而 `audit-points` 则将检查限制在边界点上。

每个键都是可选的，每个子表也都是可选的：缺省 `[profile.release]` 时将使用编译器默认值，这正是 `verum build --release` 当前所采用的配置。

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

`verum config show` 会显示应用所有覆盖后每个标志的生效值，因此你可以验证你的 `-Z` 标志与 `verum.toml` 是否产生了预期配置。

## 另请参阅 {#see-also}

- **[Cog 包](/zh/docs/tooling/cog-packages)** — 分发机制说明。
- **[构建系统](/zh/docs/tooling/build-system)** — 清单如何驱动编译器。
- **[CLI 命令](/zh/docs/reference/cli-commands)** — 使用这些设置的 `verum` 子命令。
