---
title: "Khi nào nên dùng &checked T so với &T so với &unsafe T"
description: "Ba tầng tham chiếu, một quyết định."
locale: "vi"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/vi/docs/cookbook/references"
---

# Các tầng tham chiếu — lưu đồ quyết định {#reference-tiers-a-decision-flowchart}

**Theo đúng thứ tự, hãy tự hỏi mình:**

### 1. Tôi có quan tâm tới 1.2–1.7 ns cho mỗi lần giải tham chiếu không? {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **Không** → dùng `&T`. Mặc định cho hơn 90% mã nguồn.
- **Có** → tiếp tục.

### 2. Trình biên dịch có chứng minh được tham chiếu không bao giờ sống lâu hơn đích của nó không? {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **Có, tự động** — phân tích thoát (escape analysis) thăng hạng `&T` lên `&checked T`.
  Chi phí: 0 ns. Bạn không cần làm gì cả.
- **Có, nhưng tôi muốn bảo đảm điều đó** — yêu cầu `&checked T`
  một cách tường minh. Nếu phân tích thoát không thể chứng minh tính không thoát, trình biên dịch
  sẽ từ chối thăng hạng thay vì âm thầm lùi về một kiểm tra tại thời điểm chạy.
- **Không, và tôi sẵn sàng tự chứng minh điều đó** → `&unsafe T`.

### 3. Trường hợp còn lại {#3-otherwise}

`&T`. Ở mức **1.2–1.7 ns** (nằm gọn trong mục tiêu 15 ns), bước kiểm tra này
hầu như vô hình trong gần như toàn bộ mã nguồn.

## Bắt đầu nhanh {#quick-start}

Sử dụng tham chiếu `&T` mặc định cho các API thông thường và `&checked T` tường
minh ở những nơi bạn muốn xác minh thoát tại thời điểm biên dịch với chi phí bằng 0:

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## So sánh ba tầng tham chiếu {#three-tier-comparison}

| Tầng | Cú pháp | Chi phí mỗi lần giải tham chiếu | Căn cứ đảm bảo an toàn | Tình huống kích hoạt / trường hợp sử dụng điển hình |
|---|---|---|---|---|
| **Tầng 0** | `&T` / `&mut T` | ~1.2–1.7 ns (mục tiêu &lt; 15 ns) | Kiểm tra thế hệ + kỷ nguyên CBGR tại thời điểm chạy | Mặc định cho hơn 90% mã nguồn; tham chiếu lưu trong bộ sưu tập, trả về từ hàm hoặc đi qua ranh giới mờ |
| **Tầng 1** | `&checked T` / `&checked mut T` | 0 ns | Phân tích thoát tại thời điểm biên dịch | Vòng lặp nóng bên trong và nhân tính toán số học nơi bạn muốn báo lỗi biên dịch nếu lượt mượn vô tình thoát phạm vi |
| **Tầng 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | Chứng minh `// SAFETY:` do bên gọi ghi chú | Ranh giới FFI, bộ cấp phát tùy chỉnh trong `core.mem` và các cấu trúc dữ liệu không khóa đã được kiểm chứng |

---

