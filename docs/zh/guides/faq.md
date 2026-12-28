---
sidebar_position: 1
title: 常见问题
description: 在你安装之前就可能想问的问题解答。
locale: "zh"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/zh/docs/guides/faq"
---

# 常见问题 {#frequently-asked-questions}

## 快速开始 {#quick-start}

在一个最小的可运行示例中结合精化类型（`MetricValue`）、语义集合（`List<T>`）以及默认的 Tier 0 借用引用（`&List<MetricValue>`）：

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## 语言 {#language}

### 当前的稳定性如何？ {#what-is-the-current-stability}

文档中所载的核心特性集均已实现并经过一致性套件的验证：精化类型、依赖类型、立方同伦类型论（cubical HoTT）、SMT 验证、VBC（Verum 字节码）解释器以及 LLVM AOT 全部打包在单一 `verum` 二进制文件中发布。较新的特性（如立方范式化、MLIR GPU）仍存在一些打磨空间。请预期早期采用阶段的些许摩擦。

### 它的运行速度有多快？ {#how-fast-is-it}

LLVM-AOT 构建秉持**与原生 C 对齐（1×）**的基准线——任何低于该基准线的工作负载都会被视为亟待修复的缺陷，而非可接受的区间。
[CBGR（基于能力与代际的引用）引用模型](/zh/docs/language/cbgr)为未获提升的 Tier-0 解引用设定了 **< 15 ns** 的设计目标——在绝大多数代码中几乎不可察觉，而在逃逸分析将引用提升为 `&checked T` 时则会被完全消除（`0 ns`）。

### 我能用它来做嵌入式 / 裸机开发吗？ {#can-i-use-it-for-embedded-bare-metal-work}

