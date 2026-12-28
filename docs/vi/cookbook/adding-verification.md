---
title: "Thêm @verify(formal) vào một hàm hiện có"
description: "Đưa một hàm thông thường lên các bậc kiểm chứng cao hơn."
locale: "vi"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/vi/docs/cookbook/adding-verification"
---

# Thêm `@verify(formal)` {#adding-verify-formal}

Mã nguồn hiện có đã tự động nhận `@verify(static)` — phân tích luồng dữ liệu + CBGR +
các kiểu tinh chỉnh cơ bản. Dưới đây là cách nâng cấp một hàm lên mức kiểm chứng SMT.

## Bắt đầu nhanh {#quick-start}

Nâng cấp hàm trợ giúp `clamp` lên `@verify(formal)` với điều kiện tinh chỉnh tham số
(`hi: Int { self >= lo }`) và các mệnh đề hậu điều kiện (`where ensures ...`):

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Các cấp độ kiểm chứng và mệnh đề vòng lặp {#verification-levels-summary}

| Chú thích / mệnh đề | Nội dung kiểm tra | Chi phí điển hình | Khi nào nên dùng |
|---|---|---|---|
| `@verify(runtime)` | Chỉ phát sinh khẳng định tại thời điểm chạy (không gọi SMT) | 0 ms biên dịch | Dựng nguyên mẫu sớm và các ranh giới động |
| `@verify(static)` | Phân tích luồng dữ liệu, CBGR và kiểm tra kiểu cấu trúc | &lt; 1 ms | Các hàm thường ngày (luồng nhanh mặc định) |
| `@verify(fast)` | SMT định tuyến theo năng lực với thời gian chờ ngắn (trường hợp chưa biết không gây chặn) | ~1–10 ms | Chỉnh sửa lặp nhanh có phản hồi tức thì |
| `@verify(formal)` | Chứng minh SMT đầy đủ cho `requires`, `ensures` và các kiểu tinh chỉnh | ~5–100 ms | Các bất biến sản xuất và logic nghiệp vụ |
| `@verify(thorough)` / `reliable` / `certified` | Chạy đua nhiều bộ giải, đối chiếu chéo kết quả và chứng chỉ được nhân kiểm tra | 50 ms – vài giây | Bộ phân tích nhạy cảm bảo mật, mật mã học và bộ cấp phát bộ nhớ |
| `invariant <pred>` / `decreases <expr>` | Bất biến quy nạp vòng lặp + đại lượng dừng nghiêm ngặt | Được chứng minh cùng `@verify(formal)` trở lên | Mọi vòng lặp bên trong một hàm được kiểm chứng hình thức |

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

Biên dịch và kiểm chứng:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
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

### Nâng cấp lên kiểm chứng kỹ lưỡng và kiểm chứng chéo nhiều bộ giải {#graduating-to-thorough-and-cross-solver-verification}

Đối với 1% mã nguồn trọng yếu nhất của bạn, hãy nâng cấp vượt lên trên `@verify(formal)`:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** kết hợp kiểm chứng SMT đầy đủ với kiểm tra sâu hơn
  các bất biến vòng lặp và kiểu dữ liệu.
- **`@verify(reliable)`** kiểm tra nghĩa vụ trên nhiều bộ điều hợp bộ giải
  và yêu cầu chúng đồng thuận với nhau; bất đồng sẽ khiến kiểm chứng thất bại
  kèm chẩn đoán chi tiết.

### Khi SMT thất bại {#when-smt-fails}

Các lỗi thường gặp và cách khắc phục:

**"Timeout after 10000ms (limit 10000ms)"** (thời gian chờ mặc định là `10_000` ms): lượng từ không bị chặn, tính phi tuyến tính cao,
hoặc một vị từ mà bộ giải không thể phân tách.

- Thêm khẳng định trung gian: `assert(helper_lemma());` — giúp chia nhỏ
  chứng minh.
- Đưa một vị từ phức tạp vào một hàm phản chiếu có tên để bộ giải
  có thể tái sử dụng.
- Nâng lên `@verify(thorough)` (kiểm chứng hình thức + kiểm tra đầy đủ bất biến)
  hoặc `@verify(reliable)` (đồng thuận chéo giữa nhiều bộ giải), hoặc cung cấp
  các gợi ý `lemma` và chứng minh chiến thuật tường minh qua `@verify(proof)`.
- Chặn phạm vi lượng từ: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: bộ giải đã tìm thấy một đầu vào vi phạm
hợp đồng.

- Đọc kỹ phản ví dụ — đôi khi hợp đồng mới là thứ bị sai,
  chứ không phải mã nguồn.
- Hoặc mã nguồn sai trong một trường hợp biên bạn chưa tính tới.

**"Cannot prove termination"**: thiếu hoặc sai biểu thức `decreases`.

- Mọi độ đo có nền tảng tốt (well-founded measure) đều dùng được: `n - i`, `xs.len()`, hoặc các độ đo theo thứ tự từ điển
  phân cách bằng dấu phẩy (`decreases xs.len(), ys.len()`).
- Với đệ quy bất thường, hãy cung cấp `decreases measure_fn(&inputs)`.

### Mẹo quy trình làm việc {#workflow-tip}

Bắt đầu nghiêm ngặt, nới lỏng khi cần:

```
@verify(runtime)      →   tạo mẫu thử; chỉ kiểm tra assert lúc chạy
@verify(static)       →   mặc định; phân tích luồng dữ liệu bảo thủ
@verify(fast)         →   SMT có giới hạn
@verify(formal)       →   danh mục SMT đầy đủ
@verify(proof)        →   chứng minh bằng chiến thuật do người dùng viết
@verify(thorough)     →   hình thức + đầy đủ bất biến
@verify(reliable)     →   đồng thuận chéo giữa các bộ giải
@verify(certified)    →   chứng chỉ chứng minh được nhân kiểm tra lại
```

Và tiếp tục đẩy các thành phần xuống các bậc dưới trong danh sách khi mã nguồn trưởng thành hơn.

### Xem thêm {#see-also}

- **[Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)**
- **[Định tuyến SMT](/vi/docs/verification/smt-routing)** — cách lựa chọn các bộ điều hợp bộ giải.
- **[Hướng dẫn cấu trúc dữ liệu được kiểm chứng](/vi/docs/tutorials/verified-data-structure)**
  — hướng dẫn đầy đủ với bất biến vòng lặp.
