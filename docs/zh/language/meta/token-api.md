---
sidebar_position: 6
title: "Token 流 API"
description: "Verum 标准库中提供的 TokenStream、Token、Literal、TokenGroup、MetaSpan、CompileDiag 与 core.meta.reflection 类型。"
locale: "zh"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/zh/docs/language/meta/token-api"
---

# Token 流 API {#the-token-stream-api}

`quote { ... }` 是构造语法的声明式方式。当元函数（meta function）需要检查传入的 Token、操作 Span、查询类型元数据或发出结构化诊断信息时，它会使用 `core.meta` 下的标准库模块：

| 模块 | 核心声明 |
|--------|------------------|
| `core.meta.token` | `TokenStream`、`TokenTree`、`Token`、`TokenKind`、`TokenGroup`、`Delimiter`、`Spacing`、`Keyword`、`Literal`、`StringKind`、`LexError` |
| `core.meta.quote` | `QuoteBuilder`、`GroupBuilder`、`QuotePart`、`join_with`、`parens`、`braces`、`brackets` |
| `core.meta.span` | `MetaSpan`、`SpanFlags`、`SourceLocation`、`SpanRange`、`MultiSpan` |
| `core.meta.reflection` | `TypeKind`、`FieldInfo`、`VariantInfo`、`VariantKind`、`GenericParam`、`ProtocolInfo`、`FunctionInfo`、`ParamInfo`、`Visibility`、`FieldOffset` |
| `core.meta.attribute` | `Attribute`、`AttributeArg`、`MetaAttributeValue`、`CfgPredicate`、`DeriveInfo`、`ReprInfo` |
| `core.meta.contexts` | 十四个元上下文（`TypeInfo`、`AstAccess`、`CompileDiag`、`Hygiene`、`BuildAssets`、`MetaRuntime`、`MacroState`、`StageInfo`、`CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph`、`MetaBench`）、不透明 AST 句柄（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`），以及 `ToTokens` |

## 快速开始 {#quick-start}

```verum
mount core.meta.token.{TokenStream, Delimiter};

fn build_and_inspect_tokens() {
    let head = TokenStream.ident("point");
    let parsed = TokenStream.from_str("x + y").unwrap();
    let grouped = parsed.wrap(Delimiter.Parenthesis);
    let combined = head + grouped;
    assert(!combined.is_empty());
    assert_eq(combined.len(), 2);
    assert(combined.flatten().len() >= 4);
}
```

## 数据模型 {#the-data-model}

元编程在两个层面上检查语法：

1. **Token 树（`core.meta.token`）** — `TokenTree` 项的平衡序列（`Leaf(Token)` 或 `Grouped(TokenGroup)`）。由 `quote { ... }`、`QuoteBuilder` 和 `TokenStream.from_str(...)` 生成。
2. **反射与不透明 AST 句柄（`core.meta.reflection` 与 `AstAccess`）** — 由 `TypeInfo` 返回的结构化反射记录（`FieldInfo`、`VariantInfo`、`FunctionInfo`、`ProtocolInfo`、`TypeKind`），以及通过 `AstAccess` 解析和访问的不透明编译器 AST 句柄（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`）。

:::info{title="没有独立的 Ident、Punct 或 *Ast 结构体族"}

标识符与标点符号是 `Token` 上 `TokenKind` 的变体（`TokenKind.Ident(Text)` 与 `TokenKind.Punct(Char, Spacing)`），而不是独立的结构体类型。同理，`core.meta` 中也没有公开的 `FnAst`、`TypeAst`、`BlockAst` 或 `Quotable` 结构体：对 Token 请使用 `Token` / `TokenStream`，对 Token 转换请使用 `ToTokens`，对已解析的 AST 节点请使用 `AstAccess` 句柄（`MetaExpr`、`Item`、`MetaBlock` 等），对结构化元数据请使用 `core.meta.reflection`（`FunctionInfo`、`FieldInfo`、`VariantInfo`）。

:::

## `TokenStream` {#tokenstream}

