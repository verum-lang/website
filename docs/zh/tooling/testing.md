---
sidebar_position: 8
title: 测试
description: "Verum 文档：测试。"
locale: "zh"
canonicalId: "tooling/testing"
canonicalSha256: "431e980aecb0ddd7"
slug: "/zh/docs/tooling/testing"
---

# 在 Verum 中进行测试 {#testing-in-verum}

Verum 的测试能力直接内置在 `verum` 二进制文件中。无需安装单独的测试运行器，无需引导配置文件，也没有 `cargo test`、`nextest`、`proptest`、`insta`、`criterion`、`tap-junit` 之间的分裂——生产级代码库所需的每一种测试风格均可通过同一条命令完成。

:::tip{title="本页中的所有示例均可通过 `verum check`"}
每个代码片段均使用当前 `verum` 构建中真实存在的属性、标准库函数与 CLI 标志。展示第二阶段特性（`@before_each`、`@after_each`、`@snapshot`、通过 `provide [...]` 实现的上下文系统模拟）的示例已明确标注——目前直接复制粘贴它们将*无法*编译。
:::

本页是该测试体系的入口指南。各小节会在适用之处链接到更深入的专题文档。

```bash
verum test                    # 运行所有 @test、@property、@test_case
verum test --interp           # 同上，但通过 Tier 0 解释器执行
verum test --list             # 仅打印发现的测试，不执行
verum test --format junit     # 输出用于 CI 的 JUnit XML
verum bench                   # 使用时间预算采样运行所有 @bench
```

## 测试发现 {#discovery}

`verum test` 会递归扫描 `tests/*.vr` 并收集以下测试项：

| 属性 | 生成的测试项 |
|-----------|-----------------|
| `@test fn f() { … }` | 一条名为 `modulename::f` 的测试项 |
| `@property fn f(args…) { … }` | 一条**基于属性的**测试项——框架注入随机输入并在失败时收缩 |
| 在同一函数上使用 `@test_case(args…)` | N 条测试项：`modulename::f[0]`、`modulename::f[1]`、… |
| `@ignore` / `@ignored` | 测试项存在，但默认跳过 |
| 整文件测试（文件包含 `fn main()` 且没有任何 `@test`、`@test_case` 或 `@property`） | 一条以文件名命名的测试项 |

若 `tests/` 下的某个夹具（fixture）包含拥有独立 `Verum.toml` 或 `verum.toml` 的包，测试发现会跳过该包的 `target/` 构建目录。当 `tests/` 本身没有包清单文件时，您仍可将 `tests/target/` 用作普通测试源码目录。

运行器会在列出或运行测试之前先解析每个文件并求值 `@cfg`。测试模式会启用 `@cfg(test)`。清单文件中的 `[features].default` 列表提供已启用的特性。被禁用的测试不会留下任何条目，即使同一文件中定义了辅助的 `main`。若所有测试均被禁用，JSON 套件与摘要将报告零个测试。

解释器会单独编译每个测试文件。`tests/` 或 `core-tests/` 下的两个文件可以各自定义 `main` 以及同名的私有辅助函数。在包根目录运行脚本时，不会将这些测试目录作为应用模块加载。诸如 `src/tests/` 之类的目录仍属于应用程序本身。

需要与测试共享声明时，请使用 `src/lib.vr`。在仅以 `src/main.vr` 作为源码入口的包中，定义了自身 `main` 的测试文件会独立于应用入口运行；而没有 `main` 的测试文件则可以使用应用入口中的声明。

语法错误以及格式错误的 `@cfg` 条件会中止测试发现，错误消息会指向运行器解析文件中的具体行号和列号。缺失或存在歧义的函数体会在运行测试时引发编译错误。解释器会在其所属源文件中检查所选声明，即使另一个模块也定义了同名函数亦然。

要查看当前生效的测试列表，请运行以下任一命令：

```bash
verum test --list
verum test --list --format json     # 机器可读格式
```

## 执行层级 {#execution-tiers}

与 `verum run` 类似，测试运行器既可驱动 VBC（Verum 字节码）解释器，也可运行 AOT 编译的原生二进制文件。二者在通过的测试上表现完全一致，差异仅体现在失败模式报告与性能特征上：

