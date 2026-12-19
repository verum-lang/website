---
sidebar_position: 1
title: 元编程
description: Verum 元编程系统——一种同时用于编译期和运行期的统一语言，将属性、派生、宏、引用模板、字面量处理器与编译期反射融为一体。
locale: "zh"
canonicalId: "language/meta/overview"
canonicalSha256: "55efc339007ea158"
slug: "/zh/docs/language/meta/overview"
---

# 元编程 {#metaprogramming}

Verum 中的元编程并不是一种单独的方言。**你在编译期使用的语言与你在运行期使用的语言完全相同**，拥有同一套类型系统、同一套模块解析、同一套上下文以及同一套工具链——只是在更早的阶段执行而已。没有第二套语法，没有 `macro_rules!` 与过程宏的割裂，也没有与普通表达式解析方式不同的准引用（quasi-quote）。

本页是该子系统的总览图。Verum 中每一个在编译期运行的表面形式——`@attribute`、`@derive`、`@sql_query(...)`、`sql#"..."`、`120_px`、`f"..."`、`@cfg(...)`、`@const`、自定义 `meta fn`、证明策略——最终都通过这里描述的机制进行解析与执行。后续更深入的页面将详述各个组件。

编译期求值仅支持表达式形式的一个子集；语法层面上接受某种写法并不代表求值器支持它。圆括号用于保留计算语义。不受支持的求值会产生诊断信息，而不会隐式转为引用（quotation）：当结果应当是语法而不是求值后的值时，请显式使用 `quote { ... }`。带有未实例化泛型参数的元声明，不会仅仅因为它们没有值参数而被自动执行。

## 编译期 Verum 赋予你的能力 {#what-compile-time-verum-gives-you}

按表达能力递增排列，共有四项核心能力：

1. **编译期求值** —— `@const`、常量折叠、编译期算术。在编译期间计算出的值会直接折叠进输出结果中。
2. **代码生成** —— 属性宏、派生宏、类函数宏、声明宏。将声明或输入 Token 树转换为生成的源码。
3. **编译期反射** —— 检查类型、字段、变体、协议实现、属性、项目清单（manifest）以及依赖图。基于已有的程序结构驱动代码生成。
4. **字面量扩展** —— 带标签字面量（`sql#"..."`、`rx#"..."`）、带后缀字面量（`120_px`、`100_ms`）、插值字面量（`sql"... {id}"`）以及上下文自适应字面量，全部构建在同一原语之上。

这四项能力都运行在确定性、沙箱化的编译期环境中，并通过与运行期依赖注入完全相同的 `using [...]` 子句来声明显式的能力需求。

## 一图看懂心智模型 {#mental-model-in-one-picture}

```
源码 (.vr)
    │
    │  第 1 遍：解析每个文件，注册每个条目
    ▼
元注册表  ─────────────┐
    │                  │
    │  第 2 遍：       │  调用宏时传入：
    │  展开宏          │  • 完整类型信息
    │                  │  • 所标注条目的 AST
    │  ◄───────────────┘  • 卫生上下文
    ▼
展开后的 AST
    │
    │  第 3 遍：类型检查、CBGR（基于能力与代际的引用）、上下文、验证
    ▼
VBC（Verum 字节码）→ 解释器 / AOT
```

这种多遍架构解决了“先有鸡还是先有蛋”的难题：宏需要类型信息来进行检查，而类型又需要先展开宏才能完整呈现。Verum 通过**在展开任何内容之前先完成全部注册**来绕开这一矛盾，使两遍处理都能看到一致的程序视图。详情参见[编译模型](./compilation-model)。

## 表面语法形式一览 {#the-surface-forms-at-a-glance}

### 属性 —— 编译期调用 {#attributes-compile-time-invocations}

Verum 中每一个带 `@` 前缀的构造都是一次属性调用，分派给已注册的元函数：

