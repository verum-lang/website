---
sidebar_position: 6
title: Token 流 API
description: 宏体所操作的 `TokenStream`、`Token`、`Literal` 和 `Span` 类型——以及本页中哪些部分尚未交付。
locale: "zh"
canonicalId: "language/meta/token-api"
canonicalSha256: "e15ba694f39a9fd6"
slug: "/zh/docs/language/meta/token-api"
---

# Token 流 API {#the-token-stream-api}

`quote { ... }` 是用于**构建**代码的合适工具。当宏需要**检视**传入的代码，或以 `quote` 无法直接表达的编程方式构造输出时，就需要借助 token 流 API。

本页记录了每一个非平凡元函数（meta function）都会接触到的类型与操作。

:::caution{title="本页一半内容属于设计构想，而非已实现的 API"}
除非另有说明，所有可用的声明均位于 `core/meta/token.vr`：`TokenStream`、`TokenTree`、`Token`、`TokenKind`、`TokenGroup`、`Delimiter`、`Spacing`、`Keyword`、`Literal`、`StringKind`、`LexError`；`Span` 与 `MetaSpan`（`span.vr`）；`QuoteBuilder`、`GroupBuilder`、`QuotePart`（`quote.vr`）；`TypeKind`、`FieldInfo`、`VariantInfo`、`GenericParam`、`ProtocolInfo`、`FunctionInfo`（`reflection.vr`）。

**尚未交付的内容**：`Ident`、`Punct`、`Group`、`HygieneMark`、`Quotable`、`Param`，以及所有的 `*Ast` 类型——`FnAst`、`TypeAst`、`ImplAst`、`ExprAst`、`StmtAst`、`PatternAst`、`ProtocolAst`、`ContextAst`、`AttributeAst`、`BlockAst`。

`TypeInfo`、`AstAccess`、`CompileDiag` 与 `Hygiene` 在 `core/meta/contexts.vr` 中声明为上下文（context）。仅检索 `type` 声明的搜索不会包含它们。

```bash
# 盘点声明，此时涵盖声明可以使用的每一种关键字
grep -rnE '^ *(public |pub )?(type|context|protocol) +(Ident|Punct|Group|HygieneMark|Hygiene|AstAccess|[A-Za-z]+Ast|TypeInfo|CompileDiag|Quotable|Param)\b' core/meta/ --include='*.vr'
# 输出 TypeInfo、AstAccess、CompileDiag 和 Hygiene —— 其余均无输出
```

该模式特意写成一长行。若在单引号**内部**用反斜杠换行，会在析取分支中引入字面换行符并静默使后续分支失效——实测表明：断开后的写法会找不到 `AstAccess`，而其他名称仍会参与匹配，从而使结果保持为 0，看起来就像真实测量结果一样。

将范围限定在 `core/meta/` 是有意为之。上述名称中有两个确实出现在标准库的其他位置，但语义完全无关——`core/database/sqlite/native/l5_sql/lexer.vr` 中有一个用于 SQL 标点的 `Punct`，`core/math/algebra.vr` 中有一个用于代数的 `Group` 协议。两者都不是元编程类型，在整个代码树中搜索这些名称会找到它们并造成误导。依赖这些缺失名称的章节在下文均有各自对应的标注。

已交付的那一半已根据源码在本轮修订中校对：`TokenTree` 是 `| Leaf(Token) | Grouped(TokenGroup)`，而非四个变体；分组类型是 `TokenGroup`，而非 `Group`；而 `Delimiter` 的变体是 `Parenthesis` / `Brace` / `Bracket` / `Invisible`，而非 `Paren` / … / `None`（`core/meta/token.vr:409`）。
:::

## 数据模型 {#the-data-model}

元编程在两个粒度层级上运作：

1. **Token 树** — 解析器对源码的语义前表示，最贴近原始语法。由 `quote { ... }` 生成，由类函数宏消费，并最终发射回编译管线。