`TokenStream` 是携带覆盖范围 `MetaSpan` 的 `TokenTree` 值有序序列（`core.meta.token`）：

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### 核心操作 {#core-operations}

| 方法 | 返回值 | 用途 |
|--------|---------|---------|
| `TokenStream.empty()` | `TokenStream` | 创建一个空流 |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | 单个叶节点或 Token 树 |
| `TokenStream.from_trees(trees)` | `TokenStream` | 获取有序 `List<TokenTree>` 的所有权 |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | 便捷的单 Token 流构造函数 |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | 将 `Text` 源码字符串词法分析为 Token |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | 流大小与覆盖 Span |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | 消费并合并流（亦通过 `Add` 支持 `+`） |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | 借用第一个或最后一个顶层树 |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | 按源码顺序借用顶层树 |
| `stream.into_trees()` | `List<TokenTree>` | 将流消费为其顶层树列表 |
| `stream.clone()` | `TokenStream` | 深拷贝流及其嵌套组与 Span |
| `stream.to_trees()` | `List<TokenTree>` | 复制每个树、分隔符、叶节点与 Span |
| `stream.flatten()` | `List<Token>` | 按源码顺序跨嵌套组复制所有叶 Token |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | 在顶层树边界处切片或拆分 |
| `stream.wrap(delimiter)` | `TokenStream` | 将流包装在 `TokenGroup` 中 |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | 按源码顺序转换顶层树 |
| `stream.with_span(span)` | `TokenStream` | 将 `span` 应用于流及其树 |

### 组合 Token 流 {#combining-token-streams}

`TokenStream` 实现了 `Add`（`a + b`），并且可以直接拼接进 `quote { ... }`：

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### 将文本词法分析为 Token {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` 仅运行词法分析器。它在遇到第一个无效词法序列时停止，不检查更高层级的语法；若需校验语法，请将结果流传递给 `AstAccess.parse_expr` 或 `AstAccess.parse_item`：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.BuildAssets;

meta fn load_tokens() -> TokenStream using [BuildAssets] {
    match BuildAssets.load_text("codegen/fragment.vr") {
        Result.Ok(raw) => match TokenStream.from_str(raw) {
            Result.Ok(ts) => ts,
            Result.Err(_) => TokenStream.empty(),
        },
        Result.Err(_) => TokenStream.empty(),
    }
}
```

## `Token`、`TokenKind` 与 `Spacing` {#token-tokenkind-and-spacing}

`TokenTree` 中的叶节点是一个 `Token { kind: TokenKind, span: MetaSpan }`：

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // 紧接另一个标点符号（例如 `->` 中的 `-`）
    | Alone;  // 与后续 Token 分隔
```

### `Token` 上的构造函数与访问器 {#constructors-and-accessors-on-token}

| 方法 | 返回值 | 用途 |
|--------|---------|---------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | 创建标识符 Token |
| `Token.keyword(kw)` | `Token` | 创建关键字 Token |
| `Token.literal(lit)` | `Token` | 创建字面量 Token |
| `Token.punct(ch, spacing)` | `Token` | 创建标点符号 Token |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | 检测并提取标识符名称 |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | 检测并提取关键字 |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | 检测并借用字面量载荷 |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | 检测并提取标点符号 |
| `token.with_span(span)` | `Token` | 替换 Token 的 `MetaSpan` |

要构造全新的卫生（hygienic）标识符名称，请调用 `Hygiene.gensym("prefix")` 或 `Hygiene.stage_unique_ident("prefix")`（两者均返回 `Text`），然后使用 `Token.ident(...)` 或 `TokenStream.ident(...)` 进行包装。

## `Literal` {#literal}

使用 `token.as_literal()` 借用 Token 的字面量载荷。构造函数 `Literal.int`、`Literal.float`、`Literal.string`、`Literal.char` 和 `Literal.bool` 构造标准字面量；`Literal.raw_string` 和 `Literal.format_string` 保留字符串种类元数据。