```verum
@derive(Clone, Debug, Serialize)
@verify(formal)
@repr(C)
pub type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` —— 合成 `implement P for T`。关于随附的派生宏以及如何编写自定义派生宏，见[派生宏](./derives)。
- `@verify(strategy)` —— 为所标注条目设置验证策略。
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` —— 控制内存布局。
- `@cfg(feature = "x")` —— 条件编译。
- `@differentiable` —— 自动微分插桩。
- `@specialize(shape = [...])` —— 生成按形状特化的变体。
- 随附四十余个标准属性；其中每一个都是你也可以自行编写的 `meta fn`。

### `meta fn` —— 核心主力 {#meta-fn-the-workhorse}

`meta fn` 是一个编译期函数。它的输入可以是 Token 树或带类型的 AST 节点；它的输出是将被拼接回程序中的 `TokenStream`。

```verum
meta fn square<T: Numeric>() -> TokenStream
    using [TypeInfo]
{
    let name = TypeInfo.simple_name_of<T>();
    quote {
        pub fn ${Ident.from(&f"square_{name.to_lower()}")}(x: ${lift_type(&TypeInfo.name_of<T>())})
            -> ${lift_type(&TypeInfo.name_of<T>())}
        {
            x * x
        }
    }
}
```

`meta fn` 遵循普通 Verum 函数的所有规则：声明上下文、带类型参数、泛型约束、精化类型。唯一的区别在于它运行在阶段 1（编译期），且其函数体受限于[元沙箱](./compilation-model#the-meta-sandbox)。

### `quote { ... }` —— 结构化 AST 构造 {#quote-structured-ast-construction}

Verum 的准引用（quasi-quote）。花括号内的 Token 构成输出 AST；拼接（splice）操作符用于读取元期值：

```verum
quote {
    pub fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` 将一个值拼接进被引用的语法中。对于需要从名称、字面量和现有流构造 Token 的代码，参见[Token 流构造器](./quote-and-hygiene#building-token-streams)。
- `$var` 是当 `var` 为标识符时 `${var}` 的简写形式。
- `$[for x in xs { ... }]` 用于迭代生成。
- `$(stage N){ expr }` 在指定阶段求值。
- `$$var` 跨越一个阶段边界（进阶用法；参见[多阶段引用模板](./staging)）。
- `lift(value)` 是拼接可引用（`Quotable`）值的语法糖。

完整参考：[引用模板与卫生性](./quote-and-hygiene)。

### Token 流与 AST 节点 {#token-streams-and-ast-nodes}

这是同一机制的命令式接口。当宏需要从结构上检查输入（例如宏接收了一个函数，需要知道它的返回类型）时，它接收的是带类型的 AST 节点（`FnAst`、`TypeAst`、`ExprAst`……）而非原始 `TokenStream`。完整 API 记录于[Token 流 API](./token-api)页面。

### 字面量处理器 {#literal-handlers}

带标签（`sql#"..."`、`rx#"..."`）、带后缀（`120_px`、`2_MiB`）以及插值（`sql#"SELECT * FROM t WHERE id = {x}"`）字面量全都是注册到特定字面量形式的元函数。你可以添加新的处理器；标准处理器以普通的 `core.tagged.*` 模块随附提供。完整分类见[字面量处理器](./literal-handlers)。

### 四种宏种类 {#the-four-macro-kinds}

Verum 提供四种宏的表面形式——派生宏、属性宏、类函数宏和声明宏。它们在语法出现位置、接收的输入以及期望的输出形态上各有差异。专门的[宏种类](./macro-kinds)页面对每种形式进行了深入讲解；以下是简要概括：

- **派生宏** —— 类型上的 `@derive(P)`；接收类型的 AST；产出 `implement` 块。
- **属性宏** —— 任意条目上的 `@name(args)`；接收条目的 AST；产出转换或包装后的条目。
- **类函数宏** —— 表达式位置的 `@name(tokens)`；接收任意 Token；产出表达式或代码块。Verum 与属性统一使用 `@` 前缀——表面语法中没有任何类似 Rust 的 `!` 后缀（参见 EBNF §2.20.6）。
- **声明宏** —— `macro vec3 { ... }` 模式规则形式；接收模式匹配的 Token；产出模式替换后的 Token。展开速度最快，表达能力也最受限。

## 十四个编译期上下文 {#the-fourteen-compile-time-contexts}

每个元函数的能力都使用与运行期上下文相同的 `using [...]` 语法进行声明。语言随附十四个编译期元上下文：

| 上下文          | 主要职责                                               |
|-----------------|--------------------------------------------------------|
| `TypeInfo`      | 类型反射 —— 名称、字段、变体、大小、对齐               |
| `AstAccess`     | AST 检查与生成；Token 操作                             |
| `CompileDiag`   | 错误、警告、注释、帮助信息与结构化诊断                 |
| `Hygiene`       | `gensym`、调用点/定义点跨度、标记管理                  |
| `BuildAssets`   | 项目作用域内的文件读取（`load_text`、`load_bytes`）    |
| `MetaRuntime`   | 构建配置（目标操作系统/架构、特性开关、资源限制）      |
| `MacroState`    | 跨调用缓存、单次构建期状态                             |
| `SourceMap`     | 源码跨度操作、溯源跟踪                                 |
| `StageInfo`     | 当前元阶段、目标阶段、跨阶段信息                       |
| `ProjectInfo`   | 清单（manifest）字段、工作区成员、已启用的特性         |
| `CodeSearch`    | 按模式查找定义 / 调用方 / 使用处                       |
| `Schema`        | 对生成代码的结构性校验                                 |
| `DepGraph`      | 条目之间的依赖图                                       |
| `MetaBench`     | 宏展开的微基准测试                                     |

每个上下文都是带有明确方法文档的类型化协议。请按最小必要原则声明所需上下文；静态检查器会对声明但从未使用的上下文发出警告（`ML605 unused meta context`）。完整 API 参见 **[标准库 → meta](/zh/docs/stdlib/meta)**。

## 一句话讲清卫生性 {#hygiene-in-one-sentence}

在 `quote { ... }` 内部引入的标识符不会意外解析到调用者作用域中的绑定，而被*拼接*进 `quote` 的标识符则会保留其原始绑定位置。完整规则——包括标记、语法上下文以及显式捕获逃逸通道——详见[引用模板与卫生性](./quote-and-hygiene)页面。

## 一段话讲清分阶段 {#staging-in-one-paragraph}

普通的 `meta fn` 处于阶段 1；其函数体可以包含面向阶段 0（即程序本身）的 `quote { ... }` 块。当你需要一个生成另一个元函数的元函数时——例如编写生成库的库、分阶段特化或策略生成——可以使用 `meta(2)` 配合嵌套的 `quote(2) { ... }`。跨阶段引用需要使用 `lift(value)` 或 `$(stage N){ expr }`。详情见[多阶段引用模板](./staging)。

## 一段话讲清元沙箱 {#the-meta-sandbox-in-one-paragraph}

每个 `meta fn` 都运行在沙箱中，禁止执行 I/O、访问时钟、随机数、派生子进程以及使用可变全局变量。唯一允许的“外部”操作是通过 `BuildAssets` 上下文读取项目内部的文件。沙箱保证了编译结果是其输入的纯函数，进而使携带证明的 cog（proof-carrying cogs）、增量编译缓存和可复现构建得以可靠运行。详情见[编译模型 → 沙箱](./compilation-model#the-meta-sandbox)。

## 何时使用哪种工具 {#when-to-reach-for-what}

| 需求场景                                             | 选用工具                                            |
|------------------------------------------------------|-----------------------------------------------------|
| 为类型添加 `Clone` / `Debug`                         | `@derive(...)`                                      |
| 生成 getter / setter                                 | 自定义派生宏（`@proc_macro_derive(Accessors)`）     |
| 追踪对函数的每次调用                                 | 属性宏（`@traced`）                                 |
| 将编译期计算内联为常量                               | `@const(expr)` 或简短的 `meta fn`                   |
| 引入带类型的 SQL / 正则 / URI 字面量                 | 带标签字面量处理器                                  |
| 引入带单位的数字字面量                               | 带后缀字面量处理器                                  |
| 自动转义插值内容（SQL、HTML）                        | 插值处理器                                          |
| 将语法模式匹配转换为更简单的语法                     | 声明宏（`macro name { rule => ... }`）              |
| 构建需要类型反射的 DSL                               | 搭配 `TypeInfo` 的类函数宏                          |
| 根据外部模式文件生成代码                             | 搭配 `BuildAssets` + `Schema` 的属性宏              |
| 发布导出可派生协议的库                               | `@meta_macro(derive = "...")` 并发布                |
| 从一个元函数生成另一个元函数                         | `meta(2) fn ... -> quote(2) { ... }`                |

## 一个完整的小示例 {#a-complete-small-example}

下面实现一个 `@derive(UrlLike)`，通过 `UrlEncode` 协议映射每个字段，为记录类型合成 `to_url_query()` 和 `from_url_query()` 方法：

```verum
@proc_macro_derive(UrlLike)
pub meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            &f"@derive(UrlLike) requires at least one field on {name}",
            Span.current()
        );
        return TokenStream.empty();
    }

    let tmp = Hygiene.gensym("parts");

    quote {
        implement UrlLike for ${name} {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for f in fields.iter() {
                    $tmp.push(&f"{${lift(f.name.to_text())}}={percent_encode(&self.${f.name}.to_text())}");
                }]
                $tmp.join(&"&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_url_query(q)?;
                Result.Ok(Self {
                    $[for f in fields.iter() {
                        ${f.name}: map.get(${lift(f.name.to_text())})
                            .ok_or(UrlError.missing(${lift(f.name.to_text())}))
                            .and_then(|v| percent_decode(v))?,
                    }]
                })
            }
        }
    }
}
```

`percent_encode` / `percent_decode` 是 `core.net.url` 中的**自由函数**，而不是 `Text` 的方法——不存在 `url_encode` 和 `url_decode`。`percent_decode` 返回 `Result<Text, UrlError>`，这正是解码分支通过 `and_then` 衔接，而不是在 map 查找后直接再接一个 `?` 的原因。

用法：

```verum
@derive(UrlLike)
type SearchRequest is { q: Text, page: Int, per_page: Int };

let r = SearchRequest { q: "verum", page: 1, per_page: 20 };
let qs = r.to_url_query();           // "q=verum&page=1&per_page=20"
let back = SearchRequest.from_url_query(&qs)?;
```

本页介绍的所有能力——卫生性、`TypeInfo`、`CompileDiag`、引用拼接、字段迭代、转义敏感诊断——全部在这段区区 30 行的元函数中协同工作。

## 可观测性 {#observability}

- `verum expand-macros [--filter "@name"] [--show-hygiene] [--stages]` —— **尚未实现**；见下方提示。

:::warning{title="`verum expand-macros` 并不存在"}
`verum expand-macros --help` 会返回 `error: unrecognized subcommand`，且该名称未出现在 `verum --help` 的任何地方。目前没有任何宏展开转储命令——无论叫这个名字还是叫 `expand` 都没有。
:::
- `CompileDiag` 诊断会进入标准错误流水线（`verum build`、LSP、CI）。
- 每次元调用的时间与内存开销可通过 `verum build --timings` 查看，并在请求时输入到 `MetaBench`。

## 延伸阅读 {#further-reading}

元编程章节的其他页面：

- **[编译模型](./compilation-model)** — 多遍架构、沙箱、确定性保证、预算限制。
- **[宏种类](./macro-kinds)** — 四种表面形式、各自适用场景与组合规则。
- **[引用模板与卫生性](./quote-and-hygiene)** — `quote { ... }`、拼接操作符、基于标记的卫生性、捕获属性。
- **[多阶段引用模板](./staging)** — 多阶段引用、`lift`、跨阶段引用、`$$` 转义。
- **[Token 流 API](./token-api)** — `TokenStream`、`Ident`、`Literal`、`FnAst`、`TypeAst`、`CompileDiag`、`Span`。
- **[派生宏目录](./derives)** — 随附的九个派生宏及其精确的生成代码语义。
- **[字面量处理器](./literal-handlers)** — 带标签、带后缀、插值、上下文自适应字面量。
- **[错误码](./error-codes)** — 元子系统发出的每一个 `M4xx`、`M5xx`、`ML6xx` 与 `E4xxx` 错误码。

相关章节：

- **[属性](/zh/docs/language/attributes)** — 面向用户的属性参考。
- **[参考 → 元函数](/zh/docs/reference/meta-functions)** — `@` 前缀内置函数（`@const`、`@cfg`、`@stringify`……）。
- **[参考 → 属性注册表](/zh/docs/reference/attribute-registry)** — 每个标准 `@` 属性的目标与语义。
- **[标准库 → meta](/zh/docs/stdlib/meta)** — 每个元上下文的 API 接口。
- **[实战指南 → 编写派生宏](/zh/docs/cookbook/write-a-derive)** — 面向任务的实战演练。
- **[证明 DSL](/zh/docs/language/proof-dsl)** — 策略系统如何与元编程组合。
