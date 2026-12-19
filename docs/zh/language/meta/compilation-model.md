---
sidebar_position: 2
title: 编译模型
description: Verum 编译器如何调度元编程——多遍架构、元沙盒与确定性保证。
locale: "zh"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "286138f115111709"
slug: "/zh/docs/language/meta/compilation-model"
---

# 元编程编译模型 {#the-metaprogramming-compilation-model}

元编程在 Verum 中并非事后补丁；整个编译器正是围绕它而设计的。本页从底层解释编译期代码**如何**运行、**何时**运行、**允许做什么**，以及这些约束**为何**存在。如果你想编写宏、派生（derive）或字面量处理器，在阅读元编程章节的任何其他内容之前，都应当先阅读本页。

## 鸡生蛋与蛋生鸡问题 {#the-chicken-and-egg-problem}

一个朴素的编译流水线如下所示：

1. 解析整个源文件。
2. 对照完全填充的符号表解析每个标识符。
3. 对每个表达式进行类型检查。
4. 展开宏……等等。

如果宏展开放在最后，第 2 步又怎么能解析一个尚未展开的宏调用呢？如果宏展开放在最前，宏又如何检视它需要据以生成代码的类型呢？

Verum 通过一种**多遍（multi-pass）编译模型**解决了这一问题：它反转了常规顺序，在任何按函数进行的（per-function）类型检查之前先执行跨文件注册。具体顺序如下：

### Pass 1 —— 解析 + 注册 {#pass-1-parse-register}

`cog` 中的每个文件（及其传递依赖）都会被并行解析。每个 Pass 1 工作单元会：

- 构建其文件的 AST。
- 遍历顶层声明，将每一个 `type`、`fn`、`meta fn`、`context`、`protocol` 和 `@meta_macro` 注册到以全限定路径为键的**元注册表（meta registry）**中。
- 记录每一项的属性列表、泛型参数与签名——但*不记录*其函数体。
- 记录文件中出现了哪些 `@-attribute` 调用及其参数。

在 Pass 1 结束时，编译器就已经知道了程序定义的每一个名称、需要调用的每一个宏，以及每次调用出现的位置——但尚不知道任何函数体的具体行为。

### Pass 2 —— 展开宏 {#pass-2-expand-macros}

来自 Pass 1 的元注册表现在充当展开阶段的解析预言机（oracle）。对于程序中的每一次 `@-attribute` 调用：

1. 在注册表中查找该宏对应的 `meta fn`。
2. 将该次调用的参数解析为 token 树。
3. 在**元沙盒**（见下文）中运行该元函数，并将这些 token 作为输入传入。
4. 接收一个 `TokenStream` 作为输出。
5. 将输出拼接（splice）回 AST 中，替换原始调用。

存在嵌套时，展开按自底向上的顺序进行；当宏的输出中包含进一步的宏调用时，则会迭代展开直至达到不动点。编译器会强制执行最大展开深度限制，以防止失控递归；参见下方的**编译期预算**。

### Pass 3 —— 语义分析 {#pass-3-semantic-analysis}

只有在所有宏都完成展开之后，编译器才会在**完全展开后的 AST** 上运行类型推导、精化检查、CBGR 分析、上下文检查以及语义流水线的其余阶段。程序员在错误消息中看到的一切、LSP 在悬停提示中展示的一切，都是基于这一完全展开后的形式。

### 为什么这个顺序很重要 {#why-this-order-matters}

- **跨文件名称解析无需单独的构建系统即可工作**：文件 *A* 中的宏可以引用文件 *B* 中定义的类型，因为 Pass 1 在 Pass 2 展开 *A* 的宏调用之前就已经注册了 *B* 的类型。
- **宏可用的类型信息是精确的**：派生宏内部调用的 `TypeInfo.fields_of<T>()` 看到的是程序员实际声明的字段，而不是某种半成品占位符。
- **报错会归咎于正确的位置**：生成函数体内部的类型错误会指向产出它的 `quote { ... }` 代码行，而不是宏调用点。跨度映射（span-mapping）机制会在每次拼接过程中追踪来源出处。

### 实践中的跨文件解析 {#cross-file-resolution-in-practice}

```verum
// 文件：domain/user.vr
pub type User is { id: Int, name: Text, email: Text };

// 文件：api/endpoints.vr
mount domain.user;

@derive(Serialize, Deserialize)       // pass 1 注册 @derive，
pub type UserDto is User;             // pass 1 注册 UserDto，
                                      // pass 2 展开 @derive 时同时使用
                                      // User 的字段（来自 domain/user.vr）
                                      // 与 UserDto 的声明
```

