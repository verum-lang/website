---
sidebar_position: 8
title: Crate 地图
description: "Verum 文档：Crate 地图。"
locale: "zh"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/zh/docs/architecture/crate-map"
---

# Crate 地图 {#crate-map}

Verum 编译器工作区中的每一个 crate——根 `Cargo.toml` 中声明的全部 43 个成员——及其职责与代表性入口点。该工作区是位于仓库根目录的单个 Cargo 工作区；下文的 `Layer 0 → Layer 4` 划分反映的是构建依赖顺序，而非目录布局。

## 快速上手 {#quick-start}

运行一个覆盖完整编译器 crate 栈的小型模块——从 `verum_lexer` 与 `verum_fast_parser` 到 `verum_types`，再到 `verum_vbc`：

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## Layer 0 — 基础层 {#layer-0-foundation}

| Crate | 用途 | 关键文件 |
|-------|---------|-----------|
| `verum_common` | 共享语义类型原语（`List`、`Text`、`Map`、`Set`、`Maybe`、`Shared`）、规范 CBGR 布局常量以及分配头偏移量——被其他所有编译器 crate 依赖。 | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | 集中式错误层次结构：一个可从每个 crate 访问的统一 `VerumError`，使跨 crate 错误无需动态错误装箱即可组合。 | `error.rs`, `unified.rs`, `context.rs` |

## Layer 1 — 解析层 {#layer-1-parsing}

