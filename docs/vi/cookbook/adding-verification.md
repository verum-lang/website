---
title: "Thêm `@verify(formal)` vào một hàm hiện có"
description: "Đưa một hàm thông thường lên các bậc kiểm chứng cao hơn."
locale: "vi"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "642fb694b3cd98a3"
slug: "/vi/docs/cookbook/adding-verification"
---

# Thêm `@verify(formal)` {#adding-verify-formal}

Mã nguồn hiện có đã tự động nhận `@verify(static)` — phân tích luồng dữ liệu + CBGR +
các kiểu tinh chỉnh cơ bản. Dưới đây là cách nâng cấp một hàm lên mức kiểm chứng SMT.

### Điểm xuất phát {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Bước 1 — phát biểu bất biến liên tham số {#step-1-state-the-cross-parameter-invariant}

`hi >= lo` là điều kiện cần để `clamp` có nghĩa. Hãy mã hóa điều kiện đó:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

Những nơi gọi hàm không chứng minh được `hi >= lo` giờ sẽ gặp lỗi biên dịch.

### Bước 2 — thêm hậu điều kiện {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Bước 3 — bật SMT {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Biên dịch:

```
[verify] clamp   ✓ (formal, 6 ms)
```

Xong — bộ định tuyến năng lực đã điều phối tới lớp SMT và hậu điều kiện
đã được chứng minh trên mọi nhánh thực thi.

### Nâng cấp vòng lặp — thêm các bất biến {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Ba thành phần chính:

- **`invariant`** giữ nguyên khi bắt đầu vòng lặp và sau mỗi lần lặp.
- **`decreases`** giảm nghiêm ngặt sau mỗi lần lặp — chứng minh tính dừng.
- Bất biến + điều kiện thoát vòng lặp `!(i < n)` suy ra hậu điều kiện.

### Nâng cấp lên chế độ danh mục bộ giải {#graduating-to-portfolio}

Đối với 1% mã nguồn trọng yếu nhất của bạn:

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

Chạy song song nhiều bộ điều hợp bộ giải và xác nhận chúng đồng thuận với nhau. Chi phí
biên dịch tăng ~2× cho riêng hàm đó. Nếu có bất đồng → CI thất bại kèm chẩn đoán chi tiết.

### Khi SMT thất bại {#when-smt-fails}

Các lỗi thường gặp và cách khắc phục:

**"Timed out after 5000 ms"**: lượng từ không bị chặn, tính phi tuyến tính cao,
hoặc một vị từ mà bộ giải không thể phân tách.

- Thêm khẳng định trung gian: `assert(helper_lemma());` — giúp chia nhỏ
  chứng minh.
- Đưa một vị từ phức tạp vào một hàm phản chiếu có tên để bộ giải
  có thể tái sử dụng.
- Nâng lên `@verify(thorough)` — chạy đua song song các bộ điều hợp bộ giải
  khả dụng và tìm kiếm chứng minh dựa trên chiến thuật; mỗi bộ điều hợp xử lý
  số học phi tuyến và chuỗi với thế mạnh khác nhau, nên việc chạy đua thường
  khai thông được các mục tiêu khó.
- Chặn phạm vi lượng từ: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: bộ giải đã tìm thấy một đầu vào vi phạm
hợp đồng.

- Đọc kỹ phản ví dụ — đôi khi hợp đồng mới là thứ bị sai,
  chứ không phải mã nguồn.
- Hoặc mã nguồn sai trong một trường hợp biên bạn chưa tính tới.

**"Cannot prove termination"**: thiếu hoặc sai biểu thức `decreases`.

- Mọi độ đo có nền tảng tốt (well-founded measure) đều dùng được: `n - i`, `xs.len()`, thứ tự cặp từ điển
  `(xs.len(), ys.len())`.
- Với đệ quy bất thường, hãy cung cấp `decreases measure_fn(&inputs)`.

### Mẹo quy trình làm việc {#workflow-tip}

Bắt đầu nghiêm ngặt, nới lỏng khi cần:

```
@verify(runtime)      →   tạo mẫu thử; chỉ kiểm tra assert
@verify(static)       →   mặc định; miễn phí
@verify(formal)       →   chú thích bất biến; lớp SMT chứng minh
@verify(thorough)     →   trọng yếu về an toàn; nhiều bộ điều hợp
@verify(certified)    →   cấp nhân chứng minh; yêu cầu hạng tử chứng minh
```

Và tiếp tục đẩy các thành phần xuống các bậc dưới trong danh sách khi mã nguồn trưởng thành hơn.

### Xem thêm {#see-also}

- **[Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)**
- **[Định tuyến SMT](/vi/docs/verification/smt-routing)** — cách lựa chọn các bộ điều hợp bộ giải.
- **[Hướng dẫn cấu trúc dữ liệu được kiểm chứng](/vi/docs/tutorials/verified-data-structure)**
  — hướng dẫn đầy đủ với bất biến vòng lặp.
