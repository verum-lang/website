---
sidebar_position: 25
title: "Literal gắn thẻ"
description: "Literal được kiểm chứng tại thời điểm biên dịch — sql#, json#, rx#, url#, d#, và nhiều loại khác."
locale: "vi"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/vi/docs/language/tagged-literals"
---

# Literal gắn thẻ {#tagged-literals}

Literal gắn thẻ của Verum là cầu nối giữa một chuỗi byte và một giá trị được định kiểu mạnh, kiểm chứng tại thời điểm biên dịch. Ngữ pháp cho phép bất kỳ định danh nào làm thẻ; khoảng bốn mươi thẻ được trình biên dịch nhận diện sẵn và tạo ra các kiểu thực (`SqlQuery`, `Regex`, `Uri`, …) thay vì `Text`.

Cách viết luôn giống nhau:

```verum
tag#"content"          // một dòng — xử lý chuỗi thoát
tag#"""content"""      // thô, nhiều dòng — không xử lý chuỗi thoát
```

Trình biên dịch gán cho mỗi literal gắn thẻ một **kiểu** riêng ngay tại thời điểm phân tích cú pháp — nửa đó hoạt động, và đó là nửa quan trọng để bắt lỗi một `Uri` được dùng ở nơi cần `Int`.

:::warning{title="Nội dung chưa được kiểm chứng"}
Nội dung sai rõ rệt vẫn được chấp nhận bởi **mọi** thẻ. Toàn bộ phép thử gồm ba tệp, và nó đi kèm với khẳng định này để bạn có thể chạy lại:

```verum
// bad.vr — mọi literal bên dưới đều vô nghĩa đối với thẻ của nó
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr` thoát với mã **0** và không có chẩn đoán nào. Thay mọi literal bằng một giá trị hợp lệ cũng thoát với mã 0, điều này tự nó không chứng minh được gì — một bộ kiểm tra bỏ qua tệp cũng sẽ trả về 0 cả hai lần. Vì vậy phép thử mang theo tệp thứ ba BẮT BUỘC phải thất bại:

```verum
// mustfail.vr — tệp đối chứng
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

Tệp đối chứng đó làm hai việc. Nó chứng tỏ bộ kiểm tra thực sự đọc tệp này, và nó chứng tỏ thẻ CÓ gán cho literal một kiểu — `Uri`, không phải `Text`. Kiểu được gán; chỉ có nội dung là chưa được kiểm tra. Vì vậy một literal sai định dạng hiện chưa phải là lỗi biên dịch; hãy dự phòng khả năng thất bại tại nơi bạn tiêu thụ giá trị.
:::

## Tại sao cần literal gắn thẻ? {#why-tagged-literals}

Một `Text` thuần túy không cho trình biên dịch biết gì về hình dạng của các byte mà nó mang theo. Literal gắn thẻ gắn kèm một **ngữ pháp** và một **kiểu kết quả**:

| Bạn viết                               | Bạn nhận được      | Được kiểm chứng bởi            |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | trình phân tích JSON5 nới lỏng |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | ngữ pháp SQL                   |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | trình biên dịch regex          |
| `url#"https://example.com/path"`       | `Uri`              | trình phân tích URL (RFC 3986) |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | trình phân tích ISO-8601       |
| `ip#"2001:db8::1"`                     | `IpAddr`           | trình phân tích IPv4/IPv6      |
| `ver#"1.2.3-rc.4"`                     | `Version`          | trình phân tích phiên bản ngữ nghĩa |

Thuộc tính quan trọng: một giá trị sai định dạng **không thể tồn tại** trong một chương trình Verum. Các trình kiểm chứng chạy trước khi bất kỳ mã nào được sinh ra.

## Danh mục thẻ đầy đủ {#the-full-tag-registry}

Ngữ pháp phân nhóm các thẻ theo danh mục. Mọi danh mục liệt kê dưới đây đều được trình biên dịch chấp nhận; các thẻ tùy chỉnh lùi về macro do người dùng định nghĩa.

### Trao đổi dữ liệu {#data-interchange}

Các kiểu kết quả, được kiểm tra bằng cách truyền từng literal vào nơi yêu cầu `Int` và đọc tên kiểu mà trình biên dịch báo ra:

```verum
json#"..."     → Json
json5#"..."    → Text            // KHÔNG phải kiểu riêng biệt — xem bên dưới
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` là trường hợp ngoại lệ: nó tạo ra `Text` thuần túy, vì vậy nó chỉ là bí danh về cách viết và không mang bất kỳ kỷ luật kiểu nào như các thẻ khác. Nếu bạn muốn sự trợ giúp của trình kiểm tra kiểu, hãy viết `json#`.