单遍编译器会要求程序员手动排列文件顺序，或者手动前置声明类型。Verum 两者都不需要。

## 元沙盒 {#the-meta-sandbox}

`meta fn` 运行在编译器内部。如果元函数能够执行网络 I/O、读取时钟或派生任意子进程，编译器的输出就不再是其输入的纯函数——同一份源码在两台机器上构建可能会产出不同的二进制文件。对于一门依赖确定性编译和携带证明产物（proof-carrying artefacts）来分发 cog 的语言而言，这是绝不可接受的。

Verum 对每个元函数强制施加一个**沙盒**。该沙盒在**三个层级**上同时强制执行：解析器、解释器和类型检查器。仅绕过其中一层并不足以突破沙盒限制。

### 沙盒允许的操作 {#what-the-sandbox-allows}

| 类别 | 允许的操作 |
|---|---|
| 算术运算 | 所有运算符，所有数值类型 |
| 集合 | `List`、`Map`、`Set`、`Text` —— 完整 API |
| 引用（Quoting） | `quote { ... }`、`unquote`、token 树操作 |
| 反射 | `TypeInfo`、`AstAccess`、`SourceMap`、`DepGraph`、`ProjectInfo` |
| 诊断 | `CompileDiag.emit_error`、`emit_warning`、`emit_note`、`abort` |
| 卫生性（Hygiene） | `Hygiene.gensym`、`call_site`、`def_site` |
| 构建资产 | `BuildAssets.load_text`、`load_bytes` —— *作用域限定在项目目录内* |
| 缓存 | `MacroState.cache_get` / `cache_put` —— 以输入指纹为键 |
| 并行计算 | 用于 CPU 密集型并行编译期任务的 `meta async fn` |

### 沙盒禁止的操作 {#what-the-sandbox-forbids}

| 类别 | 禁止的操作 |
|---|---|
| 网络 I/O | `tcp_connect`、`http.get`、`udp_bind`，以及任何跨越套接字的操作 |
| 文件 I/O（外部） | 项目目录或其声明的资产根目录之外的任何路径 |
| 时钟 / 随机性 | `Clock.now`、`Random.next`、`Time.monotonic` —— 非确定性操作 |
| 进程派生 | `Process.spawn`、`Command.run`、针对 `execve` 的 FFI |
| 可变全局变量 | 从一开始就不存在可变全局变量；任何试图合成可变全局变量的尝试都会被捕获 |
| 线程派生 | 拒绝裸 `spawn`；仅允许 `meta async fn`，且仅限 CPU 密集型并行工作 |

该沙盒**不是运行时权限检查**。被禁止的操作会被*静态拒绝*——只要元函数体首次引用其中之一，解析器或解释器就会抛出 `SandboxError`，指出被禁止的调用并提示受认可的替代方案。

### 确定性保证 {#determinism-guarantees}

在沙盒约束下，以下保证成立：

1. **输出由输入唯一决定。** 以相同的 token 树输入和相同的 `BuildAssets` 内容调用元函数，在每次构建和每台机器上都会产生逐比特完全一致的输出。
2. **可缓存。** 增量编译缓存可以对元函数的输入计算指纹，并原封不动地复用此前的输出。`MacroState.cache_put` 是由元函数控制的*显式*缓存；编译器同时还维护着一个以完整输入指纹为键的*隐式*缓存。
3. **可重现构建。** 同一个 cog 在两台不同机器上（或在同一台机器上相隔两天）的两次构建会产出完全相同的 VBC（Verum 字节码）输出。证明证书、字节偏移以及嵌入的元数据全部匹配。
4. **安全可分发。** 由于 cog 的 VBC 载荷是其源码的纯函数，cog 消费方可以对照源码校验其证明证书，而无需信任作者的构建机器。

### `BuildAssets` —— 狭义的文件 I/O 例外 {#buildassets-the-narrow-file-i-o-exception}

文件读取是一个特例。构建脚本读取 `VERSION` 或嵌入 schema 是一种合理且常见的模式。`BuildAssets` 上下文暴露了一套作用域受限的文件 I/O API：

```verum
meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(&f"failed to read VERSION: {e}", Span.current());
            TokenStream.empty()
        }
    }
}
```

语义：

- 路径始终相对于 cog 的清单根目录，或者相对于 `verum.toml` 中 `[assets]` 节显式列出的目录进行解析。绝对路径与包含 `..` 段的路径会被拒绝。
- 读取操作会记录在构建的依赖图中。编辑某个资产文件会使读取过它的所有使用 `BuildAssets` 的宏失效。
- 不存在任何写入 API。元函数无法修改文件系统。

