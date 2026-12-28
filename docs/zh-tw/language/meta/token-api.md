---
sidebar_position: 6
title: "語彙標記串流 API"
description: "Verum 標準程式庫中內建的 TokenStream、Token、Literal、TokenGroup、MetaSpan、CompileDiag 與 core.meta.reflection 型別。"
locale: "zh-tw"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/zh-tw/docs/language/meta/token-api"
---

# 語彙標記串流 API {#the-token-stream-api}

`quote { ... }` 是建構語法的宣告式途徑。當元函式需要檢視傳入的語彙標記、操作跨距、查詢型別中繼資料或發出結構化診斷訊息時，便會使用 `core.meta` 底下的標準程式庫模組：

| 模組 | 關鍵宣告 |
|------|----------|
| `core.meta.token` | `TokenStream`、`TokenTree`、`Token`、`TokenKind`、`TokenGroup`、`Delimiter`、`Spacing`、`Keyword`、`Literal`、`StringKind`、`LexError` |
| `core.meta.quote` | `QuoteBuilder`、`GroupBuilder`、`QuotePart`、`join_with`、`parens`、`braces`、`brackets` |
| `core.meta.span` | `MetaSpan`、`SpanFlags`、`SourceLocation`、`SpanRange`、`MultiSpan` |
| `core.meta.reflection` | `TypeKind`、`FieldInfo`、`VariantInfo`、`VariantKind`、`GenericParam`、`ProtocolInfo`、`FunctionInfo`、`ParamInfo`、`Visibility`、`FieldOffset` |
| `core.meta.attribute` | `Attribute`、`AttributeArg`、`MetaAttributeValue`、`CfgPredicate`、`DeriveInfo`、`ReprInfo` |
| `core.meta.contexts` | 十四個元上下文（`TypeInfo`、`AstAccess`、`CompileDiag`、`Hygiene`、`BuildAssets`、`MetaRuntime`、`MacroState`、`StageInfo`、`CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph`、`MetaBench`）、不透明 AST 控制碼（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`）與 `ToTokens` |

## 快速開始 {#quick-start}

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

## 資料模型 {#the-data-model}

元程式設計在兩個層級檢視語法：

1. **語彙標記樹（`core.meta.token`）**——由 `TokenTree` 項目（`Leaf(Token)` 或 `Grouped(TokenGroup)`）構成的平衡序列。由 `quote { ... }`、`QuoteBuilder` 與 `TokenStream.from_str(...)` 產生。
2. **反射與不透明 AST 控制碼（`core.meta.reflection` 與 `AstAccess`）**——由 `TypeInfo` 回傳的結構化反射記錄（`FieldInfo`、`VariantInfo`、`FunctionInfo`、`ProtocolInfo`、`TypeKind`），以及透過 `AstAccess` 剖析與走訪的不透明編譯器 AST 控制碼（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`）。

:::info{title="沒有獨立的 Ident、Punct 或 *Ast 結構家族"}

識別字與標點符號是 `Token` 上 `TokenKind` 的變體（`TokenKind.Ident(Text)` 與 `TokenKind.Punct(Char, Spacing)`），而非獨立的結構型別。同樣地，`core.meta` 中也沒有公開的 `FnAst`、`TypeAst`、`BlockAst` 或 `Quotable` 結構：處理語彙標記請用 `Token` / `TokenStream`，語彙標記轉換請用 `ToTokens`，剖析後的 AST 節點請用 `AstAccess` 控制碼（`MetaExpr`、`Item`、`MetaBlock` 等），結構化中繼資料則使用 `core.meta.reflection`（`FunctionInfo`、`FieldInfo`、`VariantInfo`）。

:::

## `TokenStream` {#tokenstream}

`TokenStream` 是有序的 `TokenTree` 值序列，並攜帶一個涵蓋的 `MetaSpan`（`core.meta.token`）：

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