| 访问器 | 结果 |
|----------|--------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>`（从字面量借用） |

对于其他字面量种类，每个访问器均返回 `Maybe.None`。字符和布尔字面量请直接匹配 `Literal.Char(c)` 和 `Literal.Bool(b)`。外层 `Token` 携带源码 `MetaSpan`。

## `TokenGroup` 与 `Delimiter` {#tokengroup-and-delimiter}

`TokenGroup` 表示带平衡定界符的子流：

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // 无可见定界符的分组

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` 在展开期间保留运算符优先级，而不会在诊断信息或格式化输出中引入可见的圆括号。使用 `group.delimiter()`、`group.tokens()`、`group.tokens_mut()` 和 `group.into_tokens()` 检查或解包分组。

## `AstAccess` 与不透明 AST 句柄 {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` 将 `TokenStream` 值解析为不透明的编译器句柄（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`），支持错误恢复解析（`parse_*_recovery`）、AST 遍历（`visit_expr`、`visit_type`、`visit_item`、`visit_all_exprs`）以及美化打印（`pretty_print`、`pretty_print_expr`、`pretty_print_type`）。

其中四种句柄类型（`MetaExpr`、`core.meta.contexts.Type`、`Item` 与 `Pattern`，连同 `TokenStream`）实现了 `ToTokens`（`meta fn to_tokens(&self) -> TokenStream using AstAccess`），保留原始 Token 顺序与 Span（`Statement` 和 `MetaBlock` 未实现 `ToTokens`）。

## 反射 — `TypeInfo` 与 `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

在编译期检查泛型类型参数 `T` 时，请使用 `TypeInfo`：

| 方法 | 返回值 |
|--------|---------|
| `TypeInfo.name_of<T>()` | 规范的点分类型名称（`Text`） |
| `TypeInfo.simple_name_of<T>()` | 非限定类型名称（`Text`） |
| `TypeInfo.module_of<T>()` | 定义所在的模块路径（`Text`） |
| `TypeInfo.kind_of<T>()` | `TypeKind`（`Struct`、`Enum`、`Newtype`、`Unit`、`Protocol`、`Tuple`、`Array` 等） |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` |
| `TypeInfo.generics_of<T>()` | `List<GenericParam>` |
| `TypeInfo.protocols_of<T>()` | `List<ProtocolInfo>` |
| `TypeInfo.implements<T, P>()` | `Bool` |
| `TypeInfo.attributes_of<T>()` | `List<Attribute>` |
| `TypeInfo.functions_of<T>()` | `List<FunctionInfo>` |
| `TypeInfo.is_copy<T>()` / `.is_send<T>()` / `.is_sync<T>()` / `.is_sized<T>()` | `Bool` |
| `TypeInfo.memory_layout_of<T>()` / `.field_offset<T>(name)` | `List<FieldOffset>` / `Maybe<FieldOffset>` |
| `T.size` / `T.alignment` / `T.stride` | `Int`（类型属性） |

`FieldInfo` 和 `VariantInfo` 携带 `name`、`index`、`attributes`、`doc` 和 `span`，以及 `has_attribute(name)` 和 `get_attribute(name) -> Maybe<&Attribute>`（按源码顺序返回第一个匹配的属性）。空字段名或 ASCII 十进制名称标识元组字段。

`ProtocolInfo.all_methods()` 按顺序借用必需方法，随后是提供的方法。`FunctionInfo.self_param()` 在存在接收者时借用接收者，而 `non_self_params()` 借用其余参数。`VariantInfo.pattern()`、`FunctionInfo.signature()` 和 `LifetimeParam.declaration()` 返回拥有所有权的 `Text`。

### 生成前检查约束 {#checking-constraints-before-emitting}

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()}: not Copy",
        Hygiene.call_site(),
    );
    return TokenStream.empty();
}
```

## `MetaSpan` {#metaspan}

Token、属性和反射记录均携带来自 `core.meta.span` 的 `MetaSpan`（区别于 `core.tracing.data.Span`）。在源码信息可用时，调用 `location()` 可将 `MetaSpan` 解析为 `SourceLocation`（文件、行、列、偏移量）。