## Trường hợp mặc định {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // giải tham chiếu có kiểm tra CBGR
}
```

95% thời gian đây là thứ bạn muốn. Phân tích thoát thường
loại bỏ bước kiểm tra này trong quá trình biên dịch AOT.

---

## `&checked T` tường minh {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

Dùng `&checked T` khi:

- Hàm nằm trên đường dẫn tối quan trọng về hiệu năng (được hồ sơ đo đạc xác nhận).
- Bạn muốn trình biên dịch từ chối mã đòi hỏi kiểm tra tại thời điểm chạy.
- Bên gọi tự nhiên giữ tham chiếu trong suốt thời gian lời gọi
  (cục bộ trên ngăn xếp, không lưu trữ xen giữa).

Khi phân tích thoát không thể xác lập rằng một tham chiếu `&checked T`
nằm trọn trong vòng đời đích của nó — ví dụ, nếu nó bị lưu vào một
trường khả biến, thoát ra khỏi phạm vi, hoặc đi qua một ranh giới mờ —
trình biên dịch sẽ từ chối thăng hạng. Hãy giữ `&T` cho các điểm đó, tái cấu trúc
mã để tránh làm thoát lượt mượn, hoặc dùng `&unsafe T` kèm một lập luận
an toàn tường minh. Xem [công cụ → LSP](/vi/docs/tooling/lsp#diagnostics) để biết
cách trình biên dịch trình bày thông tin chẩn đoán.

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: bên gọi đảm bảo dst.len() >= src.len() và các
    // vùng nhớ không chồng lấn lên nhau.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

Dùng `&unsafe T` khi:

- Viết lớp bọc FFI — con trỏ đến từ mã C.
- Triển khai các thành phần nguyên thủy trong `core.mem`.
- Bạn cần chi phí bằng không VÀ trình biên dịch không thể chứng minh an toàn VÀ bạn có thể
  diễn giải rõ ràng vì sao nó an toàn trong một chú thích.

Mọi lượt dùng `&unsafe T` đều phải được biện minh. Quy ước:

```verum
// SAFETY: <bất biến bạn dựa vào, và cách nó được bảo đảm>.
let out: &unsafe T = ...;
```

---

## Kiểm tra khả năng thăng hạng {#promotion-inspection}

```bash
verum analyze --escape
```

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Tầng 0** = `&T` với một bước kiểm tra CBGR tại thời điểm chạy.
- **Tầng 1** = `&checked T` (tường minh hoặc được thăng hạng tự động).
- **Tầng 2** = `&unsafe T`.

Tỷ lệ thăng hạng thấp trên một hàm chạy nóng đồng nghĩa với việc trình biên dịch buộc phải giữ lại
bước kiểm tra. Hãy điều tra — các lý do phổ biến do `--escape` báo cáo bao gồm:

- Tham chiếu thoát ra khỏi phạm vi hoặc bị lưu vào một trường khả biến.
- Nó đi qua ranh giới `async/await` hoặc xử lý ngoại lệ.
- Nó được truyền vào một hàm ngoài hoặc ranh giới mờ (closure,
  đối tượng giao thức).
- Phép cấp phát không chi phối tất cả các điểm sử dụng hoặc độ tin cậy rơi xuống dưới
  ngưỡng thăng hạng.

---

## Các thành ngữ (Idioms) {#idioms}

### Mượn ngắn hạn trong vòng lặp {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item là &Item, được thăng hạng
    process(item);
}
```

Hầu như luôn là một `&checked` với chi phí bằng không.

### Tham chiếu được lưu trữ → hãy sở hữu nó thay thế {#stored-reference-own-it-instead}

```verum
// Phân tích cú pháp được, nhưng `'a` bị loại bỏ — nó không hứa hẹn điều gì
type Cache<'a> is { data: &'a Map<Key, Value> };

// Hãy nói đúng điều bạn muốn: bản ghi sở hữu một handle có đếm tham chiếu
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>` lưu một handle trên heap có đếm tham chiếu; `&T` mang một
`ThinRef` 16 byte (con trỏ + thế hệ + epoch/quyền năng) hoặc `FatRef` 32 byte.
Đối với các bản ghi sống lâu, việc sở hữu một `Shared<T>` thể hiện
ranh giới quyền sở hữu một cách rõ ràng và tránh giữ các tham chiếu ở Tầng 0.

### Chuỗi phương thức {#chained-methods}

```verum
user.address.city.name       // mỗi lần giải tham chiếu `.` tốn 1.2–1.7 ns trừ khi được thăng hạng
```

Trình tối ưu hóa thường gộp các kiểm tra CBGR liền kề thành một
lần xác thực duy nhất ở đầu chuỗi.

---

## Xem thêm {#see-also}

- **[Ngôn ngữ → CBGR](/vi/docs/language/cbgr)** — cơ chế hoạt động của bước kiểm tra.
- **[Kiến trúc → Bên trong CBGR](/vi/docs/architecture/cbgr-internals)**
  — cấu trúc dữ liệu, phân tích thoát, thuật toán thăng hạng.
- **[Hiệu năng](/vi/docs/guides/performance)** — khi nào thì ngay cả 1.2–1.7 ns cũng quan trọng.