`json#` triển khai một ngữ pháp **nới lỏng** — gần với JSON5:

```verum
let cfg = json#"""
    {
        name: "verum",       // khóa không cần nháy kép
        features: [
            "refinement",
            "dependent",     // cho phép dấu phẩy cuối
        ],
        /* cho phép chú thích khối */
        quoted_ok: 'nháy đơn cũng hợp lệ',
    }
""";
```

Ví dụ ngữ pháp nới lỏng ở trên là mục đích thiết kế của thẻ; hãy lưu ý từ cảnh báo ở đầu trang này rằng nội dung hiện thực sự chưa được kiểm tra theo ngữ pháp đó, nên một phần thân hoàn toàn không phải JSON vẫn biên dịch được.

### Ngôn ngữ truy vấn {#query-languages}

```verum
sql#"..."      → SqlQuery        // SQL-92 với các phần mở rộng phổ biến
gql#"..."      → GraphQLDoc      // bí danh: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

Các literal SQL tham gia vào *định kiểu truy vấn có cấu trúc*: trình biên dịch suy luận các kiểu tham số và hình dạng hàng kết quả từ các biến liên kết của truy vấn.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### Khớp mẫu {#pattern-matching}

```verum
rx#"..."       → Regex           // bí danh: re#, regex#
glob#"..."     → GlobPattern     // glob kiểu shell
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

Literal regex được kiểm chứng tại thời điểm biên dịch. Chúng **không** được biên dịch thành regex — hãy xem hộp cảnh báo nguy hiểm ở trang [cookbook/regex](/vi/docs/cookbook/regex), nơi đo lường những gì `rx#"..."` thực sự làm hiện nay. API công khai của chúng là [`text/regex`](/vi/docs/stdlib/text).

:::danger{title="Mười trong số mười tám dạng trên trang này nêu tên một kiểu không tồn tại"}

Kết quả rà soát qua mọi kiểu được khai báo trong `core/`, đã loại bỏ phần chú thích để không nhầm tên bên trong chú thích thành một khai báo:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nothing
```

Các kiểu vắng mặt: `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` → `DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` → `MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` → `Urn`, `xpath` → `XPathExpr`.

Các kiểu hiện có và dùng được như một kiểu dữ liệu: `Regex`, `GlobPattern`, `JsonPath`, `JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration`, và `ShellCommand`. Khác với các thẻ khác—hiện lưu một chuỗi thuần túy tại thời điểm chạy khiến lời gọi phương thức điều phối trên `Text`—**`sh#"..."` hạ bậc trực tiếp thành `core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) với cơ chế thoát POSIX tự động trên `${expr}` thông qua `Escaper.posix` và phép ghép không thoát tường minh `$unsafe{expr}` trên cả Tầng 0 và AOT Tầng 1 (xem [Chế độ kịch bản → literal `sh#`](/vi/docs/getting-started/script-mode#top-level-statements)). Đối với các thẻ khác, trang regex ghi nhận hành vi chuỗi thuần túy hiện tại.

Hai nửa của trình biên dịch cũng bất đồng về `url#`: một bảng ghi `Url`, bảng khác ghi `Uri`, và `Uri` không được khai báo ở đâu cả — trình kiểm tra sẽ báo thiếu phương thức "for type `Uri`" trên một kiểu không hề tồn tại.

Ngoại trừ `sh#"..."`, hãy coi danh mục thẻ dưới đây là bề mặt dự kiến và khởi tạo các giá trị định kiểu thông qua hàm tạo riêng của từng kiểu khi chạy mã.
:::

### Định danh {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // URI tổng quát (tập cha của URL)
email#"..."    → EmailAddress    // local+domain theo RFC 5321
path#"..."     → Path            // đường dẫn hệ thống tệp, nhận biết nền tảng
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### Thời gian {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

Bí danh: `date#`, `time#`, `datetime#`. Trình biên dịch phân giải nhập nhằng của `d#"..."` bằng cách kiểm tra nội dung — không cần chỉ định loại tường minh.

