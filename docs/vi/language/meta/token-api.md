---
sidebar_position: 6
title: "API luồng token"
description: "Các kiểu TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag, và core.meta.reflection được cung cấp sẵn trong thư viện chuẩn Verum."
locale: "vi"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/vi/docs/language/meta/token-api"
---

# API luồng token {#the-token-stream-api}

`quote { ... }` là cách khai báo để dựng cú pháp. Khi một hàm meta cần kiểm tra các token đầu vào, thao tác span, truy vấn siêu dữ liệu kiểu hoặc phát ra chẩn đoán có cấu trúc, nó sử dụng các mô-đun thư viện chuẩn dưới `core.meta`:

| Mô-đun | Các khai báo chính |
|--------|--------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Mười bốn ngữ cảnh meta (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), các handle AST mờ đục (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), và `ToTokens` |

## Bắt đầu nhanh {#quick-start}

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

## Mô hình dữ liệu {#the-data-model}

Siêu lập trình kiểm tra cú pháp ở hai cấp độ:

1. **Cây token (`core.meta.token`)** — các dãy cân bằng gồm các phần tử `TokenTree` (`Leaf(Token)` hoặc `Grouped(TokenGroup)`). Được tạo bởi `quote { ... }`, `QuoteBuilder`, và `TokenStream.from_str(...)`.
2. **Phản chiếu và các handle AST mờ đục (`core.meta.reflection` và `AstAccess`)** — các bản ghi phản chiếu có cấu trúc (`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) do `TypeInfo` trả về, cùng với các handle AST mờ đục của trình biên dịch (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) được phân tích và duyệt qua `AstAccess`.

:::info{title="Không có họ struct riêng như Ident, Punct, hay *Ast"}

Định danh và dấu câu là các biến thể `TokenKind` trên `Token` (`TokenKind.Ident(Text)` và `TokenKind.Punct(Char, Spacing)`), chứ không phải các kiểu struct độc lập. Tương tự, không có các struct công khai `FnAst`, `TypeAst`, `BlockAst`, hay `Quotable` trong `core.meta`: hãy dùng `Token` / `TokenStream` cho token, `ToTokens` để chuyển đổi sang token, các handle của `AstAccess` (`MetaExpr`, `Item`, `MetaBlock`, …) cho các nút AST đã phân tích, và `core.meta.reflection` (`FunctionInfo`, `FieldInfo`, `VariantInfo`) cho siêu dữ liệu có cấu trúc.

:::

## `TokenStream` {#tokenstream}

`TokenStream` là một dãy có thứ tự gồm các giá trị `TokenTree` mang một `MetaSpan` bao trùm (`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Các phép toán cốt lõi {#core-operations}

| Phương thức | Kiểu trả về | Mục đích |
|-------------|-------------|----------|
| `TokenStream.empty()` | `TokenStream` | Tạo một luồng rỗng |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Một lá đơn hoặc một cây token |
| `TokenStream.from_trees(trees)` | `TokenStream` | Nhận quyền sở hữu một `List<TokenTree>` có thứ tự |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Hàm tạo tiện lợi cho luồng một token |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Tách từ (lex) một chuỗi mã nguồn `Text` thành token |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Kích thước luồng và span bao trùm |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Tiêu thụ và kết hợp các luồng (cũng hỗ trợ `+` qua `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Mượn cây ở cấp cao nhất đầu tiên hoặc cuối cùng |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Mượn các cây cấp cao nhất theo thứ tự mã nguồn |
| `stream.into_trees()` | `List<TokenTree>` | Tiêu thụ luồng thành danh sách các cây cấp cao nhất của nó |
| `stream.clone()` | `TokenStream` | Sao chép sâu luồng và các nhóm lồng nhau kèm span |
| `stream.to_trees()` | `List<TokenTree>` | Sao chép mọi cây, dấu phân cách, lá và span |
| `stream.flatten()` | `List<Token>` | Sao chép tất cả token lá theo thứ tự mã nguồn xuyên qua các nhóm lồng nhau |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Cắt lát hoặc tách tại ranh giới cây cấp cao nhất |
| `stream.wrap(delimiter)` | `TokenStream` | Bọc luồng trong một `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Biến đổi các cây cấp cao nhất theo thứ tự mã nguồn |
| `stream.with_span(span)` | `TokenStream` | Áp dụng `span` cho luồng và các cây bên trong nó |

### Kết hợp các luồng token {#combining-token-streams}

`TokenStream` cài đặt `Add` (`a + b`) và có thể được nối ghép trực tiếp vào `quote { ... }`:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Tách từ văn bản thành token {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` chỉ chạy bộ tách từ (lexer). Nó dừng lại ở chuỗi từ vựng không hợp lệ đầu tiên mà không kiểm tra văn phạm cấp cao hơn; hãy truyền luồng kết quả cho `AstAccess.parse_expr` hoặc `AstAccess.parse_item` để xác thực văn phạm:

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

## `Token`, `TokenKind`, và `Spacing` {#token-tokenkind-and-spacing}

Một lá trong `TokenTree` là một `Token { kind: TokenKind, span: MetaSpan }`:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // theo sau ngay lập tức bởi một dấu câu khác (ví dụ `-` trong `->`)
    | Alone;  // tách biệt khỏi các token tiếp theo
```

### Hàm tạo và phương thức truy cập trên `Token` {#constructors-and-accessors-on-token}

| Phương thức | Kiểu trả về | Mục đích |
|-------------|-------------|----------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Tạo một token định danh |
| `Token.keyword(kw)` | `Token` | Tạo một token từ khóa |
| `Token.literal(lit)` | `Token` | Tạo một token literal |
| `Token.punct(ch, spacing)` | `Token` | Tạo một token dấu câu |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Kiểm tra và trích xuất tên định danh |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Kiểm tra và trích xuất từ khóa |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Kiểm tra và mượn phần dữ liệu literal |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Kiểm tra và trích xuất dấu câu |
| `token.with_span(span)` | `Token` | Thay thế `MetaSpan` của token |

Để tạo các tên định danh mới đảm bảo vệ sinh, hãy gọi `Hygiene.gensym("prefix")` hoặc `Hygiene.stage_unique_ident("prefix")` (cả hai đều trả về `Text`), sau đó bọc bằng `Token.ident(...)` hoặc `TokenStream.ident(...)`.

## `Literal` {#literal}

Mượn phần dữ liệu literal của một token bằng `token.as_literal()`. Các hàm tạo `Literal.int`, `Literal.float`, `Literal.string`, `Literal.char`, và `Literal.bool` tạo ra các literal chuẩn; `Literal.raw_string` và `Literal.format_string` bảo toàn siêu dữ liệu về loại chuỗi.

| Phương thức truy cập | Kết quả |
|----------------------|---------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (được mượn từ literal) |

Mỗi phương thức truy cập đều trả về `Maybe.None` đối với các loại literal khác. Hãy khớp mẫu trực tiếp `Literal.Char(c)` và `Literal.Bool(b)` cho literal ký tự và boolean. `Token` bao ngoài mang `MetaSpan` của mã nguồn.

## `TokenGroup` và `Delimiter` {#tokengroup-and-delimiter}

Một `TokenGroup` biểu diễn một luồng con được phân giới cân bằng:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // gom nhóm không có dấu phân cách hiển thị

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` bảo toàn thứ tự ưu tiên toán tử trong quá trình mở rộng mà không đưa dấu ngoặc đơn hiển thị vào chẩn đoán hay đầu ra đã định dạng. Dùng `group.delimiter()`, `group.tokens()`, `group.tokens_mut()`, và `group.into_tokens()` để kiểm tra hoặc mở bọc nhóm.

## `AstAccess` và các handle AST mờ đục {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` phân tích các giá trị `TokenStream` thành các handle mờ đục của trình biên dịch (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), hỗ trợ phân tích phục hồi lỗi (`parse_*_recovery`), duyệt AST (`visit_expr`, `visit_type`, `visit_item`, `visit_all_exprs`), và in đẹp (`pretty_print`, `pretty_print_expr`, `pretty_print_type`).

Bốn trong số các kiểu handle này (`MetaExpr`, `core.meta.contexts.Type`, `Item`, và `Pattern`, cùng với `TokenStream`) cài đặt `ToTokens` (`meta fn to_tokens(&self) -> TokenStream using AstAccess`), bảo toàn thứ tự token và span gốc (`Statement` và `MetaBlock` không cài đặt `ToTokens`).

## Phản chiếu — `TypeInfo` và `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Dùng `TypeInfo` khi kiểm tra một tham số kiểu generic `T` lúc biên dịch:

| Phương thức | Kiểu trả về |
|-------------|-------------|
| `TypeInfo.name_of<T>()` | Tên kiểu dạng chấm chuẩn tắc (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Tên kiểu chưa định danh đầy đủ (`Text`) |
| `TypeInfo.module_of<T>()` | Đường dẫn mô-đun định nghĩa (`Text`) |
| `TypeInfo.kind_of<T>()` | `TypeKind` (`Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`, `Tuple`, `Array`, …) |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` |
| `TypeInfo.generics_of<T>()` | `List<GenericParam>` |
| `TypeInfo.protocols_of<T>()` | `List<ProtocolInfo>` |
| `TypeInfo.implements<T, P>()` | `Bool` |
| `TypeInfo.attributes_of<T>()` | `List<Attribute>` |
| `TypeInfo.functions_of<T>()` | `List<FunctionInfo>` |
| `TypeInfo.is_copy<T>()` / `.is_send<T>()` / `.is_sync<T>()` / `.is_sized<T>()` | `Bool` |
| `TypeInfo.memory_layout_of<T>()` / `.field_offset<T>(name)` | `List<FieldOffset>` / `Maybe<FieldOffset>` |
| `T.size` / `T.alignment` / `T.stride` | `Int` (thuộc tính kiểu) |

`FieldInfo` và `VariantInfo` mang `name`, `index`, `attributes`, `doc`, và `span`, cộng thêm `has_attribute(name)` và `get_attribute(name) -> Maybe<&Attribute>` (trả về thuộc tính khớp đầu tiên theo thứ tự mã nguồn). Tên trường rỗng hoặc tên thập phân ASCII xác định một trường của tuple.

`ProtocolInfo.all_methods()` mượn các phương thức bắt buộc theo sau là các phương thức được cung cấp sẵn theo đúng thứ tự. `FunctionInfo.self_param()` mượn receiver khi có mặt và `non_self_params()` mượn các tham số còn lại. `VariantInfo.pattern()`, `FunctionInfo.signature()`, và `LifetimeParam.declaration()` trả về `Text` có quyền sở hữu.

### Kiểm tra ràng buộc trước khi phát sinh mã {#checking-constraints-before-emitting}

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

Các token, thuộc tính và bản ghi phản chiếu đều mang một `MetaSpan` từ `core.meta.span` (khác với `core.tracing.data.Span`). Gọi `location()` để phân giải một `MetaSpan` thành `SourceLocation` (tệp, dòng, cột, độ dời) khi thông tin mã nguồn khả dụng.

| Phương thức | Kiểu trả về | Mục đích |
|-------------|-------------|----------|
| `MetaSpan.call_site()` | `MetaSpan` | Vị trí gọi macro |
| `MetaSpan.def_site()` | `MetaSpan` | Vị trí định nghĩa macro |
| `MetaSpan.mixed_site()` | `MetaSpan` | Vị trí nơi gọi kèm tính vệ sinh của nơi định nghĩa |
| `MetaSpan.synthetic()` | `MetaSpan` | Span tổng hợp không có vị trí mã nguồn |
| `span.location()` | `Maybe<SourceLocation>` | Tệp, dòng, cột, độ dời (khi không phải tổng hợp) |
| `span.start()` / `span.end()` | `Int` | Độ dời theo byte |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Độ rộng theo byte |
| `span.join(other)` | `MetaSpan` | Span bao trùm nhỏ nhất |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Span con nửa mở hẹp hơn |
| `span.source_text()` | `Maybe<Text>` | Văn bản mã nguồn nằm trong phạm vi span |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Vị từ kiểm tra khoảng |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Cờ nguồn gốc |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Gắn lại thẻ vệ sinh cho span |

Khi được gọi trong mã lúc chạy thông thường, bốn hàm tạo vị trí trả về các span tổng hợp có danh tính vệ sinh khác biệt (`call_site()`, `def_site()`, và `mixed_site()` là tách biệt; `synthetic()` dùng chung danh tính vệ sinh của nơi gọi). Với các span lúc chạy không có vị trí, `a.join(b)` trả về một span mang tính vệ sinh của `a`, và `a.subspan(0, 0)` trả về `Maybe.Some(...)` trong khi bất kỳ khoảng nào khác trả về `Maybe.None`.

Hãy luôn khớp mẫu trên `location()` và `source_text()` vì các span tổng hợp không có tệp hay byte mã nguồn:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Duyệt các span chẩn đoán (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` trả về một bản chụp có quyền sở hữu, cho ra span chính trước tiên với nhãn `Maybe.None`, tiếp theo là các span có nhãn theo thứ tự chèn. Việc thay đổi `MultiSpan` gốc không ảnh hưởng đến iterator đang tồn tại; dùng `into_iter()` khi chuyển giao quyền sở hữu.

## Chẩn đoán — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` là bề mặt chẩn đoán dành cho các hàm meta:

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

Không có `abort`: hãy phát ra lỗi và trả về `TokenStream.empty()` để nhiều thông báo chẩn đoán có thể được tích lũy trong cùng một lượt biên dịch.

### Chẩn đoán có cấu trúc (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Dùng `.warning(...)` cho các chẩn đoán không nghiêm trọng và `.suggest(message, span, replacement)` cho các hành động sửa mã mà công cụ có thể áp dụng tự động.

## Ví dụ thực hành — trích xuất và kiểm chứng literal trong luồng token {#worked-example-extracting-and-validating-a-token-stream-literal}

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

    // Kiểm chứng cú pháp tham số bind (mọi lỗi được thu thập trong một lượt).
    // Việc phân giải phạm vi diễn ra sau đó trong bước kiểm tra kiểu ở Lượt 3.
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

## Xem thêm {#see-also}

- **[Mô hình biên dịch](./compilation-model)** — khi nào các hàm meta chạy.
- **[Các loại macro](./macro-kinds)** — bốn dạng macro.
- **[Quote và tính vệ sinh](./quote-and-hygiene)** — `quote { ... }` và `QuoteBuilder`.
- **[`stdlib → meta`](/vi/docs/stdlib/meta)** — tài liệu tham chiếu API đầy đủ cho tất cả mười bốn ngữ cảnh meta.
- **[Chẩn đoán](./error-codes)** — các mã lỗi meta và khuyến nghị từ linter.
