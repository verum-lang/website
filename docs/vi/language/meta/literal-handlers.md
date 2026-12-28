---
sidebar_position: 8
title: Trình xử lý literal
description: 'Tagged literal (sql#"...", rx#"...", json#"...", sh#"..."), bộ phân tích LiteralRegistry, nội suy có gắn thẻ (${expr}), @tagged_literal và @interpolation_handler.'
locale: "vi"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/vi/docs/language/meta/literal-handlers"
---

# Trình xử lý literal {#literal-handlers}

Kiến trúc trình xử lý literal của Verum tách biệt các literal đặc thù miền —
truy vấn SQL, biểu thức chính quy, ngày tháng, URI, tài liệu JSON và lệnh
shell — khỏi chuỗi `Text` không định kiểu thông qua các kiểu miền định danh và
bộ phân tích thời điểm biên dịch trong `LiteralRegistry`.

Văn phạm (`grammar/verum.ebnf`) hỗ trợ:

- **Tagged literal** — `tag#"content"` (chuỗi thường có ký tự thoát) và
  `tag#"""content"""` (chuỗi thô nhiều dòng).
- **Tagged interpolated literal** — `tag#"prefix ${expr} suffix"` và
  `tag#"""... ${expr} ..."""`, kết hợp thẻ miền với phép nội suy `${expr}`.
- **Chuỗi định dạng và trình xử lý nội suy an toàn** — `f"..."` / `fmt"..."` tích
  hợp sẵn và các trình xử lý tùy chỉnh được khai báo bằng
  `@interpolation_handler("name")`.

:::warning{title="Phạm vi quy trình: MacroExpansionPhase so với CLI mặc định"}

Quá trình phân tích đầy đủ tại thời điểm biên dịch thông qua
`LiteralRegistry::parse_literal` chạy trong `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`) khi xử lý các nút
`LiteralKind::Tagged`.

`CompilationPipeline` mặc định của CLI (`verum check`, `verum run`,
`verum build`) hiện **không** gọi `LiteralRegistry::parse_literal`: nó chạy các
kiểm tra cấu trúc cơ bản lúc phân tích cú pháp trên `json#` và `sh#`
(`verum_fast_parser`), gán kiểu thẻ định danh trong `verum_types`, và hạ bậc
trực tiếp `sh#` xuống `core.shell.command.ShellCommand.new(...)` với thoát ký tự
POSIX (`Escaper.posix`), mà không kiểm chứng nội dung ở các thẻ khác. Xem
**[Tagged literal](/vi/docs/language/tagged-literals)** để biết bảng kiểu đầy đủ
và hành vi hạ bậc của CLI mặc định.

:::

## Bắt đầu nhanh {#quick-start}

Sử dụng các literal định dạng tích hợp sẵn (`f"..."`) và các literal số
nguyên có kiểu (`0xFF_u8`) được trình biên dịch kiểm tra trực tiếp:

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## Vì sao cần trình xử lý literal {#why-literal-handlers}

```verum
// Text thuần túy — không có kiểu miền:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Tagged literal — kiểu miền định danh, kèm bộ phân tích LiteralRegistry:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Khi `MacroExpansionPhase` gọi `LiteralRegistry::parse_literal`, lỗi cú pháp bên
trong một tagged literal được hỗ trợ sẽ được báo cáo tại thời điểm biên dịch
cùng với vị trí mã nguồn (span) của literal đó.

## Tagged literal {#tagged-literals}

Cú pháp (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Dạng nhiều dòng {#multi-line-form}

Dấu nháy ba `"""..."""` là chuỗi thô nhiều dòng (không xử lý ký tự thoát bằng
dấu gạch chéo ngược; `"` và `""` lồng bên trong được giữ nguyên theo nghĩa đen, và
một dãy `N >= 3` dấu nháy liên tiếp sẽ đóng literal với `N - 3` dấu nháy literal
ở cuối) trong khi vẫn cho phép nội suy `${expr}` ở các tagged interpolated literal:

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### Các tagged literal tích hợp sẵn trong `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) đăng ký sẵn
các bộ phân tích tagged literal tích hợp này cho `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`):

