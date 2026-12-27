---
sidebar_position: 19
title: Lint 引擎
description: verum lint 如何将容错的文本扫描引擎与基于 verum_fast_parser 的 AST 遍历引擎结合起来，并支持声明式自定义规则与按文件摘要缓存。
locale: "zh"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/zh/docs/architecture/lint-engine"
---

# Lint 引擎架构 {#lint-engine-architecture}

`verum lint` 在同一个二进制文件中内置了**两个协同工作的引擎**，两者均由 `commands::lint::lint_file` 调用：

1. **文本扫描引擎** —— 快速、逐行扫描、开销极低。负责捕获“Rust 风格习惯（rust-ism）”类问题（`Box::new`、`Vec`、`String` 等）以及任何可通过正则表达式形态判定的规则。直接在 `lint` 模块中实现。
2. **AST 引擎** —— 通过 `verum_lexer` + `verum_fast_parser`（`verum_fast_parser::VerumParser`）将文件直接解析为编译器 AST（`verum_ast::Module`），随后使用生产环境的 `verum_ast::Visitor` trait 遍历生成的 `Module`。凡是需要结构化信息的规则均使用此引擎：精化谓词、属性列表、`using [...]` 子句、mount 路径以及类型签名。实现在 `lint_engine` 模块中。

   无损红绿语法树（`verum_parser` / `verum_syntax`）仅用于 IDE/LSP（`verum_lsp`），不会被 `verum lint` 或编译器流水线使用。

这两个引擎相互正交——文本扫描规则不接触 AST，AST 规则也不看字符串视图。每个引擎按文件独立运行，并将诊断信息合并为单一问题列表，再由 `LintConfig::effective_level` 进行过滤。

## 快速上手 {#quick-start}

运行一个紧凑的精化函数，它同时通过快速语法 lint pass 与语义精化/CBGR lint pass：

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## 为什么采用双引擎 {#why-two-engines}

文本扫描擅长：

- 基于正则表达式的模式匹配（`\.unwrap\(\)`）；
- 极致速度（无需解析——单遍、逐行处理）；
- 处理尚不能通过解析的文件（IDE 中编辑到一半的状态）。

AST 擅长：

- 属性内省（是否存在 `@verify`？是否存在 `@hot`？）；
- 类型形态检查（`TypeKind::Refined { predicate, .. }`）；
- 了解名称的*绑定作用域*（已用与未用的导入、遮蔽检测、精化谓词中的 `it` 解析）；
- 免疫误报（字符串字面量里的 `TODO` 在 AST 中*不是* TODO 注释）。

若要用一个统一引擎同时把这两方面做到极致，要么需要重造一个容错于解析错误的文本扫描器（clippy 的做法——而 clippy 直接住在 rustc 内部），要么就会牺牲文本扫描的韧性。Verum 的双引擎拆分让两者各展所长。

## Lint Pass 接口 {#the-lint-pass-interface}

每条 AST 规则都是一个 *pass*。一个 pass 是一个小单元，它对外暴露自身的五个事实属性以及一个运行入口：

| 项目 | 作用 |
|---|---|
| `name` | 供 `[lint]` 配置引用的稳定标识符。 |
| `description` | 由 `verum lint --explain` 展示的单行面向用户的摘要。 |
| `default_level` | 当用户未覆盖时，该 pass 发出的默认严重级别。 |
| `category` | 供预设使用的分类桶（`naming`、`architecture`、`refinement-policy`、`cbgr-budget`、`capability`、`style` 等）。 |
| `check(ctx)` | 针对单文件上下文运行该 pass，并返回原始发现列表。 |

这组 pass 是一个**静态注册表**：引擎在编译期即内置了所有可用的 pass，不存在插件加载器。添加规则只需向注册表追加一个条目并在规则表中添加一个描述符——不需要构建脚本，也不需要注册宏。

