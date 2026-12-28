---
sidebar_position: 3
title: Bốn loại Macro
description: Các macro derive, thuộc tính, giống hàm và khai báo trong Verum — cú pháp, đầu vào, phân mảnh văn phạm và mức hỗ trợ của trình biên dịch.
locale: "vi"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/vi/docs/language/meta/macro-kinds"
---

# Bốn loại macro {#the-four-macro-kinds}

Verum sử dụng bề mặt tiền tố `@` thống nhất trên bốn dạng macro tại thời điểm
biên dịch. Không có hậu tố macro `!` ở bất kỳ đâu trong ngôn ngữ; mọi trình
xử lý thời điểm biên dịch đều được khai báo bằng `meta`.

| Loại | Cú pháp | Đăng ký / khai báo | Đầu ra điển hình |
|------|---------|--------------------|------------------|
| **Derive** | `@derive(Protocol)` trên một kiểu | Tích hợp sẵn hoặc `@derive_macro("Name")` trên `meta fn` | Một hoặc nhiều khối `implement` |
| **Thuộc tính** | `@name(args)` trên một mục | Thuộc tính khai báo hoặc trình xử lý `meta fn` | Mục được chú thích / biến đổi |
| **Giống hàm** | `@name(...)`, `@name[...]`, `@name{...}` | Hàm meta của trình biên dịch hoặc `meta fn` | Một biểu thức, câu lệnh hoặc mục |
| **Khai báo** | `@name(...)` | `meta name(params) { pattern => expr }` | Biểu thức được viết lại theo mẫu |

## Bắt đầu nhanh {#quick-start}

Kết hợp macro thuộc tính `@derive(...)` dạng khai báo với một hàm meta biểu
thức tích hợp sẵn (`@file()`) trong một mô-đun có thể chạy được:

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

## Mức hỗ trợ đầy đủ đầu cuối so với được chẩn đoán hiện nay {#macro-support-matrix}

