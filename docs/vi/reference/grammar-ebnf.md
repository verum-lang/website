---
sidebar_position: 1
title: "Ngữ pháp (EBNF)"
description: "Ngữ pháp từ vựng và cú pháp đầy đủ của Verum — đặc tả chính thức có hiệu lực chuẩn mực."
locale: "vi"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/vi/docs/reference/grammar-ebnf"
---

# Ngữ pháp — EBNF {#grammar-ebnf}

Ngữ pháp hình thức (`grammar/verum.ebnf`) định nghĩa toàn bộ cú pháp bề mặt
của Verum; mọi bộ phân tích cú pháp, tích hợp IDE và công cụ chứng minh trong
dự án đều tuân thủ đặc tả này.

:::info{title="Đặc tả chính thức"}
Phiên bản 3.0 — Đặc tả Ngữ pháp Hình thức.
Mọi bộ phân tích cú pháp, công cụ IDE và công cụ chứng minh đều tuân thủ `grammar/verum.ebnf`.
:::

## Bắt đầu nhanh {#quick-start}

Xem các quy tắc sản xuất EBNF cốt lõi của Verum (kiểu tổng `type ... is`, biểu thức `match`,
chuỗi định dạng `f"..."`, và `fn main()`) hoạt động cùng nhau trong một tệp:

```verum
type TokenKind is Ident(Text) | Number(Int);

fn format_tok(tok: &TokenKind) -> Text {
    match tok {
        TokenKind.Ident(name) => f"ident:{name}",
        TokenKind.Number(n) => f"num:{n}",
    }
}

fn main() {
    let a = TokenKind.Ident("main");
    let b = TokenKind.Number(42);
    assert_eq(format_tok(&a), "ident:main");
    assert_eq(format_tok(&b), "num:42");
    print(f"grammar-ebnf ok: {format_tok(&a)}, {format_tok(&b)}");
}
```

## Quy ước đọc {#reading-conventions}

Ngữ pháp sử dụng **EBNF theo chuẩn ISO** với các siêu ký hiệu sau:

| Ký hiệu | Ý nghĩa |
|---|---|
| `=` | định nghĩa quy tắc |
| `,` | nối chuỗi (concatenation) |
| `\|` | lựa chọn (alternation) |
| `[...]` | tùy chọn (không hoặc một lần) |
| `{...}` | lặp lại (không hoặc nhiều lần) |
| `(...)` | gom nhóm |
| `'literal'` hoặc `"literal"` | ký hiệu kết thúc (terminal) |
| `..` | khoảng ký tự (ví dụ: `'a'..'z'`) |
| `(* ... *)` | chú thích trong mã nguồn |
| `epsilon` | sản xuất rỗng |

Tên quy tắc được viết theo kiểu **`snake_case`**. Các ký hiệu kết thúc được đặt trong dấu nháy.

## Các nguyên lý thiết kế được mã hóa trong ngữ pháp {#design-principles-encoded-in-the-grammar}

Mỗi quy tắc sản xuất đều phản ánh một quyết định ngôn ngữ có chủ đích. Có sáu nguyên lý xuyên suốt:

1. **Tập từ khóa dành riêng cốt lõi tối giản** — `let`, `fn` và `is` là 3 từ khóa
   dành riêng cốt lõi, cùng với 51 token bổ sung bị từ chối ở vị trí gắn kết biến
   (tổng cộng 54 định danh không thể gắn kết); tất cả các từ khóa khác đều phụ thuộc
   ngữ cảnh. Xem [Từ khóa](/vi/docs/reference/keywords).
2. **Định nghĩa kiểu thống nhất** — `type T is …` bao quát kiểu bản ghi, biến thể,
   giao thức, kiểu sigma, kiểu quy nạp/đồng quy nạp, bí danh và kiểu tồn tại.
3. **Hệ thống ngữ cảnh tường minh** — `using [...]` khai báo các ngữ cảnh thời
   chạy mà một hàm phụ thuộc vào.
4. **Tham chiếu ba tầng** — `&T`, `&checked T`, `&unsafe T`.
5. **Không dùng macro hậu tố `!`** — mọi cấu trúc thời điểm biên dịch đều dùng `@`.
6. **Toán tử `is` thay thế macro kiểm tra mẫu** — mẫu (pattern) là công dân hạng nhất
   trong biểu thức (`value is Some(x)`).

---

## Tầng 1 — Ngữ pháp từ vựng {#layer-1-lexical-grammar}

### 1.1 Khoảng trắng và chú thích {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Chú thích khối **lồng nhau** ở độ sâu bất kỳ (`/* outer /* inner */ still outer */`),
được theo dõi theo cách lặp với không gian ngăn xếp `O(1)` bởi bộ quét thuần Rust
gốc (`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`).
Chú thích tài liệu là cú pháp rút gọn bề mặt (`///` → `@doc("…")`).

### 1.2 Định danh {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` và `digit` chấp nhận Unicode (`unicode_letter`, `unicode_digit`)
bên cạnh ASCII — mã nguồn Verum hoàn toàn tương thích Unicode. Tên tham số kiểu
theo quy ước được viết theo dạng UpperCamelCase.

### 1.3 Từ khóa {#1-3-keywords}

#### Từ khóa dành riêng cốt lõi (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Ba token cốt lõi này được dành riêng ở mọi nơi và không bao giờ được dùng làm
định danh.

#### Các nhóm từ khóa ngữ pháp và `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

```ebnf
primary_keyword     = 'type' | 'where' | 'using' ;
control_flow        = 'if' | 'else' | 'match' | 'return'
                    | 'for' | 'while' | 'loop' | 'break' | 'continue' ;
async_keywords      = 'async' | 'await' | 'spawn' | 'defer' | 'errdefer'
                    | 'try' | 'yield' | 'throws' | 'select' | 'nursery' ;
modifiers           = 'pub' | 'mut' | 'const' | 'unsafe' | 'pure' ;
ffi_keywords        = 'ffi' ;
module_keywords     = 'module' | 'mount' | 'implement' | 'context' | 'protocol' | 'extends' ;
additional_keywords = 'self' | 'super' | 'cog' | crate_alias | 'static' | 'meta'
                    | 'provide' | 'finally' | 'recover' | 'invariant'
                    | 'decreases' | 'stream' | 'tensor' | 'affine' | 'linear'
                    | 'public' | 'internal' | 'protected'
                    | 'ensures' | 'requires' | 'result' | 'some' ;
proof_keywords      = 'theorem' | 'lemma' | 'axiom' | 'corollary' | 'proof' | 'calc'
                    | 'have' | 'show' | 'suffices' | 'obtain' | 'by' | 'qed'
                    | 'induction' | 'cases' | 'contradiction' | 'forall' | 'exists' ;

(* Lexer tokens reserved in binding position that do not belong to the groups above *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

Ở vị trí gắn kết biến (`let <name> = ...`, tham số hàm và gắn kết mẫu),
**54 định danh không thể gắn kết**:

- **3 từ khóa dành riêng cốt lõi**: `let`, `fn`, `is`.
- **45 từ khóa bổ sung bị từ chối với `error<E071>`** trong
  `crates/verum_fast_parser/src/pattern.rs` (tổng cộng 48 từ khóa `E071`,
  bao gồm các từ luồng điều khiển, `view`, `checked`, `async`, `move`, `in`,
  `as`, `type`, `where`, `with`, `const`, `static`, `unsafe`, `public`,
  `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`, `errdefer`,
  `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`,
  `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`,
  `unknown`).
- **6 token đặc biệt cho mẫu, hằng chữ (literal) hoặc đối tượng nhận (receiver)**: `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

