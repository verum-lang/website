---
sidebar_position: 3
title: text
description: "Text, Char, chuỗi định dạng, biểu thức chính quy (regex), literal có thẻ, gập chữ hoa/thường (case-fold), TextBuilder và biểu diễn văn bản số học."
status: partial
status_detail: "Các API văn bản và ký tự hiện có mức độ bao phủ một phần trên trình thông dịch và mã gốc (native). Các mô-đun được kiểm soát bao gồm văn bản cốt lõi, ký tự, gập chữ hoa/thường, trình xây dựng (builder), định dạng, biểu thức chính quy, literal có thẻ, byte, sao chép khi ghi (copy-on-write) và lưu trữ. Định dạng số học và các trường hợp hồi quy dùng chung tiến trình vẫn còn hạn chế."
status_defects:
  - area: "văn bản (text)"
    summary: "Còn hai điểm ghim và cả hai chỉ xuất hiện khi nhiều bài kiểm thử dùng chung một tiến trình: sắp xếp thông qua phép so sánh trả về Less, và một phép fold xây dựng chuỗi đã định dạng. Không trường hợp nào tái hiện được trong một chương trình chạy độc lập."
  - area: "ký tự (char)"
    summary: "Hai bài kiểm thử thăm dò được giữ lại cho một phép so sánh ASCII không phân biệt hoa thường và một phép phân loại danh mục chung (general-category)."
  - area: "số học (numeric)"
    summary: "decimal là mô-đun yếu nhất trong cây mã nguồn — phép phủ định dấu trên một receiver kiểu số nguyên không điều phối (dispatch) được, và các lỗi phía sau đều bắt nguồn từ đó. bigint đã hoàn chỉnh."
locale: "vi"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/vi/docs/stdlib/text"
---

# `core.text` — Văn bản UTF-8, Char, định dạng, regex {#core-text-utf-8-text-char-formatting-regex}

