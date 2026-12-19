---
sidebar_position: 3
title: 四种宏种类
description: 派生宏、属性宏、类函数宏与声明宏——何时使用各自形式、它们的外观以及编译器如何处理它们。
locale: "zh"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "88e2273036511d43"
slug: "/zh/docs/language/meta/macro-kinds"
---

# 四种宏种类 {#the-four-macro-kinds}

Verum 提供了四种宏的表面语法形式。它们在语法出现位置、接收的输入以及预期产出的输出形态上各不相同。这四种形式本质上都是 `meta fn`——即在 Token 树上运行的纯编译期函数——但编译器会分别处理每种形式，以保持表面语法的简洁清晰。

| 种类               | 语法                              | 输入                        | 典型输出                     |
|--------------------|-----------------------------------|-----------------------------|------------------------------|
| **派生宏**         | 类型上的 `@derive(Protocol)`      | 类型声明的 AST              | 一个或多个 `implement` 块    |
| **属性宏**         | 任意条目上的 `@name(args)`        | 条目 AST + 参数             | 转换后的条目                 |
| **类函数宏**       | 表达式/语句位置的 `@name(…)`      | 任意 Token 树               | 一个表达式或代码块           |
| **声明宏**         | `macro_rules` 风格的模式          | 模式匹配的 Token            | 模式替换后的 Token           |

下文将依次介绍每一种形式。

## 派生宏 {#derive-macros}

内置派生宏会读取类型声明并生成协议实现。`Clone`、`PartialEq`、`Eq` 和 `Hash` 会使用记录与和类型变体的存储字段。项目编译器还会为非空记录生成排序与默认值实现。参见[派生协议实现](./derives)。

`meta fn` 用于定义编译期函数。目前暂不支持用户自定义派生宏注册。在项目源码中请求不支持的 `@derive` 会产生 `W0507`。

## 属性宏 {#attribute-macros}

属性宏附加到声明上并对其进行转换。其输入是被标注条目的 AST；输出则会替换原条目。这是最灵活、但也最容易被滥用的形式——当派生宏过于受限、而类函数宏又会隐藏过多条目结构时，请使用属性宏。

### 形态 {#shape}

```verum
@proc_macro_attribute(traced)
pub meta fn traced_fn(f: FnAst) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    // f.name 是 Ident，f.params 是 List<Param>，f.body 是 BlockAst，等等。
    let span_var = Hygiene.gensym("_tracer_span");
    quote {
        fn ${f.name}(${f.params}) -> ${f.return_type} using ${f.contexts} {
            let ${span_var} = Tracer.start_span(${lift(f.name.to_text())});
            let _result = ${f.body};
            Tracer.end_span(${span_var});
            _result
        }
    }
}
```

### 用法 {#usage}

```verum
@traced
fn compute(x: Int) -> Int using [Tracer] {
    x * x + 1
}
```

### 组合 {#composition}

属性按自上而下的顺序组合。如果你编写如下代码：

```verum
@traced
@verify(formal)
@traced
pure fn add(x: Int, y: Int) -> Int { x + y }
```

展开器会依次运行 `@derive`、然后 `@verify(formal)`、再然后 `@traced`。宏作者可以通过 `AstAccess.attribute_chain()` 查询当前的调用顺序，并决定是进行前置处理还是后置处理。

### 变更型与包装型 {#mutating-vs-wrapping}

属性宏通常有两种常见风格：

- **包装型**（如上面的 `@traced`）：接收原始函数，生成调用它的新函数。
- **变更型**（类 `@derive`）：检查结构，合成额外条目，同时保留原条目不变。

这两种风格都可以表达。按照惯例，当属性用于添加行为时优先采用包装型，而当用于添加协议实现时优先采用变更型。

## 类函数宏 {#function-like-macros}

类函数宏出现在表达式或语句位置，并消费任意 Token 树。当你需要构建 DSL、内联代码生成器，或为编译器未内置的模式提供简洁语法时，就可以选用类函数宏。

### 形态 {#shape-1}

```verum
@proc_macro(sql_query)
pub meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // `TokenStream` 没有 `as_text_literal`：它的成员是 `TokenTree`，
    // 要获取字符串字面量需要逐层遍历——
    // `first()` -> `as_token()` -> `Literal.String`。完整遍历写法见
    // [token-api](/docs/language/meta/token-api)。
    let query_text = text_literal_of(&tokens)?;
    let parsed = match sql.parse(&query_text) {
        Result.Ok(p) => p,
        Result.Err(e) => {
            CompileDiag.emit_error(&f"sql: {e.message}", e.span);
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)}, ${lift(parsed.param_names())})
    }
}
```

### 用法 {#usage-1}

```verum
let rows = @sql_query("SELECT * FROM users WHERE id = :id");
```

对于偏好使用方括号（类数组）或花括号（类块）的 DSL，还提供了 `@name[…]` 和 `@name{…}` 形式：

```verum
let m = @matrix[
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
];

```

这里的 `@matrix` 仅用于示意这类 DSL 的写法，并非随附内置宏：该名称未在系统中注册，直接编写会触发 `warning<E0410>: unknown meta-function`，且表达式类型为 `Unit`。本示例的重点在于方括号定界语法。

花括号定界的调用会作为**表达式**进行解析，而不是原始 Token 树，因此内容不是合法 Verum 语法的 DSL（例如 HTML）目前无法直接通过解析。`quote { <div> }` 可以，因为 `quote` 接收 Token 树；而 `@html_block{ <div> }` 会报错 `"standalone comparison operator is not a valid expression"`。DSL 宏原本预期采用的形态如下：

