---
sidebar_position: 8
title: Crate 映射表
description: "Verum 文档：Crate 映射表。"
locale: "zh"
canonicalId: "architecture/crate-map"
canonicalSha256: "794fce59c64415ce"
slug: "/zh/docs/architecture/crate-map"
---

# Crate 映射表 {#crate-map}

本页列出 Verum 编译器工作区中的全部 crate——截至撰稿时共 39 个成员，均在下文悉数具名——并说明其职责与代表性入口文件。整个工作区是位于 `crates/` 下的单一 Cargo 工作区；`Layer 0 → Layer 4` 的分层反映的是构建依赖顺序，而非目录布局。

## Layer 0 — 基础层 {#layer-0-foundation}

| Crate | 职责 | 关键文件 |
|-------|------|----------|
| `verum_common` | 共享语义类型原语（`List`、`Text`、`Map`、`Maybe` 等）、堆布局常量、分配头部偏移量——被其他所有 crate 依赖。 | `core.rs`, `layout.rs` |
| `verum_error`  | 集中式错误层次结构：所有 crate 均可访问统一的 `VerumError`，从而无需借助 `Box<dyn Error>` 即可组合跨 crate 错误。 | `error.rs` |

## Layer 1 — 解析层 {#layer-1-parsing}

| Crate | 职责 | 关键文件 |
|-------|------|----------|
| `verum_lexer`        | 基于 `logos` 的词法分析器。 | `token.rs`, `lexer.rs` |
| `verum_fast_parser`  | 主递归下降解析器——直接生成 AST，无无损语法树开销。所有编译流水线均使用此活跃解析器。 | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | IDE 解析器：支持无损解析（`syntax_bridge::LosslessParser`）与增量解析（`IncrementalDocument`）。它**不在**编译路径上（编译路径使用 `verum_fast_parser`），但也并非遗留代码：`verum_lsp` 基于它实现格式化、诊断与语义标记，`verum_types` 和 `verum_vbc` 也依赖它。代码量约 11.7k 行。 | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs` |
| `verum_ast`          | AST 节点定义。 | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs` |
| `verum_syntax`       | 供格式化工具、IDE 与结构化编辑工具使用的无损（红-绿）语法树基础设施。 | `lib.rs` |

## Layer 1.5 — 共享协议类型 {#layer-1-5-shared-protocol-types}

| Crate | 职责 | 关键文件 |
|-------|------|----------|
| `verum_protocol_types` | 基础协议 / GAT / CBGR 谓词 / 特化格（specialisation lattice）的**纯类型定义**，不含验证逻辑。位于 `verum_ast` 与类型/SMT crate 之间，使 `verum_types` 和 `verum_smt` 能够共同依赖它而不产生循环依赖。 | `lib.rs` |

## Layer 2 — 类型系统与验证层 {#layer-2-type-system-verification}