Xem [Từ khóa](/vi/docs/reference/keywords) để biết phân loại 3 tầng đầy đủ
của tất cả các từ khóa dành riêng, không thể gắn kết và phụ thuộc ngữ cảnh.

`default` không phải là một từ khóa của lexer — nó được phân tích như một định danh
thông thường và được kiểm tra theo ngữ cảnh bên trong `impl_item` để `fn default()`
và `T.default()` phân tích cú pháp gọn gàng. `cog` là từ khóa mô-đun gốc chuẩn;
`crate_alias = 'crate'` được quét thành cùng một token để tương thích.

### 1.4 Hằng chữ (Literal) {#1-4-literals}

#### 1.4.1 Số {#1-4-1-numeric}

```ebnf
decimal_lit     = dec_digit , { dec_digit | '_' } ;
hexadecimal_lit = '0x' , hex_digit , { hex_digit | '_' } ;
octal_lit       = '0o' , oct_digit , { oct_digit | '_' } ;
binary_lit      = '0b' , bin_digit , { bin_digit | '_' } ;

int_suffix      = 'i8' | 'i16' | 'i32' | 'i64' | 'i128' | 'isize'
                | 'u8' | 'u16' | 'u32' | 'u64' | 'u128' | 'usize' ;
float_suffix    = 'f32' | 'f64' ;

integer_lit     = ( decimal_lit | hexadecimal_lit | octal_lit | binary_lit )
                , [ int_suffix ] ;
float_lit       = decimal_lit , '.' , decimal_lit , [ exponent ] , [ float_suffix ] ;
exponent        = ( 'e' | 'E' ) , [ '+' | '-' ] , decimal_lit ;
```

Dấu gạch dưới được phép ở bất kỳ vị trí nào bên trong các chữ số (`1_000_000`);
không cần dấu gạch dưới trước hậu tố thập phân, bát phân hoặc nhị phân (`42i32`).
Hằng số thập lục phân dùng dấu gạch dưới trước hậu tố (`0xFF_u8`) để tránh
nhập nhằng với các chữ số hệ 16. Lexer cũng hỗ trợ số thực dạng khoa học không có
dấu chấm thập phân (`1e10`) và số thực thập lục phân IEEE 754 (`0x1.8p10`).

#### 1.4.2 Văn bản, byte và ký tự {#1-4-2-text-bytes-and-characters}

Verum có **hai dạng hằng văn bản** (tối giản có chủ đích):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Ba dấu nháy (`"""..."""`) **luôn ở dạng thô (raw) và hỗ trợ nhiều dòng**. Để nhúng
`"""` nguyên văn, hãy nhân đôi dấu nháy (`"""" ... """"`). Chuỗi thô kiểu Rust
`r#"…"#` không thuộc cú pháp chuẩn. Hằng một byte (`b'x'`, `b'\n'`, `b'\x41'`)
tạo ra một `Byte` (`UInt8`) và hợp lệ trong cả biểu thức lẫn mẫu.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 Chuỗi định dạng (nội suy) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

Có thể nội suy biểu thức tùy ý: `f"x = {x}, y = {y + 1:.3}"`.
Dạng ba dấu nháy `f"""..."""` kết hợp văn bản thô nhiều dòng với nội suy `{...}`.

#### 1.4.4 Hằng gắn thẻ (Tagged literals) {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Thẻ định dạng gán một kiểu ngữ nghĩa định danh riêng biệt theo danh mục:

| Danh mục | Các thẻ |
|---|---|
| Trao đổi dữ liệu | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Ngôn ngữ truy vấn | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Khớp mẫu | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Định danh | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Thời gian | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Mạng | `ip`, `cidr`, `mac`, `host` |
| Phiên bản / mã hóa | `ver`, `semver`, `b64`, `hex`, `pct` |
| Có cấu trúc | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Mã / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Khoa học | `chem`, `music`, `geo` |
| Tùy chỉnh | bất kỳ `identifier` nào |

Trong quá trình kiểm tra kiểu, các thẻ như `json#"…"`, `sql#"""…"""`, `rx#"…"`,
và `url#"…"` nhận kiểu ngữ nghĩa tương ứng của chúng (`JsonValue`, `SqlQuery`,
`Regex`, `Url`, …) thay vì `Text`. Quá trình kiểm chứng nội dung tại thời điểm
biên dịch thông qua `LiteralRegistry` chạy trong `MacroExpansionPhase`
(`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`),
trong khi đường ống mặc định của CLI
`verum check` / `verum run` hiện gán kiểu định danh mà chưa kiểm chứng nội dung
hằng chữ; hãy xem [Hằng gắn thẻ](/vi/docs/language/tagged-literals).

#### 1.4.5 Hằng kết hợp & thích ứng ngữ cảnh {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token        = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 Boolean {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 Toán tử {#1-5-operators}

```ebnf
arith_op       = '+' | '-' | '*' | '/' | '%' | '**' ;
compare_op     = '==' | '!=' | '<' | '>' | '<=' | '>=' ;
logical_op     = '&&' | '||' | '!' ;
spec_op        = 'implies' | '<->' ;
bitwise_op     = '&' | '|' | '^' | '<<' | '>>' | '~' ;
assign_op      = '=' | '+=' | '-=' | '*=' | '/=' | '%='
               | '&=' | '|=' | '^=' | '<<=' | '>>=' ;
range_op       = '..' | '..=' ;
pipe_op        = '|>' ;
compose_op     = '>>' | '<<' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` và `<->` là các liên từ đặc tả được chấp nhận trong `requires`,
`ensures` và các mệnh đề chứng minh. Trong biểu thức thời chạy thông thường,
hãy viết `!a || b` cho phép kéo theo.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Để xem độ ưu tiên đầy đủ, hãy xem [Toán tử](/vi/docs/reference/operators).

### 1.6 Dấu câu {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Tầng 2 — Ngữ pháp cú pháp {#layer-2-syntactic-grammar}

### 2.1 Chương trình và phần tử {#2-1-programs-and-items}

```ebnf
program      = { program_item } ;
program_item = item | statement ;

item            = function_def
                | type_def
                | impl_block
                | extern_block
                | context_def
                | context_protocol_def
                | context_type_protocol_def
                | context_group_def
                | const_def
                | static_def
                | mount_stmt
                | module_def
                | meta_def
                | pattern_def
                | layer_def
                | ffi_declaration
                | attribute_item ;

layer_def       = visibility , 'layer' , identifier ,
                  ( '{' , { provide_stmt } , '}'
                  | '=' , identifier , { '+' , identifier } , ';' ) ;
```