2. **AST 节点** — 具有具名字段的语义结构化类型（`FnAst`、`TypeAst`、`ExprAst`……）。由解析或反射生成，由希望把输入当作“一个函数”或“一个类型”而非一堆离散 token 来处理的属性宏与派生宏消费。

这两种视图的设计初衷是共存并支持双向规约。**目前只有第一种已经交付**：token 树是真实存在的，而 `*Ast` 层尚未实现，因此今天需要通过 `core/meta/reflection.vr` 中的 `FunctionInfo`、`FieldInfo` 及其相关类型来触及第二层级，而非通过解析得到的 `FnAst`。上方的警示框列出了现存类型；下文各节会在关键处予以说明。

## `TokenStream` {#tokenstream}

核心类型。`TokenStream` 是 `TokenTree` 的有序序列。

```verum
// core/meta/token.vr:436 — 两个变体，而非四个。单个 token 自身携带有 kind；
// 只有带定界符的片段才需要独立的类型。
type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

type TokenStream is {
    tokens: List<TokenTree>,
};
```

### 核心操作 {#core-operations}

| 方法 | 返回类型 | 用途 |
|------|----------|------|
| `TokenStream.empty()` | `TokenStream` | 空流 |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | 单个叶子或单棵树 |
| `TokenStream.from_trees(trees)` | `TokenStream` | 接管有序树列表的所有权 |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | 消费该流并返回合并后的树序列 |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | 从流中借用顶层树 |
| `stream.trees()` | `&List<TokenTree>` | 按源码顺序借用所有顶层树 |
| `stream.into_trees()` | `List<TokenTree>` | 消费该流并按源码顺序返回其顶层树 |
| `stream.clone()` | `TokenStream` | 复制流及其嵌套分组与 span |
| `stream.to_trees()` | `List<TokenTree>` | 复制每个分组、定界符、叶子及 span |
| `stream.flatten()` | `List<Token>` | 按源码顺序复制所有叶子，深入分组内部 |
| `stream.split_at(index)` | `(TokenStream, TokenStream)` | 在从 0 到 `stream.len()` 的边界处移动有序两部分 |
| `stream.map(f)` / `.filter(predicate)` / `.filter_map(f)` | `TokenStream` | 使用同步回调按源码顺序变换顶层树 |

### 拼接简写 {#concatenation-shorthand}

`TokenStream` 实现了 `Quotable`，因此可以通过 `${ts}` 将一个流直接拼接进另一个 `quote` 中：

```verum
let preamble = quote { let _start = Clock.now(); };
let body = quote { compute(x) };
let full = quote { ${preamble} ${body} };
```

### 将文本字面量解析为 token {#parsing-a-text-literal-into-tokens}

有时宏会收到一段字符串（来自构建资产、配置文件或标记字面量），并需要将其解析为 Verum token：

```verum
let raw: Text = BuildAssets.load_text("codegen/fragment.vr")?;
let ts: TokenStream = TokenStream.from_str(raw)?;
```

`from_str` 是仅执行词法分析的前端——`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>`。它会在遇到第一个无法词法化的字符时停止；它不执行语法分析，因此正常返回的流在交给 `AstAccess.parse_item` 时仍可能失败。

## `Ident` {#ident}

:::caution{title="`Ident` 尚未交付"}
`core/` 中没有 `Ident` 类型，也没有 `Hygiene` 或 `HygieneMark`。单个 token 是 `Token { kind: TokenKind, … }`（`core/meta/token.vr:505`），标识符只是 `TokenKind` 的一种，而不是独立的类型。本节中的所有内容——工厂方法、重命名辅助函数、`Hygiene.gensym`——描述的是该设计期望提供的 API，而非当今 `.vr` 程序可以调用的接口。
:::

标识符携带名称、span 以及卫生性（hygiene）上下文。

```verum
type Ident is {
    name: Text,
    span: Span,
    hygiene_mark: HygieneMark,
};
```

### 构造标识符 {#constructing-identifiers}