| 方法 | 回傳型別 | 用途 |
|------|----------|------|
| `TokenStream.empty()` | `TokenStream` | 建立空串流 |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | 單一葉節點或語彙標記樹 |
| `TokenStream.from_trees(trees)` | `TokenStream` | 取得有序 `List<TokenTree>` 的所有權 |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | 單一語彙標記串流的便利建構函式 |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | 將 `Text` 原始碼字串詞法分析為語彙標記 |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | 串流大小與涵蓋跨距 |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | 消耗並組合串流（亦透過 `Add` 支援 `+`） |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | 借用第一個或最後一個頂層樹 |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | 依原始碼順序借用頂層樹 |
| `stream.into_trees()` | `List<TokenTree>` | 將串流消耗轉換為其頂層樹 |
| `stream.clone()` | `TokenStream` | 深層複製串流與巢狀群組（含跨距） |
| `stream.to_trees()` | `List<TokenTree>` | 複製每個樹、分隔符號、葉節點與跨距 |
| `stream.flatten()` | `List<Token>` | 依原始碼順序跨巢狀群組複製所有葉語彙標記 |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | 在頂層樹邊界切片或分割 |
| `stream.wrap(delimiter)` | `TokenStream` | 將串流包裝進 `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | 依原始碼順序轉換頂層樹 |
| `stream.with_span(span)` | `TokenStream` | 將 `span` 套用至串流及其所有樹 |

### 組合語彙標記串流 {#combining-token-streams}

`TokenStream` 實作了 `Add`（`a + b`），且可直接接合進 `quote { ... }`：

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### 將文字詞法分析為語彙標記 {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` 僅執行詞法分析器。它會在遇到第一個無效詞彙序列時停止，不會檢查更高層級的文法；請將產生的串流傳給 `AstAccess.parse_expr` 或 `AstAccess.parse_item` 以驗證文法：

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

## `Token`、`TokenKind` 與 `Spacing` {#token-tokenkind-and-spacing}

`TokenTree` 中的葉節點為 `Token { kind: TokenKind, span: MetaSpan }`：

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // 緊接著另一個標點符號（例如 `->` 中的 `-`）
    | Alone;  // 與後續語彙標記分開
```

### `Token` 上的建構函式與存取器 {#constructors-and-accessors-on-token}

| 方法 | 回傳型別 | 用途 |
|------|----------|------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | 建立識別字語彙標記 |
| `Token.keyword(kw)` | `Token` | 建立關鍵字語彙標記 |
| `Token.literal(lit)` | `Token` | 建立字面值語彙標記 |
| `Token.punct(ch, spacing)` | `Token` | 建立標點符號語彙標記 |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | 測試並擷取識別字名稱 |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | 測試並擷取關鍵字 |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | 測試並借用字面值酬載 |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | 測試並擷取標點符號 |
| `token.with_span(span)` | `Token` | 替換語彙標記的 `MetaSpan` |

若要建構具衛生性的新識別字名稱，請呼叫 `Hygiene.gensym("prefix")` 或 `Hygiene.stage_unique_ident("prefix")`（兩者皆回傳 `Text`），再以 `Token.ident(...)` 或 `TokenStream.ident(...)` 包裝。

## `Literal` {#literal}

使用 `token.as_literal()` 借用語彙標記的字面值酬載。建構函式 `Literal.int`、`Literal.float`、`Literal.string`、`Literal.char` 與 `Literal.bool` 可建立標準字面值；`Literal.raw_string` 與 `Literal.format_string` 則保留字串種類中繼資料。

| 存取器 | 結果 |
|--------|------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>`（借用自該字面值） |

對於其他字面值種類，每個存取器皆回傳 `Maybe.None`。針對字元與布林字面值，請直接比對 `Literal.Char(c)` 與 `Literal.Bool(b)`。外層 `Token` 攜帶原始碼 `MetaSpan`。

## `TokenGroup` 與 `Delimiter` {#tokengroup-and-delimiter}

`TokenGroup` 代表一個具成對平衡分隔符號的子串流：

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // 不具可見分隔符號的分組

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` 在展開期間保留運算子優先順序，同時不會在診斷訊息或格式化輸出中引入可見的圓括號。可使用 `group.delimiter()`、`group.tokens()`、`group.tokens_mut()` 與 `group.into_tokens()` 來檢視或解包群組。

## `AstAccess` 與不透明 AST 控制碼 {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` 可將 `TokenStream` 值剖析為不透明的編譯器控制碼（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`），支援錯誤復原剖析（`parse_*_recovery`）、AST 走訪（`visit_expr`、`visit_type`、`visit_item`、`visit_all_exprs`）與美觀列印（`pretty_print`、`pretty_print_expr`、`pretty_print_type`）。

其中四種控制碼型別（`MetaExpr`、`core.meta.contexts.Type`、`Item` 與 `Pattern`，連同 `TokenStream`）實作 `ToTokens`（`meta fn to_tokens(&self) -> TokenStream using AstAccess`），並保留原始的語彙標記順序與跨距（`Statement` 與 `MetaBlock` 未實作 `ToTokens`）。

## 反射——`TypeInfo` 與 `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

在編譯期檢視泛型型別參數 `T` 時，請使用 `TypeInfo`：