|  | 解释器（`--interp`） | AOT（`--aot`，默认） |
|--|--------------------------|------------------------|
| 测试如何运行 | 编译检查通过的源码 → VBC → 进程内执行 | 编译文件 → 原生二进制 → 启动子进程 |
| 启动开销 | ~0 ms | LLVM 路径 + 进程启动（首次约 200 ms） |
| Panic 报告 | Verum `Panic` 枚举，完整解释器诊断 | 退出码 + 捕获的 stdout/stderr |
| `@property` | 支持（唯一支持 PBT 的层级——逐次迭代参数注入需要进程内 Value 构造） | 自动降级为解释器执行 |
| 覆盖率（`--coverage`） | 不适用 | 按函数入口计数的插桩（导出尚未接入） |
| 典型用途 | 快速本地迭代、偶发故障复现 | CI、发布验证 |

`--interp` 和 `--aot` 均直接使用 `verum` 二进制文件内嵌的预编译标准库归档（`runtime.vbca` 与 `runtime.core_metadata`）运行，因此独立 SDK 二进制文件无需相邻的 `core/` 源码目录即可执行测试。当 `[test].parallel = true` 时，`--test-threads` 在 `--aot` 下默认为 `2`（用于限制并发 LLVM 内存占用），在 `--interp` 下默认为宿主机 CPU 核心数。

`verum test --interp` 会对所选测试文件、cog 根（`src/lib.vr` 或 `src/main.vr`，若存在）及其导入的同级 `src` 模块进行类型检查与编译。根函数可以在签名中使用同级类型、调用同级函数，或返回由 `@const` 计算的值。类型不匹配会精确指向出错行，即便该错误位于测试从未调用过的同级函数中亦然。格式错误的 cog 根也会在执行前中止测试。通过 `--ignored` 或 `--include-ignored` 选中的被忽略测试同样会经过此检查。

CLI 标志与 `verum run` 完全一致：

```bash
verum test --interp                  # Tier 0
verum test --aot                     # Tier 1（默认）
verum test --tier interpret          # 长格式，与 --interp 相同
```

您也可以在 `verum.toml` 中固定默认配置：

```toml
[codegen]
tier = "interpret"     # 项目级首选层级

[test]
parallel = true        # 在 rayon 线程池上并行运行活动测试
timeout_secs = 30      # 终止超时的测试
deny_warnings = true   # 使用 -D warnings 编译
coverage = false
```

## 过滤 {#filtering}

支持源自 `cargo test` / libtest 的所有常用过滤方式：

```bash
verum test --filter my_module        # 按名称子串匹配
verum test --filter foo --exact      # 要求完全匹配
verum test --skip slow               # 按子串排除（可重复指定）
verum test --include-ignored         # 同时运行标注了 @ignore 的测试项
verum test --ignored                 # 仅运行标注了 @ignore 的测试项
```

## 输出格式 — `verum test` {#output-formats}

只需一个标志即可切换输出形式；运行器收集结果后按所选格式序列化输出。格式分为两组：

**人类可读格式**（默认 `pretty`，可选 `terse`）：

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**机器可读格式**——抑制前导文本，输出单个可解析文档：

| `--format …` | 消费方 |
|--------------|----------|
| `json` | 换行分隔的 JSON，包含一个 `suite` 事件、每个结果对应一个具名 `test` 事件，以及一个最终的 `summary` 事件。 |
| `junit` / `junit-xml` | JUnit XML 2.x —— GitHub Actions、GitLab、Jenkins、CircleCI、Buildkite。 |
| `tap` | 带 YAML 错误块的 TAP v13 —— 经典 CI 元运行器、Perl 工具链、`prove` 及大多数企业级仪表盘。 |
| `sarif` | SARIF 2.1.0 —— GitHub Code Scanning 上传、Azure DevOps 安全仪表盘、静态分析聚合管线。 |

已执行的测试会报告其 `outcome` 与 `duration_ms`。编译被拒绝的测试其 `outcome` 为 `compile-error`，其中的 `error` 字段包含编译器的拒绝原因（在可用时包含源码诊断码与消息）。当出现冲突的可调用声明时（例如测试文件重复声明了 `src/main.vr` 中已定义的辅助函数），`--interp` 与 `--aot` 在 `pretty` 和 `json` 输出中都会同时报告两处物理源码位置 `file:line:column`，且不会暴露内部函数标识符。若捕获的 `stdout` 与 `stderr` 非空则会一并呈现。隔离的 AOT 失败在已知时会包含测试进程的 `exit_code` 或 Unix `signal`。若工作进程在产出原生测试状态前意外终止，则会报告自身的终止状态。

示例（精简）：

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## 断言 {#assertions}

来自 `core.base.panic` —— 自动导入，无需任何显式声明：

```verum
// 核心断言
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// 为参考级测试质量而新增的断言
assert_approx_eq(left, right, tolerance = 1e-9);  // 浮点数比较
assert_between(value, lo, hi);                    // 闭区间检查
assert_is_sorted(&list);                          // 升序检查
assert_contains(&list, &needle);                  // 成员包含检查
assert_panics(|| { something_bad(); });           // 预期发生 panic —— 请参见下方注意事项
```