可以。标准库使用 `@cfg(runtime = "embedded")`（仅栈，无堆）和 `@cfg(runtime = "none")`（无运行时，`core/sys/no_runtime.vr`）区分独立目标与极简目标；在 `verum.toml` 中，`[runtime]` 用于配置运行时行为（`cbgr_mode`、`async_scheduler`、`heap_policy` 等），而非接受字符串形式的 `runtime = "..."` 键——确切的配置文件矩阵与当前 CLI 选择器限制请参阅[运行时层级与配置文件](/zh/docs/architecture/runtime-tiers#axis-3-runtime-profiles)。生成的 AOT 程序在 Linux/FreeBSD 上需要直接系统调用，在 macOS 上需要 libSystem，在 Windows 上需要 kernel32/ntdll，而在嵌入式目标上则需要裸机底层设施。原生实现仍存在部分缺口；在依赖某个产物进行独立部署之前，请先查阅 [AOT 无 libc 状态](/zh/docs/architecture/no-libc-architecture)。宿主 CLI 与解释器具有独立的干净操作系统兼容性要求，可以使用 libc。

### 它有垃圾回收吗？ {#does-it-have-garbage-collection}

没有。CBGR 是其内存模型：唯一所有权（`Heap<T>`）、原子引用计数共享（`Shared<T>`）以及借用引用（`&T`），后者携带代际计数器并在解引用时校验（`< 15 ns` 设计目标，或在逃逸分析提升后为 `0 ns`）。没有 GC 停顿。

### 异步支持如何？ {#what-about-async}

一等公民支持：`async fn`、`.await`、工作窃取执行器、异步通道、广播与信号量、通过 `nursery` 实现的结构化并发，以及作为关键字表达式的 `select`（同时在 `core.sync` 中提供同步的 `Mutex` 与 `RwLock`）。参见 [异步编程](/zh/docs/stdlib/async)。

### 支持 Windows / macOS / Linux 吗？ {#does-it-work-on-windows-macos-linux}

三者均支持，此外还支持 WASM、嵌入式和无运行时（no-runtime）目标。iOS 与 Android 目标尚未支持。

---

## 验证 {#verification}

### 这是一门定理证明器吗？ {#is-this-a-theorem-prover}

它*具备*定理证明器级别的证明能力（参见[证明](/zh/docs/verification/proofs)），但你并不需要非用不可。绝大多数代码只使用[精化类型](/zh/docs/language/refinement-types) + `@verify(formal)`，用起来的感觉更像是“极强的类型检查”，而非“定理证明”。

### 我必须证明所有东西吗？ {#do-i-have-to-prove-everything}

不需要。验证是一个[渐进光谱](/zh/docs/foundations/gradual-verification)。`application` 与 `systems` 配置文件默认采用 `runtime`（而 `research` 配置文件在 `dev`/`test` 下默认为 `formal`、在 `release` 下默认为 `certified`，且 `[verify].default_strategy` 默认为 `"formal"`）。你只在真正关键的地方按需启用 `@verify(static)`、`@verify(formal)` 或更高级别。

### 它使用哪款 SMT 求解器？ {#which-smt-solver-does-it-use}

语言层与具体后端解耦。工具链在能力路由器背后集成了多个求解器适配器——不同理论（LIA / 位向量 / 数组 vs 字符串、非线性算术、SyGuS、有限模型查找）会路由至不同的适配器；`@verify(thorough)` 会在多个求解器间交叉验证。参见 [SMT 路由](/zh/docs/verification/smt-routing)。

### 求解器超时时会发生什么？ {#what-happens-when-the-solver-times-out}

每条证明义务默认限时 10 秒（`solver_timeout_ms = 10000`）。超时后，回退策略会改用其他求解器重试。可在 `verum.toml [verify]` 中通过 `solver_timeout_ms` 与具名配置文件 `[verify.profiles.<name>]` 进行配置（通过 `--verify-profile <name>` 选用；注意 `[verify.modules.*]` 目前仅作前瞻性解析，尚未接入分发逻辑）。

### 我能否在不重新验证的情况下校验外部库的证明？ {#can-i-check-proofs-of-an-external-library-without-re-verifying}

可以——即携证代码（proof-carrying code）。VBC 归档文件中会为其证明义务嵌入 `ProofCertificate`；使用方无需运行完整编译器即可离线校验该证书包。参见[证明 → PCC](/zh/docs/stdlib/proof#proof-carrying-code-pcc-vr)。

---

## 类型 {#types}

### 精化类型真的没有运行时开销吗？ {#do-refinement-types-really-have-zero-runtime-cost}

是的。所有精化条件都会在类型检查之后被擦除。在运行时，该值就只是一个普通的 `Int`（或对应的基础类型）。

### 我能用它们来进行领域建模吗？ {#can-i-use-them-for-domain-modelling}

这正是其最主要的用途：

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

对于诸如电子邮件地址之类的完整正则表达式格式，请在边界处使用 `core.text.regex.Regex.new` 进行校验，并将结果包装在新类型中。参见[精化类型模式](/zh/docs/cookbook/refinements)。

### `List<T>` 和 `Vec<T>` 有什么区别？ {#what-s-the-difference-between-list-and-vec}

Verum 中没有 `Vec`。[语义诚实](/zh/docs/foundations/semantic-honesty)：类型描述的是语义，而非内存布局。`List<T>` 表示“有序集合”这一语义。默认实现是连续的可增长缓冲区；明天的实现或许会改变——而源码无需任何改动。

### 我还能做底层的非安全操作吗？ {#can-i-still-do-unsafe-low-level-stuff}

可以：`&unsafe T`、`*const T`、`*mut T`、`*volatile T`、`unsafe fn`、`extern "C"` 块。用于 FFI、内存映射 I/O、分配器实现以及 `core.mem` 内部原语。

---

## 工具链 {#tooling}

### IDE 支持如何？ {#ide-support}

完整的 LSP 3.17 支持。VS Code 扩展（[Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)）、Neovim 配置以及 Emacs `lsp-mode` 配置见[安装指南](/zh/docs/getting-started/installation)。支持的功能包括：附带反例的实时诊断、代码补全、内联类型提示、CBGR 引用层级提示、精化提示以及快速修复。

### 调试器呢？ {#debugger}

`verum dap` 实现了 Debug Adapter Protocol（调试适配器协议）。可与任何兼容 DAP 的前端配合使用（VS Code、nvim-dap、IntelliJ）。

### 软件包注册表呢？ {#package-registry}

`verum package publish`、`search` 和 `install` 使用项目的 `[registry].index` URL。注册表服务以及完整的发布到构建工作流仍在开发中。源码发布接受带版本号的注册表依赖；本地依赖和 Git 依赖必须在发布前显式替换。CLI 清单文件会拒绝 IPFS 依赖字段。支持的命令与限制请参见 [Cog 软件包](/zh/docs/tooling/cog-packages)。

### 我能编写一个调用 C 代码的单一二进制程序吗？ {#can-i-write-one-binary-that-calls-out-to-c}

可以。使用带有边界契约（前置条件、内存效应、线程安全性、所有权转移、错误协议）的 `extern "C"` 块即可。参见 [FFI](/zh/docs/language/ffi)。

### 相当于 `cargo add` 的命令是什么？ {#where-s-cargo-add}

`verum deps add <dep>`。完整的工具链命令请参见 [CLI 参考](/zh/docs/reference/cli-commands)。

---

## 学习 {#learning}

### 我该从哪里开始？ {#where-do-i-start}

1. [安装](/zh/docs/getting-started/installation)（`curl ... | sh`）。
2. [Hello, World](/zh/docs/getting-started/hello-world)（5 分钟）。
3. [语言导览](/zh/docs/getting-started/tour)（10 分钟）。
4. 挑选一个贴近你任务的[实用指南配方](/zh/docs/cookbook)。
5. 想理解*为什么*这样设计时，阅读[设计哲学](/zh/docs/foundations/principles)。

### 我熟悉 Rust / TypeScript / Go，有快速对照表吗？ {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [从 Rust 迁移](/zh/docs/migrating/from-rust)
- [从 TypeScript 迁移](/zh/docs/migrating/from-typescript)
- [从 Go 迁移](/zh/docs/migrating/from-go)

### 进阶特性的推荐学习顺序是什么？ {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **精化类型** —— 随处可见；从这里开始。
2. **上下文系统** —— 用 `using [...]` 取代全局变量。
3. **结构化并发** —— `nursery`、`select`。
4. **三级引用模型** —— 初学时 CBGR 几乎是无感的；当性能成为瓶颈时，再将其提升为 `&checked T`。
5. **`@verify(formal)`** —— 为一个关键函数加上注解，看看求解器会反馈什么。
6. **依赖类型 / 立方类型论** —— 等你有明确需求时再使用。

---

## 设计 {#design}

### 为什么没有 `null`？ {#why-no-null}

因为默认可空的设计曾导致“十亿美元的错误”。`Maybe<T>` 将值缺失显式表达为一个独立分支，编译器会强制你处理它。

### 为什么要设计三级引用？ {#why-three-reference-tiers}

因为单一层级要么永远付出检查代价（`< 15 ns` 设计目标——很小，但在热循环中并非零开销），要么永远为零检查（作为默认选项又过于危险）。逃逸分析会在可证明安全时自动将 `&T` 提升为 `&checked T`；你既保留了良好的编码人体工程学，又让编译器代劳完成证明。

### 为什么宏使用 `@` 而不是 `!`？ {#why-not-for-macros}

因为 `!` 保留用于逻辑非与永不返回类型（never type），Verum 统一使用 `@` 前缀表示编译期构造（`@derive`、`@cfg`、`@verify` 以及诸如 `@sql_query` 的用户自定义宏），而 `print(...)` 和 `assert(...)` 等内置操作是普通函数，`f"..."` 则是格式字面量。

### 为什么把包管理器（包单元）叫做 `cog`？ {#why-name-the-package-manager-cog}

因为 “package” 一词已被过度复用，“crate” 已被占用，而 **cog**（齿轮）正是指能够相互啮合、驱动庞大机械运转的部件。这个隐喻名副其实。

### 为什么叫作 Verum 这个拉丁词？ {#why-latin}

*Verum* 意为“真理/真实”。这门语言正是围绕“让程序的正确性命题能够被机械检验”而构建。而且这是我们能找到的最简短、最独特的名字。

---

## 另请参阅 {#see-also}

- **[故障排查](/zh/docs/guides/troubleshooting)** —— 当事情出错时。
- **[最佳实践](/zh/docs/guides/best-practices)** —— 经验丰富的开发者如何组织代码。
- **[设计哲学](/zh/docs/foundations/principles)** —— 背后的设计理据。
