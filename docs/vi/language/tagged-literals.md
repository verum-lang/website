---
sidebar_position: 25
title: "Literal gắn thẻ"
description: "Literal định kiểu theo miền — sql#, json#, rx#, url#, d#, sh#, và nhiều loại khác."
locale: "vi"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/vi/docs/language/tagged-literals"
---

# Literal gắn thẻ {#tagged-literals}

Literal gắn thẻ của Verum gắn một thẻ miền vào nội dung chuỗi để trình biên
dịch gán một kiểu miền (`SqlQuery`, `Regex`, `Uri`, `Json`, `ShellCommand`, …)
thay vì kiểu `Text` thông thường. Ngữ pháp cho phép bất kỳ định danh nào làm
thẻ, và khoảng bốn mươi thẻ tích hợp sẵn được trình biên dịch nhận diện ngay từ
đầu.

Cách viết luôn giống nhau:

```verum
tag#"content"          // một dòng — xử lý chuỗi thoát
tag#"""content"""      // thô, nhiều dòng — không xử lý chuỗi thoát
```

:::warning{title="Phạm vi kiểm chứng và hạ tầng hóa hiện tại giữa các đường ống"}
Cách xử lý literal gắn thẻ khác nhau giữa đường ống CLI mặc định và đường ống
mở rộng macro độc lập:

- **Đường ống `CompilationPipeline` CLI mặc định (`verum check`, `verum run`, `verum build`)**:
  - **Các kiểm tra cấu trúc tại thời điểm phân tích cú pháp (`verum_fast_parser`)**
    chỉ chạy cho `json#` (token JSON mở đầu hợp lệ và cặp `{}` / `[]` / dấu nháy
    cân bằng) và `sh#` (dấu nháy cân bằng và không có dấu gạch chéo ngược ở
    cuối ngoài `${...}`). Tất cả các thẻ khác (`url#`, `ip#`, `d#`, `ver#`,
    `rx#`, `sql#`, …) đều được chấp nhận mà không kiểm chứng nội dung.
  - **Kiểm tra kiểu (`verum_types`)** gán cho mỗi thẻ được nhận diện kiểu
    danh nghĩa của nó (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`,
    `SqlQuery`, `ShellCommand`, …), nên các lỗi không khớp kiểu sẽ bị từ chối:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    Nội dung sai định dạng trong các thẻ ngoài `json#` và `sh#` không bị từ
    chối bởi `verum check`:

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **Sinh mã (`verum_vbc`)**: **`sh#"..."`** được hạ tầng hóa trực tiếp
    thành `core.shell.command.ShellCommand.new(...)` với cơ chế thoát ký tự
    POSIX tự động trên `${expr}` thông qua `core.shell.escape.Escaper.posix`
    và chèn tường minh `$unsafe{expr}` trên cả Tầng 0 và Tầng 1 AOT. Các
    literal gắn thẻ khác hiện hạ tầng hóa thành các hằng chuỗi thuần túy tại
    thời điểm chạy.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  Các trình phân tích nội dung đầy đủ tại thời điểm biên dịch cho các thẻ tích
  hợp sẵn (`d#`, `dur#`, `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`,
  `uuid#`/`guid#`, `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + các thẻ phương ngữ,
  và `sh#`) nằm trong `LiteralRegistry`
  (`crates/verum_compiler/src/literal_registry.rs`) và chạy khi
  `MacroExpansionPhase` xử lý các nút `LiteralKind::Tagged`. Xem
  **[Trình xử lý literal](/vi/docs/language/meta/literal-handlers)** để biết
  API `LiteralRegistry` và kiến trúc các lượt (pass).

Ngoài `sh#"..."`, hãy khởi tạo các đối tượng miền thời điểm chạy thông qua hàm
khởi tạo của từng kiểu trong thư viện chuẩn (ví dụ `Regex.new`, `Url.parse`,
hoặc `Uuid.parse`) khi cần kiểm chứng và dùng các phương thức miền tại thời điểm
chạy.
:::

## Tại sao cần literal gắn thẻ? {#why-tagged-literals}

Một `Text` thông thường không cho trình biên dịch biết gì về miền ngữ nghĩa của
chuỗi byte mà nó mang. Literal gắn thẻ gắn một **thẻ miền**, một **kiểu kết
quả danh nghĩa**, và (thông qua `LiteralRegistry`) một **trình phân tích tại
thời điểm biên dịch**:

| Bạn viết                               | Kiểu danh nghĩa (`verum_types`) | Trình phân tích `LiteralRegistry` |
|----------------------------------------|---------------------------------|-----------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                          | Trình phân tích JSON (+ kiểm tra cấu trúc lúc phân tích cú pháp) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                      | Trình phân tích phương ngữ SQL |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                         | Trình kiểm chứng regex |
| `url#"https://example.com/path"`       | `Uri`                           | Trình phân tích URI (RFC 3986) |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                      | Trình phân tích ISO-8601 |
| `ip#"2001:db8::1"`                     | `IpAddr`                        | *(chỉ định kiểu; không có trình phân tích tích hợp)* |
| `ver#"1.2.3-rc.4"`                     | `Version`                       | *(chỉ định kiểu; không có trình phân tích tích hợp)* |

Việc gán các kiểu danh nghĩa tách biệt giúp tách bạch các literal miền khỏi
`Text` chưa định kiểu trong quá trình kiểm tra kiểu, trong khi `LiteralRegistry`
cung cấp các trình phân tích tại thời điểm biên dịch được dùng trong
`MacroExpansionPhase`.

## Danh mục thẻ đầy đủ {#the-full-tag-registry}

Trình phân tích cú pháp hạ tầng hóa mọi literal mã nguồn `tag#"..."` /
`tag#"""..."""` (ngoại trừ `contract#`, vốn dùng `LiteralKind::Contract`) thành
`LiteralKind::Composite`, và `verum_types` gán các kiểu danh nghĩa được trình
bày bên dưới (`crates/verum_types/src/infer/env.rs`). Các thẻ không được nhận
diện sẽ rơi về `Text` trừ khi được xử lý bởi một khai báo `@tagged_literal`
tùy chỉnh.

### Trao đổi dữ liệu {#data-interchange}

```verum
json#"..."     → Json            // kiểm tra cấu trúc cơ bản tại thời điểm phân tích cú pháp
json5#"..."    → Text            // không khớp trong bảng kiểu Composite; rơi về Text
yaml#"..."     → Yaml            // bí danh: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` kiểm tra cấu trúc JSON cơ bản tại thời điểm phân tích cú pháp (token
JSON mở đầu hợp lệ cùng dấu ngoặc nhọn, ngoặc vuông và dấu nháy cân bằng) và
phân tích đầy đủ JSON trong `LiteralRegistry`:

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#` được nhận diện bởi ngữ pháp thẻ của bộ tách từ, nhưng bảng gán kiểu
`Composite` của trình phân tích cú pháp không gán cho nó một kiểu danh nghĩa
riêng, nên nó rơi về `Text`. Hãy ưu tiên `json#` khi bạn muốn có định kiểu
danh nghĩa và kiểm tra cấu trúc lúc phân tích cú pháp.

### Ngôn ngữ truy vấn {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // bí danh: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` hiện gán kiểu danh nghĩa không tham số hóa `SqlQuery` cho các
literal `sql#`. Trong `LiteralRegistry`, trình phân tích SQL (`sql#`,
`sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`,
`mysql#`) kiểm chứng cú pháp phương ngữ, đếm số khe tham số `${expr}` và tính
một dấu vân tay câu lệnh 64-bit.

### Khớp mẫu {#pattern-matching}

```verum
rx#"..."       → Regex           // bí danh: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // bí danh: jsonpath#
```

`LiteralRegistry` bao gồm một trình kiểm chứng regex tại thời điểm biên dịch
cho `rx#` và `regex#` (chạy trong `MacroExpansionPhase`). Trong đường ống CLI
mặc định, `rx#"..."` gán kiểu `Regex` mà không kiểm chứng hay biên dịch mẫu
thành một giá trị `Regex` thời điểm chạy — xem
[Sổ tay → Regex](/vi/docs/cookbook/regex) và
[`text/regex`](/vi/docs/stdlib/text) để biết cách khởi tạo các mẫu thực thi
được bằng `Regex.new(...)`.

:::danger{title="Kiểu thẻ danh nghĩa so với khai báo cụ thể trong core/"}

Một số kiểu thẻ do `verum_types` gán là tên danh nghĩa mang tính ký hiệu mà
không có khai báo `type` cụ thể tương ứng trong `core/`:

- **Được khai báo trong `core/`**: `Regex`, `GlobPattern`, `JsonPath`,
  `JsonValue`, `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`,
  `Duration`, `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer`, và
  `ShellCommand` (lưu ý rằng `core.net.http.Version` là kiểu liệt kê phiên bản
  giao thức HTTP chứ không phải kiểu phiên bản ngữ nghĩa).
- **Chỉ danh nghĩa (không có khai báo kiểu cụ thể trong `core/`)**: `CsvData`,
  `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`,
  `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`,
  `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`,
  `Base64`, `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`,
  `GeoCoord`, `ChemicalFormula`, và `MusicNotation`.

Ngoài ra, bộ kiểm tra kiểu mang hai bảng thẻ tách biệt: các literal mã nguồn
được phân tích cú pháp thành `LiteralKind::Composite`
(`crates/verum_types/src/infer/env.rs`) dùng `Uri`, `Json`, `Yaml`, `Xml`,
`HtmlTemplate`, `CssStyles`, `Hostname`, `ChemicalFormula`, `MusicNotation`, và
`GeoCoord`, trong khi `infer_tagged_literal_type` cho `LiteralKind::Tagged`
(`crates/verum_types/src/infer/modules.rs`) ánh xạ các thẻ đó sang `Url`,
`JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`, `CssStylesheet`,
`Host`, `Chemical`, `Musical`, và `GeoPoint` (đồng thời ánh xạ `json5#` sang
`JsonValue` và `ratio#` sang `Ratio`). Vì `url#"..."` trong mã nguồn đi theo
nhánh `Composite`, nó được định kiểu là `Uri` thay vì `core.net.url.Url`.

Khác với các thẻ còn lại — vốn hiện hạ tầng hóa thành các hằng chuỗi thuần túy
tại thời điểm chạy — **`sh#"..."` hạ tầng hóa trực tiếp thành
`core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) với cơ chế thoát
ký tự POSIX tự động trên `${expr}` thông qua `Escaper.posix` và chèn không
thoát ký tự tường minh `$unsafe{expr}` trên cả Tầng 0 và Tầng 1 AOT (xem
[Chế độ kịch bản → literal `sh#`](/vi/docs/getting-started/script-mode#top-level-statements)).
Đối với các miền khác trong mã thực thi được, hãy khởi tạo giá trị thông qua
hàm khởi tạo riêng của từng kiểu trong thư viện chuẩn (`Regex.new`, `Url.parse`,
`Uuid.parse`, v.v.).
:::

### Định danh {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` trong infer_tagged_literal_type)
uri#"..."      → Uri             // URI tổng quát (`Url` trong infer_tagged_literal_type)
email#"..."    → Email           // bí danh: mail#
path#"..."     → PathBuf         // đường dẫn hệ thống tệp
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // bí danh: guid#
urn#"..."      → Urn
```

### Thời gian {#temporal}

```verum
d#"2026-04-17"                → DateTime   // bí danh: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // bí danh: duration#
tz#"Europe/Warsaw"            → Timezone   // bí danh: timezone#
```

Mọi literal `d#`, `date#`, `datetime#`, và `dt#` đều gán kiểu danh nghĩa
`DateTime`; hãy dùng `time#` cho `Time`, `dur#`/`duration#` cho `Duration`, và
`tz#`/`timezone#` cho `Timezone`.

### Mạng {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 hoặc v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` trong infer_tagged_literal_type
```

### Phiên bản, mã hóa {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // bí danh: semver#, version#
b64#"SGVsbG8="                → Base64     // bí danh: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // bí danh: percent#
```

### Dữ liệu có cấu trúc {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // bí danh: matrix#
vec#"1, 2, 3"                 → Vector     // bí danh: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` trong infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Mã / kịch bản {#code-script}

```verum
sh#"..."                      → ShellCommand  // bí danh: shell#, bash#; `${expr}` thoát POSIX + `$unsafe{expr}`
css#"..."                     → CssStyles     // bí danh: style# (`CssStylesheet` trong infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // literal đặc tả hình thức (`LiteralKind::Contract`)
```

### Khoa học {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // bí danh: chemical#, formula#
music#"C major"               → MusicNotation    // bí danh: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` trong infer_tagged_literal_type
```

## Nội suy: `${expr}` bên trong literal gắn thẻ {#interpolation-expr-inside-tagged-literals}

Literal gắn thẻ hỗ trợ nội suy biểu thức bằng `${expr}` — một dấu `$` đơn lẻ
được xem là ký tự thông thường.

Trong `sh#"..."`, bộ sinh mã VBC hạ tầng hóa trực tiếp các phép chèn `${expr}`
trên cả Tầng 0 và Tầng 1 AOT, tự động thoát từng giá trị được nội suy thông qua
`core.shell.escape.Escaper.posix` (trong khi `$unsafe{expr}` chèn văn bản không
thoát ký tự một cách tường minh):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

Trong `sql#` và `json#`, `${expr}` đánh dấu các vị trí chèn tham số hoặc giá
trị cho trình phân tích miền:

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

Lưu ý rằng việc trích xuất khe tham số của `sql#` chạy trong `LiteralRegistry`
(`MacroExpansionPhase`), trong khi ở đường ống CLI mặc định hiện chỉ có `sh#`
thực hiện hạ tầng hóa đầy đủ `${expr}` tại thời điểm chạy.

## Nháy đơn so với nháy ba {#single-vs-triple-quotes}

| Dạng                 | Xử lý thoát? | Nhiều dòng? | Quy tắc đóng dấu nháy |
|----------------------|--------------|-------------|-----------------------|
| `tag#"..."`          | có           | không       | `"` đóng literal; thoát dấu nháy bên trong bằng `\"` |
| `tag#"""..."""`      | không        | có          | `"` và `""` lồng bên trong là ký tự thường; `N >= 3` dấu `"` liên tiếp đóng với `N - 3` dấu nháy thường ở cuối |

Nội dung trong dấu nháy ba là **thô (raw)** — không có `\n`, không có `\t`.
Dấu nháy đơn `"` và nháy kép `""` bên trong thân không cần thoát; một chuỗi từ
ba dấu `"` liên tiếp trở lên sẽ đóng literal, giữ lại `N - 3` dấu nháy ở cuối
nội dung:

```verum
let quoted = rx#""""bar"""";    // mẫu là "bar" (4 dấu nháy đóng -> 1 dấu " thường + """)
```

Phép nội suy (`${expr}`) hoạt động ở cả dạng nháy đơn và nháy ba.

## Thẻ tùy chỉnh {#custom-tags}

Trình xử lý literal gắn thẻ do người dùng định nghĩa được khai báo bằng cách
gắn `@tagged_literal("tag")` vào một `meta fn` một tham số có kiểu trả về
tường minh:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // phân tích cú pháp KDL tại thời điểm biên dịch và phát ra các token khởi tạo một KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Các quy tắc được cưỡng chế trong Lượt 1 (`MetaRegistryPhase`):

1. Trình xử lý **bắt buộc** phải mang `@tagged_literal("tag")` trên một `meta fn`.
2. Hàm **bắt buộc** chỉ nhận đúng một tham số (nội dung literal) và khai báo
   kiểu trả về tường minh.
3. Lỗi kiểm chứng được báo cáo qua `CompileDiag.emit_error(...)` (hoặc
   `@error(...)` ở vị trí biểu thức).

Xem **[Trình xử lý literal](/vi/docs/language/meta/literal-handlers)** để biết
đầy đủ trạng thái đăng ký và điều phối (`ParsedLiteral::Custom` so với các
trình phân tích `LiteralRegistry` tích hợp sẵn).

## Literal gắn thẻ trong hệ thống kiểu {#tagged-literals-in-the-type-system}

Kiểu danh nghĩa của một literal gắn thẻ kết hợp tự nhiên với các kiểu tinh
chỉnh và khai báo `const`:

```verum
// Giá trị được tinh chỉnh:
let even: Int { self % 2 == 0 } = 42;

// Literal gắn thẻ với kiểu danh nghĩa của nó:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Tương tác với `@verify` {#interaction-with-verify}

Khi kiểm chứng mã nguồn đối khớp với biểu thức chính quy, hãy khởi tạo một
`Regex` đã biên dịch bằng `Regex.new(...)` và gọi `.is_match(text)`
(`Text.matches` là một trình lặp chuỗi con, không phải vị từ regex):

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

## Ngữ pháp {#grammar}

Từ [tham chiếu ngữ pháp](/vi/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Xem thêm {#see-also}

- **[Cú pháp](/vi/docs/language/syntax#tagged-literals)** — bề mặt từ vựng.
- **[Trình xử lý literal](/vi/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal`, và `@interpolation_handler`.
- **[Siêu lập trình](/vi/docs/language/meta/overview)** — lập trình tại thời điểm biên dịch và đăng ký đa lượt.
- **[`text/regex`](/vi/docs/stdlib/text)** — API của `Regex`.
- **[Bảo mật](/vi/docs/guides/security)** — nội suy an toàn và phòng chống tiêm nhiễm.
