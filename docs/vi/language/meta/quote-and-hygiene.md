---
sidebar_position: 4
title: "Quote, nối ghép và tính vệ sinh"
description: "Ngôn ngữ mẫu quote { ... }, các dạng nối ghép, QuoteBuilder và mô hình vệ sinh tập hợp phạm vi (sets-of-scopes hygiene)."
locale: "vi"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/vi/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, nối ghép và tính vệ sinh {#quote-splicing-and-hygiene}

Verum cung cấp hai cách dựng mã lúc biên dịch: mẫu khai báo `quote { ... }` (dạng chính bên trong thân `meta fn`) và API mệnh lệnh `QuoteBuilder` / `TokenStream` (được trình bày trong [Dựng luồng token](#building-token-streams) và [API luồng token](./token-api)).

Trang này giải thích cơ chế quote, mọi toán tử nối ghép trong `grammar/verum.ebnf`, và **mô hình vệ sinh tập hợp phạm vi (sets-of-scopes hygiene)** giúp ngăn chặn việc bắt nhầm tên ngoài ý muốn.

## Bắt đầu nhanh {#quick-start}

Thu lấy dạng chính tả token của một định danh tại thời điểm biên dịch bằng
`@stringify(...)` cùng với phép tính `@const` tại thời điểm biên dịch:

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

## `quote { ... }` — một biểu thức luồng token {#quote-a-token-stream-expression}

`quote { tokens }` đánh giá thành một `TokenStream` chứa cây token cân bằng bên trong cặp dấu ngoặc nhọn. Các token được quote sẽ được kiểm tra cú pháp như một cây token cân bằng ngay tại thời điểm quote và được kiểm tra kiểu tại điểm nối ghép sau khi mở rộng:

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

### Quote đa token {#multi-token-quotes}

Một biểu thức quote có thể tạo ra bất kỳ đơn vị ngữ pháp nào hợp lệ tại điểm nối ghép đích:

- **Quote biểu thức**: `quote { x + 1 }`
- **Quote câu lệnh**: `quote { let y = f(); }`
- **Quote mục khai báo**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Quote khối mã**: `quote { { let a = 1; a + 1 } }`

Cú pháp quote sai hoặc dạng nối ghép không khớp sẽ phát ra `M400` (`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407` (`InvalidTokenTree`), hoặc `M409` (`RepetitionMismatch`).

## Các dạng nối ghép (splice) {#splice-forms}

Văn phạm (`grammar/verum.ebnf` `quote_expr`) định nghĩa năm cấu trúc nối ghép bên trong `quote { ... }`:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — nối ghép biểu thức {#expr-expression-splice}

Đánh giá `expr` lúc biên dịch và nối ghép các token kết quả vào trong quote bao ngoài. Chấp nhận `TokenStream`, `Token`, các literal, hoặc các giá trị cài đặt `ToTokens`:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // nối ghép literal 42
}
```

Bốn handle AST do trình biên dịch cung cấp (`MetaExpr`, `core.meta.contexts.Type`, `Item`, và `Pattern`, cùng với `TokenStream`) cài đặt `ToTokens` (`Statement` và `MetaBlock` không cài đặt `ToTokens`). Việc gọi `to_tokens()` bảo toàn thứ tự token và span mã nguồn (lưu ý: hãy viết đầy đủ tên handle cú pháp kiểu là `core.meta.contexts.Type`, vì `Type` đứng một mình chỉ một vũ trụ kiểu):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — viết tắt cho định danh {#var-identifier-shorthand}

Cách viết tắt cho `${var}` khi nối ghép một biến ràng buộc đơn lẻ:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Hãy dùng `${expr}` bất cứ khi nào nối ghép biểu thức phức hợp, truy cập trường hoặc lời gọi phương thức.

### `$[for pattern in iter { ... }]` — lặp {#for-pattern-in-iter-repetition}

Lặp lại một mẫu được quote trên một danh sách lúc biên dịch được ràng buộc vào một định danh trần (`iter` phải là một định danh, không phải một lời gọi phương thức như `fields.iter()`, và phần thân `{ ... }` mở rộng như các cây token được quote thô thay vì các câu lệnh ở tầng 1):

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

Khi bạn cần dấu phân cách tường minh giữa các luồng lặp lại (chẳng hạn dấu phẩy trong danh sách đối số), hãy dựng một `List<TokenStream>` rồi kết hợp chúng bằng `core.meta.quote.join_with(streams, sep)`.

### Phát sinh có điều kiện {#conditional-emission}

`quote` không đưa thêm cú pháp `$[if ...]` riêng. Hãy tính các đoạn mã có điều kiện bằng biểu thức `if` thông thường của Verum rồi nối ghép `TokenStream` kết quả:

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

### `$$var`, `$(stage N){ expr }`, và `lift(expr)` — nối ghép đa tầng {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` nhắm vào một tầng thấp hơn tường minh `M` (luôn nhỏ hơn nghiêm ngặt tầng bao ngoài — ví dụ `quote(1) { ... }` bên trong `meta(2) fn`, và `quote(2) { ... }` bên trong `meta(3) fn`). Bên trong các quote lồng nhau:

- `$var` nối ghép vào quote bao ngoài trực tiếp (tầng `N - 1`).
- `$$var` vượt qua một ranh giới quote bên ngoài (tầng `N - 2`); `$$$var` vượt qua hai ranh giới, v.v.
- `$(stage N){ expr }` đánh giá tường minh `expr` tại tầng `N`.
- `lift(expr)` nâng một giá trị lúc biên dịch ở tầng hiện tại thành token.

Xem [Quote đa tầng](./staging) để biết các ví dụ đầy đủ và phép tính tầng.

## Dựng luồng token {#building-token-streams}

`core.meta.quote.QuoteBuilder` dựng các luồng token theo chương trình. Dùng `ident` cho tên và `keyword` cho cách viết mã nguồn được biểu diễn bởi `core.meta.token.Keyword`. Cách viết có phân biệt chữ hoa chữ thường: `"fn"`, `"Some"`, và `"mount"` tạo ra các token từ khóa khác nhau. `Keyword.from_name(&name)` trả về `Maybe.None` cho cách viết không được nhận diện; truyền thẳng một cách viết không nhận diện vào `QuoteBuilder.keyword` sẽ gây panic.

`new_spanned(span)` và `with_span(span)` đặt `MetaSpan` cho các lá mới phát sinh và các dấu phân cách nhóm. `splice(stream)` bảo toàn các cây được truyền vào cùng span gốc của chúng. `operator("->")` phát sinh hai token dấu câu với `Spacing.Joint` ở token đầu tiên và `Spacing.Alone` ở token thứ hai.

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

`core.meta.quote.join_with(streams, separator)` chèn một bản sao của `separator` vào giữa các luồng kề nhau trong khi vẫn bảo toàn ranh giới nhóm. Với một danh sách rỗng, nó trả về `TokenStream.empty()`; một danh sách một phần tử sẽ giữ nguyên các token ban đầu.

Lúc biên dịch, `QuoteBuilder.interpolate` chuyển đổi một `T: ToTokens` thông qua `to_tokens()` và nối ghép luồng kết quả. `QuoteBuilder.join` nhận một `List<T>` với cùng ràng buộc và phát sinh dấu câu phân cách giữa các phần tử. Cả hai phương thức đều yêu cầu ngữ cảnh `AstAccess`.

## Mô hình tính vệ sinh {#the-hygiene-model}

Verum cài đặt **tính vệ sinh tập hợp phạm vi (sets-of-scopes hygiene)** (`crates/verum_compiler/src/hygiene/`): mọi định danh đều mang một tập hợp các dấu phạm vi mờ đục (`ScopeSet` / `SyntaxContext`). Quá trình phân giải chọn ràng buộc có tập phạm vi là tập con của tập phạm vi tham chiếu, ưu tiên kết quả khớp đặc thù nhất.

### Dấu phạm vi ngăn bắt nhầm tên {#marks-prevent-accidental-capture}

Mỗi lần mở rộng quote tạo ra một dấu mới. Các ràng buộc được đưa vào bên trong quote mang dấu đó và không thể xung đột với các ràng buộc trong mã của bên gọi:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // `y` của macro và `y` của bên gọi mang các tập phạm vi khác nhau;
    // `y` của bên gọi vẫn là 100.
}
```

### Định danh được nối ghép giữ nguyên dấu của bên gọi {#spliced-identifiers-keep-caller-marks}

Khi bên gọi truyền một định danh vào macro và macro nối ghép nó qua `$name` hoặc `${name}`, định danh đó giữ nguyên tập phạm vi từ nơi xuất phát của nó để tiếp tục phân giải tới ràng buộc của bên gọi:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Vi phạm tính vệ sinh {#hygiene-violations}

Sau khi thay thế phần nối ghép, trình biên dịch kiểm tra lại các token đã mở rộng để phát hiện vi phạm tính vệ sinh (`M402` `HygieneViolation`, `M404` `ScopeResolutionFailed`, `M408` `CaptureNotDeclared`). Nếu một macro cần tham chiếu đến ràng buộc của bên gọi, hãy nhận nó tường minh qua tham số và nối ghép vào thay vì gọi tên ngầm bên trong `quote`.

### `Hygiene.gensym` {#hygiene-gensym}

Khi một quote tạo ra các biến tạm hoặc nhãn phải giữ tính phân biệt giữa các lần gọi, hãy yêu cầu các tên mới từ ngữ cảnh `Hygiene`:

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

`Hygiene.gensym(base)` trả về một tên `Text` duy nhất được đảm bảo không xung đột với mã người dùng hay các lần mở rộng khác. Đối với mã đa tầng, `Hygiene.stage_unique_ident(base)` tích hợp thông tin tầng để các tên luôn tách biệt qua các ranh giới tầng.

### `Hygiene.call_site()`, `def_site()`, và `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Cả ba đều trả về một `MetaSpan`:

- **`Hygiene.call_site()`** — vị trí mã nguồn và ngữ cảnh vệ sinh tại nơi gọi macro. Dùng cho các chẩn đoán phía bên gọi.
- **`Hygiene.def_site()`** — vị trí và ngữ cảnh vệ sinh tại nơi định nghĩa macro. Dùng cho các hàm hỗ trợ nội bộ của macro và lỗi nội bộ.
- **`Hygiene.mixed_site()`** — vị trí tại nơi gọi kèm ngữ nghĩa phân giải của nơi định nghĩa.

## Gỡ lỗi quote và dấu vết mở rộng {#quote-debugging-and-expansion-traces}

Bên trong một `meta fn`, hãy phát ra các dấu vết chẩn đoán bằng `CompileDiag.emit_note(...)` để kiểm tra các token và span được sinh ra trong khi biên dịch. (Cờ CLI `--show-expansions` hiện chưa được triển khai trên `verum build` hoặc `verum check`.)

### Dấu vết mở rộng theo chương trình {#programmatic-expansion-trace}

Công cụ biên dịch và các bài kiểm thử điều khiển trực tiếp `QuoteExpander` có thể bật `ExpansionConfig.debug_bindings = true` (mặc định là `false`, không cấp phát bộ nhớ khi tắt) để ghi lại dấu vết theo đúng thứ tự của sáu điểm nút vệ sinh:

| Loại sự kiện | Được ghi lại khi |
|--------------|-----------------|
| `EnterQuote` | `enter_quote` làm tăng độ sâu lồng quote |
| `ExitQuote` | `exit_quote` làm giảm độ sâu lồng quote |
| `Binding(BindingKind)` | `process_binding` đăng ký một `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern`, hoặc `Label` |
| `Reference` | `process_reference` xử lý một lượt sử dụng định danh |
| `Splice` | Một điểm nối ghép `$name` phân giải thành một lượt tra cứu ràng buộc |
| `Lift` | Một biểu thức `lift(expr)` được xử lý |

Mỗi `DebugBindingEvent` mang `kind`, `name`, `span`, và `depth`, được phơi bày qua `debug_bindings_log()` (mượn) và `take_debug_bindings_log()` (rút toàn bộ).

## Ví dụ thực hành — trình sinh getter/setter đảm bảo vệ sinh {#worked-example-hygienic-getter-setter-generator}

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

## Xem thêm {#see-also}

- **[Mô hình biên dịch](./compilation-model)** — khi nào quá trình mở rộng quote chạy.
- **[Các loại macro](./macro-kinds)** — cách quote khớp vào từng loại macro.
- **[Phân tầng](./staging)** — quote đa tầng, `lift`, và thoát tầng `$$`.
- **[API luồng token](./token-api)** — `TokenStream`, `Token`, `MetaSpan`, và `CompileDiag`.
- **[Chẩn đoán](./error-codes)** — các mã lỗi quote và tính vệ sinh `M400`–`M409`.
