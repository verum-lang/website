---
sidebar_position: 3
title: 四种宏的种类
description: "Verum 中的派生宏、属性宏、类函数宏与声明式宏——语法、输入、文法片段及编译器支持。"
locale: "zh"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/zh/docs/language/meta/macro-kinds"
---

# 四种宏的种类 {#the-four-macro-kinds}

Verum 在四种编译期宏形式中采用统一的 `@` 前缀语法。整个语言中没有任何 `!` 宏后缀；每个编译期处理器都使用 `meta` 声明。

| 种类 | 语法 | 注册 / 声明方式 | 典型输出 |
|------|------|-----------------|----------|
| **派生宏（Derive）** | 类型上的 `@derive(Protocol)` | 内置或 `meta fn` 上的 `@derive_macro("Name")` | 一个或多个 `implement` 块 |
| **属性宏（Attribute）** | 声明项上的 `@name(args)` | 声明属性或 `meta fn` 处理器 | 经注解 / 变换的声明项 |
| **类函数宏（Function-like）** | `@name(...)`、`@name[...]`、`@name{...}` | 编译器元函数或 `meta fn` | 表达式、语句或声明项 |
| **声明式宏（Declarative）** | `@name(...)` | `meta name(params) { pattern => expr }` | 按模式重写的表达式 |

## 快速开始 {#quick-start}

在可运行模块中结合声明式 `@derive(...)` 属性宏与内置表达式元函数（`@file()`）：

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## 当前端到端支持与诊断状态 {#macro-support-matrix}

| 形式 | 当前编译器状态 | 说明 |
|---|---|---|
| 内置 `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` | 在普通源码与项目构建中均支持端到端 | `Ord` 与 `Default` 在项目构建中还会额外展开 |
| 通过 `@derive(...)` 调用的自定义 `@derive_macro("Name")` | 在 `MetaRegistryPhase` 中注册；普通源码路径会发出 `W0507` 警告 | 当需要可移植的源码编译时，请使用显式 `implement` 块 |
| 内置声明属性（`@verify`、`@repr`、`@cfg`、`@inline`、`@extern`、`@arch_module`） | 贯穿解析、校验、类型检查与代码生成的端到端支持 | 依据编译器的属性注册表进行检查 |
| 内置表达式元函数（`@cfg(...)`、`@file()`、`@line()`、…） | 已实现的注册条目支持端到端 | 元函数注册表中未实现的条目会在调用点被清晰拒绝 |
| 自定义属性 / 类函数 / 声明式 `meta` 宏 | 在元求值器中解析并分阶段处理 | 当前编译期上下文支持矩阵请参阅[元编程概述](./overview) |

## 派生宏 {#derive-macros}

内置派生会检查类型声明并生成普通的、经过类型检查的 `implement` 块：

- **普通源码路径：** `Clone`（包括在 `Copy` 字段上的 `@clone(copy)`）、`PartialEq`、`Eq`、`Hash`、`TypedRow` 与 `MysqlTypedRow`。
- **项目构建：** 额外支持 `Ord`（由标准库泛型覆盖实现提供 `PartialOrd`）以及用于非空记录类型的 `Default`。

完整规则请参阅[派生的协议实现](./derives)。

在 Pass 1（`MetaRegistryPhase`）中，自定义派生处理器通过在 `meta fn` 上使用 `@derive_macro("Name")` 来注册：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

在普通源码编译路径上，在 `@derive(...)` 中请求不受支持或用户自定义的派生会发出警告 `W0507`。

## 属性宏 {#attribute-macros}

属性附着在声明（`type`、`fn`、`implement`、`module`、`field`、`variant`）上，并按自上而下的顺序叠加。内置属性（`@verify`、`@repr`、`@cfg`、`@inline`、`@extern`、`@extract` 等）由 `attr_validation.rs` 校验并由编译器各遍分发处理。

操作声明项 token 流的 `meta fn` 通过 `AstAccess` 接收 token，并通过 `quote { ... }` 输出变换后的语法：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### 叠加与组合 {#stacking-and-composition}

多个声明属性按声明顺序叠加：

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

编译器会在整个属性栈上检查目标兼容性（`W0401`，在函数上使用 `@repr` 则为硬错误）、冲突属性对（`W0402`）以及不可重复的重复属性（`W0403`）。

## 类函数宏 {#function-like-macros}

类函数调用使用 `@` 前缀配合圆括号、方括号或花括号（`grammar/verum.ebnf` `meta_call`）：

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

在表达式位置，编译器会根据 `verum_ast::meta_fn::REGISTRY` 校验每一个 `@name(...)` 调用：

- 内置的表达式位置元函数（`@const`、`@cfg`、`@stringify`、`@concat`、`@abs`、`@max`、`@intrinsic`、`@vbc` 等）列于[参考 → 元函数](/zh/docs/reference/meta-functions)。
- 未知的 `@name(...)` 会以 **`E0410`** 导致编译失败（硬错误，绝不会静默推断为 `Unit`）。
- 在表达式位置调用用户声明的 `meta` 宏会以 **`E0441`**（指出该宏名称）失败；表达式级宏展开未实现。

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// 调用语法（始终使用 @ 前缀，绝不使用 !）：
let rows = @sql_query("SELECT id, name FROM users");
```

关于定界符的说明：在解析器中，表达式位置带花括号的 `@name{ ... }` 会将其内部解析为 Verum 表达式，而不是任意外部语法（不同于 `quote { ... }` 接受平衡 token 树）。对于 SQL、JSON 或 Shell 命令等嵌入式领域语言，请优先使用[带标签字面量](./literal-handlers)（`sql#"..."`、`json#"..."`、`sh#"..."`）。

