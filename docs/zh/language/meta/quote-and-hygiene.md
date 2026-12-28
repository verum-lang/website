---
sidebar_position: 4
title: 引用模板、拼接与卫生性
description: "quote { ... } 模板语言、拼接形式、QuoteBuilder 与作用域集合卫生性（sets-of-scopes hygiene）。"
locale: "zh"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/zh/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`、拼接与卫生性 {#quote-splicing-and-hygiene}

Verum 提供了两种在编译期构造代码的方式：声明式的 `quote { ... }` 模板（`meta fn` 函数体内的主要形式）以及命令式的 `QuoteBuilder` / `TokenStream` API（详见[构建 token 流](#building-token-streams)与[Token 流 API](./token-api)）。

本页介绍引用模板（quoting）、`grammar/verum.ebnf` 中的每一种拼接操作符，以及防止意外名称捕获的**作用域集合卫生性模型（sets-of-scopes hygiene model）**。

## 快速开始 {#quick-start}

结合编译期 `@const` 计算，使用 `@stringify(...)` 在编译期捕获标识符的词法单元拼写：

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` —— 一种 token 流表达式 {#quote-a-token-stream-expression}

`quote { tokens }` 求值为包含花括号内平衡 token 树的 `TokenStream`。被引用（quoted）的 token 在引用时作为平衡 token 树进行语法检查，并在展开后的拼接点进行类型检查：

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### 多 token 引用模板 {#multi-token-quotes}

一个引用模板可以产生在目标拼接点有效的任何语法单元：

- **表达式引用模板**：`quote { x + 1 }`
- **语句引用模板**：`quote { let y = f(); }`
- **声明项引用模板**：`quote { public fn g(x: Int) -> Int { x * 2 } }`
- **代码块引用模板**：`quote { { let a = 1; a + 1 } }`

格式错误的引用语法或不匹配的拼接形式会触发 `M400`（`InvalidQuoteSyntax`）、`M401`（`UnquoteOutsideQuote`）、`M407`（`InvalidTokenTree`）或 `M409`（`RepetitionMismatch`）。

## 拼接形式 {#splice-forms}

文法（`grammar/verum.ebnf` `quote_expr`）在 `quote { ... }` 内定义了五种拼接构造：

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` —— 表达式拼接 {#expr-expression-splice}

在编译期求值 `expr`，并将生成的 token 拼接进外层引用模板中。接受 `TokenStream`、`Token`、字面量或实现了 `ToTokens` 的值：

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // 拼接字面量 42
}
```

四个编译器提供的 AST 句柄（`MetaExpr`、`core.meta.contexts.Type`、`Item` 与 `Pattern`，连同 `TokenStream`）实现了 `ToTokens`（`Statement` 和 `MetaBlock` 未实现 `ToTokens`）。调用 `to_tokens()` 会保留 token 顺序和源码位置范围（注意：类型语法句柄需拼写为 `core.meta.contexts.Type`，因为裸 `Type` 表示一个宇宙（universe））：

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` —— 标识符简写 {#var-identifier-shorthand}

拼接单个变量绑定时 `${var}` 的简写形式：

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

拼接复合表达式、字段访问或方法调用时，请务必使用 `${expr}`。

### `$[for pattern in iter { ... }]` —— 重复拼接 {#for-pattern-in-iter-repetition}

对绑定到裸标识符的编译期列表重复展开一段引用模板（`iter` 必须是标识符，不能是 `fields.iter()` 这类方法调用，且 `{ ... }` 主体按原始引用 token 树而非 stage-1 语句展开）：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

当需要在重复生成的流之间加入显式分隔符（例如参数列表中的逗号）时，请构建一个 `List<TokenStream>` 并使用 `core.meta.quote.join_with(streams, sep)` 进行组合。

### 条件发射 {#conditional-emission}

`quote` 并不引入单独的 `$[if ...]` 语法。请使用普通的 Verum `if` 表达式计算条件片段，再将得到的 `TokenStream` 拼接进去：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`、`$(stage N){ expr }` 与 `lift(expr)` —— 多阶段拼接 {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` 以显式的更低阶段 `M` 为目标（始终严格小于外围阶段——例如在 `meta(2) fn` 中使用 `quote(1) { ... }`，在 `meta(3) fn` 中使用 `quote(2) { ... }`）。在嵌套引用模板内部：

- `$var` 拼接进紧邻的外层引用模板（stage `N - 1`）。
- `$$var` 跨越一层外层引用模板边界（stage `N - 2`）；`$$$var` 跨越两层，依此类推。
- `$(stage N){ expr }` 显式在 stage `N` 求值 `expr`。
- `lift(expr)` 将当前阶段的编译期值提升为 token。

完整示例与阶段算术请参阅[多阶段引用模板](./staging)。

## 构建 token 流 {#building-token-streams}

`core.meta.quote.QuoteBuilder` 以编程方式构造 token 流。使用 `ident` 表示名称，使用 `keyword` 表示由 `core.meta.token.Keyword` 表示的源码拼写。拼写区分大小写：`"fn"`、`"Some"` 与 `"mount"` 会产生不同的关键字 token。对于无法识别的拼写，`Keyword.from_name(&name)` 返回 `Maybe.None`；将无法识别的拼写直接传给 `QuoteBuilder.keyword` 会触发 panic。

`new_spanned(span)` 与 `with_span(span)` 为新发射的叶节点和分组定界符设置 `MetaSpan`。`splice(stream)` 会保留传入的 token 树及其原始位置范围。`operator("->")` 会发射两个标点 token，其中第一个带有 `Spacing.Joint`，第二个带有 `Spacing.Alone`。

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)` 会在相邻流之间插入分隔符副本，同时保留分组边界。若列表为空则返回 `TokenStream.empty()`；单元素列表则保留其原始 token。

在编译期，`QuoteBuilder.interpolate` 会通过 `to_tokens()` 转换 `T: ToTokens` 并拼接所得的流。`QuoteBuilder.join` 接受具有相同约束的 `List<T>`，并在各项之间发射分隔符标点。这两个方法均需要 `AstAccess` 上下文。

## 卫生性模型 {#the-hygiene-model}

Verum 实现了**作用域集合卫生性（sets-of-scopes hygiene）**（`crates/verum_compiler/src/hygiene/`）：每个标识符都携带一组不透明的作用域标记（`ScopeSet` / `SyntaxContext`）。名称解析会选择其作用域集合是引用处作用域集合子集的绑定，并优先选择最具体的匹配。

### 标记可防止意外捕获 {#marks-prevent-accidental-capture}

每次 quote 展开都会生成一个新的标记。在 quote 内部引入的绑定会携带该标记，因而不会与调用者代码中的绑定发生冲突：

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // 宏中的 `y` 与调用者的 `y` 携带不同的作用域集合；
    // 调用者的 `y` 保持为 100。
}
```

### 被拼接的标识符保留调用者标记 {#spliced-identifiers-keep-caller-marks}

当调用者将标识符传入宏，且宏通过 `$name` 或 `${name}` 将其拼接进去时，该标识符会保留其来源处的作用域集合，因此仍能解析到调用者的绑定：

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### 卫生性违规 {#hygiene-violations}

在完成拼接替换后，编译器会重新检查展开后的 token 是否存在卫生性违规（`M402` `HygieneViolation`、`M404` `ScopeResolutionFailed`、`M408` `CaptureNotDeclared`）。如果宏需要引用调用者的某个绑定，请将其作为参数显式接收并拼接，而不要在 `quote` 内部隐式按名称引用。

### `Hygiene.gensym` {#hygiene-gensym}

当 quote 引入需要在多次调用间保持互不相同的临时变量或标签时，请向 `Hygiene` 上下文请求全新名称：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)` 返回一个保证不会与用户代码或其他展开结果冲突的唯一 `Text` 名称。对于多阶段代码，`Hygiene.stage_unique_ident(base)` 会将阶段信息纳入其中，以确保名称在跨阶段边界时同样保持唯一。

### `Hygiene.call_site()`、`def_site()` 与 `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

这三者都返回一个 `MetaSpan`：

- **`Hygiene.call_site()`** — 调用宏处的源码位置与卫生性上下文。用于调用者侧的诊断。
- **`Hygiene.def_site()`** — 定义宏处的源码位置与卫生性上下文。用于宏内部辅助代码与内部错误。
- **`Hygiene.mixed_site()`** — 具有定义点解析语义的调用点位置。

## 引用模板调试与展开追踪 {#quote-debugging-and-expansion-traces}

在 `meta fn` 内部，可使用 `CompileDiag.emit_note(...)` 输出诊断线索，以在编译期间检查生成的 token 与位置范围。（目前在 `verum build` 或 `verum check` 上尚未实现 CLI `--show-expansions` 标志。）

### 编程式展开追踪 {#programmatic-expansion-trace}

直接驱动 `QuoteExpander` 的编译器工具与测试可以启用 `ExpansionConfig.debug_bindings = true`（默认为 `false`，禁用时零内存分配），以按顺序记录六个卫生性关键检查点的追踪信息：

| 事件种类 | 记录时机 |
|----------|----------|
| `EnterQuote` | `enter_quote` 增加 quote 嵌套深度时 |
| `ExitQuote` | `exit_quote` 减少 quote 嵌套深度时 |
| `Binding(BindingKind)` | `process_binding` 注册 `Variable`、`Parameter`、`Function`、`Type`、`Macro`、`Pattern` 或 `Label` 时 |
| `Reference` | `process_reference` 处理标识符使用时 |
| `Splice` | `$name` 拼接解析到一次绑定查找时 |
| `Lift` | 处理 `lift(expr)` 表达式时 |

每个 `DebugBindingEvent` 都携带 `kind`、`name`、`span` 与 `depth`，通过 `debug_bindings_log()`（借用）和 `take_debug_bindings_log()`（排空）暴露。

## 实战示例 —— 卫生性的 getter/setter 生成器 {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## 另请参阅 {#see-also}

- **[编译模型](./compilation-model)** — quote 展开何时运行。
- **[宏的种类](./macro-kinds)** — quote 如何融入每种宏形式。
- **[多阶段引用模板](./staging)** — 多阶段引用模板、`lift` 与 `$$` 转义。
- **[Token 流 API](./token-api)** — `TokenStream`、`Token`、`MetaSpan` 与 `CompileDiag`。
- **[诊断信息](./error-codes)** — `M400`–`M409` 引用模板与卫生性错误码。
