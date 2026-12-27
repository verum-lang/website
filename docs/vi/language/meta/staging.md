---
sidebar_position: 5
title: "Quote đa tầng"
description: "Siêu lập trình phân tầng N cấp trong Verum — meta(N), quote(M), lift xuyên tầng, $(stage N){ ... }, và thoát tầng $$."
locale: "vi"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/vi/docs/language/meta/staging"
---

# Quote đa tầng {#multi-stage-quoting}

Trong siêu lập trình đơn tầng, một `meta fn` chạy ở **tầng 1** và tạo ra mã cho **tầng 0** (lúc chạy). Verum tổng quát hóa điều này thành **quote N tầng**: một hàm tầng 2 sinh ra các hàm meta tầng 1, một hàm tầng 3 sinh ra các hàm tầng 2, và cứ thế tiếp tục.

## Bắt đầu nhanh {#quick-start}

Tách biệt phân tầng thời điểm biên dịch (`@const fn` được đánh giá thành các
hằng số `const`) khỏi quá trình thực thi lúc chạy ở tầng 0 trong `fn main()`:

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## Các tầng và phép tính tầng {#stages-and-stage-arithmetic}

| Tầng | Cú pháp | Sinh ra |
|:----:|---------|---------|
| 0 | `fn` (lúc chạy) | Thực thi lúc chạy |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` hoặc `quote(0) { ... }` → mã tầng 0 |
| 2 | `meta(2) fn` | `quote { ... }` hoặc `quote(1) { ... }` → mã `meta fn` tầng 1 |
| 3 | `meta(3) fn` | `quote { ... }` hoặc `quote(2) { ... }` → mã `meta(2) fn` tầng 2 |

Bất biến nhất quán tầng cơ bản (`grammar/verum.ebnf` `meta_modifier` và `quote_expr`, được cưỡng chế bởi mã lỗi **`M405`**):

> Bên trong một hàm ở tầng `N`, `quote { ... }` trần mặc định nhắm tới tầng `N - 1`.
> Một `quote(M) { ... }` tường minh **phải thỏa mãn `M < N`**.

Viết `quote(2) { ... }` trực tiếp bên trong `meta(2) fn` là một lỗi tầng (`M405: Quote stage 2 >= current stage 2`); một hàm tầng 2 quote mã **tầng 1** bằng `quote(1) { ... }` (hoặc `quote { ... }` trần), và bên trong `meta fn` tầng 1 được sinh ra đó, `quote(0) { ... }` (hoặc `quote { ... }` trần) lại quote mã **tầng 0**.

## Khi nào đa tầng thực sự đáng dùng {#when-multi-stage-is-worth-it}

Hầu hết mã lúc biên dịch chỉ cần tầng 1. Hãy dùng tới `meta(2)` khi bạn có một bài toán sinh mã hai cấp thực sự:

- **Thư viện sinh macro** — một thư viện sinh ra các derive hoặc codec tầng 1 được chuyên biệt hóa riêng cho lược đồ hoặc giao thức do người dùng cung cấp.
- **Chuyên biệt hóa phân tầng** — tầng 2 phát ra một bộ sinh tầng 1 chuyên biệt hóa theo kích thước hoặc bố cục bộ nhớ cố định, sau đó tầng 1 mở rộng thành các kernel chạy lúc thực thi.
- **Bộ sinh chiến thuật** — tầng 2 tạo ra các chiến thuật chứng minh tầng 1 có thể tái sử dụng.

## Khai báo hàm tầng 2 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Tầng 2 sinh ra mã tầng 1 bằng quote(1) (hoặc quote trần):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Tầng 1 sinh ra mã chạy tầng 0 bằng quote(0) (hoặc quote trần):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Đọc từ ngoài vào trong:

1. `meta(2) fn generator_for<T>` chạy ở tầng 2.
2. `quote(1) { ... }` hạ tầng từ 2 xuống 1, tạo ra các token của một `meta fn inner()` ở tầng 1.
3. Bên trong `inner()`, `quote(0) { ... }` hạ tầng từ 1 xuống 0, tạo ra một hàm lúc chạy.

## Tham chiếu xuyên tầng {#cross-stage-references}

Một ràng buộc được tạo ở tầng `N` **không tự động khả kiến** bên trong khối quote nhắm tới tầng `N - 1` hoặc thấp hơn; bạn phải vượt qua ranh giới tầng một cách tường minh. Ba cơ chế xử lý việc này:

### `lift(expr)` — nâng giá trị thành token {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` đánh giá `expr` tại tầng hiện tại và nhúng giá trị của nó dưới dạng một literal token vào đầu ra được quote (cú pháp rút gọn cho `$(stage current){ expr }`):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // ràng buộc ở tầng 1
    quote(0) {
        let y: Int = lift(x);    // được gắn sẵn thành literal 42 trong mã tầng 0
    }
}
```

### `$(stage N){ expr }` — thoát tầng tường minh {#stage-n-expr-explicit-stage-escape}

Đánh giá `expr` ở tầng `N` và nối ghép kết quả vào quote bao ngoài:

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### Độ sâu nối ghép đa tầng (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

Số lượng ký tự `$` đứng đầu chọn số cấp quote đi ngược lên mà phép nối ghép đọc từ đó:

- `$var` — nối ghép từ bộ sinh của quote bao ngoài trực tiếp (tầng `N - 1` bên trong bộ sinh tầng `N`, hoặc tầng 1 bên trong quote tầng 0).
- `$$var` — nối ghép từ cấp quote ở ngoài thêm một nấc (tầng 2 vào quote tầng 0 lồng bên trong quote tầng 1).
- `$$$var` — nối ghép từ cấp ở ngoài thêm hai nấc (tầng 3 vào tầng 0).

Quy tắc tương tự áp dụng cho nối ghép biểu thức (`${expr}`, `$${expr}`) và phép lặp (`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // được nối ghép nguyên văn từ tầng 2 vào tầng 0
            }
        }
    }
}
```

Viết `$body` trong `quote(0)` bên trong sẽ tìm kiếm một ràng buộc tầng 1 tên `body` thay vì tham số tầng 2.

## Lỗi lệch tầng {#stage-mismatch-errors}

Trình biên dịch theo dõi tầng của mọi hàm, quote và ràng buộc, đồng thời phát ra các lỗi dòng `M` có cấu trúc và cảnh báo lint `W10xx` khi có vi phạm:

| Mã | Nguyên nhân | Cách khắc phục |
|----|-------------|----------------|
| `M006` | Cấp tầng không hợp lệ trong `meta(N)` hoặc `quote(M)` | Dùng một cấp tầng là số nguyên không âm hợp lệ |
| `M007` | Vi phạm tính nhất quán tầng | Giữ thứ tự các lời gọi xuyên tầng đi từ tầng cao hơn xuống tầng thấp hơn |
| `M405` | `QuoteStageError`: `quote(target)` có `target >= current` | Đảm bảo `target < current` (ví dụ `quote(1)` bên trong `meta(2) fn`) |
| `M406` | `LiftTypeMismatch`: không thể nâng giá trị thành token | Trích xuất một biểu diễn nâng được (kiểu nguyên thủy, `Text`, `TokenStream`, `List`) trước khi gọi `lift(...)` |
| `W1000` / `W1001` / `W1002` | Cảnh báo lint về tầng: lệch tầng quote, tầng không dùng, hoặc hạ bậc tầng | Căn chỉnh lại chú thích tầng cho khớp với độ sâu lồng quote thực tế |

## Giới hạn của `lift` {#lift-limits}

Những giá trị có biểu diễn token chuẩn lúc biên dịch có thể được nâng lên (các kiểu nguyên thủy như `Int`, `Float`, `Bool`, `Char`, `Text`, `TokenStream`, `Token`, và `List` gồm các giá trị nâng được). Các giá trị không có biểu diễn mã nguồn sẽ không thể nâng và báo lỗi **`M406`**:

- Con trỏ hàm hoặc closure.
- Tham chiếu (`&T`, `&checked T`, `&unsafe T`).
- Các handle lúc chạy mờ đục (socket, bộ mô tả tệp, mutex).

Hãy trích xuất siêu dữ liệu có thể tuần tự hóa (tên, số lượng, hằng nguyên thủy) trước khi gọi `lift(...)`.

## Phân tầng và tính vệ sinh {#staging-and-hygiene}

Mỗi tầng duy trì tập phạm vi vệ sinh riêng. Hãy dùng `Hygiene.stage_unique_ident(base)` (hoặc `StageInfo.stage_unique_ident(base)`) khi sinh các định danh phải luôn phân biệt qua các tầng lồng nhau:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // ràng buộc phân biệt được sinh ở tầng 2
                let $inner_name = 2;   // ràng buộc phân biệt được sinh ở tầng 1
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Gỡ lỗi mã đa tầng {#debugging-multi-stage-code}

1. **Ngữ cảnh `StageInfo` (`core.meta.contexts.StageInfo`)** — truy vấn trực tiếp trạng thái tầng bên trong một `meta fn` và ghi log qua `CompileDiag.emit_note(...)`:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Giới hạn theo từng tầng: `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Chẩn đoán lệch tầng** — báo cáo span gây lỗi kèm theo tầng hiện tại, tầng đích và gợi ý khắc phục ngay trong thông điệp chẩn đoán.

## Ví dụ thực tế — chuyên biệt hóa kernel theo tầng {#practical-example-staged-kernel-specialisation}

Một bộ sinh tầng 2 nhận kích thước tensor lúc biên dịch và phát ra một hàm meta tầng 1 được may đo theo hình dạng đó, hàm này đến lượt mình lại phát ra một hàm tầng 0 lúc chạy với kích thước tile đã tính được gắn sẵn bên trong:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## Xem thêm {#see-also}

- **[Mô hình biên dịch](./compilation-model)** — đường ống đa lượt và các đảm bảo hộp cát.
- **[Quote và tính vệ sinh](./quote-and-hygiene)** — quote đơn tầng và tính vệ sinh tập hợp phạm vi.
- **[API luồng token](./token-api)** — `TokenStream`, `Token`, `MetaSpan`, và `StageInfo`.
- **[Chẩn đoán](./error-codes)** — `M006`, `M007`, `M405`, `M406`, và `W1000`–`W1002`.