| Crate | 用途 | 关键文件 |
|-------|---------|-----------|
| `verum_lexer`        | 零外部依赖、O(1) 有界栈帧的原生手写词法扫描器，以及面向 IDE 工具链的无损琐碎符号（trivia）词法分析。 | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | 主递归下降解析器——直达 AST，零无损树开销。编译管线所使用的活跃解析器。 | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | IDE 解析器：无损（`syntax_bridge::LosslessParser`）且增量（`IncrementalDocument`）。不在编译路径上——编译由 `verum_fast_parser` 负责——但被 `verum_lsp` 用于格式化、诊断与语义标记，同时也被 `vtest` 和集成测试使用。 | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | AST 节点定义、元函数注册表（`meta_fn.rs`）以及结构化源码定义编码。 | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | 过程宏 crate（`#[derive(DefinitionNode)]`），为 `verum_ast` 定义标识生成浅层、结构有界的字段编码器。 | `lib.rs` |
| `verum_syntax`       | 无损（红绿）语法树基础设施，供格式化器、IDE 和结构化编辑工具使用。 | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Layer 1.5 — 共享协议类型 {#layer-1-5-shared-protocol-types}

| Crate | 用途 | 关键文件 |
|-------|---------|-----------|
| `verum_protocol_types` | 基础协议 / GAT / CBGR 谓词 / 特化格（specialisation-lattice）的**纯类型定义**，不包含验证逻辑。位于 `verum_ast` 与类型/SMT crate 之间，使 `verum_types` 和 `verum_smt` 可以共同依赖它而不会产生循环依赖。 | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Layer 2 — 类型系统与验证层 {#layer-2-type-system-verification}

| Crate | 用途 | 关键文件 |
|-------|---------|-----------|
| `verum_types`        | 类型推导、合一、精化类型、依赖类型、立方体类型、协议一致性（coherence）、穷尽性检查、上下文解析、计算属性、Kind 推导、型变、QTT 使用量追踪以及分片 `VRMETA2` 元数据索引。 | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | 三层引用分析套件（CBGR——基于能力与代际的引用）。包含所有决定 `&T` 引用能否从 Tier 0（默认，运行时检查）提升至 Tier 1（已证明安全）的编译期分析。 | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | 按能力路由的 SMT 层：基于可插拔求解器适配器 trait 的组合执行器（portfolio executor）、证书存储、证明回放桥接、精化 / 依赖 / 穷尽性后端、立方体策略（tactics）、分离内核桥接。后端接口与求解器无关；具体适配器位于 feature flag 之后。 | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | 霍尔逻辑、VCGen（验证条件生成）、渐进式验证级别、策略求值、依赖验证器、证书回放以及内核复检入口点。 | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | 可移植的 `#![forbid(unsafe_code)]` 原生证明项检查器，对编译器与 SMT 求解器零依赖。拥有 `verum-native/1`（及 `verum-native-funext/1`）双路替换（`proof_checker.rs`）+ NbE（`proof_checker_nbe.rs`）证书检查器、有界回放准入与工作进程隔离、Lean 导出以及独立的 `verum-proof` 二进制文件。 | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **LCF 风格的可信证明内核核心。** 重新导出 `verum_proof` 的双路替换 + NbE 检查器（`proof_checker.rs`、`proof_checker_nbe.rs`），并提供元宇宙提升检查器、证明树、公理注册表、规范规则组（canonical-rule battery）、差分内核注册表、内建函数分发、ATS-V 架构类型检查、分离逻辑，以及可靠性模式导出器，用于为 Lean、Coq、Isabelle（结构片段）和 Agda（清单）导出抽象的 38 条内核可靠性模式目录——这不同于 `verum export`，后者会以失败关闭（fail-closed）策略拒绝外部证明助手定理导出并返回退出码 `106`。审计预算：单名审阅者在单个会话内完成。 | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | 进程外源码证明验证与作用域繁饰（elaboration）（`verum-source-replay` 二进制文件）。将精确的 Verum 源码通过 `verum_fast_parser` 繁饰为可移植的 `verum_proof` 原生判定，并在资源受限的宿主工作进程内运行不可信回放。 | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | 类型化管线 IR——`verum_ast` 与 `verum_kernel` 之间的稳定契约，提取出来以使各验证阶段共享同一套 IR，而无需从原始 AST 节点重新推导事实。 | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | 错误格式化、源码跨度（span）、标签、代码帧以及富文本诊断渲染器。 | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | 模块解析、并行加载器、一致性（coherence）检查器、cog 解析器、文件挂载处理、精化信息传播、可见性与导出表。 | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Layer 3 — 执行层（VBC 优先） {#layer-3-execution-vbc-first}

| Crate | 用途 | 关键文件 |
|-------|---------|-----------|
| `verum_vbc`     | VBC（Verum 字节码）：指令集、序列化器/反序列化器、归档（`.vbca`）格式、解释器（Tier 0）、从类型化源码/IR 进行 VBC 代码生成、单态化器、内建函数注册表、FFI 编组/跳板（trampolines）、内存内链接器、CBGR 运行时检查。 | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | LLVM（CPU，Tier 1 AOT）与 MLIR（GPU，`@device(gpu)`）后端。将 VBC 直接降级为 LLVM IR（外加内嵌 `.ll` 内建模块——零 C/C++ 垫片）或 MLIR GPU 方言；LLVM 侧涵盖目标三元组门控、系统调用注册表、寄存器/SIMD/MMIO/中断 IR 以及运行时 IR 辅助函数；MLIR 侧涵盖 AOT GPU 二进制发射、方言衔接与实验性 JIT。 | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Layer 4 — 编排与工具层 {#layer-4-orchestration-tools}

| Crate | 用途 | 关键文件 |
|-------|---------|-----------|
| `verum_compiler`    | 编译管线编排：阶段、derive、卫生性、归档上下文加载器、内嵌标准库自举、`VRMETA2` 元数据边车加载、内容寻址存储、增量编译器、单模块路径、分阶段管线、lint 引擎、语义查询、目标规格、链接器配置、配置文件系统。 | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | 生成 `target/precompiled-stdlib/runtime.vbca` 及其 `VRMETA2` 元数据伴随文件的独立二进制程序。当缓存归档的 BLAKE3 校验和过期时由 `verum_compiler/build.rs` 调用。独立于 `verum_cli` 之外，以避免 CLI 需要内嵌归档才能构建的“鸡生蛋、蛋生鸡”循环。 | `main.rs` |
| `verum_lsp`         | 语言服务器协议实现（LSP 3.17）：补全、诊断、悬停提示、代码操作、语义标记、精化验证、穷尽性提示、CBGR 提示、内联值、类型层次结构、工作区索引、脚本模式解析。 | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | 调试适配器协议（DAP）服务器。 | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Verum Studio 宿主、项目分析、受审查的 Agent 操作、进程外源码证明集成以及浏览器工作区 UI。 | `src/`, `ui/` |
| `verum_cli`         | 命令行前端（二进制程序 `verum`）。容纳所有子命令：`build`、`run`、`test`、`check`、`lint`、`fmt`、`lsp`、`dap`、`studio`、`repl`、`bench`、`analyze`、`audit`、`cache`、`cog-registry`、`doc`、`doctor`、`explain`、`init`、`llm-tactic`、`package`（`publish`/`search`）、`proof-draft`、`proof-repair`、`proof-repl`、`stdlib`、`verify`、`watch` 等。 | `main.rs`, `commands/` |
| `verum_integration_tests` | 跨工作区的端到端集成测试套件。 | `lib.rs` |
| `verum_test_support` | 测试套件所基于的共享辅助工具，使夹具（fixtures）与计时测试框架只需编写一次而非按 crate 重复编写。 | `lib.rs` |

## 一致性运行器（`vcs/`） {#conformance-runners-vcs}

有五个工作区成员位于 `crates/` 之外。它们属于 Cargo 工作区构建的一部分，而非独立仓库。

| Crate | 用途 | 关键文件 |
|-------|---------|-----------|
| `vtest`  | 一致性测试套件运行器。读取每个 `.vr` 规范文件顶部的 `@test:` / `@level:` / `@tier:` 指令，并执行其指定的阶段——解析、类型检查、验证、编译、运行或跨层级差分对比。 | `vcs/runner/vtest` |
| `vbench` | `L4-performance` 层级的基准测试运行器。 | `vcs/runner/vbench` |
| `verum_vfuzz`（`vfuzz` 二进制程序） | 面向一致性测试语料库的基于属性的模糊测试框架。 | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | 导入 Isabelle 理论图，用于外部证明器交叉检查路径。 | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | 在相同输入上对比编译期元执行引擎的差分测试框架。 | `vcs/differential/meta_engines` |

## 外部绑定 {#external-bindings}

`crates/llvm/` 子工作区包含树内（in-tree）LLVM/MLIR 绑定——Verum **不**使用 `inkwell` 或 `melior`；LLVM/MLIR 接口由仓库内部维护，以便编译器精确锁定其所依赖的 LLVM 23.1.8 API。

| Crate | 用途 |
|-------|---------|
| `verum_llvm_sys`      | 面向 LLVM 与 LLD 的底层 FFI 绑定，从本地源码构建。 |
| `verum_llvm`          | 封装 `verum_llvm_sys` 的安全 Rust 包装层，提供细粒度优化控制。 |
| `verum_llvm_derive`   | 用于 `verum_llvm` 的过程宏。 |
| `verum_mlir_sys`      | 面向 MLIR C API 的底层 FFI 绑定。 |
| `verum_mlir`          | 基于 `verum_mlir_sys` 的安全 Rust 绑定。 |
| `verum_mlir_macro`    | 用于 `verum_mlir` 的过程宏。 |
| `verum_tblgen`        | 面向 TableGen 的安全 Rust 绑定。 |

另外两个工作区成员（`crates/cvc5-sys` 与 `crates/z3-src`，连同上表列出的 41 个 crate 使工作区成员总数达到 43 个）提供专供 `verum_smt` 使用的内部 SMT 求解器绑定。公开的验证层依然与求解器无关，不会将语言语义绑定到任何外部求解器厂商。

## 构建顺序 {#build-order}

`cargo` 会自动解析依赖 DAG；概念上的构建顺序如下：

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (构建期工具，由 verum_compiler/build.rs 调用)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

位于 `crates/llvm/` 下的 LLVM/MLIR 子工作区按其内部顺序构建（`*_sys` → `*_derive` / `*_macro` → 安全包装层），并由 `verum_codegen`（以及由 `verum_vbc` 消费的 `verum_mlir`）使用。

## 另请参阅 {#see-also}

- **[架构概览](/zh/docs/architecture/overview)** —— 各个 crate 如何组合成五层管线。
- **[编译管线](/zh/docs/architecture/compilation-pipeline)** —— 按执行顺序排列的各个阶段。
- **[可信内核](/zh/docs/architecture/trusted-kernel)** —— TCB 中包含与不包含的内容，以及 `verum_proof` 与 `verum_kernel` 如何在为 Lean、Coq、Isabelle（结构片段）和 Agda（清单）导出抽象 38 条内核可靠性模式目录的同时保持检查核心精简（不同于会以退出码 `106` 拒绝外部证明助手定理导出的 `verum export`）。
- **[CBGR 内部原理](/zh/docs/architecture/cbgr-internals)** —— `verum_cbgr` 内部的分析套件。
- **[VBC 字节码](/zh/docs/architecture/vbc-bytecode)** —— `verum_vbc` 核心处的格式与解释器。
