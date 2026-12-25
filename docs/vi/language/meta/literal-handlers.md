---
sidebar_position: 8
title: Trình xử lý literal
description: 'Các tagged literal tại thời điểm biên dịch (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`), nội suy có gắn thẻ (`${expr}`), `@tagged_literal` và `@interpolation_handler`.'
locale: "vi"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/vi/docs/language/meta/literal-handlers"
---

# Trình xử lý literal {#literal-handlers}

Verum kiểm chứng các literal đặc thù miền ngay tại thời điểm biên dịch thay vì
để các truy vấn SQL, biểu thức chính quy, ngày tháng, URI, tài liệu JSON hay
lệnh shell ở dạng chuỗi `Text` chưa kiểm tra.

Văn phạm (`grammar/verum.ebnf`) hỗ trợ:

- **Tagged literal** — `tag#"content"` (chuỗi thường có ký tự thoát) và
  `tag#"""content"""` (chuỗi thô nhiều dòng).
- **Tagged interpolated literal** — `tag#"prefix ${expr} suffix"` và
  `tag#"""... ${expr} ..."""`, kết hợp phân tích cú pháp miền tại thời điểm biên
  dịch với phép nội suy `${expr}` an toàn.
- **Chuỗi định dạng và trình xử lý nội suy an toàn** — `f"..."` / `fmt"..."` tích
  hợp sẵn và các trình xử lý tùy chỉnh được khai báo bằng
  `@interpolation_handler("name")`.

## Vì sao cần trình xử lý literal {#why-literal-handlers}

```verum
// Không có tagged literal — Text thuần túy, lỗi chờ đến lúc chạy:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Có tagged literal — được phân tích và kiểm chứng tại thời điểm biên dịch:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Lỗi cú pháp bên trong một tagged literal được báo cáo tại thời điểm biên dịch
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
dấu gạch chéo ngược; viết `""""` cho một cụm nháy ba literal) trong khi vẫn cho
phép nội suy `${expr}` ở các tagged interpolated literal:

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

### Các tagged literal tích hợp sẵn đi kèm trình biên dịch {#built-in-tagged-literals-shipped-with-the-compiler}

Trình biên dịch đăng ký sẵn các bộ phân tích tagged literal tích hợp này trong
`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`):

| Thẻ | Biểu diễn sau phân tích | Mô tả |
|-----|-------------------------|-------|
| `d#`, `date#`, `datetime#` | `DateTime` (dấu thời gian Unix) | Ngày / ngày-giờ ISO 8601 (ví dụ: `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nano-giây) | Literal khoảng thời gian (ví dụ: `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Biểu thức chính quy được kiểm chứng tại thời điểm biên dịch |
| `interval#` | `Interval` | Khoảng số với cận đóng/mở (ví dụ: `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Ma trận số thực dấu phẩy động theo thứ tự ưu tiên hàng (ví dụ: `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | URI / URL được kiểm chứng theo RFC 3986 |
| `email#` | `Email` | Địa chỉ email đã được kiểm chứng |
| `uuid#`, `guid#` | `Uuid` | UUID đã được kiểm chứng và chuẩn hóa |
| `json#` | `Json` | Giá trị JSON được kiểm chứng tại thời điểm biên dịch |
| `xml#` | `Xml` | Tài liệu XML được kiểm chứng tại thời điểm biên dịch |
| `yaml#`, `yml#` | `Yaml` | Tài liệu YAML được kiểm chứng tại thời điểm biên dịch |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL được kiểm chứng tại thời điểm biên dịch với thẻ phương ngữ, các khe tham số `${expr}` và dấu vân tay câu lệnh 64-bit |
| `sh#` | `ShellCmd` | Mẫu lệnh shell được hạ xuống `core.shell.exec.sh()` với `${expr}` tự động thoát qua `core.shell.escape.Escaper.posix` (`$unsafe{...}` bỏ qua việc thoát bên trong `unsafe`) |

Ngoài ra, `contract#"..."` được nhận diện trong văn phạm cho các chú thích
hợp đồng kiểm chứng hình thức.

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

:::note{title="Cơ chế điều phối hiện tại cho trình xử lý `@tagged_literal` tùy chỉnh"}

Các thẻ tích hợp sẵn liệt kê ở trên chạy bộ phân tích đầy đủ tại thời điểm biên
dịch trong `LiteralRegistry`. Các trình xử lý `@tagged_literal("tag")` do người
dùng định nghĩa được kiểm chứng và đăng ký vào `LiteralRegistry` trong Pha 1,
còn việc gọi hàm xử lý Verum tùy ý của người dùng tại thời điểm biên dịch hiện
tại tạo ra `ParsedLiteral::Custom` thay vì thực thi trực tiếp thân hàm người
dùng.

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

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

Đối với các mẫu SQL và shell trong mã thông thường hiện nay, hãy ưu tiên các
dạng nội suy có gắn thẻ tích hợp sẵn `sql#"SELECT * FROM users WHERE id = ${id}"`
và `sh#"ls -la ${dir}"`, vốn thực hiện phân tích cú pháp, tham số hóa và thoát
ký tự POSIX tại thời điểm biên dịch trực tiếp trong trình biên dịch.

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