Pass 通常是无状态的——每次调用的状态保存在 pass 于 `check` 内部构建的新鲜访问器（visitor）中。该访问器就是 `verum_ast` 导出的生产级 AST 访问器；Lint 引擎并不维护一套平行的遍历器。新 pass 只需覆写与其关注点相关的访问方法；其余所有节点默认会自动递归遍历。

## Lint 上下文 {#the-lint-context}

每个 pass 接收一个包含三个字段的单文件上下文：

| 字段 | 作用 |
|---|---|
| `file` | 正在检查的文件路径，用于定位诊断位置。 |
| `source` | 原始源码文本，供需要字节级查找的 pass 使用。 |
| `module` | 已解析完成的 AST。 |

Pass 看到的永远是**已解析完成**的模块——文件 I/O 和解析每个文件只执行一次，而不是每个 pass 执行一次。新增 pass 的成本几乎为零。

## Span → (行, 列) {#span-line-column}

Verum 的 span 是字节范围。编辑器需要 `(line, column)` 形式的 Lint 诊断位置，因此引擎提供了一个辅助函数，在每次调用时遍历一遍源码（复杂度与文件大小呈线性关系）。对于典型的 Lint 问题密度——每个文件数十条问题——这项开销微不足道。

## 引擎集成 {#engine-integration}

`lint_file` 按顺序运行两个引擎：

1. **读取**文件一次。
2. **文本扫描规则**基于单遍源码扫描生成的轻量级逐行描述符在原始文本上运行。这一阶段容错于解析错误，始终会触发。
3. **AST pass** 仅在文件能够干净解析时运行。解析后的模块通过 Lint 上下文共享给每个 pass。
4. **聚合**生成的问题列表并返回给调用方。

如果解析失败，AST pass 只是不触发——文本扫描的发现仍会正常报告。这使 Linter 具备了 IDE 对半完成输入文件的同等鲁棒性。

## 严重级别解析 {#severity-resolution}

两个引擎均按每条规则的*默认*级别发出问题。过滤发生在收集**之后**：对于每条原始问题，引擎会沿着优先级栈计算有效级别，然后要么按解析后的级别发出该问题，要么在该规则被配置为关闭时将其丢弃。