| Thẻ | Biến thể `ParsedLiteral` | Mô tả |
|-----|--------------------------|-------|
| `d#`, `date#`, `datetime#` | `DateTime` (dấu thời gian Unix) | Ngày / ngày-giờ ISO 8601 (ví dụ: `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nano-giây) | Literal khoảng thời gian (ví dụ: `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Trình kiểm chứng biểu thức chính quy |
| `interval#` | `Interval` | Khoảng số với cận đóng/mở (ví dụ: `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Ma trận số thực dấu phẩy động theo thứ tự ưu tiên hàng (ví dụ: `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Bộ phân tích URI / URL theo RFC 3986 |
| `email#` | `Email` | Bộ phân tích địa chỉ email |
| `uuid#`, `guid#` | `Uuid` | Bộ phân tích UUID chuẩn hóa |
| `json#` | `Json` | Bộ phân tích JSON (cũng được kiểm tra cấu trúc lúc phân tích cú pháp trong CLI mặc định) |
| `xml#` | `Xml` | Bộ phân tích tài liệu XML |
| `yaml#`, `yml#` | `Yaml` | Bộ phân tích tài liệu YAML |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Bộ phân tích SQL với thẻ phương ngữ, các khe tham số `${expr}` và dấu vân tay câu lệnh 64-bit |

Hai thẻ bổ sung được xử lý bên ngoài `LiteralRegistry::register_builtin_handlers()`:

- **`sh#`**: không được đăng ký sẵn trong bảng trình xử lý của `LiteralRegistry` (mặc dù có nhánh `ParsedLiteral::ShellCmd`); trong sinh mã VBC (`verum_vbc`) nó hạ bậc trực tiếp xuống `core.shell.command.ShellCommand.new(...)` với `${expr}` tự động thoát qua `core.shell.escape.Escaper.posix` (`$unsafe{...}` bỏ qua việc thoát).
- **`contract#"..."`**: được nhận diện trong văn phạm cho các chú thích hợp đồng kiểm chứng hình thức.

### Đăng ký trình xử lý `@tagged_literal` tùy chỉnh {#registering-a-custom-taggedliteral-handler}

Các trình xử lý tagged literal tùy chỉnh được đăng ký ở Pha 1 (`MetaRegistryPhase`)
bằng cách gắn `@tagged_literal("tag")` vào một `meta fn`. Pha đăng ký kiểm tra
rằng trình xử lý:

1. Được khai báo dưới dạng `meta fn`.
2. Nhận **đúng một tham số** (nội dung văn bản của literal).
3. Khai báo một kiểu trả về tường minh.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="Cơ chế điều phối hiện tại cho trình xử lý @tagged_literal tích hợp và tùy chỉnh"}

Trong `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`), các
thẻ tích hợp sẵn liệt kê ở trên chạy bộ phân tích thời điểm biên dịch trong
`LiteralRegistry` cho các nút `LiteralKind::Tagged`, trong khi các trình xử lý
`@tagged_literal("tag")` do người dùng định nghĩa được kiểm chứng và đăng ký
trong Pha 1 và hiện tại tạo ra `ParsedLiteral::Custom` thay vì thực thi trực
tiếp thân hàm Verum của người dùng.

Trong `CompilationPipeline` mặc định của CLI (`verum check`, `verum run`,
`verum build`), `LiteralRegistry::parse_literal` không được gọi: các tagged
literal nhận kiểu định danh trong `verum_types`, kiểm tra cấu trúc cơ bản lúc
phân tích cú pháp chạy cho `json#` và `sh#`, và `sh#` hạ bậc trực tiếp xuống
`ShellCommand.new(...)`. Xem
**[Tagged literal](/vi/docs/language/tagged-literals)**.

