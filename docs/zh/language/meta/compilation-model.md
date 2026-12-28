---
sidebar_position: 2
title: 编译模型
description: Verum 编译器如何调度元编程 —— 多遍架构、元沙箱、确定性保证以及资源限制。
locale: "zh"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/zh/docs/language/meta/compilation-model"
---

# 元编程编译模型 {#the-metaprogramming-compilation-model}

元编程直接内建于 Verum 的编译管线中，而非作为文本预处理器外挂其上。本页说明编译期代码**何时**运行、沙箱允许和禁止**什么**，以及每次求值受**哪些**资源限制保护。

## 快速开始 {#quick-start}

在编译期求值期间计算对齐布局常量，并在运行期复用同一个 `@const` 函数：

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## 先有鸡还是先有蛋的问题 {#the-chicken-and-egg-problem}

在朴素的单遍管线中，名称解析希望每个生成项在运行前就已经存在，而宏展开则希望已声明的类型和跨文件项在展开前就已可见。

Verum 通过**多遍编译模型**化解这一冲突：在运行展开或语义检查之前，先跨所有模块注册声明。

### 第一遍 —— 解析 + 注册 {#pass-1-parse-register}

cog 中的源文件首先被解析为 AST，随后元注册表阶段
（`crates/verum_compiler/src/phases/meta_registry_phase.rs`）在任何宏展开运行之前扫描顶层声明：

- 将 `meta fn` 声明、`@derive_macro("Name")` 处理器、`@tagged_literal("tag")` 处理器、`@interpolation_handler("name")` 处理器以及 `@differentiable` 声明注册至 `MetaRegistry` 与 `LiteralRegistry`。
- 记录 `extern` FFI 声明，以便元沙箱拦截编译期对外部函数的调用。
- 检查元函数之间的循环依赖（`M005`）。

在第一遍结束时，编译器便拥有所有已注册处理器的跨文件全局视图，与文件顺序或声明顺序无关。

### 第二遍 —— 展开宏 {#pass-2-expand-macros}

利用第一遍建立的注册表，`MacroExpansionPhase`（`crates/verum_compiler/src/phases/macro_expansion.rs`，接入于 `verum_compiler::api::compile_with_config`）会展开编译期构造：

1. 内置派生生成普通 `implement` 块（`verum_compiler::api::compile_with_config` 在第一遍之前针对 `Clone`、`PartialEq`、`Eq`、`Hash`、`TypedRow` 与 `MysqlTypedRow` 运行 `expand_source_derives`；`MacroExpansionPhase` 使用 `DeriveRegistry::new()`，除上述六项外还覆盖 `Debug`、`Default`、`Serialize`、`Deserialize`、`Display`、`Error`、`Builder`、`ShellRender` 与 `Command`，而 `Ord` 则在项目解析路径的 `pipeline/derive_inject.rs` 中注入）。
2. 带标签字面量（`LiteralKind::Tagged`）通过 `LiteralRegistry` 进行解析与校验。
3. `MetaLinter` 分析元函数中的不安全模式（`@safe`/`@unsafe`）。
4. 在卫生系统下展开引用拼接（quote splice），随后执行拼接后卫生检查以捕获意外的名称捕获。

:::note{title="默认 CLI 管线与 MacroExpansionPhase"}

默认 CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）不会对标签字面量调用 `LiteralRegistry::parse_literal`：`verum_fast_parser` 会检查 `json#` 与 `sh#` 的基本结构，`verum_types` 分配名义标签类型，而 `verum_vbc` 将 `sh#` 直接降级为 `ShellCommand.new(...)`。精确的管线边界请参阅 **[标签字面量](/zh/docs/language/tagged-literals)** 与 **[字面量处理器](./literal-handlers)**。

:::

### 第三遍 —— 语义分析 {#pass-3-semantic-analysis}