| Crate | 职责 | 关键文件 |
|-------|------|----------|
| `verum_types`        | 类型推导、合一（unification）、精化类型、依赖类型、立方类型（cubical types）、协议一致性（coherence）、穷尽性检查、上下文解析、种类推导（kind inference）、型变（variance）、QTT 使用量跟踪。 | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_checker.rs`, `core_metadata.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | 三层引用分析套件（CBGR——基于能力与代际的引用，Capability/Bounds/Generation/Region）。包含所有编译期分析，用于决定是否可将 `&T` 引用从 Tier 0（默认，运行时检查）提升至 Tier 1（经证明安全）。 | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | 基于能力路由的 SMT 层：构建在可插拔求解器适配器 trait 之上的组合执行器、证书存储、证明回放桥接器、精化/依赖/穷尽性后端、立方策略、分离内核桥接器。后端接口与具体求解器无关；具体适配器位于特性开关（feature flag）之后。 | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | 霍尔逻辑（Hoare logic）、验证条件生成（VCGen）、渐进式验证级别、策略求值、依赖类型验证器、证书回放、内核复检入口。 | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_kernel`       | **LCF 风格可信内核——TCB（可信计算基）的唯一成员。** 证明项检查器（`proof_checker.rs` 及 NbE / meta 变体）、公理注册表、IOU 框架引用注册表、规范规则套件、内建原语分派、面向 Lean / Coq / Isabelle / Agda 的可靠性导出器、差分检查器、分离逻辑、立方原语。审计预算：单个审阅者在一次审阅会话内即可完成。 | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `soundness/` (lean / coq / isabelle / agda backends + corpus export) |
| `verum_core`         | 类型化流水线 IR——`verum_ast` 与 `verum_kernel` 之间的稳定契约。将其抽离出来是为了避免各个验证阶段重复从原始 AST 节点推导相同的 IR 级事实。 | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | 错误格式化、源码位置跨度（span）、标注标签、代码片段框展示。 | `diagnostic.rs` |
| `verum_modules`      | 模块解析、并行加载器、一致性检查器（coherence checker）、cog 解析器、文件挂载处理、精化信息传播、可见性与导出表。 | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Layer 3 — 执行层（VBC 优先） {#layer-3-execution-vbc-first}

| Crate | 职责 | 关键文件 |
|-------|------|----------|
| `verum_vbc`     | VBC（Verum 字节码）：指令集、序列化/反序列化器、归档格式（`.vbca`）、解释器（Tier 0）、从类型化 IR 出发的分目标代码生成、单态化器、内建原语表、FFI 垫片、内存内链接器、CBGR 运行时检查。 | `instruction.rs`, `bytecode.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | LLVM（CPU，Tier 1）与 MLIR（GPU，`@device(gpu)`）后端，负责将 VBC 降级至任一路径；LLVM 侧涵盖系统调用注册表、目标三元组门控、寄存器/SIMD/MMIO/中断 IR 与代码生成侧运行时辅助函数；MLIR 侧涵盖 AOT、JIT、方言基础设施与 GPU 二进制输出。 | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Layer 4 — 编排与工具层 {#layer-4-orchestration-tools}

| Crate | 职责 | 关键文件 |
|-------|------|----------|
| `verum_compiler`    | 编译流水线编排：各编译阶段、派生宏（derives）、卫生性（hygiene）、归档上下文加载器、嵌入式标准库引导、内容寻址存储、增量编译器、单模块路径、分阶段流水线、lint 引擎、语义查询、目标规格、链接器配置、profile 系统。 | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `core_loader.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | 独立二进制工具，用于生成 `target/precompiled-stdlib/runtime.vbca` 及其配套的 `core_metadata`。当缓存归档的 blake3 校验和过期时，由 `verum_compiler/build.rs` 调用。将其置于 `verum_cli` 之外，可避免 CLI 在构建自身时即需要嵌入式归档的“先有鸡还是先有蛋”循环依赖。 | `main.rs` |
| `verum_lsp`         | 语言服务器协议实现（LSP 3.17）：代码补全、诊断、悬停提示、代码操作、语义标记、精化验证、穷尽性提示、CBGR 提示、内联值、类型层次结构、工作区索引、脚本模式解析。 | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `script/` |
| `verum_dap`         | 调试适配器协议（DAP）服务器。 | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench` | Verum Studio 宿主端、项目分析、受审阅的代理操作以及浏览器工作区。 | `src/`, `ui/` |
| `verum_cli`         | 命令行前端（二进制程序 `verum`），容纳所有子命令：`build`、`run`、`test`、`check`、`lint`、`fmt`、`lsp`、`dap`、`studio`、`repl`、`bench`、`audit`、`audit_gate`、`cache`、`cog_*`、`cubical`、`doc`、`doctor`、`explain`、`export`、`extract`、`fuzz`、`import`、`init`、`lex_mask`、`lint_*`、`llm_tactic`、`owl2`、`proof_*`、`property`、`publish`、`search`、`smt_check` 等。 | `main.rs`, `commands/` |
| `verum_integration_tests` | 覆盖整个工作区的端到端集成测试套件。 | — |
| `verum_test_support` | 供各测试套件复用的共享辅助工具，使测试夹具只需编写一次而无需在各个 crate 中重复实现。被 `verum_types`、`verum_smt` 和 `verum_verification` 依赖。 | — |

## 一致性运行器（`vcs/`） {#conformance-runners-vcs}

有五个工作区成员位于 `crates/` 之外。它们同样是构建体系的正式组成部分而非附属目录，因此在此一并列出。

| Crate | 职责 | 关键文件 |
|-------|------|----------|
| `vtest`  | 一致性测试套件运行器。读取每个 `.vr` 规范文件顶部的 `@test:` / `@level:` / `@tier:` 指令，并执行其指定的阶段——解析、类型检查、验证、编译、运行或跨层级差分测试。 | `vcs/runner/vtest` |
| `vbench` | 面向 `L4-performance` 层级的基准测试运行器。 | `vcs/runner/vbench` |
| `vfuzz`  | 针对同一语料库的模糊测试工具套件。 | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | 导入 Isabelle 理论图，用于外部证明器交叉验证路径。 | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | 差分测试工具套件，在相同输入上运行多个引擎并比对结果。 | `vcs/differential/meta_engines` |

## 外部绑定 {#external-bindings}

`crates/llvm/` 子工作区包含树内维护的 LLVM/MLIR 绑定——Verum **不**使用 `inkwell` 或 `melior`；整个 LLVM/MLIR 接口层均在仓库内维护，以便编译器精确锁定其所依赖的 LLVM 21.x API。

| Crate | 职责 |
|-------|------|
| `cvc5-sys`            | 通往某个外部 SMT 求解器后端的 FFI 绑定，支持可选的内置静态链接。求解器侧适配器受特性开关控制；SMT 层本身与具体求解器无关。 |
| `verum_llvm_sys`      | 基于本地源码构建的 LLVM 与 LLD 底层 FFI 绑定。 |
| `verum_llvm`          | 封装在 `verum_llvm_sys` 之上的安全 Rust 包装层，支持细粒度优化控制。 |
| `verum_llvm_derive`   | 面向 `verum_llvm` 的过程宏。 |
| `verum_mlir_sys`      | 通往 MLIR C API 的底层 FFI 绑定。 |
| `verum_mlir`          | 基于 `verum_mlir_sys` 的安全 Rust 绑定。 |
| `verum_mlir_macro`    | 面向 `verum_mlir` 的过程宏。 |
| `verum_tblgen`        | 通往 TableGen 的安全 Rust 绑定。 |

当前发行版在组合配置中内置了两个外部 SMT 求解器的适配器；这属于实现层面的选择而非语言级保证——未来版本将迁移至树内求解器，适配器集合也可能随之精简。

## 构建顺序 {#build-order}

`cargo` 会自动解析依赖有向无环图（DAG）；其概念构建顺序如下：

```
1. verum_common, verum_error
2. verum_ast, verum_lexer, verum_syntax, verum_diagnostics
3. verum_protocol_types
4. verum_fast_parser, verum_parser
5. verum_core, verum_kernel
6. verum_types, verum_cbgr, verum_smt, verum_modules
7. verum_verification, verum_vbc
8. verum_codegen
9. verum_compiler
10. verum_stdlib_precompiler  （构建期工具，由 verum_compiler/build.rs 调用）
11. verum_lsp, verum_dap, verum_workbench, verum_cli
```

`crates/llvm/` 下的 LLVM/MLIR 子工作区按其自身内部顺序构建（`*_sys` → `*_derive` / `*_macro` → 安全包装层），并由 `verum_codegen` 消费。`cvc5-sys` 由 `verum_smt` 消费并受特性开关控制，因此在没有 CVC5 源码树时仍可在桩（stub）模式下完成编译。

## 另请参阅 {#see-also}

- **[架构概览](/zh/docs/architecture/overview)** —— 各 crate 如何组合成五层流水线。
- **[编译流水线](/zh/docs/architecture/compilation-pipeline)** —— 按执行顺序排列的各个编译阶段。
- **[可信内核](/zh/docs/architecture/trusted-kernel)** —— TCB 的边界范围，以及 `verum_kernel` 如何在支持 Lean / Coq / Isabelle / Agda 复检的同时保持精简体积。
- **[CBGR 内部机制](/zh/docs/architecture/cbgr-internals)** —— `verum_cbgr` 内部的分析套件。
- **[VBC 字节码](/zh/docs/architecture/vbc-bytecode)** —— `verum_vbc` 核心的字节码格式与解释器。