## 元异步函数 {#meta-async-functions}

`meta async fn` 是在编译期运行并行任务的唯一途径。它专用于可分解的 **CPU 密集型**元计算——例如为五十个类型运行五十个独立的派生，或者解析五十份 GraphQL schema。

```verum
meta async fn generate_all<T: TypeList>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let types = T.enumerate();
    let streams = types.iter()
        .par_map(|t| generate_one(t).await)   // 并行运行元任务
        .collect();
    TokenStream.concat(streams)
}
```

沙盒规则在 `meta async` 内部不会放宽。特别地，`meta async fn` **不能**用于并发执行 I/O——因为它根本无法执行任何 I/O。编译器在类型层面强制执行这一点：在元函数内部，`Http`、`FileSystem`、`Database` 以及其他运行时上下文均不在作用域内。

## 元静态检查器（Meta Linter） {#the-meta-linter}

在硬性沙盒之外，还会运行一个静态分析 Pass，对那些*被允许但可疑*的模式发出警告。例如：

- 派生宏读取其派生目标类型的私有字段。这通常是派生宏中的一个 bug。
- 元函数在没有基准情形的情况下递归展开自身。编译器本就会强制施加深度限制，但静态检查能够更早捕获它。
- 属性宏的输出中包含在当前阶段无法解析的 `@-invocation`。
- 尽管处于沙盒之中，但在可观测行为上仍呈现非确定性的 `meta fn`——例如依赖以未定型键构造的 `Map` 的迭代顺序。

静态检查的发现会显示在 `verum build` 输出以及 LSP 中。启用的检查集合在 `verum.toml` 的 `[meta.linter]` 下配置；单个检查项可以通过在元函数声明处添加 `@allow(...)` 属性来静默。有关诊断类别的权威列表，请参阅[诊断](./error-codes)页面。

## 可观测性 —— `--show-expansions` {#observability-show-expansions}

:::note{title="尚未实现"}

`verum build` 或 `verum check` 目前尚未接受 `--show-expansions` 标志——两者均会返回 `error: unexpected argument '--show-expansions' found`。下文描述的是计划中的工具设计。

:::

编译期代码本质上对运行时调试器是隐藏的。向 `verum build`（或 `verum check`）传入 `--show-expansions` 会转储构建中每次宏调用展开后的源码，其中生成的 token 会带有类似 `/* generated by @derive(Clone) at src/user.vr:3 */` 的注释，以便追溯回原始调用点。

同样的信息也可以通过 LSP 交互式查看——将鼠标悬停在宏调用上即可在编辑器中内联查看其展开结果。

## 编译期预算 {#compilation-time-budget}

元编程存在开销，且该开销是显式可见的。以下四项限制适用：

- **时间限制**——单次元函数调用默认分配 10 秒预算。
- **内存限制**——单个元函数的堆默认上限为 256 MB。
- **深度限制**——元函数递归默认上限为 256 层调用。
- **确定性检查**——如果增量编译缓存发现两次具有相同指纹的调用产出了不同的输出，构建会立即中止而不是缓存结果。这是一道安全防线；触发该检查意味着存在编译器 bug。

通过在元函数自身上应用元属性，可以按函数单独调整每一项限制：

```verum
@meta[recursion_limit = 1000]
meta fn deep_walker(node: AstNode) -> TokenStream { ... }

@meta[timeout = 60_000]        // 60 秒
@meta[memory   = 1024]         // 1 GB
meta fn heavy_codegen(schema: Text) -> TokenStream { ... }
```

在生产环境中调高这些限制很少是正确的解法；通常这意味着宏应当通过 `MacroState.cache_*` 缓存中间结果，或者拆分为多个更小的调用。触及限制时，诊断信息会指出引发问题的元函数、其配置的预算，以及耗尽预算的位置。

## 另请参阅 {#see-also}

- **[宏的种类](./macro-kinds)**——派生宏、属性宏、类函数宏与声明宏——四种表层形式及其各自适用场景。
- **[Quote 与卫生性](./quote-and-hygiene)**——`quote { ... }` 如何构造 token 树以及卫生模型如何防止变量捕获。
- **[多阶段编程（Staging）](./staging)**——N 阶段 quote、`lift`、跨阶段引用。
- **[Token 流 API](./token-api)**——元函数所操作的 `TokenStream`、`Ident`、`Literal` 和 `Span` 类型。
- **[错误代码](./error-codes)**——元子系统发出的所有 M4xx、M5xx、ML6xx 代码。
