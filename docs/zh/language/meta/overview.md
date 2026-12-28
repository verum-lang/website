---
sidebar_position: 1
title: 元编程
description: "Verum 元编程系统——在编译期与运行期使用同一种语言，统一属性、派生、宏、引用模板、字面量处理器与编译期反射。"
locale: "zh"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/zh/docs/language/meta/overview"
---

# 元编程 {#metaprogramming}

Verum 中的元编程不是一种单独的方言。**你在编译期使用的语言与在运行期使用的语言完全相同**，拥有同样的类型系统、模块解析、上下文与工具链——只是在更早的阶段执行。这里没有 `macro_rules!` 与过程宏的割裂，语法中任何地方也没有 `!` 后缀。

本页是该子系统的全景图。Verum 中的每一种编译期表层形式——`@attribute`、`@derive`、`@cfg(...)`、`@const(...)`、`sql#"..."`、`f"..."`、`meta fn` 与 `quote { ... }`——都通过这里描述的机制解析。

编译期求值支持表达式形式的一个子集；语法被接受并不等同于求值器支持。圆括号会保留求值语义。不受支持的求值会产生一条诊断信息，而不会隐式变为引用（quotation）：当结果应当是语法而非求值结果时，请使用 `quote { ... }`。带有未实例化泛型参数的元声明不会仅因为没有值参数就被执行。

## 快速开始 {#quick-start}

在编译期对 `@const` 函数求值以填充 `const` 项，并使用 `@file()` 检查编译期源码元数据：

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## 编译期 Verum 为你提供什么 {#what-compile-time-verum-gives-you}

按表达能力递增排列的四项能力：

1. **编译期求值** — `@const`、常量折叠与纯编译期计算。在编译期间计算出值并折叠进输出。
2. **代码生成** — 派生（`@derive`）、自定义派生宏（`@derive_macro`）、属性变换、类函数 `meta fn` 以及声明式 `meta` 规则。
3. **编译期反射** — 通过带类型的元上下文检查类型、字段、变体、协议、属性、项目元数据与模块依赖。
4. **字面量扩展** — 带标签字面量（`sql#"..."`、`rx#"..."`、`json#"..."`、`sh#"..."`）与安全插值处理器（`@interpolation_handler`）。

这四项能力都运行在确定性的沙箱化编译期环境中，并通过与运行期上下文相同的 `using [...]` 子句显式声明所需能力。

## 一图建立心智模型 {#mental-model-in-one-picture}

```text
源码 (.vr)
    │
    │  第 1 遍：解析每个文件，注册声明项与元处理器
    ▼
元注册表  ─────────────┐
    │                  │
    │  第 2 遍：       │  处理器运行时可获得：
    │  展开宏          │  • 完整类型元数据
    │                  │  • token 流 / AST 输入
    │  ◄───────────────┘  • 卫生性上下文
    ▼
展开后的 AST
    │
    │  第 3 遍：类型检查、CBGR（基于能力与代际的引用）、上下文与验证
    ▼
VBC（Verum 字节码）→ 解释器 / AOT
```

多遍架构解决了先有鸡还是先有蛋的问题：宏需要检查声明，而类型检查又需要先展开宏。通过在展开前跨所有模块注册声明，两遍都能看到一致的程序视图。请参阅[编译模型](./compilation-model)。

## 表层形式一览 {#the-surface-forms-at-a-glance}

### 属性 —— 编译期注解 {#attributes-compile-time-annotations}