优先级栈记录在 [Lint 配置 → 优先级栈](/zh/docs/reference/lint-configuration#precedence-stack)：`severity_map` → preset → disabled / denied / allowed / warned → default。

## 借鉴的设计经验 {#lessons-borrowed}

| 来源 | 我们采纳的设计 |
|---|---|
| **rustc / clippy** (`LateLintPass`) | “pass 遍历 AST”的习惯用法以及默认遍历的 visitor 模式。我们的不同之处在于没有等价的 MIR——每个 pass 都是单阶段 AST。 |
| **scalafix**（规则发现） | 采用静态注册表模型而非插件加载器。添加规则 = 向切片追加元素；无需构建脚本，无需注册宏。 |
| **biome / oxc**（JS/TS） | 结果聚合——pass 发出原始结果，引擎在下游按严重级别过滤。与我们的 `LintLevel::Off` 短路机制一致。 |
| **golangci-lint** | *共享文件状态并运行多个检查器*的理念。我们的双引擎拆分呼应了这一点；每个 pass 共享同一份解析后的 `Module`，而无需按规则重复解析。 |

## 添加新规则 {#adding-a-new-rule}

1. 在 `lint_engine` 模块中添加一个实现 `LintPass` 的结构体。
2. 在 `lint.rs` 的 `LINT_RULES` 常量中添加一个 `LintRule { name, level, description, category }` 条目，使 `--list-rules`、`--explain` 和 `--validate-config` 能够识别它。
3. 将该结构体添加到 `lint_engine::passes()` 的 `PASSES` 切片中。
4. 在 [Lint 规则 → 类别](/zh/docs/reference/lint-rules) 下为其编写文档。

仅此而已——无需触碰任何其他文件。CLI、JSON / GitHub Actions 格式化器、`severity-map` / preset / `--validate-config` 等管线都会自动生效。

## 用户编写的 AST 规则 {#user-authored-ast-rules}

内置 pass 并非添加结构化 Lint 检查的唯一途径——`[[lint.custom]]` 接受一个 `[lint.custom.ast_match]` 块，用于以声明方式描述 AST 形态。`CustomAstRulesPass` 会从已加载的 `LintConfig` 中读取每条用户规则，并针对每个文件的已解析模块运行一个轻量级 `Visitor`。

为何使用单一 pass 处理*所有*用户 AST 规则，而不是每条规则一个 pass：

- 用户规则名称位于 `LintConfig` 中，而非静态 `PASSES` 注册表——它们是在运行时而非编译期发现的。
- 每条用户规则的匹配器都是四种固定形态之一——没有用户提供的执行逻辑，只有数据。因此一个 pass 加上对 `spec.kind` 的一次 match 即可覆盖全部规则。
- 每个文件仅使用一个 visitor，将所有规则折叠其中，无论定义了多少条用户规则，AST 都只遍历一次。

用户 AST 规则仅支持以下四个 `kind` 值，每个值匹配一种明确定义的 AST 形态：

| `kind` | 匹配目标 |
|---|---|
| `method_call` | 方法调用表达式（`receiver.name(args)`）。 |
| `call` | 函数调用表达式。 |
| `attribute` | 附加在模块级项上的属性。 |
| `unsafe_block` | `unsafe { ... }` 表达式块。 |

用户规则是数据，而非代码：匹配器是上述四种形态之一，引擎纯粹根据 `kind` 字段进行分发。每条用户规则的诊断信息都会标上配置好的 `name`，并被所有下游格式化器自动拾取。

用户规则无需额外工作即可参与所有下游特性：`[lint.severity]`、按文件覆盖、`@allow(...)` 属性、`--severity` 过滤、`--format sarif|tap|json|github-actions`。

## 按文件摘要缓存 {#per-file-digest-cache}

由于 Lint 诊断结果对于给定的 `(source, LintConfig, verum_cli version)` 是确定性的，Linter 会将按文件的结果持久化到 `target/lint-cache/<config-hash>/<source-hash>.json` 以及顶层的 `index.json` 中（在 `commands::lint_cache` 中实现）。对 `[lint]` 设置、预设、自定义规则或 `verum_cli` 版本的任何更改都会生成新的 `<config-hash>` 目录；按文件缓存键同时折叠了文件路径与源码字节，从而使路径敏感的规则能够准确失效。

有关独立的编译和验证缓存目录，请参阅**[增量编译](/zh/docs/architecture/incremental-compilation)**。

## 性能契约 {#performance-contract}

Linter 围绕可预测的延迟预算而设计，兼顾交互式单文件运行与并行仓库扫描：

| 场景 | 目标 | 开销特征 |
|---|---|---|
| 单文件（约 1,000 行，启用全部规则） | `< 5 ms` | 单次源码读取、单遍逐行扫描，以及跨所有已注册 pass 的单次共享 AST 遍历 |
| 100 个文件冷仓库扫描（8 线程） | `< 500 ms` | 将逐文件工作分发到各工作线程，无需共享可变 AST 状态 |
| 100 个文件热缓存仓库扫描（8 线程） | `< 50 ms` | 经配置与源码摘要校验后直接由 `target/lint-cache/` 提供结果 |
| 多文件并行扩展性（200 个文件） | 相对串行加速 `>= 1.5x` | 随文件数量线性扩展，防止意外引入平方级扫描 |

CI 会持续针对单文件与多文件工作负载对这些预算进行回归测试，使意外的 `O(n²)` 性能退化在发布前即被拦截。

## 另请参阅 {#see-also}

- **[参考 → Lint 规则](/zh/docs/reference/lint-rules)** —— Linter 当前检查的每一条规则。
- **[参考 → Lint 配置](/zh/docs/reference/lint-configuration)** —— `[lint]` 配置模式。
- `lint_engine` 模块 —— AST 引擎源码。
- `lint` 模块 —— 文本扫描引擎 + `LintConfig` + 预设。