| 工厂方法 | 语义 |
|----------|------|
| `Ident.from(text)` | 解析为标识符；默认调用点卫生性 |
| `Ident.with_span(text, span)` | 同上，并附带显式 span |
| `Hygiene.gensym(prefix)` | 全新标识符，全新卫生标记 |
| `Hygiene.from_caller(name)` | 复用调用方的卫生性上下文 |

### 常见操作 {#common-operations}

| 方法 | 返回类型 | 用途 |
|------|----------|------|
| `id.name()` | `&Text` | 源码形式 |
| `id.span()` | `Span` | 源码位置 |
| `id.is_keyword()` | `Bool` | 对 `let`、`fn`、`is` 返回 true |
| `id.to_pascal_case()` | `Ident` | 命名风格转换 |
| `id.to_snake_case()` | `Ident` | 命名风格转换 |
| `id.prefix_with(&Text)` | `Ident` | 派生新标识符 |
| `id.suffix_with(&Text)` | `Ident` | 派生新标识符 |

根据字段标识符创建 setter 方法名：

```verum
let setter = Ident.from(&f"set_{field.name}");
```

## `Literal` {#literal}

字面量 token 携带一个 `Literal`。可通过 `token.as_literal()` 借用它。构造器 `Literal.int`、`Literal.float`、`Literal.string`、`Literal.char` 和 `Literal.bool` 用于构造普通字面量值。`Literal.raw_string` 与 `Literal.format_string` 会保留相应的字符串种类。

| 访问器 | 成功结果 |
|--------|----------|
| `literal.as_int()` | 整数值 `Maybe<Int>` |
| `literal.as_float()` | 浮点数值 `Maybe<Float64>` |
| `literal.as_string()` | 从字面量中借用的字符串内容 `Maybe<&Text>` |

对于其他字面量种类，每个访问器都会返回 `Maybe.None`。匹配 `Literal.Char(character)` 与 `Literal.Bool(value)` 以读取对应的值。外层 token 携带源码 span。

## `Punct` {#punct}

:::caution{title="`Punct` 尚未交付"}
`Spacing` 是真实存在的（`core/meta/token.vr:700`，变体为 `Joint` 和 `Alone`），本节所作的区分也是正确的。但携带它的 `Punct` 类型并不存在：标点符号是以 `kind` 为标点种类的 `Token` 形态传入宏体的。
:::

标点 token——`+`、`->`、`::`、`{` 等。很少需要手工构造；通常由 `quote { ... }` 或 `tokenize(...)` 产生，并通过模式匹配来消费。

```verum
type Punct is { char: Char, spacing: Spacing, span: Span };
type Spacing is | Joint | Alone;
```

`Spacing` 告诉解析器该标点是否与下一个标点相连（例如 `-` 后紧跟 `>` 构成 `->`）。手写标点通常需要 `Spacing.Alone`；多字符运算符则使用 `Joint`。

## `TokenGroup` {#tokengroup}

`TokenGroup` 是带括号定界符的子流：

```verum
// core/meta/token.vr:409 与 :420
type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // 无定界符

type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: Span,
};
```

`Delimiter.Invisible` 尤其值得了解：它用于在展开器需要分组但读者不可见的场景下保留运算符优先级，而不引入可见的圆括号。该变体在本页先前曾被称为 `None`，那恰好也是 `Maybe` 变体的名称，因此这次更名远不只是拼写修正。

## AST 节点类型 {#ast-node-types}

:::caution{title="下方的 `*Ast` 类型并不存在；供它们使用的上下文是存在的"}
下方所有的 `*Ast` 类型——`FnAst`、`TypeAst`、`ImplAst`、`ExprAst`、`StmtAst`、`PatternAst`、`ProtocolAst`、`ContextAst`、`AttributeAst`、`BlockAst`——在 `core/` 中均无出现，`Quotable` 与 `Param` 亦然。请将这些小节视为宏层正在向其演进的目标形态。