每个位于声明位置的 `@` 前缀构造都是一个属性，会根据编译器的属性注册表进行校验：

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — 合成 `implement P for T`。在普通源码路径上展开的派生列表请参阅[派生](./derives)。
- `@verify(strategy)` — 为该声明项选择验证策略。
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` — 控制类型内存布局。
- `@cfg(predicate)` — 作用于声明项、方法、字段、变体与代码块的条件编译。
- `@differentiable(wrt = "...")` — 自动微分。
- `@specialize` — 协议实现特化。

完整列表请参阅[属性](/zh/docs/language/attributes)与[属性注册表](/zh/docs/reference/attribute-registry)。

### `meta fn` —— 编译期函数 {#meta-fn-the-compile-time-function}

`meta fn` 是纯编译期函数。它的参数、泛型约束、精化与 `using [...]` 元上下文都使用普通 Verum 语法，通常返回 `TokenStream`：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

`meta fn` 在 stage 1（编译期）运行于[元沙箱](./compilation-model#the-meta-sandbox)内部。

### `quote { ... }` —— 结构化代码构造 {#quote-structured-code-construction}

`quote { ... }` 直接从 Verum 语法构建 `TokenStream`，并通过拼接操作符引入编译期值：

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` 将一个值拼接进引用模板语法中。关于如何通过名称、字面量与流以编程方式构造，请参阅[构建 token 流](./quote-and-hygiene#building-token-streams)。
- `$var` 是针对单一标识符的 `${var}` 简写形式。
- `$[for x in xs { ... }]` 对序列重复展开一段 token 模板。
- `$(stage N){ expr }` 在 stage `N` 求值 `expr` 并拼接其结果。
- `$$var` 在嵌套引用模板中跨越一个阶段边界（请参阅[多阶段引用模板](./staging)）。
- `lift(value)` 将当前阶段的编译期值提升为 token。

完整参考请参阅[引用模板与卫生性](./quote-and-hygiene)。

### Token 流与反射 {#token-streams-and-reflection}

当元函数需要直接检查 token 或类型元数据时，它会使用来自 `core.meta.token` 的 `TokenStream` / `TokenTree` / `Token`、通过 `AstAccess` 提供的不透明 AST 句柄（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`），以及来自 `core.meta.reflection` 的反射记录（`FieldInfo`、`VariantInfo`、`FunctionInfo`、`ProtocolInfo`、`TypeKind`）。请参阅[Token 流 API](./token-api)。

### 字面量处理器 {#literal-handlers}

带标签字面量（`d#"..."`、`rx#"..."`、`json#"..."`、`sql#"..."`、`sh#"..."`）会在 `verum_types` 中分配名义领域类型，并与 `LiteralRegistry` 中的编译期解析器配对（在 `verum_compiler::api::compile_with_config` 的 `MacroExpansionPhase` 期间调用）。在默认的 CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）中，不会运行 `LiteralRegistry` 内容校验——`json#` 与 `sh#` 会接收基本的解析期结构检查，且 `sh#` 会直接降级为 `ShellCommand.new(...)`。用户自定义处理器使用 `@tagged_literal("tag")` 与 `@interpolation_handler("name")` 声明。请参阅[带标签字面量](/zh/docs/language/tagged-literals)与[字面量处理器](./literal-handlers)。

### 四种宏的种类 {#the-four-macro-kinds}

Verum 将编译期语法生成组织为四种表层形式（请参阅[宏的种类](./macro-kinds)）：

- **派生宏（Derive）** — 类型声明上的 `@derive(P)`；生成 `implement` 块。
- **属性宏（Attribute）** — 声明项上的 `@name(args)`；检查或变换声明。
- **类函数宏（Function-like）** — 表达式或语句位置上的 `@name(args)` / `@name[...]` / `@name{...}`，使用 `@` 前缀（绝不使用 `!`）。
- **声明式宏（Declarative）** — 基于规则的重写 `meta name(x: expr) { pattern => expr }`（`grammar/verum.ebnf` `meta_def`）。

## 十四个编译期上下文 {#the-fourteen-compile-time-contexts}

每个元函数都使用 `using [...]` 声明其编译期能力。`core.meta.contexts` 中定义了十四个元上下文：

| 上下文 | 主要职责 |
|--------|----------|
| `TypeInfo` | 类型反射——名称、字段、变体、泛型、协议、内存布局 |
| `AstAccess` | 将 token 流解析为 AST 句柄、AST 遍历、格式化与位置范围 |
| `CompileDiag` | 错误、警告、提示、帮助以及结构化诊断构建器 |
| `Hygiene` | `gensym`、`call_site` / `def_site` / `mixed_site`、`invocation_id`、`stage_unique_ident` |
| `BuildAssets` | 项目作用域文件读取（`load`、`load_text`、`exists`、`list_dir`、`metadata`） |
| `MetaRuntime` | 构建配置、编译器版本、当前生效的沙箱资源限制 |
| `MacroState` | 跨调用缓存（`cache_get`、`cache_set`、`memo`）与依赖追踪 |
| `SourceMap` | 生成代码的来源追踪与位置映射 |
| `StageInfo` | 当前阶段、quote 目标阶段、生成链、每阶段限制 |
| `ProjectInfo` | Cog 清单元数据、依赖项、启用的特性、目标三元组 |
| `CodeSearch` | 在代码库中查询函数、类型、引用与模块 |
| `Schema` | 对生成的 `TokenStream` 进行结构校验 |
| `DepGraph` | 模块依赖图、环检测与拓扑排序 |
| `MetaBench` | 编译期计时、内存使用量与计数器 |

标准上下文组（同样位于 `core.meta.contexts` 中）将常用子集打包在一起：
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`、
`MetaTypes = [TypeInfo]`、`MetaSafe = [TypeInfo, AstAccess, CompileDiag]`、
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`、
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`，
以及 `MetaFull`。完整 API 详情位于 **[stdlib → meta](/zh/docs/stdlib/meta)**。

## 一句话理解卫生性 {#hygiene-in-one-sentence}

在 `quote { ... }` 内引入的标识符不会意外捕获调用者的绑定，而被拼接进引用模板中的标识符会保留其原有的作用域标记。请参阅[引用模板与卫生性](./quote-and-hygiene)。

## 一段话理解多阶段 {#staging-in-one-paragraph}

普通的 `meta fn` 运行在 stage 1；其内部的 `quote { ... }` 或 `quote(0) { ... }` 生成 stage-0 的运行期代码。当你需要一个编译期函数来生成另一个编译期函数时，可以编写带有 `quote(1) { ... }` 的 `meta(2) fn`（目标阶段始终严格小于当前阶段）。跨阶段值传递使用 `lift(value)` 或 `$(stage N){ expr }`。请参阅[多阶段引用模板](./staging)。

## 一段话理解元沙箱 {#the-meta-sandbox-in-one-paragraph}

每个 `meta fn` 都在一个确定性沙箱中执行，禁止网络 I/O、时钟、随机数、进程派生、`unsafe` 代码以及可变全局变量。唯一允许的文件系统访问是通过 `BuildAssets` 进行的只读、项目作用域加载。这使编译保持为其输入的纯函数，从而实现可复现构建与增量缓存。请参阅[编译模型 → 沙箱](./compilation-model#the-meta-sandbox)。

## 何时选用哪种工具 {#when-to-reach-for-what}

| 问题 | 工具 |
|------|------|
| 添加 `Clone`、`PartialEq`、`Eq`、`Hash`、`Ord` 或 `Default` | `@derive(...)` |
| 定义自定义派生处理器 | 在 `meta fn` 上使用 `@derive_macro("Name")` |
| 将编译期求值内联为常量 | `@const(expr)` 或 `meta fn` |
| 编写领域类型化的 SQL、正则、JSON、URI 或 Shell 字面量 | 内置带标签字面量（`sql#`、`rx#`、`json#`、`uri#`、`sh#`） |
| 添加领域特定的带标签字面量 | 在 `meta fn` 上使用 `@tagged_literal("tag")` |
| 自动转义插值值 | 在 `meta fn` 上使用 `@interpolation_handler("name")` |
| 将语法模式匹配并重写为更简单的语法 | 声明式 `meta name(params) { pattern => expr }` |
| 根据项目模式文件生成代码 | 带有 `using [BuildAssets, Schema, CompileDiag]` 的 `meta fn` |
| 从 stage-2 生成器产生 stage-1 `meta fn` | 返回 `quote(1) { ... }` 的 `meta(2) fn` |

## 完整的小示例 {#a-complete-small-example}

一个使用 `TypeInfo`、`Hygiene` 与 `CompileDiag` 为记录类型合成 `to_url_query()` 和 `from_url_query()` 的自定义派生处理器：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`、`percent_decode`、`UrlError` 与 `UrlErrorKind`（`MissingScheme`、`InvalidScheme`、`InvalidAuthority`、`InvalidPort`、`InvalidPercentEscape`、`UrlTooLong`）位于 `core.net.url` 中（`parse_query_map` 是将 `k=v&...` 键值对拆分为 `Map<Text, Text>` 的应用本地辅助函数）。注意 `$[for item in list { ... }]` 接受裸列表标识符（而非 `list.iter()`）并展开原始引用的词法单元树（token tree）——请先在 `quote` 之前计算 stage-1 标识符（`Token.ident`、`lift`），再将得到的 Token 流拼接进重复展开中。

:::note{title="用户自定义派生的当前展开状态"}

`@derive_macro("Name")` 会在 Pass 1 期间将处理器注册到编译器的 `MetaRegistry` 中。在普通源码编译路径上，内置派生（`Clone`、`PartialEq`、`Eq`、`Hash`，以及项目构建中的 `Ord` 和 `Default`）会直接展开，而未应用的派生名称会产生 `W0507`。请参阅[派生的协议实现](./derives)。

:::

## 可观测性 {#observability}

- `CompileDiag` 诊断信息会流经标准编译器流水线（`verum build`、`verum check`、LSP 与 CI）。
- 编译期计时与内存指标可通过 `MetaBench` 上下文以编程方式获取。
- 专用的 CLI 宏展开转储标志（`expand-macros`、`--show-expansions`）目前尚未在 `verum build` 或 `verum check` 上实现。

## 延伸阅读 {#further-reading}

元编程指南的其余部分：

- **[编译模型](./compilation-model)** — 多遍流水线、沙箱、确定性保证与资源限制。
- **[宏的种类](./macro-kinds)** — 派生宏、属性宏、类函数宏与声明式宏。
- **[引用模板与卫生性](./quote-and-hygiene)** — `quote { ... }`、拼接操作符、`QuoteBuilder` 与作用域集合卫生性。
- **[多阶段引用模板](./staging)** — 多阶段 `meta(N)` 与 `quote(M)`、`lift`、`$(stage N){ ... }` 与 `$$` 转义。
- **[Token 流 API](./token-api)** — `TokenStream`、`Token`、`Literal`、`MetaSpan`、`CompileDiag` 与 `core.meta.reflection`。
- **[派生](./derives)** — 内置派生及精确的生成代码语义。
- **[字面量处理器](./literal-handlers)** — 内置带标签字面量、`@tagged_literal` 与 `@interpolation_handler`。
- **[诊断信息](./error-codes)** — `M0xx`–`M6xx`、`E0410`、`E0441`–`E0446`、`W0400`–`W0403`、`W0507`、`W1000`–`W1002` 以及 `MetaLinter` 建议。

以及相关章节：

- **[属性](/zh/docs/language/attributes)** — 声明属性的使用指南。
- **[参考 → 元函数](/zh/docs/reference/meta-functions)** — 表达式位置 `@name(...)` 函数的完整注册表。
- **[参考 → 属性注册表](/zh/docs/reference/attribute-registry)** — 每个已注册声明属性的目标与语义。
- **[stdlib → meta](/zh/docs/stdlib/meta)** — 每个元上下文的 API 表面。
- **[实战指南 → 编写派生宏](/zh/docs/cookbook/write-a-derive)** — 面向任务的演练。
- **[证明 DSL](/zh/docs/language/proof-dsl)** — 策略（tactic）与证明集成。