Một **layer** là một nhóm các gắn kết `provide` có tên, và các layer
kết hợp với nhau bằng `+`:

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

Dạng kết hợp nhận các layer từ trái sang phải; thứ tự khởi tạo
được suy ra từ các phụ thuộc giữa các ngữ cảnh được cung cấp, vì vậy
thứ tự viết không phải là thứ tự chạy.

### 2.2 Phạm vi hiển thị và thuộc tính {#2-2-visibility-and-attributes}

```ebnf
visibility             = ( 'public' | 'pub' ) , [ visibility_restriction ]
                       | 'internal' | 'protected' | 'private' | epsilon ;
visibility_restriction = '(' , ( 'cog' | crate_alias | 'super' | 'in' , path ) , ')' ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute        = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute     = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy      =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` chọn một **chiến lược ngữ nghĩa** thay vì một bộ giải cụ thể
— trình biên dịch tự chọn một bộ chuyển đổi hoặc danh mục chiến lược theo bộ định tuyến.
Xem [Định tuyến SMT](/vi/docs/verification/smt-routing).

Mười ba chiến lược chuẩn trong `verify_strategy` được sắp xếp trên một
bậc thang thứ tự tự nhiên ν đơn điệu chặt (xem
[Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification) để biết
bậc thang đầy đủ). Dạng danh sách nối chuỗi một trình tự dự phòng:
`@verify([proof, static, runtime])` chạy `proof` trước; nếu thất bại
sẽ lùi về `static`, rồi đến `runtime`. Các chuỗi được viết theo thứ tự
từ đáng tin cậy nhất đến ít đáng tin cậy nhất; nhân từ chối các chuỗi
vi phạm tính đơn điệu như `@verify([runtime, proof])`.

#### Phân loại thuộc tính {#attribute-classification}

Các thuộc tính của Verum chia thành hai lớp kiến trúc:

**1. Thuộc tính có kiểu nội bộ của trình biên dịch** — được nhận diện theo tên
trong bộ phân tích cú pháp; hình dạng ngữ nghĩa của chúng nằm trong
`verum_ast::attr::typed::*` vì các lượt xử lý của trình biên dịch (TCB, đường ống,
trình duyệt kiểm toán và trình điều khiển CLI) điều phối theo chúng tại thời điểm biên dịch:

| Thuộc tính | Vai trò | Điểm điều phối |
|---|---|---|
| `@verify(strategy)` | Lựa chọn bậc thang kiểm chứng | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Tiên đề khung tại ranh giới tin cậy | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Cầu dịch xuyên khung | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Trích xuất chương trình, chứng nhân và hợp đồng | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Chú thích hiện thực hóa hành động (actic enactment) | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Dấu đánh dấu khả năng tiếp cận Diakrisis | trình duyệt kiểm toán |
| `@quantity(0 \| 1 \| omega)` | Bội số kiểu định lượng | trình kiểm tra kiểu |
| `@derive(Protocol, ...)` | Dẫn xuất giao thức | các macro dẫn xuất |
| `@cfg(...)` | Biên dịch có điều kiện (áp dụng cho một mục, hoặc `@cfg(...) { ... }`) | lượt biên dịch có điều kiện |
| `@inline` / `@cold` / `@repr(C)` / v.v. | Gợi ý sinh mã & bố cục bộ nhớ | pha sinh mã |
| `@arch_module(...)` | Hình dạng mô-đun kiến trúc [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` và pha trình biên dịch ATS-V |

**2. Thuộc tính khuyến nghị của hệ thống siêu lập trình** — được phân tích qua dạng
tổng quát `identifier(args)`; việc kiểm chứng ngữ nghĩa nằm trong
`core/meta/diakrisis_attrs.vr` (và các mô-đun siêu lập trình khác). Không cần
mở rộng bộ phân tích cú pháp, và người dùng có thể tự định nghĩa các bộ phân loại tương tự
trong các mô-đun siêu lập trình của riêng mình:

| Thuộc tính | Vai trò | Hàm meta |
|---|---|---|
| `@effect(kind)` | Dấu đánh dấu hạng mục tính toán hành động (actic) | `parse_effect_attr` |
| `@infinity_category(level)` | Dấu đánh dấu cấp độ phạm trù bậc cao | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Chú thích hệ thống tự duy trì | `parse_autopoietic` |
| `@ludic_design` | Phân loại thiết kế Ludics | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Cận chuẩn hóa khử lát cắt (cut-elimination) | `parse_cut_elimination` |

**Nguyên lý kiến trúc:** *thuộc tính có kiểu được dành riêng cho điều phối
nội bộ của trình biên dịch ở những nơi hiệu năng hoặc ràng buộc TCB có ý nghĩa quan trọng*.
Các dấu đánh dấu mang tính khuyến nghị không tham gia vào điều phối nội bộ của trình biên dịch
thuộc về hệ thống siêu lập trình — không làm phình ngữ pháp, cho phép người dùng mở rộng
và có một nguồn chân lý duy nhất trong mã nguồn `.vr`.

#### ATS-V `@arch_module(...)` — Hệ thống Kiểu Kiến trúc {#ats-v-archmodule-architectural-type-system}

Thuộc tính có kiểu `@arch_module(...)` nhận **các đối số có tên** được phân tích qua
dạng tổng quát `attribute_args = named_arg_list` (không cần quy tắc ngữ pháp mới).
Mọi trường đều tái sử dụng cú pháp Verum chuẩn: hàm tạo biến thể cho các trường kiểu
enum, hằng danh sách cho tập hợp và đường dẫn định danh cho tham chiếu.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Constructive
    cve_closure_V_strategy = certified,          // V — @verify ladder
    cve_closure_E = AuthenticationServer,        // E — Executable entry point
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

Pha ATS-V phân tích các đối số có tên của `@arch_module(...)` thành một bản ghi
`Shape` chuẩn, chạy kiểm tra phản mẫu (anti-pattern) kiến trúc trên toàn bộ danh mục và
phát ra các chẩn đoán có cấu trúc được thiết kế cho cả máy lẫn con người.

Xem [Kiến trúc như Kiểu (Architecture-as-Types)](../architecture-types/index.md) để biết
đầy đủ bề mặt hệ thống kiểu kiến trúc và
[danh mục phản mẫu](../architecture-types/anti-patterns/overview.md) để tham khảo
các mẫu.

### 2.3 Mô-đun và nhập khẩu {#2-3-modules-and-imports}

```ebnf
mount_stmt   = visibility , ( 'mount' | 'link' ) , mount_tree
             , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment = identifier | 'self' | 'super' | 'cog' | crate_alias ;
crate_alias  = 'crate' ;
```

`cog` là cách viết chuẩn cho mô-đun gốc (`cog.math.Vector`, `public(cog)`);
`crate` được quét thành cùng một token để tương thích. Lệnh `mount` có phạm vi hiển thị
`public` sẽ xuất lại các mục được gắn kết như một phần bề mặt công khai của mô-đun
bao ngoài.

### 2.4 Định nghĩa kiểu — cú pháp `is` thống nhất {#2-4-type-definitions-unified-is-syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;

type_definition_body = type_expr , [ type_refinement ] , ';'
                     | sigma_bindings , ';'
                     | '(' , type_list , ')' , ';'
                     | '{' , field_list , '}' , [ type_refinement ] , ';'
                     | variant_list , ';'
                     | inductive_def , ';'
                     | coinductive_def , ';'
                     | protocol_def , ';' ;

inductive_def   = 'inductive' , '{' , [ variant_list ] , '}' ;
coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;
```

Một kiểu **quy nạp (inductive)** được cho bởi các hàm tạo của nó và có tính lập cơ sở tốt (well-founded) — mọi
giá trị đều hữu hạn, nên đệ quy cấu trúc trên nó luôn kết thúc:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Một kiểu **đồng quy nạp (coinductive)** được cho bởi các hàm hủy (destructor) — tức các phép quan sát
có thể thực hiện trên nó — và giá trị của nó có thể vô hạn. Đây là kiểu mà các hàm `cofix`
tạo ra, được xét dựa trên tính sinh (productivity) thay vì tính dừng:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` là một cách viết được chấp nhận cho cùng ý tưởng ở dạng bản ghi, trong đó mỗi
trường là một phép quan sát. Đối với lexer, nó là một định danh thông thường, không phải từ khóa:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Bản ghi, biến thể và kiểu quy nạp bậc cao {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Record types in type position accept an optional trailing row extension
   for row polymorphism. A closed record omits `| r`; an extensible record
   captures additional fields in the row variable. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

Kiểu quy nạp bậc cao (HIT) khai báo các hàm tạo đường đi (path constructor) bằng
hai đầu mút khoảng (`= a..b`, lồng các khoảng trong ngoặc đơn cho các ô bậc cao hơn) hoặc bằng
chú thích kiểu đường đi như trong `core/math/hott.vr`:

```verum
type Interval is Zero | One | Seg() = Zero..One;

type S1 is
    | base
    | loop_path() = base..base;

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Tên biến thể nằm trong không gian tên riêng (`Type.Variant`), nên các từ ngữ cảnh
và tên hàm tạo không xung đột với biến cục bộ.

#### Kiểu Sigma (cặp phụ thuộc) {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Giao thức {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### Kiểu tinh chỉnh {#refinements}

```ebnf
type_refinement       = inline_refinement | value_where_clause ;
inline_refinement     = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause    = 'where' , [ 'value' ] , refinement_expr ;
```

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };
type SortedList<T: Ord> is List<T> where self.is_sorted();
```

### 2.5 Hàm {#2-5-functions}

```ebnf
function_def = visibility , function_modifiers , fn_keyword , identifier
             , [ generics ] , '(' , param_list , ')'
             , [ throws_clause ]
             , [ '->' , type_expr ]
             , { function_contract_clause }
             , [ context_clause ]
             , [ generic_where_clause ]
             , [ meta_where_clause ]
             , function_body ;

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = generator *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Runtime-function contracts: a sequence of clauses after the signature,
   independent of the return type. `@ghost` marks proof-only erased clauses. *)