| 方法 | 返回值 | 用途 |
|--------|---------|---------|
| `MetaSpan.call_site()` | `MetaSpan` | 宏调用点 |
| `MetaSpan.def_site()` | `MetaSpan` | 宏定义点 |
| `MetaSpan.mixed_site()` | `MetaSpan` | 带定义点卫生属性的调用点位置 |
| `MetaSpan.synthetic()` | `MetaSpan` | 无源码位置的合成 Span |
| `span.location()` | `Maybe<SourceLocation>` | 文件、行、列、偏移量（非合成时） |
| `span.start()` / `span.end()` | `Int` | 字节偏移量 |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | 字节宽度 |
| `span.join(other)` | `MetaSpan` | 最小覆盖 Span |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | 更窄的半开子 Span |
| `span.source_text()` | `Maybe<Text>` | Span 覆盖的源码文本 |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | 范围谓词 |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | 来源标志 |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | 重新标记 Span 卫生属性 |

在普通运行时代码中调用时，四个位置构造函数返回具有不同卫生标识的合成 Span（`call_site()`、`def_site()` 和 `mixed_site()` 彼此不同；`synthetic()` 共享调用点卫生标识）。对于无位置的运行时 Span，`a.join(b)` 返回带有 `a` 卫生属性的 Span，且 `a.subspan(0, 0)` 返回 `Maybe.Some(...)`，而任何其他区间均返回 `Maybe.None`。

由于合成 Span 没有文件或源码字节，请务必对 `location()` 和 `source_text()` 进行模式匹配：

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### 遍历诊断 Span（`MultiSpan`） {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` 返回一个拥有所有权的快照，先产出带标签 `Maybe.None` 的主 Span，随后按插入顺序产出带标签的 Span。修改原 `MultiSpan` 不会影响现有迭代器；如需转移所有权，请使用 `into_iter()`。

## 诊断 — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` 是元函数的诊断接口：

```verum
CompileDiag.emit_error(message: Text, span: MetaSpan);
CompileDiag.emit_warning(message: Text, span: MetaSpan);
CompileDiag.emit_note(message: Text, span: MetaSpan);
CompileDiag.emit_help(message: Text, span: MetaSpan);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

这里没有 `abort`：请发出错误并返回 `TokenStream.empty()`，以便在单次编译阶段中累积多个诊断信息。

### 结构化诊断（`DiagnosticBuilder`） {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

对于非致命诊断请使用 `.warning(...)`，对于机器可应用的代码操作（code action）请使用 `.suggest(message, span, replacement)`。

## 完整示例 — 提取并校验 Token 流字面量 {#worked-example-extracting-and-validating-a-token-stream-literal}

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}

type ParsedSql is { canonical: Text, bind_params: List<BindParam> };

implement ParsedSql {
    fn to_canonical_sql(&self) -> Text { self.canonical.clone() }
}

public meta fn check_sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "expected a single string literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };

    let parsed = match SqlParser.parse(&text) {
        Result.Ok(ast) => ast,
        Result.Err(err) => {
            CompileDiag.diagnostic()
                .error(err.message.clone())
                .primary_span(err.span, err.hint.clone())
                .help("check the query against the configured SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // 校验绑定参数语法（所有错误在单趟中收集）。
    // 作用域解析稍后在 Pass 3 类型检查中进行。
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                f"SQL bind parameter :{param.name} is not a valid Verum identifier",
                param.span,
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())})
    }
}
```

## 另见 {#see-also}

- **[编译模型](./compilation-model)** — 元函数何时运行。
- **[宏种类](./macro-kinds)** — 四种宏形式。
- **[Quote 与卫生性](./quote-and-hygiene)** — `quote { ... }` 与 `QuoteBuilder`。
- **[`stdlib → meta`](/zh/docs/stdlib/meta)** — 全部十四个元上下文的完整 API 参考。
- **[诊断](./error-codes)** — 元编程错误码与 Linter 建议。
