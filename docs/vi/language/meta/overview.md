---
sidebar_position: 1
title: Siêu lập trình
description: "Hệ thống siêu lập trình Verum — một ngôn ngữ duy nhất dùng cả lúc biên dịch và lúc chạy, hợp nhất thuộc tính (attribute), derive, macro, quote, trình xử lý literal và phản chiếu lúc biên dịch."
locale: "vi"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/vi/docs/language/meta/overview"
---

# Siêu lập trình {#metaprogramming}

Siêu lập trình trong Verum không phải là một phương ngữ tách biệt. **Ngôn ngữ bạn dùng lúc biên dịch chính là ngôn ngữ bạn dùng lúc chạy**, với cùng hệ thống kiểu, cơ chế phân giải mô-đun, các ngữ cảnh và bộ công cụ — chỉ khác ở chỗ được thực thi tại một giai đoạn sớm hơn. Không có sự phân tách giữa `macro_rules!` và procedural macro, và cũng không có hậu tố `!` ở bất kỳ đâu trong cú pháp.

Trang này đóng vai trò bản đồ cho toàn bộ phân hệ. Mọi dạng cú pháp bề mặt lúc biên dịch trong Verum — `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`, `sql#"..."`, `f"..."`, `meta fn`, và `quote { ... }` — đều được phân giải thông qua cơ chế trình bày tại đây.

Việc đánh giá lúc biên dịch hỗ trợ một tập con các dạng biểu thức; việc bộ phân tích chấp nhận cú pháp không đồng nghĩa với việc bộ đánh giá hỗ trợ dạng đó. Dấu ngoặc đơn giữ nguyên phép tính. Phép đánh giá không được hỗ trợ sẽ sinh ra thông báo chẩn đoán thay vì tự động ngầm định thành quote: hãy dùng `quote { ... }` khi kết quả cần là cú pháp thay vì một giá trị đã được tính. Các khai báo meta có tham số generic chưa được cụ thể hóa sẽ không được thực thi chỉ vì chúng không có tham số giá trị.

## Bắt đầu nhanh {#quick-start}

Đánh giá một hàm `@const` tại thời điểm biên dịch để điền giá trị cho một
mục `const` và kiểm tra siêu dữ liệu mã nguồn lúc biên dịch bằng `@file()`:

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

## Verum lúc biên dịch mang lại cho bạn những gì {#what-compile-time-verum-gives-you}

Bốn năng lực, theo thứ tự tăng dần về sức biểu đạt:

1. **Đánh giá lúc biên dịch** — `@const`, gập hằng (constant folding), và tính toán thuần lúc biên dịch. Các giá trị được tính trong quá trình biên dịch và gập thẳng vào đầu ra.
2. **Sinh mã** — derive (`@derive`), custom derive macro (`@derive_macro`), biến đổi thuộc tính, `meta fn` dạng hàm, và quy tắc `meta` khai báo.
3. **Phản chiếu lúc biên dịch** — kiểm tra kiểu, trường, biến thể, giao thức, thuộc tính, siêu dữ liệu dự án và các phụ thuộc mô-đun thông qua các ngữ cảnh meta có kiểu.
4. **Mở rộng literal** — tagged literal (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`) và trình xử lý nội suy an toàn (`@interpolation_handler`).

Cả bốn năng lực đều chạy trong một môi trường hộp cát tất định lúc biên dịch, với các yêu cầu năng lực tường minh được khai báo qua cùng mệnh đề `using [...]` dùng cho ngữ cảnh lúc chạy.

## Mô hình tư duy trong một sơ đồ {#mental-model-in-one-picture}

```text
mã nguồn (.vr)
    │
    │  lượt 1: phân tích mọi tệp, đăng ký mục khai báo và trình xử lý meta
    ▼
bộ đăng ký meta ────────┐
    │                   │
    │  lượt 2:          │  trình xử lý chạy với:
    │  mở rộng macro    │  • đầy đủ siêu dữ liệu kiểu
    │                   │  • luồng token / đầu vào AST
    │  ◄────────────────┘  • ngữ cảnh tính vệ sinh
    ▼
AST đã mở rộng
    │
    │  lượt 3: kiểm tra kiểu, CBGR, ngữ cảnh, kiểm chứng
    ▼
mã byte VBC → trình thông dịch / AOT
```

Kiến trúc đa lượt giải quyết bài toán con gà và quả trứng: macro cần có sẵn các khai báo để kiểm tra, trong khi kiểm tra kiểu lại cần macro được mở rộng trước. Bằng cách đăng ký các khai báo trên toàn bộ mô-đun trước khi mở rộng, cả hai lượt đều nhìn thấy một chương trình nhất quán. Xem [Mô hình biên dịch](./compilation-model).

## Tổng quan các dạng cú pháp bề mặt {#the-surface-forms-at-a-glance}

### Thuộc tính — chú thích lúc biên dịch {#attributes-compile-time-annotations}

Mọi cấu trúc có tiền tố `@` ở vị trí khai báo đều là một thuộc tính được xác thực dựa trên bộ đăng ký thuộc tính của trình biên dịch:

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

- `@derive(P)` — tổng hợp `implement P for T`. Xem [Derives](./derives) để biết các derive được mở rộng trên đường dẫn mã nguồn thông thường.
- `@verify(strategy)` — chọn chiến lược kiểm chứng cho mục khai báo.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` — điều khiển bố cục bộ nhớ của kiểu.
- `@cfg(predicate)` — biên dịch có điều kiện trên mục khai báo, phương thức, trường, biến thể và khối mã.
- `@differentiable(wrt = "...")` — vi phân tự động.
- `@specialize` — chuyên biệt hóa phần cài đặt giao thức.

Xem [Thuộc tính](/vi/docs/language/attributes) và [Bộ đăng ký thuộc tính](/vi/docs/reference/attribute-registry) để có danh sách đầy đủ.

### `meta fn` — hàm lúc biên dịch {#meta-fn-the-compile-time-function}

Một `meta fn` là một hàm thuần chạy lúc biên dịch. Nó dùng cú pháp Verum thông thường cho tham số, ràng buộc generic, tinh chỉnh và ngữ cảnh meta `using [...]`, và thường trả về một `TokenStream`:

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

Một `meta fn` chạy ở tầng 1 (lúc biên dịch) bên trong [hộp cát meta](./compilation-model#the-meta-sandbox).

### `quote { ... }` — dựng mã có cấu trúc {#quote-structured-code-construction}

`quote { ... }` dựng trực tiếp một `TokenStream` từ cú pháp Verum, với các toán tử nối ghép kéo giá trị lúc biên dịch vào bên trong:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` nối ghép một giá trị vào cú pháp được quote. Để dựng theo chương trình từ tên, literal và luồng token, xem [Dựng luồng token](./quote-and-hygiene#building-token-streams).
- `$var` là dạng viết tắt của `${var}` trên một định danh.
- `$[for x in xs { ... }]` lặp một mẫu token trên một dãy phần tử.
- `$(stage N){ expr }` đánh giá `expr` ở tầng `N` rồi nối ghép kết quả vào.
- `$$var` vượt qua một ranh giới tầng bên trong các quote lồng nhau (xem [Phân tầng](./staging)).
- `lift(value)` nâng một giá trị lúc biên dịch thành token ở tầng hiện tại.

Tài liệu tham khảo đầy đủ: [Quote và tính vệ sinh](./quote-and-hygiene).

### Luồng token và phản chiếu {#token-streams-and-reflection}

Khi một hàm meta cần kiểm tra trực tiếp token hoặc siêu dữ liệu kiểu, nó sử dụng `TokenStream` / `TokenTree` / `Token` từ `core.meta.token`, các handle AST mờ đục (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) thông qua `AstAccess`, và các kiểu bản ghi phản chiếu (`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) từ `core.meta.reflection`. Xem [API luồng token](./token-api).

### Trình xử lý literal {#literal-handlers}

Các tagged literal (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`, `sh#"..."`) gán các kiểu miền định danh trong `verum_types` và đi kèm với các bộ phân tích thời điểm biên dịch trong `LiteralRegistry` (được gọi trong `MacroExpansionPhase` ở `verum_compiler::api::compile_with_config`). Trong đường ống CLI mặc định `CompilationPipeline` (`verum check`, `verum run`, `verum build`), việc kiểm chứng nội dung của `LiteralRegistry` không chạy — `json#` và `sh#` nhận kiểm tra cấu trúc cơ bản tại thời điểm phân tích cú pháp và `sh#` hạ bậc trực tiếp xuống `ShellCommand.new(...)`. Trình xử lý do người dùng định nghĩa được khai báo bằng `@tagged_literal("tag")` và `@interpolation_handler("name")`. Xem [Tagged literal](/vi/docs/language/tagged-literals) và [Trình xử lý literal](./literal-handlers).

### Bốn loại macro {#the-four-macro-kinds}

Verum tổ chức việc sinh cú pháp lúc biên dịch thành bốn dạng bề mặt (xem [Các loại macro](./macro-kinds)):

- **Derive** — `@derive(P)` trên khai báo kiểu; phát sinh các khối `implement`.
- **Thuộc tính (Attribute)** — `@name(args)` trên một mục khai báo; kiểm tra hoặc biến đổi các khai báo.
- **Dạng hàm (Function-like)** — `@name(args)` / `@name[...]` / `@name{...}` ở vị trí biểu thức hoặc câu lệnh, dùng tiền tố `@` (không bao giờ dùng `!`).
- **Khai báo (Declarative)** — `meta name(x: expr) { pattern => expr }` viết lại dựa trên quy tắc (`grammar/verum.ebnf` `meta_def`).

## Mười bốn ngữ cảnh lúc biên dịch {#the-fourteen-compile-time-contexts}

Mỗi hàm meta khai báo các năng lực lúc biên dịch của mình bằng `using [...]`. Mười bốn ngữ cảnh meta được định nghĩa trong `core.meta.contexts`:

| Ngữ cảnh | Vai trò chính |
|----------|---------------|
| `TypeInfo` | Phản chiếu kiểu — tên, trường, biến thể, tham số generic, giao thức, bố cục bộ nhớ |
| `AstAccess` | Phân tích luồng token thành handle AST, duyệt AST, định dạng, span |
| `CompileDiag` | Lỗi, cảnh báo, ghi chú, gợi ý và trình dựng chẩn đoán có cấu trúc |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Đọc tệp giới hạn trong phạm vi dự án (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Cấu hình bản dựng, phiên bản trình biên dịch, giới hạn tài nguyên hộp cát đang bật |
| `MacroState` | Lưu đệm xuyên lần gọi (`cache_get`, `cache_set`, `memo`) và theo dõi phụ thuộc |
| `SourceMap` | Theo dõi nguồn gốc và ánh xạ span cho mã được sinh ra |
| `StageInfo` | Tầng hiện tại, tầng đích của quote, chuỗi sinh mã, giới hạn theo từng tầng |
| `ProjectInfo` | Siêu dữ liệu manifest của cog, các phụ thuộc, tính năng được bật, target triple |
| `CodeSearch` | Truy vấn cơ sở mã để tìm hàm, kiểu, nơi sử dụng và mô-đun |
| `Schema` | Xác thực cấu trúc của các `TokenStream` được sinh ra |
| `DepGraph` | Đồ thị phụ thuộc mô-đun, phát hiện chu trình, thứ tự tô-pô |
| `MetaBench` | Đo thời gian lúc biên dịch, mức sử dụng bộ nhớ và bộ đếm |

Các nhóm ngữ cảnh chuẩn (cũng nằm trong `core.meta.contexts`) gom sẵn những tập con phổ biến:
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
và `MetaFull`. Chi tiết API đầy đủ nằm tại **[stdlib → meta](/vi/docs/stdlib/meta)**.

## Tính vệ sinh (hygiene), trong một câu {#hygiene-in-one-sentence}

Các định danh được tạo ra bên trong `quote { ... }` không thể vô tình bắt nhầm biến ràng buộc của bên gọi, và các định danh được nối ghép vào quote vẫn giữ nguyên dấu phạm vi ban đầu của chúng. Xem [Quote và tính vệ sinh](./quote-and-hygiene).

## Phân tầng (staging), trong một đoạn {#staging-in-one-paragraph}

Một `meta fn` thông thường chạy ở tầng 1; `quote { ... }` hoặc `quote(0) { ... }` bên trong nó sinh ra mã tầng 0 chạy lúc thực thi. Khi bạn cần một hàm lúc biên dịch sinh ra một hàm lúc biên dịch khác, hãy viết `meta(2) fn` với `quote(1) { ... }` (tầng đích luôn nhỏ hơn nghiêm ngặt tầng hiện tại). Các giá trị xuyên tầng sử dụng `lift(value)` hoặc `$(stage N){ expr }`. Xem [Phân tầng](./staging).

## Hộp cát meta, trong một đoạn {#the-meta-sandbox-in-one-paragraph}

Mọi `meta fn` đều thực thi trong một hộp cát tất định nghiêm cấm I/O mạng, đồng hồ, tính ngẫu nhiên, khởi tạo tiến trình, mã `unsafe` và biến toàn cục khả biến. Quyền truy cập hệ thống tệp duy nhất được phép là đọc dữ liệu chỉ-đọc giới hạn trong dự án thông qua `BuildAssets`. Điều này giữ cho quá trình biên dịch là một hàm thuần của các đầu vào, cho phép tạo bản dựng tái lập và lưu đệm tăng dần. Xem [Mô hình biên dịch → hộp cát](./compilation-model#the-meta-sandbox).

## Khi nào nên dùng công cụ nào {#when-to-reach-for-what}

| Bài toán | Công cụ |
|----------|---------|
| Thêm `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`, hoặc `Default` | `@derive(...)` |
| Định nghĩa trình xử lý derive tùy chỉnh | `@derive_macro("Name")` trên một `meta fn` |
| Đánh giá nội tuyến lúc biên dịch thành hằng số | `@const(expr)` hoặc một `meta fn` |
| Viết literal SQL, regex, JSON, URI, hoặc shell có kiểu miền | Tagged literal dựng sẵn (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Thêm tagged literal chuyên biệt theo miền ứng dụng | `@tagged_literal("tag")` trên một `meta fn` |
| Tự động thoát (escape) các giá trị được nội suy | `@interpolation_handler("name")` trên một `meta fn` |
| Khớp mẫu cú pháp thành cú pháp đơn giản hơn | Quy tắc khai báo `meta name(params) { pattern => expr }` |
| Sinh mã từ tệp lược đồ (schema) của dự án | `meta fn` với `using [BuildAssets, Schema, CompileDiag]` |
| Tạo ra một `meta fn` tầng 1 từ bộ sinh tầng 2 | `meta(2) fn` trả về `quote(1) { ... }` |

## Một ví dụ nhỏ hoàn chỉnh {#a-complete-small-example}

Một trình xử lý derive tùy chỉnh tổng hợp `to_url_query()` và `from_url_query()` cho một kiểu bản ghi bằng cách dùng `TypeInfo`, `Hygiene`, và `CompileDiag`:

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

`percent_encode`, `percent_decode`, `UrlError`, và `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`) nằm trong `core.net.url` (`parse_query_map` là một hàm hỗ trợ cục bộ
của ứng dụng tách các cặp `k=v&...` thành `Map<Text, Text>`). Lưu ý rằng `$[for item in list { ... }]`
nhận một định danh danh sách trần (không phải `list.iter()`) và mở rộng các cây token
được quote thô — hãy tính các định danh tầng 1 (`Token.ident`, `lift`) trước `quote` và
ghép các luồng token kết quả vào phần lặp.

:::note{title="Trạng thái mở rộng hiện tại cho derive do người dùng định nghĩa"}

`@derive_macro("Name")` đăng ký các trình xử lý vào `MetaRegistry` của trình biên dịch trong Lượt 1. Trên đường dẫn biên dịch mã nguồn thông thường, các derive dựng sẵn (`Clone`, `PartialEq`, `Eq`, `Hash`, cộng thêm `Ord` và `Default` trong các bản dựng dự án) được mở rộng trực tiếp, trong khi các tên derive chưa được áp dụng sẽ sinh ra `W0507`. Xem [Cài đặt giao thức được suy dẫn](./derives).

:::

## Khả năng quan sát (Observability) {#observability}

- Các chẩn đoán từ `CompileDiag` đi qua đường ống chuẩn của trình biên dịch (`verum build`, `verum check`, LSP, và CI).
- Các số đo thời gian và bộ nhớ lúc biên dịch khả dụng theo chương trình thông qua ngữ cảnh `MetaBench`.
- Các cờ CLI chuyên dụng để xuất kết quả mở rộng macro (`expand-macros`, `--show-expansions`) hiện chưa được triển khai trên `verum build` hoặc `verum check`.

## Đọc thêm {#further-reading}

Phần còn lại của tài liệu hướng dẫn siêu lập trình:

- **[Mô hình biên dịch](./compilation-model)** — đường ống đa lượt, hộp cát, các đảm bảo tính tất định và giới hạn tài nguyên.
- **[Các loại macro](./macro-kinds)** — các dạng derive, thuộc tính, dạng hàm và khai báo.
- **[Quote và tính vệ sinh](./quote-and-hygiene)** — `quote { ... }`, toán tử nối ghép, `QuoteBuilder` và tính vệ sinh tập hợp phạm vi.
- **[Phân tầng](./staging)** — `meta(N)` và `quote(M)` đa tầng, `lift`, `$(stage N){ ... }`, và thoát tầng `$$`.
- **[API luồng token](./token-api)** — `TokenStream`, `Token`, `Literal`, `MetaSpan`, `CompileDiag`, và `core.meta.reflection`.
- **[Derives](./derives)** — các derive đi kèm sẵn và ngữ nghĩa chính xác của mã sinh ra.
- **[Trình xử lý literal](./literal-handlers)** — các tagged literal dựng sẵn, `@tagged_literal`, và `@interpolation_handler`.
- **[Chẩn đoán](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002`, và các khuyến nghị từ `MetaLinter`.

Và trong các mục liên quan:

- **[Thuộc tính](/vi/docs/language/attributes)** — hướng dẫn sử dụng các thuộc tính khai báo.
- **[Tham chiếu → hàm meta](/vi/docs/reference/meta-functions)** — bộ đăng ký đầy đủ của các hàm `@name(...)` ở vị trí biểu thức.
- **[Tham chiếu → bộ đăng ký thuộc tính](/vi/docs/reference/attribute-registry)** — mọi thuộc tính khai báo đã đăng ký cùng mục tiêu và ngữ nghĩa.
- **[stdlib → meta](/vi/docs/stdlib/meta)** — bề mặt API của từng ngữ cảnh meta.
- **[Cookbook → viết một derive](/vi/docs/cookbook/write-a-derive)** — hướng dẫn từng bước theo tác vụ cụ thể.
- **[DSL chứng minh](/vi/docs/language/proof-dsl)** — tích hợp chiến thuật và chứng minh.