| Dạng macro | Trạng thái trình biên dịch hiện tại | Ghi chú |
|---|---|---|
| `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` tích hợp sẵn | Đầy đủ đầu cuối trên cả mã nguồn thông thường và bản dựng dự án | `Ord` và `Default` được mở rộng thêm trong bản dựng dự án |
| `@derive_macro("Name")` tùy chỉnh được gọi qua `@derive(...)` | Đã đăng ký trong `MetaRegistryPhase`; đường dẫn mã nguồn thông thường cảnh báo `W0507` | Dùng các khối `implement` tường minh khi cần biên dịch mã nguồn khả chuyển |
| Thuộc tính khai báo tích hợp sẵn (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | Đầy đủ đầu cuối qua phân tích cú pháp, xác thực, kiểm tra kiểu và sinh mã | Được kiểm tra đối chiếu với sổ đăng ký thuộc tính của trình biên dịch |
| Hàm meta biểu thức tích hợp sẵn (`@cfg(...)`, `@file()`, `@line()`, …) | Đầy đủ đầu cuối cho các mục đã triển khai trong danh sách | Các mục chưa triển khai trong sổ đăng ký hàm meta sẽ bị từ chối rõ ràng ngay tại vị trí gọi |
| Macro `meta` thuộc tính / giống hàm / khai báo tùy chỉnh | Được phân tích cú pháp và phân tầng trong bộ đánh giá meta | Xem [Tổng quan về siêu lập trình](./overview) để biết ma trận ngữ cảnh thời điểm biên dịch hiện tại |

## Macro derive {#derive-macros}

Các derive tích hợp sẵn kiểm tra một khai báo kiểu và phát ra các khối
`implement` thông thường được kiểm tra kiểu:

- **Đường dẫn mã nguồn thông thường:** `Clone` (bao gồm `@clone(copy)` trên các
  trường `Copy`), `PartialEq`, `Eq`, `Hash`, `TypedRow` và `MysqlTypedRow`.
- **Bản dựng dự án:** bổ sung `Ord` (với `PartialOrd` được cung cấp bởi triển
  khai bao quát của thư viện chuẩn) và `Default` cho các bản ghi không rỗng.

Xem [Triển khai giao thức dẫn xuất](./derives) để biết đầy đủ các quy tắc.

Trong Pha 1 (`MetaRegistryPhase`), các trình xử lý derive tùy chỉnh được đăng
ký bằng `@derive_macro("Name")` trên một `meta fn`:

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

Trên đường dẫn biên dịch mã nguồn thông thường, việc yêu cầu một derive không
được hỗ trợ hoặc do người dùng định nghĩa trong `@derive(...)` sẽ phát ra cảnh
báo `W0507`.

## Macro thuộc tính {#attribute-macros}

Thuộc tính gắn vào các khai báo (`type`, `fn`, `implement`, `module`, `field`,
`variant`) và xếp chồng từ trên xuống dưới. Các thuộc tính tích hợp sẵn
(`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@extract`, v.v.) được xác
thực bởi `attr_validation.rs` và được điều phối bởi các pha trình biên dịch.

Một `meta fn` thao tác trên luồng token của một mục sẽ nhận token thông qua
`AstAccess` và phát ra cú pháp đã biến đổi qua `quote { ... }`:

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

### Xếp chồng và kết hợp {#stacking-and-composition}

Nhiều thuộc tính khai báo xếp chồng theo thứ tự đã khai báo:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

Tính tương thích đối tượng (`W0401`, và lỗi cứng cho `@repr` trên hàm), các cặp
xung đột (`W0402`), và các mục trùng lặp không thể lặp (`W0403`) được kiểm tra
trên toàn bộ chồng thuộc tính.

## Macro giống hàm {#function-like-macros}

Các lời gọi giống hàm sử dụng tiền tố `@` với ngoặc đơn, ngoặc vuông hoặc ngoặc
nhọn (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

Ở vị trí biểu thức, trình biên dịch xác thực mọi lệnh gọi `@name(...)` đối
chiếu với `verum_ast::meta_fn::REGISTRY`:

- Các hàm meta ở vị trí biểu thức tích hợp sẵn (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc`, v.v.) được liệt kê trong
  [Tham chiếu → Các hàm Meta](/vi/docs/reference/meta-functions).
- Một `@name(...)` không xác định sẽ khiến biên dịch thất bại với **`E0410`**
  (lỗi cứng, không bao giờ âm thầm định kiểu là `Unit`).
- Gọi một macro `meta` do người dùng khai báo ở vị trí biểu thức sẽ thất bại
  với **`E0441`** (nêu rõ tên macro); việc mở rộng macro ở mức biểu thức chưa
  được triển khai.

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
// Cú pháp gọi (luôn là tiền tố @, không bao giờ dùng !):
let rows = @sql_query("SELECT id, name FROM users");
```

Lưu ý về dấu phân cách: trong bộ phân tích cú pháp, `@name{ ... }` dùng ngoặc
nhọn ở vị trí biểu thức phân tích phần bên trong như các biểu thức Verum thay
vì cú pháp ngoại lai tùy ý (khác với `quote { ... }`, vốn chấp nhận các cây
token cân bằng). Đối với các ngôn ngữ miền nhúng như SQL, JSON hay lệnh shell,
hãy ưu tiên [tagged literal](./literal-handlers) (`sql#"..."`, `json#"..."`,
`sh#"..."`).

## Macro khai báo (quy tắc `meta`) {#declarative-macros-meta-rules}

Dạng macro khai báo của Verum sử dụng từ khóa `meta` (không có từ khóa `macro`
riêng). Văn phạm chuẩn (`grammar/verum.ebnf` `meta_def`, được triển khai trong
`crates/verum_fast_parser/src/decl.rs::parse_meta`) là:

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

### Hình dạng và cách dùng {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Được gọi với tiền tố @:
let origin = @vec3(0.0, 0.0, 0.0);
```

Và một quy tắc ghi nhật ký sử dụng `print(...)` tích hợp sẵn của Verum:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Được gọi như sau:
@log_value("count", count);
```

:::note{title="Trạng thái mở rộng đối với các quy tắc meta"}

Bộ phân tích cú pháp chấp nhận các khai báo `meta name(params) { pattern => expr }`
và tắt cảnh báo tên không xác định (`E0410`) cho các lệnh gọi khớp với một
khai báo `meta` trong cùng mô-đun. Tại thời điểm kiểm tra kiểu, việc gọi một
macro `meta` do người dùng khai báo sẽ báo **`E0441`** (mở rộng macro ở mức
biểu thức chưa được triển khai); hãy dùng một `fn` thông thường ở nơi cần đánh
giá.

:::

### Các bộ đặc tả `meta_fragment` được hỗ trợ {#supported-metafragment-specifiers}

`grammar/verum.ebnf` định nghĩa chín bộ đặc tả phân mảnh trên các tham số
`meta` (lưu ý: `parse_meta_fragment` hiện chỉ khớp `TokenKind::Ident`, vì vậy
`type` và `pattern` — những từ khóa mà bộ phân tích từ vựng phát ra dưới dạng
token từ khóa — hiện bị bộ phân tích cú pháp từ chối trong khi bảy bộ đặc tả
còn lại được phân tích bình thường):

| Bộ đặc tả | Khớp với | Trạng thái bộ phân tích cú pháp |
|-----------|----------|----------------------------------|
| `expr` | Một biểu thức | Được chấp nhận |
| `stmt` | Một câu lệnh | Được chấp nhận |
| `type` | Một biểu thức kiểu | Chỉ có trong văn phạm (được tách từ vựng thành từ khóa) |
| `pattern` | Một mẫu khớp hoặc liên kết | Chỉ có trong văn phạm (được tách từ vựng thành từ khóa) |
| `ident` | Một định danh | Được chấp nhận |
| `path` | Một đường dẫn mô-đun hoặc kiểu ngăn cách bằng dấu chấm (ví dụ: `core.io.print`) | Được chấp nhận |
| `tt` | Bất kỳ cây token cân bằng nào | Được chấp nhận |
| `item` | Một khai báo mục cấp cao nhất | Được chấp nhận |
| `block` | Một khối `{ ... }` | Được chấp nhận |

Các tên phân mảnh của Rust (`ty`, `pat`, `literal`, `meta`) **không** phải là
các bộ đặc tả phân mảnh hợp lệ của Verum.

## Chọn dạng phù hợp {#choosing-the-right-form}

Hãy chọn cơ chế hẹp nhất đáp ứng nhu cầu:

1. **`fn` thông thường hoặc hàm tổng quát** — bất cứ khi nào trừu tượng hóa tại
   thời gian chạy hoặc nội tuyến là đủ (không có độ phức tạp tại thời điểm
   biên dịch).
2. **`@derive(...)`** — bất cứ khi nào một triển khai giao thức suy ra một cách
   máy móc từ các trường của kiểu (`Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`,
   `Default`).
3. **Tagged literal (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** — bất
   cứ khi nào bạn cần kiểm chứng tại thời điểm biên dịch đối với cú pháp miền
   nhúng.
4. **Quy tắc `meta` khai báo** — viết lại cú pháp thuần túy trên chín hạng mục
   `meta_fragment`.
5. **`meta fn` với `quote { ... }`** — sinh mã tổng quát tại thời điểm biên dịch
   kết hợp phản xạ (`TypeInfo`), chẩn đoán (`CompileDiag`) và tài nguyên dự án
   (`BuildAssets`).

## Xử lý lỗi bên trong các hàm meta {#error-handling-inside-meta-functions}

Phát ra chẩn đoán qua `CompileDiag` bằng cách dùng các span `MetaSpan` (từ
`Hygiene.call_site()`, `Hygiene.def_site()`, hoặc `MetaSpan.call_site()`):

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` không có `abort`: hãy phát ra lỗi và trả về
`TokenStream.empty()` để trình biên dịch có thể báo cáo nhiều chẩn đoán trong
một lần dựng.

## Tích hợp với hệ thống ngữ cảnh meta {#integration-with-the-meta-context-system}

Mỗi `meta fn` khai báo các quyền năng thời điểm biên dịch bắt buộc bằng
`using [...]` từ mười bốn ngữ cảnh trong `core.meta.contexts`:

| Tác vụ | Các ngữ cảnh khuyến nghị |
|--------|--------------------------|
| Derive đơn giản | `[TypeInfo, AstAccess]` hoặc `MetaCore` |
| Derive kèm chẩn đoán và tên mới | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Sinh mã nhận biết dự án | `[AstAccess, ProjectInfo, CompileDiag]` |
| Trình xử lý literal | `[AstAccess, CompileDiag]` |
| Sinh mã dẫn xuất theo lược đồ | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Trình sinh đa giai đoạn | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Sử dụng một builtin meta mà không khai báo ngữ cảnh bắt buộc sẽ phát sinh
**`M201`** (`MissingContext`). Xem **[stdlib → meta](/vi/docs/stdlib/meta)** để
biết đầy đủ các API ngữ cảnh.

## Xem thêm {#see-also}

- **[Mô hình biên dịch](./compilation-model)** — đăng ký đa pha và các quy tắc
  hộp cát.
- **[Quote và vệ sinh](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder`
  và cơ chế vệ sinh.
- **[API luồng token](./token-api)** — `TokenStream`, `Token`, `MetaSpan` và
  `core.meta.reflection`.
- **[Derive](./derives)** — danh mục derive đi kèm sẵn.
- **[Chẩn đoán](./error-codes)** — `M0xx`–`M6xx` và `E0410`/`E0441`–`E0446`.