function_contract_clause =
      [ '@ghost' ] , requires_clause
    | [ '@ghost' ] , ensures_clause
    | [ '@ghost' ] , where_ensures_clause
    | contract_literal ;
requires_clause      = 'requires' , expression , { ',' , expression } ;
ensures_clause       = 'ensures' , expression , { ',' , expression } ;
where_ensures_clause = 'where' , ensures_item , { ',' , ensures_item } ;
ensures_item         = 'ensures' , expression ;

function_body       = copattern_body | block_expr | '=' , expression , ';' | ';' ;
copattern_body      = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm       = '.' , identifier , '=>' , expression ;
```

**Thứ tự bổ từ (modifier)** là cố định và được ngữ pháp cưỡng chế: `pure → meta(N) → async → cofix → unsafe`.

| Bổ từ | Ngữ nghĩa |
|---|---|
| `pure` | Thuộc tính tính toán thuần túy được trình biên dịch kiểm chứng (không I/O hoặc biến đổi trạng thái bên ngoài) |
| `meta`, `meta(N)` | Thực thi tại thời điểm biên dịch; phân tầng ở cấp độ `N` |
| `async` | Ngữ cảnh hàm bất đồng bộ cho phép `.await` trong thân hàm (lời gọi thực thi ngay lập tức và trả về kiểu kết quả đã khai báo; dùng `spawn` hoặc giá trị `Future<Output = T>` tường minh cho thực thi hoãn lại) |
| `cofix` | Điểm bất động đồng quy nạp; thân hàm phải là `copattern_body` |
| `unsafe` | Cho phép các thao tác không an toàn đòi hỏi chứng minh an toàn thủ công |

#### Tham số {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Một hàm đồng bộ an toàn có thể áp dụng `@noescape` lên một tham chiếu được quản lý
có tên hoặc một đối tượng nhận (`self`) được quản lý. Phép mượn kết thúc tại ranh giới lời gọi.
Một phần ghi đè giao thức kế thừa yêu cầu này trên đối tượng nhận hoặc đối số tương ứng.

### 2.6 Kiểu tổng quát (Generics) {#2-6-generics}

```ebnf
generics       = '<' , generic_params , '>' ;
generic_params = generic_param , { ',' , generic_param } ;
generic_param  = extended_generic_param ;

extended_generic_param =
      kind_annotated_param
    | extended_type_param
    | hk_type_param
    | meta_param
    | context_param
    | universe_param
    | level_param ;

extended_type_param = identifier , [ hk_params ] , [ ':' , bounds ] , [ '=' , type ] ;
hk_params           = '<' , hk_placeholder_list , '>' ;
kind_expr           = 'Type' , [ '->' , kind_expr ]
                    | '(' , kind_expr , ')' ;