每条断言在失败时都会携带稳定的消息前缀触发 panic；运行器读取由此产生的 `InterpreterError.Panic` 或退出码 1，并将该测试归类为失败。

:::caution{title="`assert_panics` 当前无法正常工作"}
它本应捕获的 panic 会直接穿透它，因此会触发 panic 的函数体会导致测试失败，而不触发 panic 的函数体又会导致断言失败——不存在任何能让它通过的函数体。请改用 `catch_unwind` 编写 panic 断言逻辑：

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

注意闭包体必须是一个**表达式**。以语句结尾的代码块——`|| { something_bad(); }`——无法绑定泛型的返回类型，会被拒绝并报错 `expected '_', found 'Unit'`；请在此类代码块末尾显式加上 `()`。此外，运行时陷阱（runtime trap）并非 panic：除以零会直接中止（abort）而不会展开栈，因此 `catch_unwind` 无法捕获它。
:::

## 基于属性的测试 {#property-based-testing}

属性测试接收带类型的参数。测试框架会从参数类型（包括**精化类型**——因此 `Int{ it > 0 && it < 1024 }` 会自动在界内生成）合成生成器，默认将函数运行 100 次，并在出现失败时将输入收缩为最小反例。

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

更深入的介绍请参阅独立专题页面：**[工具链 → 属性测试](/zh/docs/tooling/property-testing)**。

## 参数化测试 {#parametrised-tests}

每个 `@test_case` 提供一行参数。您可以省略 `@test`。运行器会为每一行单独报告结果，因此失败的断言能够准确定位出问题输入。以下示例定义了四行测试用例。

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

将文件保存为 `tests/prop_cases.vr` 后，`verum test --list` 会列出 `prop_cases::add_table[0]` 到 `prop_cases::add_table[3]`。

请为每个位置参数提供一个字面量。如需 `@property` 测试，请使用单独的函数。

- 整数字面量必须同时满足参数类型与任何显式后缀的要求。`Int` 为有符号 64 位整数。`UInt64` 参数可以接收 `9223372036854775808u64`。`Byte` 参数接受 0 到 255 之间的值。
- 浮点字面量必须为有限值。`Float32` 参数或 `f32` 后缀还要求结果在单精度下也是有限值。
- `Bool` 请使用 `true` 或 `false`。`Text` 参数接收不含外层引号的字符串内容。若辅助函数需要 `&Text`，请在测试中接收 `input: Text` 并将 `&input` 传递给该辅助函数。

测试发现阶段会拒绝缺少参数、越界字面量以及诸如 `1 + 2` 之类的表达式。被忽略的行可以不参与常规运行；当您列出测试、按精确名称请求该行，或通过 `--ignored` / `--include-ignored` 选中它时，运行器会校验其参数。语法错误仍会中止测试发现。

两个执行层级都会对每个选中行的调用进行类型检查。若只想运行上述第三行，请使用 `verum test --exact --filter 'prop_cases::add_table[2]'`。过滤仅限制运行器生成哪些调用；测试文件中活动函数体里的类型错误仍会阻止编译。

## 覆盖率 {#coverage}

```bash
verum test --coverage
```

为每个测试二进制文件插桩一个按函数统计的入口计数器，并报告已完成插桩的函数数量。

:::caution{title="导出功能尚未实现"}
`--coverage` 确实会修改生成的代码——二进制文件中包含一个在每次函数入口时递增的计数器数组——但目前没有任何逻辑将其写出。这两部分各用一条 grep 即可验证。插桩本身是真实存在的：

```
grep -rn __verum_coverage_counters crates/ --include='*.rs'
# 共有四处命中，此处刻意不写明具体行号：
#   verum_codegen/src/llvm/vbc_lowering.rs   两处 —— 创建数组，并对其递增
#   verum_codegen/tests/llvm_codegen_tests.rs  一处测试在 IR 中固定了该行为
#   verum_cli/src/commands/test.rs             在注释中提及该符号
```

（这段内容曾引用过具体行号。核查时发现递增位置已移动了三十七行，且出现了第四处命中——这正是行号写入散文的常见宿命，也是以 grep 命令作为引证的原因。）

而导出功能并不存在：

```
grep -rn 'profraw\|profdata\|instrprof' crates/ --include='*.rs'
# 两处命中，均位于 verum_cli 的同一条注释内，说明这些机制并不存在 ——
# 这里没有任何实现代码，只有记录其缺失的说明
```

