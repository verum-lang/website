---
sidebar_position: 14
title: "Lint 引擎"
description: "Verum 文档：Lint 引擎。"
locale: "zh"
canonicalId: "architecture/lint-engine"
canonicalSha256: "a802c703a0a19b4f"
slug: "/zh/docs/architecture/lint-engine"
---

# Lint 引擎架构 {#lint-engine-architecture}

`verum lint` 在同一个二进制文件中内置了**两个协同工作的引擎**，两者均由 `commands::lint::lint_file` 调用：

1. **文本扫描引擎（Text-scan engine）** —— 基于行、快速且开销低。用于捕获“Rust 习惯用法（rust-ism）”类别（`Box::new`、`Vec`、`String` 等）以及任何证据呈正则表达式形态的规则。内联实现于 `lint` 模块中。
2. **AST 引擎（AST engine）** —— 通过 `verum_lexer` + `verum_parser` 解析文件，并使用生产环境的 `verum_ast::Visitor` trait 遍历所得的 `Module`。供所有需要结构信息的规则使用：精化谓词、属性列表、`using [...]` 子句、mount 路径与类型签名。实现于 `lint_engine` 模块中。

两个引擎彼此正交——文本扫描规则看不到 AST，AST 规则也没有字符串视图。两者对每个文件独立运行，并将诊断合并为单个 `Vec<LintIssue>`，再由 `LintConfig::effective_level` 进行过滤。

## 为何采用双引擎 {#why-two-engines}

文本扫描擅长：

- 针对正则表达式的模式匹配（`\.unwrap\(\)`）；
- 速度（无需解析——单遍扫描、按行处理）；
- 处理尚无法通过解析的文件（编辑器中正在输入时的半成品状态）。

AST 擅长：

- 属性内省（是否存在 `@verify`？是否存在 `@hot`？）；
- 类型形态检查（`TypeKind::Refined { predicate, .. }`）；
- 掌握名称的*绑定作用域*（已用与未用导入、变量遮蔽检测、精化谓词中的 `it` 解析）；
- 免疫误报（字符串字面量里的 `TODO` 在 AST 中*不是*一条 TODO 注释）。

若想在一个统一引擎中同时发挥两者的全部威力，要么得重建一套容错解析器的文本扫描器（这也是 clippy 的选择——而 clippy 直接寄宿在 rustc 内部），要么就会丧失文本扫描的韧性。Verum 的双引擎拆分让两者各展所长。

## Lint Pass 接口 {#the-lint-pass-interface}

每一条 AST 规则都是一个 *pass*。每个 pass 是一个小型单元，对外暴露五项关于自身的属性以及一个用于执行的入口点：

| 项目 | 作用 |
|---|---|
| `name` | 供 `[lint]` 配置引用的稳定标识符。 |
| `description` | `verum lint --explain` 所展示的单行用户级摘要。 |
| `default_level` | 用户未覆盖配置时该 pass 发出的默认严重级别。 |
| `category` | 供预设使用的分类桶（`naming`、`architecture`、`refinement-policy`、`cbgr-budget`、`capability`、`style` 等）。 |
| `check(ctx)` | 针对单文件上下文运行该 pass 并返回原始发现结果。 |

这组 pass 构成一个**静态注册表**：引擎在编译期就内置了全部可用 pass，不存在插件加载器。添加一条规则只需向注册表追加一个条目，并向规则表追加一个描述符——无需构建脚本，也无需注册宏。

pass 通常是无状态的——单次调用的状态存放在 pass 于 `check` 内部新建的临时 visitor 中。该 visitor 直接复用 `verum_ast` 导出的生产 AST visitor，Lint 引擎并不维护另一套并行的遍历器。新 pass 只需重写与自身关注点相关的 visit 方法，其余所有节点默认自动遍历。

## Lint 上下文 {#the-lint-context}

每个 pass 都会收到一个包含三个字段的单文件上下文：

| 字段 | 作用 |
|---|---|
| `file` | 正在检查的文件路径，用于定位诊断位置。 |
| `source` | 原始源码文本，供需要字节级查找的 pass 使用。 |
| `module` | 已经解析好的 AST。 |

各个 pass 看到的始终是**已经解析完成**的模块——文件 I/O 与解析对每个文件只发生一次，而不是每个 pass 重复一次。因此新增 pass 的边际成本几乎为零。

## Span → (行, 列) {#span-line-column}

Verum 的 span 是字节区间。面向编辑器的 Lint 诊断需要 `(行, 列)` 坐标，因此引擎提供了一个辅助函数，每次调用仅遍历源码一次（与文件大小呈线性关系）。在典型的 Lint 产出规模（每个文件数十条问题）下，这部分开销可以忽略不计。

## 引擎集成 {#engine-integration}

`lint_file` 按顺序运行两个引擎：

1. **读取**文件一次。
2. **文本扫描规则**利用单遍源码扫描生成的轻量级行描述符在原始文本上运行。该阶段容忍解析失败且始终触发。
3. **AST pass** 仅在文件能够干净解析时才运行。已解析的模块通过 Lint 上下文共享给所有 pass。
4. **聚合**产生的问题列表并返回给调用方。

若解析失败，AST pass 只是不执行——文本扫描的发现仍会正常报告。这使得 Linter 具备 IDE 在面对输入了一半的文件时所期望的同等级别健壮性。

## 严重级别解析 {#severity-resolution}

两个引擎均按每条规则的*默认*级别发出问题。过滤发生在收集**之后**：对于每条原始问题，引擎会沿优先级栈计算其有效级别，进而要么以解析后的级别输出该问题，要么在该规则被配置关闭时将其丢弃。