context_param       = 'using' , identifier ;                  (* context polymorphism *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Tính năng ở cấp độ kiểu {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Kiểu {#2-7-types}

```ebnf
type_expr       = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | grouped_type
                | tuple_type
                | record_type
                | array_type
                | slice_type
                | managed_reference_type
                | checked_reference_type
                | unsafe_reference_type
                | pointer_type
                | function_type
                | rank2_function_type
                | generic_type
                | genref_type
                | higher_kinded_type
                | existential_type
                | inferred_type
                | dynamic_type
                | static_protocol_type
                | capability_type ;

primitive_type  = 'Int' | 'Float' | 'Bool' | 'Char' | 'Text' | '()' | 'Interval' | 'Prop' ;
never_type      = '!' ;
unknown_type    = 'unknown' ;
grouped_type    = '(' , type_expr , ')' ;
array_type      = '[' , type_expr , ';' , ( '_' | expression ) , ']' ;
slice_type      = '[' , type_expr , ']' ;
```

#### Tham chiếu (ba tầng), con trỏ thô và vòng đời {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Tham chiếu được quản lý CBGR (tham chiếu thế hệ dựa trên quyền năng) Tầng 0 (`ThinRef` 16 byte hoặc `FatRef` 32 byte).
- `&checked T` / `&checked mut T` — Tham chiếu Tầng 1 đã được kiểm chứng qua phân tích thoát (escape analysis) (kiểm tra thời chạy 0 ns).
- `&unsafe T` / `&unsafe mut T` — Tham chiếu Tầng 2 không kiểm tra (0 ns, cần chứng minh an toàn thủ công).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — con trỏ thô và con trỏ MMIO cho FFI và mã hệ thống trên phần cứng trần (bare-metal).
- `lifetime` (`'a`, `'static`) — được quét và phân tích cú pháp để tương thích và chẩn đoán, sau đó **bị CBGR loại bỏ**; chú thích vòng đời không áp đặt ràng buộc kiểm tra kiểu nào vì an toàn bộ nhớ được đảm bảo thông qua các thế hệ CBGR.

#### Kiểu hàm {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rank-2: function type quantifies its own type parameters *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

Một tham số có tên trong `callable_input` có phạm vi bao phủ các kiểu tham số
sau đó và kiểu trả về, hỗ trợ chữ ký hàm phụ thuộc.

#### Kiểu giao thức tĩnh và động {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` là kiểu giao thức tĩnh chuẩn (được đơn hình hóa tại thời điểm
biên dịch, khớp với `implement P for T` ở cấp mục); `impl P` được chấp nhận như
một định danh theo ngữ cảnh ở cùng vị trí. `dyn P` chọn điều phối động.

#### Kiểu hàm phụ thuộc (Π) {#dependent-function-types-π}

Không có quy tắc sản xuất `Pi` nào, vì không có cú pháp bề mặt `Pi`.
`Π` là tên của nhân dành cho kiểu hàm phụ thuộc; chương trình
tự viết hàm phụ thuộc và để hệ thống suy diễn (elaborate) nó:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v;
    out.push(x);
    out
}
```

Cả hai dạng đều được suy diễn thành cùng một nút `Ty::Pi`. `type X is Pi (n: Int) . T;`
là một lỗi phân tích cú pháp — bộ phân tích dừng lại ở dấu `.`. Xem
[kiểu phụ thuộc](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Hệ phân cấp vũ trụ (Universe hierarchy) {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` là hệ phân cấp vị từ tính (predicative hierarchy).
- `Prop : Type(1)` phân loại các mệnh đề; chỉ riêng kiểm tra vũ trụ không đủ để thiết lập việc xóa chứng minh (proof erasure).
- `max(u, v)` giữ lại cả hai toán hạng cấp độ. `imax` không được hỗ trợ.
- Đa hình cấp độ sử dụng `universe u` hoặc `u: Level` trong generics.

Xem [language/universes.md](../language/universes.md).

#### Hằng tensor và tensor thư viện chuẩn {#tensor-literals-and-standard-library-tensors}

Hằng tensor CPU hình dạng cố định dùng quy tắc biểu thức `tensor<shape> Element { ... }`
(`tensor_literal_expr`, §2.11), trong đó các kích thước cụ thể được suy diễn và
kiểm tra hình dạng xuyên suốt các gắn kết `let` và phép toán theo từng phần tử.
Các tensor có hình dạng động trong thư viện chuẩn sử dụng `core.math.tensor.Tensor<T>`
(một bí danh của `DynTensor<T>`):

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

Xem [language/tensor-types.md](../language/tensor-types.md).

#### Tính tuyến tính trên định nghĩa kiểu {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Gắn vào `type_def` (xem §2.4). `linear T` phải được tiêu thụ
đúng một lần; `affine T` tối đa một lần. Các kiểu không có bổ từ này là
không giới hạn. Quy tắc lan truyền (contagion rule) truyền tính tuyến tính lên qua
các trường và biến thể; xem [language/linearity.md](../language/linearity.md).

#### Cubical / phụ thuộc {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* generalises Path<A>(a, b) to arbitrary dependent
                        type constructors indexed by runtime values:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Kiểu giới hạn quyền năng {#capability-restricted-types}

```ebnf
capability_type    = path_type , 'with' , capability_list ;
capability_list    = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item    = capability_name | capability_or_expr ;
capability_name    = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                   | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                   | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                   | identifier ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

Quy tắc kiểu con (subtyping): `T with [A, B, C] <: T with [A, B]` khi tập quyền năng
là một tập cha.

### 2.8 Giao thức và triển khai {#2-8-protocols-and-implementations}

```ebnf
protocol_item     = protocol_function
                  | protocol_type
                  | protocol_const
                  | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type      = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                   , [ protocol_type_tail ] , ';' ;
protocol_type_tail = where_clause , [ default_type ]
                   | default_type , [ where_clause ] ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Implementation block — supports specialization, default items, and axiom proofs *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (inherent impl) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Discharges a named axiom declared in the implemented protocol *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Associated type binding inside `implement` / `protocol` blocks.
   Top-level type definitions always use `is`; only associated-type
   bindings use `=`. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Ngữ cảnh {#2-9-contexts}

#### Định nghĩa ngữ cảnh {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Giao thức ngữ cảnh hai dạng {#dual-kind-context-protocols}

```ebnf
(* Primary form *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternative (full symmetry with type defs) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Một giao thức ngữ cảnh có thể được dùng **cả** làm ràng buộc kiểu (`T: Logger`,
0 ns) lẫn làm ngữ cảnh có thể tiêm vào (`using [Logger]`, 5–30 ns).

#### Mệnh đề ngữ cảnh (hệ thống `using [...]` — 5 dạng) {#context-clauses-the-using-system-5-forms}

```ebnf
context_clause      = 'using' , context_spec ;
context_spec        = single_context_spec | extended_context_list ;
single_context_spec = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;

extended_context_list = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;
extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

negative_context     = '!' , context_path ;                                 (* using [!IO] *)
conditional_context  = context_path , [ context_alias ] , 'if' , compile_time_condition ;
transformed_context  = context_path , context_transform , { context_transform } , [ context_alias ] ;
named_context        = identifier , ':' , context_path
                     | context_path , 'as' , identifier ;
simple_context       = context_path , [ context_alias ] ;

context_transform    = '.' , identifier , [ '(' , [ transform_args ] , ')' ] ;
context_alias        = 'as' , identifier ;
context_condition    = 'if' , compile_time_condition ;

compile_time_condition = config_condition       (* cfg.foo *)
                       | const_condition
                       | type_constraint_condition
                       | platform_condition
                       | boolean_condition ;
```

```verum
fn handler(req: Request) -> Response
    using [
        Database.transactional(),               // transformed
        Logger as primary,                      // aliased
        Analytics if cfg.analytics_enabled,     // conditional
        !Random,                                // negative — forbid Random
    ]
{ ... }
```

#### Nhóm ngữ cảnh & `provide` {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt      = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
provide_layer     = provide_context , ';' ;
provide_single    = provide_binding , ( ';' | [ 'in' ] , block_expr ) ;
provide_multi     = provide_binding , ',' , provide_binding ,
                    { ',' , provide_binding } , block_expr ;
provide_binding   = provide_context , [ ':' , type_expr ] ,
                    [ 'as' , identifier ] , '=' , expression ;
provide_context   = identifier , { '.' , identifier } , [ type_args ] ;
```

```verum
using Pure = [!IO, !State<_>, !Random];

provide AppLayer;                                   // layer expansion
provide Database = db;                              // statement-scoped binding
provide Database = db in { fetch_user(id) };        // explicit block scope
provide Db = prod_db, Logger = stderr_log { run() } // multi-provide block
```

### 2.10 FFI {#2-10-ffi}

```ebnf
ffi_declaration = visibility , 'ffi' , identifier , [ 'extends' , identifier ]
                , '{' , ffi_items , '}' ;

ffi_item = ffi_function_decl
         | ffi_requires_clause
         | ffi_ensures_clause
         | ffi_memory_effects
         | ffi_thread_safety
         | ffi_error_protocol
         | ffi_ownership_spec ;

ffi_function_decl = '@extern' , '(' , string_lit , [ ',' , calling_convention_attr ] , ')' ,
                    'fn' , identifier , [ generics ] , '(' , ffi_param_list , ')' ,
                    [ '->' , type_expr ] , ';' ;

(* A foreign declaration may end in `...`, mirroring variadic C prototypes
   such as `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Boundary contracts *)
ffi_memory_effects = 'memory_effects' , '=' , memory_effect_spec , ';' ;
memory_effect_spec = 'Pure'
                   | 'Reads' , '(' , path , ')'
                   | 'Writes' , '(' , path , ')'
                   | 'Allocates'
                   | 'Deallocates' , '(' , path , ')'
                   | memory_effect_spec , '+' , memory_effect_spec ;

ffi_error_protocol = 'errors_via' , '=' , error_mechanism , ';' ;
error_mechanism    = 'None'
                   | 'Errno'
                   | 'ReturnCode' , '(' , pattern , ')'
                   | 'ReturnValue' , '(' , expression , ')' , [ 'with' , 'Errno' ]
                   | 'Exception' ;

ffi_ownership_spec = '@ownership' , '(' , ownership_mode , ')' ;
ownership_mode     = 'transfer_to' , '=' , string_lit
                   | 'transfer_from' , '=' , string_lit
                   | 'borrow'
                   | 'shared' ;
```

Mỗi ranh giới FFI đều mang một **hợp đồng định kiểu** — tiền điều kiện,
hậu điều kiện, chú thích hiệu ứng bộ nhớ, an toàn luồng, giao thức lỗi
và chuyển giao quyền sở hữu. Xem [FFI](/vi/docs/language/ffi).

### 2.11 Biểu thức {#2-11-expressions}

Bậc thang độ ưu tiên, từ trên xuống dưới (ràng buộc lỏng nhất → chặt nhất):

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
pipe_method_call    = '.' , identifier , [ type_args ] , '(' , [ arg_list ] , ')' ;
assignment_expr     = destructuring_assign | simple_assign ;

simple_assign       = implication_expr , [ assign_op , assignment_expr ] ;
implication_expr    = null_coalesce_expr , [ implication_op , implication_expr ] ;
implication_op      = '->' | 'implies' | '=>' | '<->' | 'iff' ;
null_coalesce_expr  = range_expr , [ '??' , null_coalesce_expr ] ;
range_expr          = logical_or_expr , [ range_op , logical_or_expr ] ;
logical_or_expr     = logical_and_expr , { '||' , logical_and_expr } ;
logical_and_expr    = comparison_expr , { '&&' , comparison_expr } ;
comparison_expr     = bitor_expr ,
                      { ( comparison_op , bitor_expr )
                      | ( 'is' , [ 'not' ] , pattern ) } ;
comparison_op       = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' ;
bitor_expr          = bitxor_expr , { '|' , bitxor_expr } ;
bitxor_expr         = bitand_expr , { '^' , bitand_expr } ;
bitand_expr         = shift_expr  , { '&' , shift_expr } ;
shift_expr          = additive_expr , { ( '<<' | '>>' ) , additive_expr } ;
additive_expr       = mult_expr , { ( '+' | '-' ) , mult_expr } ;
mult_expr           = power_expr , { ( '*' | '/' | '%' ) , power_expr } ;
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* right-assoc *)
cast_expr           = unary_expr , { 'as' , type_expr } ;

unary_expr          = unary_op , unary_expr | postfix_expr ;
unary_op            = '!' | '-' | '~'
                    | '&' | '&' , 'mut'
                    | '&' , 'checked' | '&' , 'checked' , 'mut'
                    | '&' , 'unsafe'  | '&' , 'unsafe'  , 'mut'
                    | '*' ;

postfix_expr        = primary_expr , { postfix_op } ;
postfix_op          = '.' , identifier , [ type_args ] , [ call_args ]
                    | '?.' , identifier , [ type_args ] , [ call_args ]
                    | '.' , integer_lit          (* tuple index *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* propagation *)

(* `as` is NOT postfix: a prefix operator binds tighter than it, so
   `-a as Int` parses as `(-a) as Int`. *)
```

`x |> .method(args)` (`pipe_method_call`) được tách đường cú pháp thành `x.method(args)`.

:::warning{title="Không hỗ trợ so sánh nối tiếp"}
`a < b < c` được phân tích thành `(a < b) < c` (kết hợp trái) — đây là lỗi kiểu.
Hãy dùng `a < b && b < c`. Ngữ pháp cố ý từ chối phép so sánh nối tiếp kiểu
Python để đảm bảo tính dự đoán được.
:::

#### Gán giải cấu trúc {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Biểu thức sơ cấp {#primary-expressions}

```ebnf
primary_expr    = literal_expr
                | path_expr
                | '(' , ')'
                | '(' , expression , ')'
                | tuple_expr
                | array_expr
                | tensor_literal_expr
                | map_expr
                | set_expr
                | comprehension_expr
                | map_comprehension
                | set_comprehension
                | generator_expr
                | stream_expr
                | record_expr
                | block_expr
                | if_expr
                | match_expr
                | loop_expr
                | try_expr
                | closure_expr
                | meta_expr
                | meta_call
                | meta_function
                | quote_expr
                | async_expr
                | unsafe_expr
                | return_expr
                | throw_expr
                | break_expr
                | continue_expr
                | spawn_expr
                | yield_expr
                | select_expr
                | nursery_expr
                | forall_expr
                | exists_expr
                | inject_expr
                | typeof_expr ;

inject_expr         = 'inject' , path ;
tensor_literal_expr = 'tensor' , '<' , [ shape_params ] , '>' , type_expr , '{' , [ tensor_elements ] , '}' ;
```

`using [Log]` giúp `Log.note(...)` có thể gọi được theo tên; `inject Log`
gọi tên thực thể ngữ cảnh đã cung cấp như một giá trị, để truyền tiếp hoặc lưu trữ.

#### Luồng điều khiển {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let chains *)
if_condition   = let_condition , { '&&' , let_condition } ;
let_condition  = 'let' , pattern , '=' , expression | expression ;

match_expr     = [ expression , '.' ] , 'match' , [ expression ] , '{' , match_arms , '}' ;
match_arm      = { attribute } , pattern , [ guard ] , '=>' , expression ;
guard          = 'if' , expression | 'where' , expression ;

loop_expr      = infinite_loop | while_loop | for_loop | for_await_loop ;
while_loop     = 'while' , expression , { loop_annotation } , block_expr ;
for_loop       = 'for' , pattern , 'in' , expression , { loop_annotation } , block_expr ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
               , { loop_annotation } , block_expr ;

loop_annotation = 'invariant' , expression | 'decreases' , expression ;
```

#### Bao đóng (Closures) {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Bất đồng bộ / đồng thời có cấu trúc {#async-structured-concurrency}

```ebnf
async_expr      = 'async' , block_expr ;
spawn_expr      = 'spawn' , [ 'using' , '[' , identifier_list , ']' ] , expression ;
yield_expr      = 'yield' , expression ;

select_expr     = 'select' , [ 'biased' ] , '{' , select_arms , '}' ;
select_arm      = { attribute } , pattern , '=' , await_expr , [ select_guard ] , '=>' , expression ;
await_expr      = expression , '.' , 'await' ;
select_else     = 'else' , '=>' , expression , [ ',' ] ;

nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

#### Try / recover / finally {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### Hằng luồng & biểu thức gộp (comprehension) {#stream-literals-comprehensions}

```ebnf
stream_expr     = stream_comprehension_expr | stream_literal_expr ;

comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote / siêu lập trình phân tầng {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* one $ per stage level escaped *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` ghép vào quote bao quanh trực tiếp (tầng `N - 1`);
`$$var` vào tầng cha (`N - 2`); `$$$var` vào `N - 3`; cứ thế tiếp tục.

#### Lượng từ (đặc tả & chứng minh) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Có ba dạng được hỗ trợ: theo kiểu (`x: Int`), theo tập hợp (`x in items`),
và kết hợp (`x: Int in 0..100 where x > 0`).

#### `typeof` và kiểm tra mẫu {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* runtime type info *)

(* `is` is an alternative of comparison_expr (§2.11): it binds at comparison
   precedence and takes a pattern on its right. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Mẫu (Patterns) {#2-12-patterns}

```ebnf
pattern         = or_pattern ;
or_pattern      = guarded_pattern , { '|' , guarded_pattern } ;
guarded_pattern = and_pattern , [ guard ] ;
and_pattern     = primary_pattern , { '&' , primary_pattern } ;
primary_pattern = simple_pattern | active_pattern ;

simple_pattern  = literal_pattern
                | type_test_pattern
                | identifier_pattern
                | wildcard_pattern
                | rest_pattern
                | tuple_pattern
                | array_pattern
                | slice_pattern
                | stream_pattern
                | record_pattern
                | variant_pattern
                | reference_pattern
                | range_pattern ;

literal_pattern    = [ '-' ] , ( integer_lit | float_lit )
                   | string_lit | char_lit | byte_lit | bool_lit ;
type_test_pattern  = identifier , 'is' , type_expr ;
identifier_pattern = [ 'ref' ] , [ 'mut' ] , identifier , [ '@' , pattern ] ;
wildcard_pattern   = '_' ;
rest_pattern       = '..' ;
slice_pattern      = '[' , slice_pattern_elements , ']' ;
slice_pattern_elements = [ pattern , { ',' , pattern } , ',' ] , '..'
                       , [ ',' , pattern , { ',' , pattern } ] ;
stream_pattern     = 'stream' , '[' , stream_pattern_elements , ']' ;
record_pattern     = path , '{' , field_patterns , '}' ;
variant_pattern    = path , [ variant_pattern_data ] ;
variant_pattern_data = '(' , pattern_list , ')' | '{' , field_patterns , '}' ;
reference_pattern  = '&' , [ 'mut' ] , pattern ;
range_pattern      = range_bound , range_op , [ range_bound ]
                   | range_op , range_bound ;
range_bound        = [ '-' ] , integer_lit | char_lit | byte_lit ;
```

#### Mẫu chủ động (kiểu F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* total, no params *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* partial, no params *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* with params *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Mẫu toàn phần trả về `Bool`; mẫu bán phần trả về `Maybe<T>` để trích xuất.

### 2.13 Câu lệnh {#2-13-statements}

```ebnf
statement       = let_stmt
                | let_else_stmt
                | provide_stmt
                | item
                | defer_stmt
                | expression_stmt ;

let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
defer_stmt      = 'defer' , defer_body | 'errdefer' , defer_body ;
defer_body      = expression , ';' | block_expr ;
expression_stmt = expression , ';' ;
```

### 2.14 Hằng số và biến tĩnh {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Siêu lập trình {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Macro invocation — @ prefix only *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Built-in compile-time functions *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Độ ưu tiên phân tích cú pháp tiền tố `@` (được bộ phân tích cú pháp giải quyết):
1. `@name item …` → `attribute_item`
2. `@builtin` (với `builtin ∈ meta_function_name`) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. `@name` đứng một mình → `at_literal`

Xem [Hàm meta](/vi/docs/reference/meta-functions) để biết danh mục đầy đủ các
hàm `@name(...)` tại thời điểm biên dịch.

### 2.16 Thuộc tính kiểu (nội suy tại thời điểm biên dịch) {#2-16-type-properties-compile-time-introspection}

```ebnf
type_property_expr = type_expr , '.' , type_property_name ;
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min'  | 'max'       | 'bits'
                   | 'name' | 'id' ;
```

```verum
const PTR_SIZE: Int = (&Int).size;            // 16 (ThinRef)
const FLOAT_ALIGN: Int = Float.alignment;     // 8
```

Thuộc tính kiểu là bề mặt chuẩn cho bố cục và định danh được khai báo.

### 2.17 Hàm tích hợp sẵn (không có hậu tố `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Đây là **các hàm**, không phải macro. Hãy viết `print(f"x = {x}")` theo cú pháp
gọi hàm thông thường mà không có macro hậu tố `!`.
Xem [Hàm tích hợp sẵn](/vi/docs/reference/builtins).

### 2.18 Chứng minh hình thức và kiểm chứng {#2-18-formal-proofs-and-verification}

```ebnf
theorem_decl = { attribute } , visibility , 'theorem' , theorem_tail ;
lemma_decl   = { attribute } , visibility , 'lemma' , theorem_tail ;

theorem_tail =
    theorem_name , [ generics ] , [ '(' , [ param_list ] , ')' ] ,
    [ '->' , type_expr ] ,
    ( ':' , expression , [ where_clause ] , theorem_proof_tail
    | { theorem_contract_clause } , [ ':' , expression ] ,
      [ where_clause ] , theorem_proof_tail
    ) ;

theorem_name = identifier | keyword ;

theorem_contract_clause =
      [ 'ghost' ] , 'requires' , expression , { ',' , expression }
    | [ 'ghost' ] , 'ensures' , expression , { ',' , expression }
    | 'given' , identifier , ':' , expression
    | 'from' , identifier
    | attribute ;

(* Proof tails may be brace-delimited, bare `proof ...`, or bodyless `;`.
   Both braces are required on a braced proof body (missing `}` is E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Axioms may appear at module scope or inside protocol bodies, where they
   become proof obligations discharged via `proof_clause` at each `implement`
   site (§2.8). *)
axiom_decl     = 'axiom' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;

tactic_decl    = 'tactic' , identifier , [ generics ]
               , '(' , [ tactic_param_list ] , ')'
               , [ where_clause ] , tactic_body ;

tactic_param_list = tactic_param , { ',' , tactic_param } ;
tactic_param      = identifier , ':' , tactic_param_type
                  , [ '=' , expression ] ;
tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body       = tactic_expr | '{' , { tactic_stmt } , '}' ;
tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;

requires_clause = 'requires' , expression , { ',' , expression } ;

proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;

proof_step          = have_step | show_step | obtain_step | calc_chain | tactic_application ;
have_step           = 'have'   , identifier , ':' , expression , proof_justification ;
show_step           = 'show'   , expression , proof_justification ;
obtain_step         = 'obtain' , pattern , 'from' , expression ;
tactic_application  = tactic_expr , ';' ;

(* In a structured step, an ungrouped semicolon ends the justification;
   use commas or a parenthesized/braced tactic sequence for intermediate steps. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Tactic expressions and combinators — see Verification → Tactic DSL *)
tactic_expr =
      rewrite_tactic
    | intro_tactic
    | ( 'cases' | 'induction' ) , identifier
    | 'exact' , expression
    | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
    | tactic_expr , ';' , tactic_expr
    | '(' , tactic_expr , ')'
    | '{' , { tactic_expr , [ ';' ] } , '}'
    | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
    | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
    | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
    | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
    | 'all_goals' , '{' , tactic_expr , '}'
    | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

rewrite_tactic = ( 'rewrite' | 'rw' ) , [ '<' ] , expression ,
                 [ 'at' , identifier ] ;
intro_tactic   = 'intro' , [ identifier | '(' , [ identifier ,
                 { ',' , identifier } ] , ')' ] ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Calculational proof chains *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Ví dụ định lý kèm chuỗi chứng minh tính toán:

```verum
theorem sum_first_n(n: Int { self >= 0 })
    ensures sum(0..=n) == n * (n + 1) / 2
{
    proof by induction n {
        case 0 => qed
        case k + 1 => calc {
            sum(0..=k + 1)
            == { by unfold(sum) }
            sum(0..=k) + (k + 1)
            == { by ih }
            k * (k + 1) / 2 + (k + 1)
            == { by ring }
            (k + 1) * (k + 2) / 2
        }
    }
}
```

---

## Tầng 3 — Khôi phục lỗi {#layer-3-error-recovery}

Các chiến lược khôi phục của bộ phân tích cú pháp được mã hóa trong ngữ pháp để
các công cụ hoạt động nhất quán giữa các bản triển khai.

```ebnf
error_recovery  = synchronize_on_semicolon
                | synchronize_on_brace
                | synchronize_on_keyword
                | insert_missing_delimiter
                | skip_invalid_tokens ;

synchronize_on_semicolon = { token - ';' } , ';' ;
synchronize_on_brace     = { token - '}' } , '}' ;
synchronize_on_keyword   = { token - keyword } , keyword ;

insert_missing_delimiter = insert_semicolon | insert_closing_brace | insert_closing_paren ;

unclosed_delimiter_error = '(' , { token - ')' } , end_of_file
                         | '[' , { token - ']' } , end_of_file
                         | '{' , { token - '}' } , end_of_file ;
```

Các điểm khôi phục: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. Bộ phân tích bỏ qua các token cho đến khi gặp một điểm khôi phục và
tiếp tục phân tích, phát ra đúng một chẩn đoán cho mỗi lần khôi phục mà không gây
lỗi dây chuyền.

---

## Tham chiếu chéo {#cross-references}

| Nếu bạn muốn đọc về… | Xem |
|---|---|
| Giới thiệu thân thiện về các quy tắc sản xuất này | [Ngôn ngữ → Cú pháp](/vi/docs/language/syntax) |
| Bề mặt hệ thống kiểu | [Ngôn ngữ → Kiểu](/vi/docs/language/types), [Kiểu tinh chỉnh](/vi/docs/language/refinement-types), [Kiểu phụ thuộc](/vi/docs/language/dependent-types) |
| Mẫu (Patterns) chuyên sâu | [Ngôn ngữ → Mẫu](/vi/docs/language/patterns) |
| Hàm, hợp đồng | [Ngôn ngữ → Hàm](/vi/docs/language/functions) |
| Tham chiếu, CBGR | [Ngôn ngữ → Tham chiếu](/vi/docs/language/references), [CBGR](/vi/docs/language/cbgr) |
| Ngữ nghĩa hệ thống ngữ cảnh | [Ngôn ngữ → Hệ thống ngữ cảnh](/vi/docs/language/context-system) |
| Bất đồng bộ / nursery / select | [Ngôn ngữ → Bất đồng bộ](/vi/docs/language/async-concurrency) |
| Hệ thống macro / quote | [Ngôn ngữ → Siêu lập trình](/vi/docs/language/meta/overview) |
| Hợp đồng ranh giới FFI | [Ngôn ngữ → FFI](/vi/docs/language/ffi) |
| Ngữ nghĩa DSL chứng minh | [Kiểm chứng → Chứng minh](/vi/docs/verification/proofs) |
| Bảng độ ưu tiên toán tử | [Tham chiếu → Toán tử](/vi/docs/reference/operators) |
| Chỉ mục từ khóa đầy đủ | [Tham chiếu → Từ khóa](/vi/docs/reference/keywords) |
| Ngữ nghĩa thuộc tính | [Tham chiếu → Sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry) |

## Công cụ {#tooling}

Kiểm tra bất kỳ tệp mã nguồn `.vr` nào với bộ phân tích cú pháp và trình kiểm tra kiểu hiện hành bằng
`verum check`:

```bash
verum check path/to/file.vr
```

Lỗi cú pháp sẽ báo cáo chính xác khoảng token và cấu trúc ngữ pháp được kỳ vọng.
Để xem trực tiếp toàn bộ mã nguồn ngữ pháp có thể đọc bằng máy, hãy mở
`grammar/verum.ebnf` trong kho lưu trữ trình biên dịch.