**供它们使用的上下文是存在的。** `core/meta/contexts.vr` 声明了十四个上下文，其中包括拥有 37 个方法的 `TypeInfo`、拥有 30 个方法的 `AstAccess`、拥有 24 个方法的 `StageInfo`、拥有 10 个方法的 `CompileDiag` 以及拥有 6 个方法的 `Hygiene`。缺失的是它们本应交付给你的 AST 词汇类型，而不是上下文自身。

针对这些章节所描述的两项工作，**目前实际存在的部分**如下。在反射方面：`core/meta/reflection.vr` 声明了 `TypeKind`、`FieldInfo`、`VariantInfo`、`VariantKind`、`GenericParam`、`ProtocolInfo`、`AssociatedTypeInfo` 与 `FunctionInfo`——结构清晰且可访问——因此“该类型有哪些字段”这一问题是有答案的，只是写法不是 `TypeInfo.of<T>()`。在构建输出方面：`core/meta/quote.vr` 提供了 `QuoteBuilder`、`GroupBuilder` 与 `quote { … }` 形式，这也是 `构建代码` 页面的起点。
:::

`AstAccess.parse_*` 函数会将 `TokenStream` 转换为强类型的 AST 节点。这些结构化类型为：

| 类型 | 代表的语法结构 |
|------|----------------|
| `FnAst` | 函数声明 |
| `TypeAst` | `type ... is ...` 声明 |
| `ImplAst` | `implement ... for ...` 块 |
| `ProtocolAst` | `type ... is protocol { ... }` 声明 |
| `ContextAst` | `context ... { ... }` 声明 |
| `ExprAst` | 任意表达式 |
| `StmtAst` | 任意语句 |
| `BlockAst` | `{ ... }` 块 |
| `PatternAst` | match/解构模式 |
| `AttributeAst` | 单个 `@...(...)` 属性 |

### `FnAst` — 最常用的节点 {#fnast-the-most-common}

```verum
type FnAst is {
    name: Ident,
    generics: List<GenericParam>,
    params: List<Param>,
    return_type: Maybe<TypeAst>,
    contexts: Maybe<List<ContextRef>>,
    throws: Maybe<TypeAst>,
    where_clauses: List<WhereClause>,
    attributes: List<AttributeAst>,
    body: BlockAst,
    span: Span,
};
```

每个字段都是可引用的（quotable），因此你可以从现有的 `FnAst` 出发，通过替换其中一个字段来构造新的 `FnAst`：

```verum
@proc_macro_attribute(memoize)
pub meta fn memoize(f: FnAst) -> TokenStream using [AstAccess, Hygiene] {
    let cache = Hygiene.gensym(&f"_{f.name}_cache");
    let new_body = quote {
        let cache_key = ${f.params.to_cache_key()};
        if let Maybe.Some(hit) = $cache.get(&cache_key) {
            return hit.clone();
        }
        let result = ${f.body};
        $cache.insert(cache_key, result.clone());
        result
    };
    quote {
        static $cache: Map<Text, ${f.return_type}> = Map.new();
        fn ${f.name}(${f.params}) -> ${f.return_type}
            using ${f.contexts} where throws(${f.throws})
        {
            ${new_body}
        }
    }
}
```

### `TypeAst`、`ImplAst` 等 {#typeast-implast}

每种 AST 节点类型都有一组构造器（`FnAst.builder()`、`TypeAst.builder()`……）、用于解构的模式，以及用于重新序列化的 `to_tokens()`。有关每种类型的完整方法列表，请参阅 [`stdlib → meta`](/zh/docs/stdlib/meta)。

## 反射 — `TypeInfo` {#reflection-typeinfo}

`TypeInfo` 上下文无需经过 AST 即可对类型进行反射。当你持有源码 token 时使用 `AstAccess`；当你持有类型参数时使用 `TypeInfo`。