| 方法 | 回傳型別 |
|------|----------|
| `TypeInfo.name_of<T>()` | 標準點號分隔型別名稱（`Text`） |
| `TypeInfo.simple_name_of<T>()` | 未限定型別名稱（`Text`） |
| `TypeInfo.module_of<T>()` | 定義模組路徑（`Text`） |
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
| `T.size` / `T.alignment` / `T.stride` | `Int`（型別屬性） |

`FieldInfo` 與 `VariantInfo` 帶有 `name`、`index`、`attributes`、`doc` 與 `span`，以及 `has_attribute(name)` 與 `get_attribute(name) -> Maybe<&Attribute>`（依原始碼順序回傳第一個符合的屬性）。空欄位名稱或 ASCII 十進位名稱表示元組欄位。

`ProtocolInfo.all_methods()` 會依序借用必要方法與已提供方法。`FunctionInfo.self_param()` 會在接收者存在時借用之，而 `non_self_params()` 則借用其餘參數。`VariantInfo.pattern()`、`FunctionInfo.signature()` 與 `LifetimeParam.declaration()` 會回傳具所有權的 `Text`。

### 輸出前檢查約束條件 {#checking-constraints-before-emitting}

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

語彙標記、屬性與反射記錄皆帶有來自 `core.meta.span` 的 `MetaSpan`（不同於 `core.tracing.data.Span`）。當原始碼資訊可用時，呼叫 `location()` 可將 `MetaSpan` 解析為 `SourceLocation`（檔案、列號、欄號、偏移量）。

| 方法 | 回傳型別 | 用途 |
|------|----------|------|
| `MetaSpan.call_site()` | `MetaSpan` | 巨集呼叫位置 |
| `MetaSpan.def_site()` | `MetaSpan` | 巨集定義位置 |
| `MetaSpan.mixed_site()` | `MetaSpan` | 具備定義端衛生性的呼叫端位置 |
| `MetaSpan.synthetic()` | `MetaSpan` | 無原始碼位置的合成跨距 |
| `span.location()` | `Maybe<SourceLocation>` | 檔案、列號、欄號、偏移量（非合成時） |
| `span.start()` / `span.end()` | `Int` | 位元組偏移量 |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | 位元組寬度 |
| `span.join(other)` | `MetaSpan` | 最小涵蓋跨距 |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | 較窄的半開子跨距 |
| `span.source_text()` | `Maybe<Text>` | 跨距所涵蓋的原始碼文字 |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | 範圍述詞 |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | 來源旗標 |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | 重新標記跨距衛生性 |

在一般執行期程式碼中呼叫時，這四個位置建構函式會回傳具有不同衛生性識別身分的合成跨距（`call_site()`、`def_site()` 與 `mixed_site()` 彼此不同；`synthetic()` 共用呼叫端衛生性識別身分）。對於無位置的執行期跨距，`a.join(b)` 會回傳帶有 `a` 之衛生性的跨距，而 `a.subspan(0, 0)` 會回傳 `Maybe.Some(...)`，其他任何區間則回傳 `Maybe.None`。

請一律對 `location()` 與 `source_text()` 進行模式比對，因為合成跨距沒有檔案或原始碼位元組：

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### 迭代診斷跨距（`MultiSpan`） {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` 會回傳一個具所有權的快照，先產生標籤為 `Maybe.None` 的主要跨距，接著依插入順序產生已標記的跨距。修改原本的 `MultiSpan` 不會影響既有的迭代器；需要轉移所有權時請使用 `into_iter()`。

## 診斷——`CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` 是提供給元函式的診斷介面：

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

沒有 `abort`：請發出錯誤並回傳 `TokenStream.empty()`，以便在單一編譯階段中累積多個診斷訊息。

### 結構化診斷（`DiagnosticBuilder`） {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

非致命診斷請使用 `.warning(...)`，機器可自動套用的程式碼動作則使用 `.suggest(message, span, replacement)`。

## 實戰範例——擷取並驗證語彙標記串流字面值 {#worked-example-extracting-and-validating-a-token-stream-literal}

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

    // 驗證繫結參數語法（於單一階段收集所有錯誤）。
    // 範疇解析將於稍後的階段 3 型別檢查中進行。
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

## 延伸閱讀 {#see-also}

- **[編譯模型](./compilation-model)**——元函式的執行時機。
- **[巨集類型](./macro-kinds)**——四種巨集形式。
- **[引述與衛生性](./quote-and-hygiene)**——`quote { ... }` 與 `QuoteBuilder`。
- **[`stdlib → meta`](/zh-tw/docs/stdlib/meta)**——所有十四個元上下文的完整 API 參考。
- **[診斷](./error-codes)**——元錯誤碼與靜態檢查建議。