## 声明式宏（`meta` 规则） {#declarative-macros-meta-rules}

Verum 的声明式宏使用 `meta` 关键字（没有单独的 `macro` 关键字）。权威文法（`grammar/verum.ebnf` `meta_def`，实现于 `crates/verum_fast_parser/src/decl.rs::parse_meta`）为：

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### 形式与用法 {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// 使用 @ 前缀调用：
let origin = @vec3(0.0, 0.0, 0.0);
```

以及一个使用 Verum 内置 `print(...)` 的日志规则：

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// 调用方式：
@log_value("count", count);
```

:::note{title="meta 规则的展开状态"}

解析器接受 `meta name(params) { pattern => expr }` 声明，并对匹配同一模块中 `meta` 声明的调用抑制未知名称错误（`E0410`）。在类型检查阶段，调用用户声明的 `meta` 宏会报告 **`E0441`**（表达式级宏展开未实现）；需要求值时请使用普通 `fn`。

:::

### 支持的 `meta_fragment` 说明符 {#supported-metafragment-specifiers}

`grammar/verum.ebnf` 为 `meta` 参数定义了九种片段说明符（注意：`parse_meta_fragment` 目前仅匹配 `TokenKind::Ident`，因此词法分析器将其作为关键字 token 发出的 `type` 和 `pattern` 目前会被解析器拒绝，而其余七种均可正常解析）：

| 说明符 | 匹配内容 | 解析器状态 |
|--------|----------|------------|
| `expr` | 表达式 | 已接受 |
| `stmt` | 语句 | 已接受 |
| `type` | 类型表达式 | 仅文法定义（词法分析为关键字） |
| `pattern` | 匹配或绑定模式 | 仅文法定义（词法分析为关键字） |
| `ident` | 标识符 | 已接受 |
| `path` | 点分模块或类型路径（例如 `core.io.print`） | 已接受 |
| `tt` | 任意平衡 token 树 | 已接受 |
| `item` | 顶层声明项 | 已接受 |
| `block` | `{ ... }` 代码块 | 已接受 |

Rust 风格的片段名称（`ty`、`pat`、`literal`、`meta`）**不是**有效的 Verum 片段说明符。

## 选择合适的形式 {#choosing-the-right-form}

选择满足需求的最窄机制：

1. **普通 `fn` 或泛型函数** — 当运行期抽象或内联已足够时（零编译期复杂度）。
2. **`@derive(...)`** — 当协议实现可以机械地由类型的字段推导时（`Clone`、`PartialEq`、`Eq`、`Hash`、`Ord`、`Default`）。
3. **带标签字面量（`sql#"..."`、`rx#"..."`、`json#"..."`、`sh#"..."`）** — 当需要对嵌入式领域语法进行编译期校验时。
4. **声明式 `meta` 规则** — 基于上述九种 `meta_fragment` 类别的纯语法重写。
5. **结合 `quote { ... }` 的 `meta fn`** — 结合反射（`TypeInfo`）、诊断（`CompileDiag`）与项目资源（`BuildAssets`）的通用编译期代码生成。

## 元函数内的错误处理 {#error-handling-inside-meta-functions}

通过 `CompileDiag` 使用 `MetaSpan` 位置范围（来自 `Hygiene.call_site()`、`Hygiene.def_site()` 或 `MetaSpan.call_site()`）发出诊断信息：

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` 没有 `abort`：发出错误后返回 `TokenStream.empty()`，以便编译器在单次构建中报告多条诊断信息。

## 与元上下文系统的集成 {#integration-with-the-meta-context-system}

每个 `meta fn` 都使用 `using [...]` 从 `core.meta.contexts` 中的十四个上下文声明其所需的编译期能力：

| 任务 | 推荐上下文 |
|------|------------|
| 简单派生 | `[TypeInfo, AstAccess]` 或 `MetaCore` |
| 带诊断与新名称生成的派生 | `[TypeInfo, AstAccess, CompileDiag, Hygiene]`（`MetaCore`） |
| 感知项目配置的代码生成 | `[AstAccess, ProjectInfo, CompileDiag]` |
| 字面量处理器 | `[AstAccess, CompileDiag]` |
| 模式驱动的代码生成 | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| 多阶段生成器 | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]`（`MetaStaged`） |

使用元内置功能而未声明其所需上下文会触发 **`M201`**（`MissingContext`）。完整上下文 API 请参阅 **[stdlib → meta](/zh/docs/stdlib/meta)**。

## 另请参阅 {#see-also}

- **[编译模型](./compilation-model)** — 多遍注册与沙箱规则。
- **[引用模板与卫生性](./quote-and-hygiene)** — `quote { ... }`、`QuoteBuilder` 与卫生性。
- **[Token 流 API](./token-api)** — `TokenStream`、`Token`、`MetaSpan` 与 `core.meta.reflection`。
- **[派生](./derives)** — 内置派生目录。
- **[诊断信息](./error-codes)** — `M0xx`–`M6xx` 与 `E0410`/`E0441`–`E0446`。