优先级栈记录于[Lint 配置 → 优先级栈](/zh/docs/reference/lint-configuration#precedence-stack)：`severity_map` → preset → disabled / denied / allowed / warned → default。

## 借鉴的设计经验 {#lessons-borrowed}

| 来源 | 我们汲取的设计 |
|---|---|
| **rustc / clippy** (`LateLintPass`) | “pass 遍历 AST”的惯用法与 visitor 默认递归遍历模式。不同之处在于我们没有等价的 MIR——所有 pass 均为单阶段 AST。 |
| **scalafix**（规则发现） | 静态注册表模型而非插件加载器。添加规则等于向切片追加条目；无需构建脚本，也无需注册宏。 |
| **biome / oxc**（JS/TS） | 结果聚合模型——pass 发出原始结果，引擎在下游按严重级别过滤。与我们的 `LintLevel::Off` 短路逻辑一致。 |
| **golangci-lint** | *共享文件状态并运行多个检查器*的理念。我们的双引擎拆分呼应了这一点；每个 pass 共享同一份已解析的 `Module`，而不是按规则重复解析。 |

## 添加新规则 {#adding-a-new-rule}

1. 在 `lint_engine` 模块中添加一个结构体并为其实现 `LintPass`。
2. 在 `lint.rs` 的 `LINT_RULES` 常量中添加一条 `LintRule { name, level, description, category }`，以便 `--list-rules`、`--explain` 和 `--validate-config` 能够识别它。
3. 将该结构体添加到 `lint_engine::passes()` 的 `PASSES` 切片中。
4. 在[Lint 规则 → 分类](/zh/docs/reference/lint-rules)下补充文档。

仅此而已——无需触碰任何其他文件。CLI、JSON / GitHub Actions 格式化器，以及严重级别映射 / 预设 / `--validate-config` 联动都会自动生效。

## 用户编写的 AST 规则 {#user-authored-ast-rules}

内置 pass 并非添加结构化 Lint 检查的唯一途径——`[[lint.custom]]` 接受一个 `[lint.custom.ast_match]` 配置块，用于声明式地描述 AST 形态。`CustomAstRulesPass` 从已加载的 `LintConfig` 中读取每条用户规则，并针对每个文件的已解析模块运行一个轻量 `Visitor`。

为何用单个 pass 处理*全部*用户 AST 规则，而不是每条规则对应一个 pass：

- 用户规则名称位于 `LintConfig` 而非静态 `PASSES` 注册表中——它们是在运行时而非编译期发现的。
- 每条用户规则的匹配器都属于四种固定形态之一——不包含用户编写的执行逻辑，只是纯数据。因此一个 pass 加上对 `spec.kind` 的一次匹配即可覆盖全部情况。
- 每个文件只运行一个 visitor，将全部规则折叠在其中，无论定义了多少条用户规则，AST 都只遍历一次。

用户 AST 规则严格支持以下四个 `kind` 值，每个值对应匹配一种明确定义的 AST 形态：

| `kind` | 匹配目标 |
|---|---|
| `method_call` | 方法调用表达式（`receiver.name(args)`）。 |
| `call` | 函数调用表达式。 |
| `attribute` | 附加在模块级条目上的属性。 |
| `unsafe_block` | `unsafe { ... }` 表达式块。 |

用户规则是数据而非代码：匹配器必为上述四种形态之一，引擎完全依据 `kind` 字段分派。每条用户规则的诊断均附带其配置的 `name`，并被所有下游格式化器自动识别。

用户规则可免费接入所有下游特性：`[lint.severity]`、单文件覆盖配置、`@allow(...)` 属性、`--severity` 过滤、`--format sarif|tap|json|github-actions`。

## 性能契约 {#performance-contract}

Linter 拥有三套清晰的性能成本模型，每一套都由测试固定，确保未来的性能退化在进入评审前就会在 CI 中暴露：

| 场景 | 目标 | 验证位置 |
|---|---|---|
| 单个约 1 KLOC 文件，启用全部规则 | < 5 ms | criterion 基准测试 `lint_single_file` |
| 100 个文件冷扫描，8 线程 | < 500 ms | criterion 基准测试 `lint_repo_parallel` + 集成测试挂钟上限 2 s |
| 100 个文件热缓存扫描，8 线程 | < 50 ms | criterion 基准测试 `lint_cache_hit` + 集成测试挂钟上限 1 s |
| 200 个文件下并行运行器对比串行 | 误差 ±50 % 以内 | `lint_perf_contract::parallel_speedup_is_at_least_1_5x`（严重退化兜底下限） |

使用以下命令运行基准测试：

```bash
cargo bench -p verum_cli --bench lint_throughput
cargo bench -p verum_cli --bench lint_throughput -- --save-baseline main
cargo bench -p verum_cli --bench lint_throughput -- --baseline main
```

这些集成测试作为 `cargo test -p verum_cli` 的一部分运行，其挂钟时间上限特意设为 criterion 目标的约 3 倍，从而避免在较慢的 CI 运行器上产生误报抖动，同时仍能捕获意外重新引入的 O(n²) 行为。

## 另请参阅 {#see-also}

- **[参考 → Lint 规则](/zh/docs/reference/lint-rules)** —— Linter 当前检查的每一条规则。
- **[参考 → Lint 配置](/zh/docs/reference/lint-configuration)** —— `[lint]` 配置模式。
- `lint_engine` 模块 —— AST 引擎源码。
- `lint` 模块 —— 文本扫描引擎 + `LintConfig` + 预设。