> **Chú giải trạng thái.** Xem [hệ thống huy hiệu trạng thái thư viện chuẩn](/vi/docs/stdlib/overview#stdlib-status-badge-system).
>
> Kiểu receiver `Text` là kiểu được sử dụng nhiều nhất trong thư viện chuẩn chỉ sau `Int`,
> vì vậy bất kỳ khiếm khuyết nào trong `Text` đều lan truyền rộng rãi. Bộ kiểm thử tuân thủ tại
> `core-tests/text/` ghim chặt mọi hành vi API công khai bằng `@test`, mọi
> quy luật đại số bằng `@property`/quét vét cạn, mọi tích hợp chéo giữa các mô-đun
> thư viện chuẩn bằng `@test`, và mọi khiếm khuyết đang hoạt động bằng một kiểm thử hồi quy
> được đánh dấu `@ignore`. Khi một khiếm khuyết được đóng lại, việc gỡ bỏ `@ignore` sẽ
> lập tức chuyển bài kiểm thử sang trạng thái đạt.

`Text` là kiểu chuỗi UTF-8 của Verum: có thể thay đổi tại chỗ thông qua `&mut`, với
lưu trữ chuỗi ngắn (small-string storage) cho các giá trị ngắn. Các trường nguồn của nó là
`{ptr: &unsafe Byte, len: Int, cap: Int}`. Hệ thống thời gian chạy (runtime) cũng theo dõi quyền sở hữu
vùng nhớ; chỉ riêng dung lượng (capacity) không xác định được bộ cấp phát hoặc cho phép giải phóng
bộ đệm. Các trường này không định nghĩa một ABI ngoại tuyến khả chuyển.

- **Vị trí Ring (`core/rings.toml`):** `text.text`, `text.char` và `text.binary64` (phân tích thập phân sang binary64 theo IEEE 754) nằm ở **Ring 0 (`primitive`)**, và `Text` được tái xuất tự động bởi `core.prelude`. Mô-đun gộp `core.text` cùng `format`, `regex`, `builder`, `case_fold`, `tagged_literals` và `numeric` nằm ở **Ring 2 (`data`)**.
- **Đường dẫn gắn kết (`mount`):** `Text` khả dụng không cần `mount`; có thể gắn thêm các hàm trợ giúp từ `core.text.{...}`, `core.text.prelude.*`, hoặc các mô-đun con cụ thể (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`).

### Chọn API văn bản {#choosing-a-text-api}

| Nhu cầu | API / Mô-đun con | Lý do |
|---|---|---|
| Chuỗi UTF-8 thông dụng | `Text` (`core.prelude`) | Thay đổi tại chỗ qua `&mut`, lưu trữ chuỗi ngắn (small-string storage), cắt lát UTF-8 đầy đủ và trình lặp |
| Ghép chuỗi gia tăng trong vòng lặp | `TextBuilder` (`core.text.builder`) | Bộ đệm cấp phát sẵn giúp tránh tái cấp phát bậc hai khi nối thêm |
| Khớp mẫu và trích xuất | `Regex` (`core.text.regex`) | Bộ máy biểu thức chính quy thuần Verum, độc lập với tầng thực thi |
| Nội suy và định dạng tùy chỉnh | `f"..."` / `core.text.format` | Chuỗi định dạng biên dịch sẵn cùng `Formatter`, chuyển đổi cơ số và các hàm trợ giúp `Display`/`Debug` |
| So sánh ASCII không phân biệt hoa/thường | `core.text.case_fold` | Gập chữ và so sánh ASCII `NOCASE` tương thích SQLite |
| Chuỗi số độ chính xác tùy ý | `core.text.numeric.{bigint, decimal, rational}` | Số nguyên chính xác (`BigInt`), số thập phân (`Decimal`, `BigDecimal`) và số hữu tỉ |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### Chuyển đổi thường dùng {#text-conversions}

| Từ → Sang | Biểu thức chuẩn mực | Ghi chú |
|---|---|---|
| `Text` → `&Text` | `&s` (hoặc `&"literal"`) | Mượn không sao chép; bắt buộc cho tham số `&Text` |
| `Text` → `&[Byte]` | `s.as_bytes()` | Lát cắt byte UTF-8 không cấp phát bộ nhớ |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | Xác thực tính hợp lệ UTF-8 |
| Nối chuỗi lặp lại → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Tránh tái cấp phát bậc hai trong vòng lặp |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | Phân tích cú pháp có kiểm tra trả về `Result` |
| Số nguyên / số thập phân độ chính xác tùy ý | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) và `Decimal` |

| Tệp | Nội dung bên trong | Trạng thái |
|---|---|---|
| [`text.vr`](#text) | API UTF-8 của `Text`, các trình lặp (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | Phân loại `Char`, mã hóa UTF-16, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — bảy thao tác trên bộ máy thuần Verum (`regex_engine.vr`), độc lập với tầng thực thi | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | Các trình xác thực thời gian chạy `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (chỉ ASCII theo SQLite `NOCASE`) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — xây dựng chuỗi gia tăng | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational` stable; `Decimal`, `BigDecimal` partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Từ vựng trạng thái — dùng chung với bảng kiểm kê tuân thủ (`core-tests/INVENTORY.md`); mọi hàng mô-đun ở trên và trong [Tuân thủ và các hạn chế đã biết](#conformance-defects) đều liên kết trực tiếp tới thư mục bộ kiểm thử tuân thủ của nó:

| Trạng thái | Ý nghĩa |
|---|---|
| **complete** | Bao gồm mọi yêu cầu của **stable**, cộng thêm ngưỡng bao phủ mà bảng kiểm kê tuân thủ đặt ra cho mức cao nhất: các quy luật đại số được ghim bằng kiểm thử thuộc tính (property test), tích hợp chéo thư viện chuẩn được xác minh, và các phát hiện kiểm toán của mô-đun đã được xử lý hoặc định tuyến. Một mô-đun **stable** nâng cấp lên **complete** khi các điều kiện đó hoàn tất — hai trạng thái này không đồng nghĩa. |
| **stable** | Mọi phương thức công khai đều được kiểm thử tuân thủ. Các quy luật đại số được ghim bằng kiểm thử thuộc tính vét cạn hoặc trên miền lớn. Tích hợp chéo thư viện chuẩn đã được xác minh. Trình thông dịch và AOT đồng nhất trên mọi bài kiểm thử. An toàn để phụ thuộc trong môi trường sản xuất. |
| **partial** | Một tập con của API công khai được kiểm thử tuân thủ và ổn định. Phần còn lại được kiểm tra trong `regression_test.vr` thông qua các bài kiểm thử gắn `@ignore` nhằm ghim những khiếm khuyết cụ thể đang chặn mức độ bao phủ. Bề mặt API không bị bỏ qua đều an toàn; mọi phần khác được ghi chép theo từng mô-đun dưới mục "Tuân thủ và các hạn chế đã biết". |
| **regression-only** | Mô-đun bị chặn bởi các khiếm khuyết cấp thư viện chuẩn thượng nguồn hoặc cấp ngôn ngữ. Các bài kiểm thử API công khai chưa vượt qua — chỉ tồn tại các kiểm thử hồi quy `@ignore` để khóa hình thái lỗi. Tránh dùng trong sản xuất cho đến khi được nâng hạng. |
| **undocumented** | Tài liệu trong tham chiếu này có tính chuẩn tắc, nhưng mô-đun chưa được đưa qua bộ kiểm thử tuân thủ `core-tests/`. Trang hiện tại là ảnh chụp nỗ lực tối đa từ mã nguồn; nó có thể lệch so với hành vi thời gian chạy. |
| **unverified** | Bộ kiểm thử tuân thủ chưa được chạy trên mô-đun này, nên không có thông tin nào trên hàng của nó là kết quả đo đạc. Khác với **undocumented**: mô-đun ĐÃ được định tuyến vào `core-tests/`, nhưng chưa có kết quả nào được ghi nhận kể từ khi phép kiểm tra hoạt động bắt đầu yêu cầu một kết quả. |

`Text` triển khai các giao thức: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (và `FromStr` cho mọi kiểu nguyên thủy thông qua `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Khởi tạo {#construction}

```verum
let s: Text = "hello";                 // literal tĩnh (cap = 0)
let s2 = Text.new();                   // rỗng
let s3 = Text.with_capacity(64);       // cấp phát trước; len() == 0
let s4 = Text.try_with_capacity(1024); // phiên bản có thể thất bại
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // bí danh cho from_utf8 (bí danh tương thích)
let s6 = Text.from_utf8_lossy(bytes);  // thay thế UTF-8 lỗi bằng U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD cho các surrogate không ghép cặp
let s9 = Text.from_char('A');          // Text một ký tự
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // literal định dạng
```

### Độ dài & Dung lượng {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` đếm số byte UTF-8 đã khởi tạo, bao gồm cả các byte NUL nhúng bên trong.
`char_count()` đếm số giá trị vô hướng Unicode (Unicode scalar values). `as_bytes()` mượn các byte đã khởi tạo.
Dung lượng dự phòng và ký tự kết thúc NUL ở cuối nằm ngoài góc nhìn đó.

#### Theo dõi dung lượng {#capacity-tracking}

`capacity()` là số lượng byte mà vùng lưu trữ hiện tại có thể chứa. Một giá trị văn bản
cố định báo cáo độ dài byte của chính nó. `Text.with_capacity(n)` tạo ra văn bản rỗng
với không gian cho ít nhất `n` byte khi `n` dương. Các yêu cầu không dương
tạo ra văn bản rỗng với dung lượng bằng không.

Việc nối thêm vượt quá dung lượng đã đặt trước sẽ mở rộng chính giá trị văn bản đó. Ví dụ,
đẩy các byte của `a` và `b` vào `Text.with_capacity(1)` sẽ để lại
giá trị bằng `"ab"` với độ dài byte là hai.

`Text.try_with_capacity(n)` báo cáo lỗi cấp phát thông qua `AllocError`.
Khi việc thêm ký tự kết thúc gây tràn số, nó trả về
`AllocError.CapacityOverflow { requested: n }` trước khi cấp phát.
`Text.with_capacity(n)` sẽ panic khi cấp phát thất bại.

Một bản sao sở hữu (owned copy) giữ nguyên các byte đã khởi tạo. Dung lượng dự phòng thuộc về
bộ đệm cụ thể đó. Hãy dùng `reserve` trên bản sao khi nó cần thêm chỗ cho các byte mới.

Phép sao chép ở tầng mã gốc (native) giả định một bản ghi `Text` và bộ đệm nền đang sống và hợp lệ; nó
không xác thực các con trỏ `unsafe` tùy ý. Các biến cục bộ và tham số sở hữu
sử dụng cơ chế dọn dẹp theo kiểu với quyền sở hữu lưu trữ được cung cấp bởi thao tác cấp phát.
Phép gán vào các biến cục bộ và trường bản ghi sở hữu sẽ giải phóng vùng lưu trữ trước đó của chúng; các byte literal dùng chung trong pool
vẫn tiếp tục được chia sẻ. Việc thu hồi hoàn toàn trên mọi container và các lối thoát ngoại lệ
hiện vẫn chưa được xác minh. Xem
[sao chép các giá trị sở hữu](../language/references.md#copying-owned-values).

### Đánh chỉ mục (theo byte và theo ký tự) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // byte thô
s.char_at(byte_idx)  -> Maybe<Char>            // ký tự bắt đầu tại byte_idx
s.nth_char(n)        -> Maybe<Char>            // giá trị vô hướng Unicode thứ n
s.byte_index_of_char(n) -> Maybe<Int>          // độ lệch byte của ký tự thứ n
s.is_char_boundary(idx) -> Bool                // điểm tách byte an toàn
```

`Text` **không** được đánh chỉ mục theo ký tự — `s[i]` sẽ gây mơ hồ trên UTF-8
và được chủ ý không cung cấp.

### Duyệt lặp {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (tách theo '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — xem bên dưới
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — xem bên dưới
s.to_chars()     -> List<Char>     // phím tắt thu thập thành danh sách, HIỆN THỰC HÓA (MATERIALISED)
```

Danh sách chứa một phần tử cho mỗi giá trị vô hướng Unicode, theo đúng thứ tự nguồn. Ví dụ, `"Aλ🙂".to_chars()` trả về `['A', 'λ', '🙂']`. Văn bản rỗng tạo ra một danh sách rỗng.

:::danger{title="matches và match_indices trả về RỖNG ở Tầng 0"}
Đã kiểm tra, và đây là một kết quả sai thay vì gây sập chương trình:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // chạy không lần nào
```

Khi điều khiển trình lặp (iterator) thủ công, lời gọi `next()` đầu tiên đã trả về
`Maybe.None`, trong khi hai bước mà phần thân của nó thực hiện — `slice` rồi
`find` — đều thành công khi viết trực tiếp tại vị trí gọi trong cùng một
chương trình. Vì vậy bên gọi đang đếm số lần xuất hiện sẽ nhận về giá trị không và tiếp tục chạy.

Hãy sử dụng `find` trong một vòng lặp, dịch chuyển qua từng kết quả khớp, cho đến khi lỗi này được khắc phục.
:::

`lines`, `matches` và `match_indices` trả về `Text` SỞ HỮU (OWNED), không phải `&Text` —
`Lines.next` trả về `Maybe<Text>`. Mỗi dòng là một lần cấp phát mới, nên
việc tách một tệp lớn thành các dòng sẽ tốn lại chi phí bộ nhớ tương đương cả tệp.
Receiver là `&self` và tiếp tục được mượn trong suốt vòng đời của trình lặp; chính
CÁC PHẦN TỬ mới là thứ được sở hữu.

Bốn kiểu trình lặp cốt lõi (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
triển khai `Iterator`, `IntoIterator`, và `FusedIterator`; `TextMatches`
và `TextMatchIndices` triển khai `Iterator` và `IntoIterator`.

### Cắt lát (Slicing) {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // dải byte
s.substring(start_byte, end_byte) -> Text      // dải byte (ủy quyền cho slice)
s.split_at(mid: Int) -> (Text, Text)           // tách theo byte
```

`slice(start_byte, end_byte)` kiểm tra tính hợp lệ của cả dải byte (`0 <= start <= end <= s.len()`) lẫn ranh giới ký tự UTF-8 ở cả hai đầu mút, gây panic nếu một trong hai chỉ số nằm ngoài biên hoặc rơi vào giữa một điểm mã đa byte:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Vị từ (Predicates) {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // mọi ký tự đều is_numeric
s.is_alphabetic() -> Bool              // mọi ký tự đều is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // mọi ký tự đều is_whitespace; "" → false
s.is_blank() -> Bool                   // rỗng hoặc chỉ chứa khoảng trắng
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Tìm kiếm {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // chỉ số byte đầu tiên (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // chỉ số byte cuối cùng
s.find_char(ch: Char) -> Maybe<Int>            // byte đầu tiên của ký tự
s.index_of(needle: &Text) -> Maybe<Int>        // bí danh của find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // đếm số lần khớp không chồng lấn
s.count_matches(pattern: &Text) -> Int         // bí danh của count
```

### Tách chuỗi {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // các phần theo thứ tự TỪ PHẢI SANG TRÁI
s.rsplitn(n: Int, sep: &Text) -> List<Text> // từ phải sang trái; phần dư chưa tách
                                            //   là phần tử CUỐI CÙNG
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // giữ lại dấu phân tách
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // bí danh của split_whitespace
s.lines() -> Lines
```

> **Hợp đồng thứ tự của `rsplit`.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]` và
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — thứ tự từ phải sang trái
> theo chuẩn công nghiệp, được ghim bởi các kiểm thử `regression_z_rsplit*`
> trong `core-tests/text/text/regression_test.vr`.

### Cắt tỉa & Gọt bỏ {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // một Char đơn lẻ không cấp phát Text 1 ký tự
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(phần_còn_lại) nếu khớp, ngược lại None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // phần còn lại nếu khớp, ngược lại self
s.remove_suffix(suffix: &Text) -> Text
```

### Chuyển đổi kiểu chữ hoa/thường {#case-conversion}

```verum
s.to_uppercase() -> Text                       // đầy đủ Unicode
s.to_lowercase() -> Text
s.to_upper() -> Text                           // bí danh
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // nhanh hơn; chỉ ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // viết hoa ký tự đầu tiên
s.to_title_case() -> Text                      // viết hoa mọi từ
s.swapcase() -> Text                           // hoa↔thường
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // tại chỗ, &mut self
s.make_ascii_lowercase()
```

> **Chuyển đổi hoa/thường tại chỗ.** `make_ascii_*` được triển khai bằng cách
> dựng lại và gán (`*self = self.to_ascii_*()`), hoạt động đúng đắn
> cho mọi dạng `Text` (giá trị SSO nội tuyến, literal tĩnh, bản ghi heap).
> Mức độ bao phủ phân biệt từng cách biểu diễn thông qua
> `regression_z_make_ascii_*` (một bộ bảo vệ cho mỗi lớp biểu diễn).

### Thay thế {#replacement}

`Text.replace` tìm kiếm từ trái sang phải và nhảy qua từng kết quả khớp.
Ví dụ, `"ababa".replace(&"aba", &"X")` trả về `"Xba"`. Một mẫu rỗng
sẽ giữ nguyên đầu vào. Nếu bộ cấp phát từ chối kích thước của
văn bản thay thế, lời gọi sẽ phát sinh lỗi panic cấp phát.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // mọi kết quả khớp
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Biến đổi (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Nối thêm các chữ số thập phân có dấu vào bộ đệm hiện tại. |
| `s.push_byte(b: Byte)` | giả định ngữ cảnh UTF-8 hợp lệ |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### Đệm lề & Căn giữa {#padding-centering}

`pad_left`, `pad_right` và `pad_center` đo độ rộng theo số giá trị vô hướng
Unicode. Mỗi vị trí đệm chứa một `Char` hoàn chỉnh. Đệm `é7` ở phía
bên trái tới độ rộng bốn bằng ký tự `界` sẽ tạo ra `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // căn phải, đệm ở bên trái
s.pad_right(width: Int, fill: Char) -> Text    // căn trái, đệm ở bên phải
s.pad_start(width: Int, fill: Char) -> Text    // bí danh cho pad_left
s.pad_end(width: Int, fill: Char) -> Text      // bí danh cho pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // đệm số không cho giá trị số
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size dấu cách
```

### Nối / Ghép / Lặp / Đảo ngược {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // theo giá trị vô hướng Unicode
```

### Phân tích cú pháp & Chuyển đổi {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // panic khi không hợp lệ
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // tiêu thụ giá trị
s.encode_utf16() -> List<Int>
```

`parse_float()` chấp nhận một số thập phân có dấu đầy đủ kèm dấu chấm và phần mũ
tùy chọn. Nó làm tròn về giá trị binary64 gần nhất, chọn phần định trị chẵn
tại điểm giữa chính xác. Ví dụ, `"0.75"` được biểu diễn
chính xác và `"5e-324"` làm tròn về số chuẩn hóa dưới (subnormal) dương nhỏ nhất. Các giá trị
vượt quá ngưỡng tràn sẽ làm tròn thành vô cực có dấu.

`to_float()` đọc phần tiền tố thập phân sau các khoảng trắng dẫn đầu. Ví dụ,
`"  +.75tail".to_float()` trả về `0.75`. Cùng đầu vào đó sẽ trả về
`ParseError` khi gọi `parse_float()`.

`FromStr` được triển khai cho `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool`, và chính `Text` (`Int64`/`ISize`, `USize`, và `Float64`
kế thừa `FromStr` thông qua các bí danh nhất quán giao thức `Int`,
`UInt64`, và `Float`).

### Xây dựng (gia tăng) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // thông qua AddAssign

// Nối chuỗi cường độ cao: ưu tiên TextBuilder (xem bên dưới)
```

### Bẫy thường gặp {#pitfalls}

- **chỉ số byte ≠ chỉ số ký tự** — `s.find(&"…") -> Maybe<Int>` trả về
  độ lệch byte. Cắt lát theo độ lệch ký tự đòi hỏi `byte_index_of_char`
  hoặc `char_indices()`.
- **Vùng nhớ literal được chia sẻ** — `truncate` tạo vùng lưu trữ sở hữu trước khi
  rút ngắn một giá trị được nâng đỡ bởi literal. Nó bảo toàn ranh giới ký tự UTF-8
  và từ chối độ dài âm. `clear` sử dụng cùng thao tác cắt ngắn này.
- **Chèn / lấy phần tử trên `Text` khả biến** — các phương thức chèn và xóa ký tự
  liên quan đến giải tham chiếu `&mut Char` hiện có hạn chế đã biết
  trên một số đường dẫn điều phối; hãy ưu tiên `TextBuilder` hoặc dựng chuỗi dựa trên lát cắt
  khi xây dựng chuỗi gia tăng.

### Các kiểu lỗi {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // triển khai Display, Debug, Eq
public type Utf16Error is { index: Int };              // triển khai Display, Debug, Eq
public type ParseError is { public message: Text };    // triển khai Display, Debug, Eq
```

---

## `Char` {#char}

`Char` là một giá trị vô hướng Unicode (lên tới `U+10FFFF`, loại trừ
các điểm mã surrogate).

### Phân loại ASCII {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Phân loại Unicode {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Chuyển đổi {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // đầy đủ Unicode
c.make_ascii_uppercase()                                        // &mut self, tại chỗ
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### Mã hóa UTF-8 / UTF-16 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3, hoặc 4
c.len_utf16() -> Int                 // 1 hoặc 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // trả về số byte đã ghi
c.encode_utf16(buf: &mut [Int])  -> Int     // trả về số đơn vị mã đã ghi
```

### Danh mục Unicode {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` trả về một trong 30 danh mục được định nghĩa bởi Unicode 17.0.
Ví dụ, `'ǅ'` là một chữ cái viết hoa đầu từ (`GeneralCategory.Lt`), và `'Ⅻ'` là một
chữ số dạng chữ (`GeneralCategory.Nl`). Danh mục `Cs` mô tả các điểm mã
surrogate, vốn nằm ngoài phạm vi các giá trị `Char` hợp lệ.
[Dữ liệu Unicode General_Category](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Chữ cái (Letter)
    | Mn | Mc | Me                                // Dấu kết hợp (Mark)
    | Nd | Nl | No                                // Số (Number)
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Dấu câu (Punctuation)
    | Sm | Sc | Sk | So                           // Ký hiệu (Symbol)
    | Zs | Zl | Zp                                // Dấu phân cách (Separator)
    | Cc | Cf | Cs | Co | Cn;                     // Khác (Other)
```

Các vị từ theo nhóm (`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. Triển khai `Debug`.

### `CharPattern` — giao thức vị từ ký tự {#charpattern-character-predicate-protocol}

`CharPattern` được triển khai bởi `Char` (khớp chính nó), `fn(Char) -> Bool`
(vị từ tùy ý), `AnyChar` (tạo từ `char_any_of(&[c1, c2, ...])`),
và `CharRange` (tạo từ `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // bí danh
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Kiểm thử từng ký tự riêng lẻ bằng CharPattern:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches nhận &Text; hãy dùng trim_matches_char cho một Char đơn lẻ:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## Chuỗi định dạng — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Định dạng Debug
let hex = f"{byte:02X}";                 // Hệ thập lục phân chữ hoa 2 ký tự
let pct = f"{ratio:.2%}";                // Phần trăm 2 chữ số thập phân
let pad = f"{name:>20}";                 // Căn phải độ rộng 20
let lz  = f"{n:05}";                     // Đệm số 0 độ rộng 5
```

### Văn phạm đặc tả định dạng {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Trường | Giá trị |
|---|---|
| `fill` | ký tự bất kỳ (mặc định: dấu cách) |
| `align` | `<` trái, `>` phải, `^` giữa |
| `sign` | `+` luôn hiện, `-` chỉ khi âm (mặc định), dấu cách để chừa một khoảng trắng dẫn đầu |
| `#` | dạng thay thế (`0x` cho hex, `0b` cho nhị phân, ...) |
| `0` | đệm số 0 cho các giá trị số |
| `width` | số nguyên; hoặc `*` để đọc từ đối số tiếp theo |
| `precision` | số nguyên; kiểm soát chữ số thập phân của số thực / cắt ngắn chuỗi |
| `type` | `?` Debug, `x`/`X` thập lục phân, `o` bát phân, `b` nhị phân, `e`/`E` khoa học, `%` phần trăm |

### Ví dụ {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // cắt ngắn còn 5 ký tự
```

---

## Định dạng {#formatting-write}

:::note{title="Giao thức bộ nhận byte Write"}
`core.text.format` không định nghĩa một giao thức `Write` riêng — [`core.io.protocols.Write`](/vi/docs/stdlib/io) là giao thức bộ nhận byte duy nhất trên toàn thư viện chuẩn. `core.text.format` cung cấp `WriteError` / `WriteErrorKind`, tái xuất các kiểu định dạng chuẩn tắc từ `core.base.protocols`, và định nghĩa các giao thức định dạng số chuyên biệt cùng các hàm trợ giúp in.
:::

### `WriteError` & `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` và `WriteError.buffer_full()` là các hàm tạo công khai.
`WriteErrorKind` và `WriteError` đều triển khai `PartialEq`, `Eq`, `Display`, và `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // mặc định Left
public type Sign is Minus | Plus | Space;                 // mặc định Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| Thao tác | Kết quả |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Căn trái, đệm dấu cách, dấu trừ cho số âm và đầu ra số nguyên thập phân. |
| `spec.with_width(w)` | Thiết lập độ rộng trường tối thiểu. |
| `spec.with_precision(p)` | Thiết lập độ chính xác. |
| `spec.with_align(a)` | Chọn căn trái, phải hoặc giữa. |
| `spec.with_fill(c)` | Chọn ký tự đệm. |
| `spec.zero_padded()` | Chọn căn phải và đệm bằng số không. |
| `spec.with_type(t)` | Chọn cơ số nguyên với `'b'`, `'o'`, `'x'` hoặc `'X'`. |
| `spec.alternate_form()` | Bao gồm tiền tố cơ số, kể cả cho số không. |

Mỗi phương thức xây dựng đều trả về đặc tả đã cập nhật. Ví dụ, một trình định dạng dùng
`FormatSpec.new().with_type('x').alternate_form()` sẽ ghi `0x0` cho số không và
`-0x8000000000000000` cho `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Receiver trong mọi phần triển khai `Display` / `Debug` (`TextFormatter` là bí danh cho `Formatter`, được định nghĩa trong `core.base.protocols` và tái xuất bởi `core.text.format`). `Formatter` cung cấp các phương thức ghi nội tại (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), các hàm truy cập đặc tả (`width`, `precision`, `align`, `fill`, `alternate`), và các trình xây dựng debug có cấu trúc (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`).

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Các giao thức định dạng chuyên biệt {#specialized-formatting-protocols}

`core.text.format` định nghĩa sáu giao thức định dạng chuyên biệt cho các biểu diễn số thay thế:

| Giao thức | Đặc tả định dạng | Phương thức | Triển khai tích hợp |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

Các hàm định dạng tiện ích trong `core.text.format`:

```verum
int_to_text(n: Int) -> Text                      // thập phân; xử lý an toàn Int.MIN
int_to_text_radix(n: Int, radix: Int) -> Text    // cơ số 2..=36, chữ số viết thường
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // độ chính xác mặc định 6
format_upper_exp(value: &Float) -> Text          // độ chính xác mặc định 6
```

### Trình trợ giúp Debug {#debug-helpers}

Một trình xây dựng (builder) mượn đích ghi của nó cho đến khi việc định dạng hoàn tất. Dùng `field` cho
struct hoặc tuple, `entry` cho danh sách hoặc ánh xạ (map), và `finish()` để ghi
biểu diễn đầu ra. Thứ tự thành phần là thứ tự mà bạn đã thêm các giá trị.

| Trình xây dựng | Thành phần | Đầu ra ví dụ |
|---|---|---|
| `DebugStruct` | Các trường có nhãn | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Các trường theo vị trí | `Pair(12, 7)` |
| `DebugList` | Các giá trị | `[start, a, bc]` |
| `DebugMap` | Các cặp khóa/giá trị | `{left: 1, right: 2}` |

Ví dụ, một hàm có thể nhận một trình xây dựng tuple khả biến và định dạng cả hai
tọa độ thông qua các triển khai `Debug` của chúng.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Tạo trình xây dựng bằng `let mut fields = out.debug_tuple("Pair")`, sau đó truyền
`&mut fields` và hai tọa độ vào `pair_fields`.

`DebugList.entries` chấp nhận một `Iterator` có phần tử triển khai `Debug`.
Các trình xây dựng ánh xạ định dạng từng khóa trước giá trị của nó. Khi một thành phần trả về
`FormatError`, trình xây dựng bảo toàn lỗi đó, bỏ qua các thành phần tiếp theo
và trả lỗi về từ `finish()`. Đích ghi giữ nguyên văn bản trước đó của nó.
Khi thành công, trình định dạng đích sẽ áp dụng đặc tả định dạng đang hoạt động của nó
cho từng thành phần mà nó ghi ra.

### Các hàm in (yêu cầu `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // thuần túy
format_debug_text(s: &Text) -> Text                   // thuần túy; Text được trích dẫn/thoát ký tự
format_display<T: Display>(value: &T) -> Text         // thuần túy
dbg<T: Debug>(value: T) -> T                          // in ra stderr, truyền qua giá trị
```

`FmtResult` là `Result<(), FormatError>` — kiểu trả về chuẩn tắc của
`Display.fmt` và `Debug.fmt_debug`.

### Các hằng số mô-đun và `core.text.prelude` {#module-constants-and-core-text-prelude}

Được định nghĩa trong `core/text/mod.vr`:

```verum
public const SSO_CAPACITY: Int = 23;                // dung lượng byte chuỗi ngắn nội tuyến
public const MAX_UTF8_BYTES: Int = 4;               // số byte UTF-8 tối đa cho mỗi Char
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

Đối với các tệp thực hiện nhiều thao tác định dạng và xuất ra stdout/stderr, `mount core.text.prelude.*;` sẽ đưa `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter`, và `FormatSpec` vào phạm vi chỉ với một câu lệnh `mount`.

---

## Biểu thức chính quy (Regex) {#regex}

`Regex.new(pattern)` biên dịch một mẫu một lần. Nó trả về `Result<Regex, RegexError>`. Một lỗi phân tích cú pháp báo cáo độ lệch byte nơi quá trình phân tích dừng lại. Hãy giữ lại giá trị `Regex` để tìm kiếm trên nhiều văn bản hoặc áp dụng nhiều thao tác lên cùng một văn bản.

| Phương thức | Kết quả | Ý nghĩa |
|--------|--------|---------|
| `is_match(text)` | `Bool` | Có tồn tại kết quả khớp hay không |
| `find(text)` | `Maybe<Text>` | Kết quả khớp đầu tiên |
| `find_all(text)` | `List<Text>` | Mọi kết quả khớp không chồng lấn |
| `replace(text, replacement)` | `Text` | Thay thế kết quả khớp đầu tiên |
| `replace_all(text, replacement)` | `Text` | Thay thế mọi kết quả khớp |
| `split(text)` | `List<Text>` | Các đoạn văn bản nằm giữa các kết quả khớp |
| `captures(text)` | `Maybe<List<Text>>` | Toàn bộ kết quả khớp theo sau bởi các nhóm bắt được đánh số |
| `as_str()` | `Text` | Mẫu ban đầu |

### Bộ máy thực thi {#engine}

Cả bảy thao tác đối khớp đều mượn cùng một chương trình đã biên dịch. [Trình đối khớp được viết bằng Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Trình đối khớp hỗ trợ các cấu trúc sau.

| Tính năng | Ghi chú |
|---------|-------|
| literal, `\.` `\$` `\\` `\n` `\t` `\r` | các literal đã thoát |
| `[a-z]`, `[^…]` | các dải + ký tự thoát trong lớp |
| `\d \w \s` / `\D \W \S` | ngữ nghĩa ASCII |
| `.` | bất kỳ byte nào trừ `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | tham lam (greedy), áp dụng cho MỌI nguyên tử bao gồm cả nhóm |
| `(…)` | bắt nhóm theo vị trí; lượng từ trên nhóm dùng phần bắt của lần lặp cuối |
| `a\|b` (cấp cao nhất và trong nhóm) | luân phiên ưu tiên bên trái trước |
| `^` `$` | neo đầu/cuối |

Trình đối khớp sử dụng quay lui (backtracking). Các phép lặp mơ hồ có thể tiêu tốn thời gian hàm mũ theo độ dài đầu vào.

### Cú pháp thay thế {#replacement-syntax}

Cả hai phương thức thay thế đều đọc `$0` là toàn bộ kết quả khớp, `$1`, `$2`, và các số tiếp theo là các nhóm bắt, và `$$` là một dấu đô la nguyên văn. Chúng tiêu thụ toàn bộ các chữ số thập phân liên tiếp trong một số hiệu nhóm. Một nhóm bị thiếu hoặc không tham gia vào kết quả khớp sẽ đóng góp một chuỗi rỗng. Dấu đô la theo sau bởi văn bản thông thường, chẳng hạn `$x`, được giữ nguyên văn.

### Nhóm bắt (Capture groups) {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

Một nhóm không tham gia vào quá trình khớp sẽ đóng góp một chuỗi rỗng.

---

## Literal có thẻ (Tagged literals) {#tagged-literals}

Các trình xác thực thời gian biên dịch và thời gian chạy cho chuỗi literal có thẻ.
Các thẻ được nhận diện (mỗi thẻ biên dịch thành một phép kiểm tra thời gian chạy
`validate_<tag>(literal_text)`; panic khi `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (mặc định thoát ký tự)
url#"https://example.com/search?q=${q}"        // → Url (đã mã hóa URL)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Trình xác thực thời gian chạy {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // phải bắt đầu bằng { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // phải bắt đầu bằng SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (không phân biệt hoa thường);
public fn validate_uri(s: Text)  -> Bool   // phải chứa ://;
```

Các trình xác thực này là những phép kiểm tra **hình dạng cấu trúc**, không phải trình phân tích cú pháp đầy đủ —
chúng từ chối đầu vào sai dạng rõ rệt nhưng không đảm bảo
tính hợp lệ cú pháp. Để xác thực đầy đủ, hãy đưa giá trị qua một
trình phân tích cú pháp chuyên dụng (`json.parse(&t)`, `sql.parse(&t)`, ...).

Các thẻ không xác định sẽ trở thành thẻ do người dùng định nghĩa thông qua `@meta_macro` — xem
[siêu lập trình (metaprogramming)](/vi/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Xây dựng văn bản gia tăng mà không cần cấp phát lặp đi lặp lại. Được nâng đỡ bởi một
bộ đệm `Text` đơn lẻ tăng trưởng dần; chi phí khấu hao O(1) cho mỗi byte.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // nối thêm '\n'

let s = b.build();                       // nhân bản bộ đệm (có thể tái sử dụng builder)
let s2 = b.into_text();                  // tiêu thụ builder
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // nối thêm text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // nhân bản
b.into_text() -> Text                      // tiêu thụ
b.clone()     -> TextBuilder
```

Triển khai `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## So sánh gập chữ hoa/thường {#case-folded-comparison}

Gập chữ hoa/thường trên tập con ASCII — khớp với ngữ nghĩa đối chiếu `NOCASE`
được ghi nhận của SQLite. Các byte không phải ASCII đi qua nguyên vẹn; để gập chữ hoa/thường
Unicode đầy đủ (`CaseFolding.txt`, trạng thái = C+S+T), hãy chủ động dùng
gói `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Gập chữ hoa/thường
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// So sánh — không cấp phát; không phân biệt hoa thường theo từng byte
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Hàm | Hành vi |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; giữ nguyên các ký tự khác |
| `fold_byte_ascii(b)` | Biến thể byte — bên gọi đã kiểm tra trước là ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Chuyển chữ thường ASCII toàn chuỗi; ký tự ngoài ASCII không đổi |
| `compare_ascii_nocase(a, b)` | `Ordering` — so sánh từ điển trên các byte đã gập |
| `equal_ascii_nocase(a, b)` | Bằng nhau boolean, thoát sớm |

Được sử dụng bởi `core.database.sqlite.native.l2_record.collation.NOCASE`,
là phép đối chiếu mà cổng SQLite gốc cung cấp sẵn ngay khi dùng.

---

## Biểu diễn văn bản số học {#numeric-text-representations}

Năm mô-đun con dưới `core.text.numeric` (xem [`core.text.numeric`](./decimal.md) để biết tài liệu tham chiếu đầy đủ):

| Mô-đun | Kiểu | Mục đích |
|---|---|---|
| `decimal` | `Decimal` *(riêng tư `coefficient`, `scale`)* | Độ chính xác cố định (scale 0..=18, hệ số `Int` 64-bit có dấu). Bộ giải mã PG `NUMERIC`. Khối lượng công việc tài chính. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Số nguyên có dấu độ chính xác tùy ý (các đoạn cơ số `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal` *(riêng tư `coefficient`, `scale`)* | Người anh em của Decimal với hệ số BigInt. Scale lên tới 1024. |
| `rational` | `Rational` *(riêng tư `numerator`, `denominator`)* | Số học hữu tỷ chính xác ở dạng rút gọn chuẩn tắc (GCD Euclid). |
| `modular` | (các hàm tự do) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

Mức độ bao phủ giao thức chuẩn trên `core.text.numeric`:

- `Decimal` triển khai `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` và `Ord`.
- `RoundingMode` triển khai `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` và `Eq`.
- `BigInt`, `BigDecimal` và `Rational` mỗi kiểu đều triển khai `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` và `Ord`.
- Cả năm kiểu lỗi (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) đều triển khai `Clone`, `Display`, `Debug`, `PartialEq` và `Eq`.

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode` là `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` là một trong các biến thể:
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

Các hằng số: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
Phép nhân sử dụng thuật toán phổ thông O(N×M); phép chia sử dụng Thuật toán D của Knuth.

### `BigDecimal` {#bigdecimal}

Cùng bề mặt API như `Decimal` nhưng với hệ số `BigInt`. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Số học hữu tỷ chính xác. Luôn ở dạng chuẩn tắc (rút gọn theo ước chung lớn nhất). API bao gồm
`add` / `sub` / `mul` / `div` / `reciprocal` cùng với `parse_rational`.

### `modular` {#modular}

Các hàm tự do về lý thuyết số trên `BigInt`:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) với a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Ghi chú triển khai {#implementation-notes}

- **Lưu trữ**: trình thông dịch có thể mã hóa trực tiếp tối đa sáu byte UTF-8 trong
  một giá trị. Các giá trị lớn hơn sử dụng bộ mô tả và vùng lưu trữ byte. Vùng lưu trữ gốc (native)
  có cách biểu diễn riêng; không bố cục nào là một ABI cấp mã nguồn khả chuyển.
- **Giải mã UTF-8.** Khi thất bại, `from_utf8` trả về `Utf8Error` có
  `valid_up_to()` cho biết độ dài theo byte của tiền tố hợp lệ.
  `from_utf8_lossy` phát ra một ký tự U+FFFD cho mỗi phần con cực đại của một chuỗi
  sai định dạng. Ví dụ, `E2 82 41` giải mã thành `�A`, và `FF FF` giải mã thành
  `��`. Phương thức công khai `push_byte` kỳ vọng bên gọi tự bảo toàn UTF-8
  hợp lệ. Hãy dùng một tập hợp byte cho đầu vào tùy ý.
  [Chuẩn Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` so với `Text`**: `&Text` là dạng mượn (chi phí truyền thấp);
  `Text` là dạng sở hữu. Các giao thức như `AsRef<Text>` cho phép hầu hết API nhận một trong hai dạng.
- **Chi phí nối chuỗi**: `s + &t` cấp phát một `Text` mới. Đối với việc xây dựng chuỗi
  cường độ cao, hãy dùng `TextBuilder`.

## Ví dụ — bộ đếm tần suất từ {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## Tuân thủ và các hạn chế đã biết {#conformance-defects}

Bộ kiểm thử `core-tests/text/` ghim hợp đồng trên từng mô-đun con:

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ & ghi chú hiện tại |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — việc phân giải tên theo phạm vi `mount` cho `core.text.ParseError` so với `core.cli.error.ParseError` vẫn còn hạn chế trong mã người dùng AOT. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — các phép phân loại và mã hóa Unicode cốt lõi đạt dưới trình thông dịch; các hồi quy trường hợp biên nhỏ vẫn đang được theo dõi. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — gập chữ hoa/thường chỉ ASCII (ngữ nghĩa SQLite `NOCASE`; các byte không phải ASCII đi qua nguyên vẹn) đạt dưới trình thông dịch. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — xây dựng văn bản gia tăng đạt dưới trình thông dịch. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — sử dụng các gắn kết giải tham chiếu cục bộ tường minh cho các hàm trợ giúp định dạng `&Primitive` (xem bên dưới). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — biên dịch, tìm kiếm, bắt nhóm, tách chuỗi và thay thế regex thuần Verum đạt dưới trình thông dịch. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — các trình xác thực cấu trúc cho literal có thẻ JSON, SQL và URI đạt dưới trình thông dịch. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — phép phủ định số học và các phép toán phụ thuộc vẫn ở trạng thái một phần. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — số học số nguyên độ chính xác tùy ý đạt dưới trình thông dịch. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — các hàm tạo và bộ bảo vệ dấu đạt; phép cộng và phép nhân vẫn ở trạng thái một phần. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — số học hữu tỷ rút gọn chính xác đạt dưới trình thông dịch. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — GCD, lũy thừa/nghịch đảo/căn bậc hai mô-đun, tính nguyên tố và định lý số dư Trung Hoa (CRT) đạt dưới trình thông dịch. |

### Các hạn chế chính của trình biên dịch và thời gian chạy {#highest-leverage-open-defects}

Hai hạn chế cấp trình biên dịch ảnh hưởng đến người dùng `core.text` ở tuyến dưới:

| Khu vực | Hạn chế hiện tại |
|---|---|
| Phân giải tên theo phạm vi `mount` ở AOT | Trong các bản dựng AOT gốc, `ParseError` không đủ định danh trong mã người dùng có thể xung đột giữa `core.text.ParseError` và `core.cli.error.ParseError`; hãy chỉ rõ đường dẫn đầy đủ khi cả hai mô-đun cùng được `mount`. |
| Tự động giải tham chiếu trên kiểu nguyên thủy | Việc gọi một phương thức nhận giá trị trực tiếp trên tham số `&Primitive` (`value.to_hex()`) có thể truyền các bit tham chiếu thay vì giá trị vô hướng đã giải tham chiếu; `core.text.format` tránh điều này thông qua các gắn kết giải tham chiếu cục bộ tường minh. |

#### Hợp đồng định dạng {#formatting-contract}

Các hàm tự do của thư viện chuẩn có dạng `public fn f(value: &Primitive)` mà
gọi một phương thức nhận giá trị `self` trên `value` phải hiện thực hóa phép giải tham chiếu thông qua một
gắn kết cục bộ:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // hiện thực hóa vào một thanh ghi Int mới
    v.to_hex()
}
```

Việc gọi trực tiếp `value.to_hex()` sẽ truyền thanh ghi tham chiếu CBGR (tham chiếu thế hệ dựa trên quyền năng) thay vì
giá trị `Int` đã giải tham chiếu, và `(*value).to_hex()` bị gập ngược lại thành
cùng dạng điều phối đó trong trình thông dịch. Việc hiện thực hóa `let v: Int = *value;`
đảm bảo giá trị vô hướng được truyền đi sạch sẽ (cùng mẫu được sử dụng bởi
`format_lower_exp` và `format_upper_exp` thông qua `float_to_exp(*value, 6, false)`).

#### Hợp đồng điều phối phương thức nguyên thủy {#architectural-rule-pinned-by-the-b-close}

Các kiểu nguyên thủy dùng chung một loại thời gian chạy NaN-boxed nền tảng (`Char → Int`,
`Byte → Int`, `Float32 → Float`) đòi hỏi các trình xử lý điều phối phương thức tường minh cho
các phương thức có đối số `&mut` mà hạ cấp `@intrinsic("...")` của chúng không kích hoạt tại
các điểm gọi phương thức thông thường của người dùng (chẳng hạn `ch.encode_utf8(...)`), bởi vì
việc điều phối phương thức động phân khóa dựa trên loại thời gian chạy của receiver.

## Xem thêm {#see-also}

- [`base`](/vi/docs/stdlib/base) — các giao thức `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/vi/docs/stdlib/io) — `Read` / `Write` cho vào/ra văn bản dạng luồng.
- [`collections`](/vi/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Ngôn ngữ → kiểu tinh chỉnh](/vi/docs/language/refinement-types) — ví dụ: `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