展开完成后，类型推导、精化检查、CBGR（基于能力与代际的引用）分析、上下文检查以及验证都会在展开后的 AST 上运行。错误消息与 LSP 诊断均基于展开后的代码，并将源码位置跨度指回原始位置。

### 实践中的跨文件解析 {#cross-file-resolution-in-practice}

```verum
// 文件：domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// 文件：api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

由于第一遍在第二遍展开属性之前就已经跨所有模块注册了声明，`UserRecord` 的派生无需人工调整文件顺序或编写前置声明即可看到 `User`。

## 元沙箱 {#the-meta-sandbox}

由于 `meta fn` 直接在编译器内部运行，无限制的 I/O、时钟、随机性或子进程将破坏可复现构建和增量缓存。Verum 在解析、静态检查和求值全过程中对编译期执行强制施加**沙箱**约束。

### 沙箱允许的操作 {#what-the-sandbox-allows}

| 类别 | 允许的操作 |
|----------|--------------------|
| 纯计算 | 全部算术、逻辑、控制流、模式匹配 |
| 集合 | `List`、`Map`、`Set`、`Text` |
| 引用生成（Quoting） | `quote { ... }`、`QuoteBuilder`、`TokenStream` 操作 |
| 反射 | `TypeInfo`、`AstAccess`、`SourceMap`、`DepGraph`、`ProjectInfo`、`CodeSearch`、`Schema` |
| 诊断 | `CompileDiag.emit_error`、`emit_warning`、`emit_note`、`emit_help`、`diagnostic()` |
| 卫生性 | `Hygiene.gensym`、`call_site`、`def_site`、`mixed_site`、`invocation_id`、`stage_unique_ident` |
| 构建资产 | `BuildAssets.load`、`load_text`、`exists`、`list_dir`、`metadata`（项目作用域内只读） |
| 缓存 | `MacroState.cache_get`、`cache_set`、`memo`、`depend_on_file`、`depend_on_type` |
| 并行元计算 | 用于 CPU 密集型编译期工作的 `meta async fn` |

### 沙箱禁止的操作 {#what-the-sandbox-forbids}

| 类别 | 禁止的操作 | 错误码 |
|----------|----------------------|------------|
| 网络 I/O | 套接字、HTTP 客户端、任何网络调用 | `M306` |
| 越界文件 I/O | 任何文件系统写入，或超出 `BuildAssets` / 项目根目录的读取（`..` 或绝对路径） | `M306`, `M308` |
| 时钟与随机性 | 系统时钟、单调计时器、随机数生成器（RNG） | `M301` |
| 进程派生与 FFI | 子进程执行与 `extern` FFI 调用 | `M301` |
| `unsafe` 代码块 | 元代码中的裸指针 / `unsafe` 构造 | `M307` |
| 可变全局状态 | 跨调用共享的可变全局状态 | `M301` |

被禁止的操作会在静态阶段或进入求值时被拒绝，并触发沙箱诊断码（`M301`–`M308`）。

### 确定性保证 {#determinism-guarantees}

1. **输出由输入决定。** 给定相同的源码记号与 `BuildAssets` 输入，元函数在每次构建中都会产生完全一致的输出。
2. **可缓存。** `MacroState.cache_get` / `cache_set` 与编译器的增量缓存均以输入指纹为键缓存结果。
3. **可复现构建。** 在不同机器上编译同一个 cog 会产出完全一致的 VBC（Verum 字节码）输出与证明元数据。
4. **安全的 cog 分发。** 使用者无需信任作者的构建主机，即可验证携证明的 cog。

### `BuildAssets` —— 项目作用域只读文件 {#buildassets-project-scoped-read-only-files}

加载版本文件、模式定义或静态模板需使用 `BuildAssets` 上下文：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

`BuildAssets` 强制执行的规则：

- 路径相对于项目根目录或已配置的资产目录进行解析；绝对路径和 `..` 路径穿越会被阻止（`M308`）。
- 解析到项目根目录之外的符号链接会在读取前被拒绝。
- 不存在任何写入 API；元函数无法修改文件系统。
- 资产读取与依赖追踪集成（`MacroState.depend_on_file`）。

## 元异步函数 {#meta-async-functions}

`meta async fn` 支持 CPU 密集型的并行编译期任务（例如并发处理彼此独立的类型或模式定义）：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

在 `meta async fn` 内部，沙箱规则依然严格生效：运行时 I/O 上下文（`Http`、`FileSystem`、`Database`）在编译期绝不会处于作用域内。

## 元代码检查器 {#the-meta-linter}

在硬性沙箱检查之外，`MetaLinter`
（`crates/verum_compiler/src/meta/linter/`）还会静态分析 `meta fn` 函数体中的安全与可靠性隐患：

- **安全模式（报错）：** SQL 注入、命令注入、路径穿越、动态代码执行、不安全内存访问、隐藏 I/O、全局状态修改以及敏感数据暴露。
- **安全性与性能警告：** 未转义的字符串拼接或使用外部输入的格式化、未检查的类型转换、可能的编译期 panic（`panic` / `unwrap`）、无界递归或循环、访问运行时 API、非确定性操作以及过高的圈复杂度。
- **安全性注解：** 若标注了 `@safe` 的 `meta fn` 被检测到任何不安全模式，则会触发静态检查失败；未标注的函数若被检测到不安全模式，则会发出警告并自动标记为 `@unsafe`。

请参阅 [诊断码](./error-codes) 获取完整的诊断目录。

## 编译期资源限制 {#compilation-time-resource-limits}

每次元调用都在 `ResourceLimiter`（`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`）强制实施的显式资源限制下执行：

| 资源 | 沙箱默认值 | 严格配置文件 | 宽松配置文件 | 错误码 |
|----------|-----------------|---------------------|--------------------|------------|
| 循环迭代次数 | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| 递归深度 | `1_000`（`core.meta` 中 `DEFAULT_RECURSION_LIMIT = 256`） | `100` | `10_000` | `M303` |
| 内存分配 | `100 MB`（`core.meta` 中 `DEFAULT_MEMORY_LIMIT = 64 MB`） | `10 MB` | `1 GB` | `M302` |
| 执行超时 | `30_000 ms`（30 秒） | `5_000 ms`（5 秒） | `300_000 ms`（5 分钟） | `M305` |

`meta fn` 可在编译期通过 `MetaRuntime`（`MetaRuntime.recursion_limit()`、`iteration_limit()`、`memory_limit()`、`timeout_ms()`）或按阶段通过 `StageInfo`（`stage_recursion_limit()`、`stage_iteration_limit()`、`stage_memory_limit()`、`stage_timeout_ms()`）查询当前生效的限制。

当宏接近资源预算时，请使用 `MacroState.memo` / `MacroState.cache_set` 缓存重复的子计算，而不要依赖调高限制上限。

## 可观测性 {#observability}

通过 `CompileDiag` 发出的编译期诊断会直接呈现在 `verum build`、`verum check` 和 LSP 中，而 `MetaBench` 在元代码内暴露编译期计时器和内存计数器。目前 `verum build` 或 `verum check` 尚未实现用于导出展开后源码的专用 CLI 标志（例如 `--show-expansions`）。

## 另请参阅 {#see-also}

- **[宏形式](./macro-kinds)** —— 派生、属性、类函数与声明式形式。
- **[引用生成与卫生性](./quote-and-hygiene)** —— `quote { ... }`、`QuoteBuilder` 与作用域集（sets-of-scopes）卫生性。
- **[分阶段编译](./staging)** —— N 阶段引用生成、`lift` 与跨阶段引用。
- **[记号流 API](./token-api)** —— `TokenStream`、`Token`、`Literal` 与 `MetaSpan`。
- **[诊断码](./error-codes)** —— 元子系统发出的全部 `M0xx`–`M6xx`、`E0410`、`E0441`–`E0446` 与 `W04xx` 诊断码。