```text
let dsl = @html_block{
    <div class="card">
      <h2>{title}</h2>
    </div>
};
```

这三种定界形式具有完全相同的语义，仅在解析器期望的闭合定界符上有所区别。

### 表达式位置与条目位置 {#expression-vs-item-position}

类函数宏可以出现在以下位置：

- **表达式**位置：输出必须能够解析为表达式。
- **语句**位置：输出可以解析为语句或代码块。
- **条目**位置：输出可以包含一个或多个声明。

编译器会根据语法上下文确定期望的形态，如果展开结果不匹配，则报告诊断信息。

## 声明宏（基于模式） {#declarative-macros-pattern-based}

声明宏是纯粹由语法驱动的重写，无需编写元函数体。它是 Verum 对 Rust `macro_rules!` 或 Scheme `syntax-rules` 的对应实现。

### 形态 {#shape-2}

```text
@declarative
pub macro vec3 {
    ( $x:expr , $y:expr , $z:expr ) => quote {
        Vec3 { x: $x, y: $y, z: $z }
    };

    ( $v:expr ; $n:expr ) => quote {
        {
            let value = $v;
            Vec3 { x: value, y: value, z: value }
        }
    };
}
```

### 用法 {#usage-2}

```verum
let a = @vec3!(1.0, 2.0, 3.0);   // 匹配第一条规则
let b = @vec3!(0.0; 3);          // 匹配第二条规则
```

### Token 树片段 {#token-tree-fragments}

在模式中，`$name:kind` 会捕获指定种类的 Token 树。支持的种类如下：

| 种类          | 匹配内容                                     |
|---------------|----------------------------------------------|
| `expr`        | 完整表达式                                   |
| `stmt`        | 语句                                         |
| `ty`          | 类型表达式                                   |
| `pat`         | 模式                                         |
| `ident`       | 标识符                                       |
| `literal`     | 字面量 Token                                 |
| `path`        | 点分隔或 `::` 分隔的路径                     |
| `block`       | `{ ... }` 代码块                             |
| `meta`        | 元 Token（用于属性组合）                     |
| `tt`          | 单个 Token 树（任意形态）                    |

### 重复 {#repetition}

片段可以使用 `$( … )sep` 进行重复，其中 `sep` 是可选的分隔符 Token：

```text
@declarative
pub macro println {
    ( $fmt:literal $( , $arg:expr )* ) => quote {
        IO.println(&f"${fmt}"$(, ${arg})*)
    };
}

@println("x = {}, y = {}", x, y);
```

### 何时选用哪种形式 {#when-to-reach-for-each-form}

遵循最小能力原则来选择：

1. 如果要根据类型形态派生协议实现 → **派生宏**。
2. 如果要转换单个条目（函数、类型、impl）→ **属性宏**。
3. 如果输入仅需纯语法模式匹配，不涉及语义分析 → **声明宏**。
4. 如果需要对 Token 树进行任意计算，并结合类型反射或构建资产访问 → **类函数宏**。

使用超出实际需要的更强形式会让宏更难阅读、更难维护，并且编译更慢。声明宏的展开速度严格快于类函数宏，因为它不需要调用元解释器。

## 宏内的错误处理 {#error-handling-inside-macros}

每种宏形式都可以通过 `CompileDiag` 发出编译错误：

```verum
CompileDiag.emit_error("can only derive for records", span);
CompileDiag.emit_warning("this macro is deprecated — prefer @NewApi",
                         Span.call_site());
CompileDiag.emit_note("see docs at /docs/language/meta/...",
                      Span.call_site());
return TokenStream.empty();   // 无需拼接任何内容；错误已经生效
```

发出的诊断会进入标准的 Verum 错误流水线：它们会出现在 `verum build` 输出中，LSP 会内联显示它们，并且它们具有完整结构（严重级别、类别、主跨度与次跨度、注释、帮助信息），以便测试套件以编程方式进行匹配。参见[诊断信息](./error-codes)。

## 与上下文系统的集成 {#integration-with-the-context-system}

每个宏都使用 `using [...]` 声明其所需能力。宏*可以*请求的上下文集合是[标准库 → meta](/zh/docs/stdlib/meta)中记录的 14 个编译期元上下文。最常见的组合如下：

| 用途                                    | 使用的上下文                                      |
|-----------------------------------------|---------------------------------------------------|
| 简单派生宏                              | `[TypeInfo, AstAccess]`                           |
| 需要发出诊断的派生宏                    | `[TypeInfo, AstAccess, CompileDiag]`              |
| 需要生成全新标识符的派生宏              | `[TypeInfo, AstAccess, Hygiene]`                  |
| 读取项目状态的属性宏                    | `[AstAccess, ProjectInfo, CompileDiag]`           |
| 字面量处理器                            | `[AstAccess, CompileDiag]`                        |
| 模式驱动的代码生成器                    | `[BuildAssets, TypeInfo, Schema, CompileDiag]`    |
| 构建期特性开关                          | `[ProjectInfo, CompileDiag]`                      |

宏如果请求了从未使用过的上下文，会触发静态检查警告。宏如果使用了未声明的上下文，则会产生 `MacroError`——编译器会拒绝展开它。

## 参见 {#see-also}

- **[编译模型](./compilation-model)** — 宏如何在多遍流水线中被调度执行。
- **[引用模板与卫生性](./quote-and-hygiene)** — `quote { ... }` 模板语言。
- **[Token 流 API](./token-api)** — 宏体操作的 `TokenStream`、`FnAst` 及相关类型。
- **[派生宏目录](./derives)** — 随附派生宏列表及其精确的生成代码语义。
- **[诊断信息](./error-codes)** — 诊断类别与结构。