| 方法 | 返回值 |
|------|--------|
| `TypeInfo.name_of<T>()` | 规范的点分路径 |
| `TypeInfo.simple_name_of<T>()` | 最后一段名称 |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>`（记录） |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>`（和类型） |
| `TypeInfo.kind_of<T>()` | `TypeKind` 枚举 |
| `T.size` | 字节数 |
| `T.alignment` | 字节数 |
| `TypeInfo.implements<T, P>()` | `Bool` — 编译期判定 |
| `TypeInfo.impls_of<T>()` | `List<ProtocolRef>` |
| `TypeInfo.attributes_of<T>()` | `List<AttributeAst>` |
| `TypeInfo.generic_params_of<T>()` | `List<GenericParam>` |

`FieldInfo` 与 `VariantInfo` 是反射上下文提供的记录类型。两者都支持 `has_attribute(name)` 与 `get_attribute(name)`。后者返回 `Maybe<&Attribute>`，并按源码顺序选取第一个匹配的属性；返回的引用借用该元数据记录。空字段名或 ASCII 十进制数字名称用于标识元组字段。

`ProtocolInfo.all_methods()` 按各自列表中的原有顺序借用所有必需方法以及随后的已提供方法。`FunctionInfo.self_param()` 在存在前置接收者时借用该接收者，而 `non_self_params()` 借用其余参数。`VariantInfo.pattern()`、`FunctionInfo.signature()` 与 `LifetimeParam.declaration()` 返回拥有所有权的文本。

### 在发射代码前进行检查 {#checking-before-emitting}

derive 宏中的典型惯用法：

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        &f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()} — \
           one or more fields are not Copy",
        Span.call_site()
    );
    return TokenStream.empty();
}
```

## `Span` {#span}

Token 与宏 AST 节点都携带来自 `core.meta.span` 的 `MetaSpan`。该句柄记录了源码标识与卫生性。当源码信息可用时，调用 `location()` 可将其解析为文件、行号与列号。

| 方法 | 返回类型 | 用途 |
|------|----------|------|
| `MetaSpan.call_site()` | `MetaSpan` | 调用方的 span — 最常见的选择 |
| `MetaSpan.def_site()` | `MetaSpan` | 宏定义自身的 span |
| `MetaSpan.mixed_site()` | `MetaSpan` | 调用点卫生性，定义点解析 |
| `MetaSpan.synthetic()` | `MetaSpan` | 完全无源码位置 |
| `span.location()` | `Maybe<SourceLocation>` | 文件、行号与列号 — 为 `Maybe`，见下文 |
| `span.start()` / `span.end()` | `Int` | 字节偏移量 |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | 宽度 |
| `span.join(other)` | `MetaSpan` | 包含两者的最小范围 |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | 当前 span 内部的一个更窄的子 span |
| `span.source_text()` | `Maybe<Text>` | 源码字节内容（如果存在） |
| `span.overlaps` / `.contains` | `Bool` | 范围关系 |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | 该 span 的来源 |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | 为现有 span 重新指定卫生性 |

当普通程序调用这四个位置构造器时，它们会返回合成（synthetic）span。`call_site()`、`def_site()` 与 `mixed_site()` 保留各自不同的卫生性标识；`synthetic()` 共享调用点卫生性标识。当程序保存为 VBC（Verum 字节码）并重新加载时，这些标识仍会被保留。

对于这些无位置的 span，`a.join(b)` 返回一个带有 `a` 之卫生性的拥有所有权的 span。合法的空范围 `a.subspan(0, 0)` 会产生带有该标识的 `Maybe.Some`；任何其他偏移量均返回 `Maybe.None`。

**这两个 `Maybe` 正是关键所在。** `location()` 与 `source_text()` 之所以都返回 `Maybe`，是因为合成 span（由宏凭空构造的 span）没有对应文件也没有源码字节，若宏对此不加判断便直接取值，就会在自身输出上崩溃。`SourceLocation`（`span.vr:295`）才是 `file`、`line` 与 `column` 真正所在的位置：

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None      => print("<synthetic>"),
}
```

大多数情况下 span 都会为你自动处理——你收到的任何标识符、字面量或 AST 节点都已经带有 span，而 `to_tokens()` 也会保留它们。

### 遍历诊断 span {#iterating-diagnostic-spans}