### Mạng {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 hoặc v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### Phiên bản, mã hóa {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // bí danh: semver#
b64#"SGVsbG8="                → Bytes         // kiểm chứng base64
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // mã hóa phần trăm → Text
```

### Dữ liệu có cấu trúc {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // ma trận theo hàng (row-major)
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### Mã / kịch bản {#code-script}

```verum
sh#"..."                      → ShellCommand  // ghép `${expr}` thoát POSIX + `$unsafe{expr}`
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // đặc tả hình thức
```

### Khoa học {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## Nội suy: `${expr}` bên trong literal gắn thẻ {#interpolation-expr-inside-tagged-literals}

Literal gắn thẻ hỗ trợ nội suy biểu thức với phép thay thế **an toàn bắt giữ** (capture-safe). Chuỗi thoát luôn là `${expr}` — một dấu `$` đơn lẻ là ký tự nguyên văn.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

SQL được sinh ra được **tham số hóa** — phép nối chuỗi không xảy ra. `${table}` được trình kiểm chứng SQL hiểu là một vị trí định danh; `${id}` được suy luận là một tham số. Đây là cách literal gắn thẻ vô hiệu hóa lỗi tiêm mã (injection): trình kiểm chứng, chứ không phải lập trình viên, quyết định nơi nào phép ghép là an toàn.

Đối với JSON:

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

Trình kiểm chứng JSON yêu cầu các phép ghép `${...}` nằm tại vị trí kỳ vọng một giá trị JSON; việc ghép các byte thô vào vị trí khóa (key) là một lỗi:

```verum
// Lỗi: ${user.field_name} tại vị trí khóa JSON
let bad = json#"{\"${user.field_name}\": 1}";
```

## Nháy đơn so với nháy ba {#single-vs-triple-quotes}

| Dạng                 | Thoát ký tự? | Nhiều dòng? | Quy tắc nhân đôi cho `"""` |
|----------------------|--------------|-------------|----------------------------|
| `tag#"..."`          | có           | không       | không áp dụng              |
| `tag#"""..."""`      | không        | có          | `""""..."""" `             |

Nội dung trong nháy ba là **thô** — không có `\n`, không có `\t`. Phép thoát duy nhất là quy tắc bốn dấu nháy: `"""` bên trong nội dung được viết thành `""""`.

```verum
let literal = rx#""""bar"""";   // regex khớp với chuỗi bar"""
```

Phép nội suy (`${expr}`) hoạt động ở cả dạng nháy đơn và nháy ba.

## Thẻ tùy chỉnh {#custom-tags}

Danh mục thẻ đóng đối với các trình kiểm chứng của trình biên dịch, nhưng mở đối với mã người dùng. Một macro do người dùng định nghĩa (`meta fn foo`) có tên trùng với một thẻ chưa biết sẽ chặn literal đó tại thời điểm phân tích cú pháp:

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // phân tích KDL tại thời điểm biên dịch, phát ra KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Quy tắc cho thẻ tùy chỉnh:

1. Macro **phải** được khai báo là `meta fn` và trả về một `TokenStream`.
2. Tên macro là tên thẻ.
3. Phần thân nhận nội dung của literal dưới dạng `tt` (cây token — các byte UTF-8 thô được bọc lại).
4. Lỗi kiểm chứng được báo qua `@error(...)`; quá trình biên dịch dừng lại với chẩn đoán của macro.

## Literal gắn thẻ trong hệ thống kiểu {#tagged-literals-in-the-type-system}

Kiểu kết quả của literal gắn thẻ tương tác với toàn bộ hệ thống kiểu:

```verum
// Literal gắn thẻ được tinh chỉnh:
let even: Int { self % 2 == 0 } = 42;

// Một regex có độ dài được tinh chỉnh (thời điểm biên dịch):
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Literal gắn thẻ trong ngữ cảnh const:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

Các tinh chỉnh trên kết quả được kiểm tra sau khi kiểm chứng.

## Tương tác với `@verify` {#interaction-with-verify}

Literal gắn thẻ đặc biệt hữu ích cho mã được kiểm chứng bằng SMT:

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

Biểu thức regex được biên dịch một lần tại thời điểm kiểm chứng. Bộ máy SMT suy luận trên tập mẫu thay vì trên các chuỗi tùy ý.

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

- **[Cú pháp](/vi/docs/language/syntax#tagged-literals)** — danh mục từ vựng.
- **[Siêu lập trình](/vi/docs/language/meta/overview)** — định nghĩa thẻ tùy chỉnh.
- **[`text/regex`](/vi/docs/stdlib/text)** — API `Regex`.
- **[Bảo mật](/vi/docs/guides/security)** — literal gắn thẻ như một lớp phòng thủ chống tiêm mã.