第二条输出值得仔细看清：这些词之所以出现，*正是因为*注释说明了它们缺失。缺失的指纹才是证明；单纯出现的指纹不是。计数器仅存在于运行中的进程内，并随进程退出而消失，因此没有任何可供 `llvm-cov` 读取的数据。

本页此前曾描述过 LLVM 基于源码的覆盖率以及“可与所有 LLVM 工具配合使用”的 `default.profdata`。编译器从未发射过此类内容——这里的插桩是一个自定义计数器数组，而非 `-instrument-coverage`。
:::

## 基准测试 {#benchmarking}

`verum bench` 与 `verum test` 并行：它会发现 `src/`、`tests/`、`benches/` 下的 `@bench` 函数，逐一编译，并采用源自 Criterion 的时间预算驱动采样惯例进行测量。

```bash
verum bench                                            # 默认参数
verum bench --interp                                   # Tier 0
verum bench --filter hot_path                          # 过滤
verum bench --warm-up-time 0.5 --measurement-time 3.0  # 缩减采样预算
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # 回归差异对比
verum bench --format json | tee target/bench/latest.json
```

每项基准测试都会报告：

- **中位数（Median）**（主指标）、**均值（mean）**、**标准差（stddev）**、**最小值（min）**、**MAD**（中位数绝对偏差）。
- 中位数的 **95% 自助法置信区间（bootstrap CI）**（1,000 次重采样）——打印为 `±X%`，方便您判断性能回归是真实变化还是噪声。
- **Tukey 离群值栅栏**（1.5 × IQR 与 3 × IQR）——以计数形式报告（`N/M` 离群值占样本比例），不会静默丢弃。

基线以 JSON 文件形式保存在 `target/bench/` 下，并包含完整样本向量，以便您开展任意离线分析。

回归检测同时使用噪声阈值与 95% 置信区间重叠判断——主指标变化小于阈值，或置信区间存在重叠，均报告为 *noise（噪声）*；只有超过阈值且置信区间不重叠的变化才会被标记为 *slower（变慢）* 或 *faster（变快）*。

## 回归数据库（PBT） {#regression-database-pbt}

当某个 `@property` 失败时，触发该失败的种子会被保存至 `target/test/pbt-regressions.json`。随后的每一次运行都会**先回放这些种子**，然后再抽取新的随机种子。由此带来两个非常实用的特性：

1. **偶发故障变为稳定复现用例。** 命中特定种子的百万分之一概率失败会成为测试套件中的永久固定项，直到您修复它为止。
2. **修复后自动清理。** 当某个回放种子如今通过测试时，说明它捕获的 Bug 已经消失——该条目会自动从数据库中移除。

每次失败都会打印一行回放命令：

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

将其复制粘贴到终端中即可精准复现该失败，无需翻查 git 历史。

## 项目配置（`verum.toml`） {#project-configuration-verum-toml}

测试相关的配置键：

```toml
[test]
parallel = true              # 用于活动测试的 rayon 线程池
timeout_secs = 30            # 0 = 无限制
deny_warnings = false        # 单个测试构建期间启用 -D warnings
coverage = false             # 为该项目始终开启覆盖率

[codegen]
tier = "aot"                 # run/test/bench 的默认层级
```

完整清单模式请参阅 **[参考 → `verum.toml`](/zh/docs/reference/verum-toml)**。

## `verum test` 当前涵盖的能力 {#what-verum-test-covers-today}

以下按能力维度概览测试运行器当前提供的功能，方便您快速规划测试策略：

| 能力 | 为您带来的收益 |
|------------|-------------------|
| `@test`、`@test_case`、`@property` | 三种测试形态——单一测试、参数化测试、随机化测试——全部由同一个 CLI 驱动 |
| 扩展断言 | `assert_approx_eq`、`assert_between`、`assert_is_sorted`、`assert_contains`，以及用于预期 panic 的 `catch_unwind` —— 每一项均打印结构化诊断信息，而不仅仅是 *“assertion failed”* |
| 属性运行器 | Hedgehog 风格集成收缩、精化类型驱动的生成器、基于种子的回放、自动清理回归数据库 |
| CI 集成 | JUnit XML、TAP v13、SARIF 2.1.0、NDJSON 输出格式 —— 均为稳定模式 |
| 覆盖率 | `verum test --coverage` 为 AOT 测试二进制文件插桩按函数入口计数器（向外部工具导出分析文件尚未实现） |
| 基准测试框架 | Criterion 风格时间预算、自助法 95% 置信区间、Tukey 离群值分类、基线保存 / 加载 / 差异对比 |

本页其余部分将逐一展开介绍上述各项能力。