`MultiSpan.iter()` 返回一个拥有所有权的快照。主 span（如果存在）排在第一位，标签为 `Maybe.None`。其余附加 span 按插入顺序及其各自标签依次排列。修改原 `MultiSpan` 或返回的标签都不会影响另一方。若要将集合的所有权转移给迭代器，请使用 `into_iter()`。

## 诊断 — `CompileDiag` {#diagnostics-compilediag}

宏通过 `CompileDiag` 上下文发射诊断信息：

```verum
CompileDiag.emit_error(message: Text, span: Span);
CompileDiag.emit_warning(message: Text, span: Span);
CompileDiag.emit_note(message: Text, span: Span);
CompileDiag.emit_help(message: Text, span: Span);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: Span);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: Span);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

发射出的诊断信息会进入标准错误管线，并呈现在 `verum build`、LSP 以及 CI 测试运行器中。

这里没有 `abort`。无法继续执行的宏会发射其诊断信息并返回 `TokenStream.empty()`；编译之所以失败，是因为发射了错误，而不是因为宏展开被中途强行截断。这是有意为之的设计——在第一个问题处就中止的宏每次构建只能报告一个错误，而下方的完整示例会在放弃前把每一个绑定参数都检查完毕。

### 结构化诊断 {#structured-diagnostics}

如果需要比一条消息加一个 span 更丰富的信息，`CompileDiag` 会提供一个构建器。每个方法都返回该构建器，而 `emit` 会消费它：

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record")
    .emit();
```

`suggest(message, span, replacement)` 会添加一条可由机器自动应用的修复建议，LSP 会将其作为代码操作（code action）提供；对于非致命诊断，可用 `warning` 替代 `error`。

## 完整示例 — 具备完善错误路径的 SQL DSL {#worked-example-an-sql-dsl-with-a-proper-error-path}

```verum
@proc_macro(sql)
pub meta fn sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // 并不存在 `TokenStream.as_text_literal()`。流的成员是 `TokenTree`；
    // 要获取单个字符串字面量，需要依次遍历一层——
    // `first()` -> `as_token()` -> `Literal.String` 变体。
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql expects a string literal argument",
                Span.current()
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
                .help("check the syntax against the project's SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // 校验每一个绑定参数，并报告【所有】错误的参数——
    // 在第一个错误处就返回的宏会让调用方每犯一个错就多花一次构建时间。
    //
    // 注意此处的局限：元编程 API 没有作用域查询能力。`AstAccess` 或 `Hygiene` 中
    // 没有任何方法能回答“这个名字在调用点是否已绑定”，因此宏无法检查 `:user_id`
    // 是否匹配某个 Verum 绑定——该错误会在稍后对展开结果进行类型检查时暴露出来。
    // 宏【能够】检查的，是传入数据的形态是否合法。
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                &f"sql bind parameter :{param.name} does not lex as Verum",
                param.span
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())},
                         ${lift_params(parsed.bind_params)})
    }
}
```

该辅助函数顺着公开视图从第一棵树一路向下读取其字符串内容，并返回该文本的拥有所有权副本。

```verum
fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}
```

该宏依次完成了：（1）校验输入是否为字符串字面量；（2）解析 SQL 并在发生解析错误时发射丰富的诊断信息；（3）结合外层作用域交叉校验绑定参数；（4）发射带有正确编组参数的 `Database.execute` 调用。错误路径与成功路径同等重要；生产级宏中的诊断代码行数很少比 `quote` 行数少。

## 另请参阅 {#see-also}

- **[编译模型](./compilation-model)** — 宏体何时运行。
- **[宏的种类](./macro-kinds)** — 每种宏形式接收哪些输入。
- **[Quote 与卫生性](./quote-and-hygiene)** — 代码构造的声明式一侧。
- **[`stdlib → meta`](/zh/docs/stdlib/meta)** — 每个元上下文方法的完整 API 列表。
- **[诊断信息](./error-codes)** — 诊断类别与每类消息的格式。