:::

## Trình xử lý nội suy {#interpolation-handlers}

Nội suy chuỗi tích hợp sẵn sử dụng `f"Hello {name}"` (hoặc `fmt"..."`), định
dạng từng `{expr}` qua `Display` với các bộ đặc tả định dạng tùy chọn
(`{val:.2}`).

Đối với nội suy an toàn đặc thù miền (chẳng hạn như truy vấn tham số hóa hoặc
markup tự động thoát ký tự), Pha 1 (`MetaRegistryPhase`) hỗ trợ
`@interpolation_handler("name")` trên một `meta fn` hai tham số:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

Trong mã thực thi trên quy trình CLI mặc định, `sh#"ls -la ${dir}"` hạ bậc trực
tiếp xuống `ShellCommand.new(...)` với thoát ký tự POSIX tự động trên `${expr}`
qua cả Tầng 0 lẫn Tầng 1 AOT; việc phân tích khe tham số của
`sql#"SELECT * FROM users WHERE id = ${id}"` chạy trong `LiteralRegistry` thuộc
`MacroExpansionPhase` (bên ngoài `MacroExpansionPhase`, hãy dùng các API truy
vấn tham số hóa trong `core.database` khi thực thi truy vấn lúc chạy).

## Chú thích an toàn của linter (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

Trình kiểm tra meta (`crates/verum_compiler/src/meta/linter/`) phân tích các
trình xử lý `meta fn` — bao gồm cả trình xử lý nội suy — để phát hiện các mối
nguy tiêm nhiễm (injection) và an toàn (tiêm nhiễm SQL, tiêm nhiễm lệnh, duyệt
đường dẫn, nối chuỗi hoặc định dạng không thoát ký tự với đầu vào bên ngoài):

- `@safe` khẳng định rằng trình xử lý vượt qua mọi kiểm tra an toàn của trình
  kiểm tra meta; nếu phát hiện mẫu không an toàn, linter phát ra lỗi cứng.
- `@unsafe` đánh dấu một trình xử lý cố ý phát ra đầu vào chưa thoát ký tự; các
  điểm gọi sẽ phát ra cảnh báo.
- Một trình xử lý không có chú thích nhưng bị phát hiện có mẫu không an toàn sẽ
  nhận cảnh báo và được tự động đánh dấu `@unsafe`.

## Literal tổ hợp và thích ứng ngữ cảnh {#composite-and-context-adaptive-literals}

Văn phạm (`grammar/verum.ebnf` §1.5.4) cũng định nghĩa các quy tắc cú pháp cho
literal tổ hợp (`ident#"..."`, `ident#(...)`, `ident#[...]`, `ident#{...}`) và
literal thích ứng ngữ cảnh trần (mã màu hex `#RRGGBB` / `#RRGGBBAA`, `@ident`,
`$ident`). Các thuộc tính đăng ký tùy chỉnh như `@suffixed_literal` hay
`@context_adaptive_literal` không nằm trong sổ đăng ký thuộc tính của trình
biên dịch; hãy sử dụng các tagged literal tích hợp sẵn ở trên hoặc các hàm khởi
tạo định kiểu thông thường (`Duration.from_millis(500)`, `Money.from_cents(...)`)
cho các đơn vị miền.

## Xem thêm {#see-also}

- **[Tagged literal (trang ngôn ngữ)](/vi/docs/language/tagged-literals)** —
  hướng dẫn dành cho người dùng về cú pháp literal của Verum.
- **[Các loại macro](./macro-kinds)** — vị trí của trình xử lý literal trong
  bốn dạng macro.
- **[API luồng token](./token-api)** — `TokenStream`, `Literal`, `MetaSpan`
  và `CompileDiag`.
- **[Mô hình biên dịch](./compilation-model)** — đăng ký Pha 1 và các quy tắc
  hộp cát.
- **[Chẩn đoán](./error-codes)** — mã lỗi meta và khuyến nghị của linter.
