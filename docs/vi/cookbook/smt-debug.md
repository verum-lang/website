---
title: Gỡ lỗi khi SMT thất bại
description: "Khi bộ giải không chứng minh được nghĩa vụ của bạn — cẩm nang chẩn đoán."
locale: "vi"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/vi/docs/cookbook/smt-debug"
---

# Gỡ lỗi các lỗi SMT {#debugging-smt-failures}

Bạn đã thêm `@verify(formal)` vào một hàm, trình biên dịch báo rằng bộ giải không thể chứng minh hậu điều kiện (postcondition), và bạn chưa biết nguyên nhân. Trang này là cẩm nang xử lý.

## Bắt đầu nhanh {#quick-start}

So sánh một phản ví dụ thất bại với hậu điều kiện `@verify(formal)` đã được sửa lại
(`result >= 0`) để bộ giải SMT chứng minh gọn gàng:

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### Bốn trạng thái {#the-four-states}

| Bộ giải trả về | Ý nghĩa | Hành động của bạn |
|---|---|---|
| `unsat` | nghĩa vụ đúng | không cần làm gì — biên dịch tiếp tục |
| `sat` + phản ví dụ | **sai** — nghĩa vụ có thể bị vi phạm | sửa mã nguồn hoặc nới lỏng hợp đồng |
| `unknown` | không thể quyết định kịp / quá khó | làm cho nghĩa vụ đơn giản hơn |
| timeout | không hoàn tất trong `solver_timeout_ms` | đơn giản hóa hoặc tăng ngân sách thời gian |

### Đọc phản ví dụ {#read-the-counter-example}

`verum verify` in ra báo cáo theo từng hàm thay vì chẩn đoán gắn vào dòng mã nguồn. Chẳng hạn, kiểm chứng `fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }` cho ra:

```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Không có số dòng mã nguồn hay dấu mũ chỉ vị trí — phản ví dụ là một danh sách phẳng các phép gán dưới `Counterexample:`, và đó là đầu vào vi phạm *yếu nhất* mà bộ giải tìm thấy khi kiểm tra hàm theo phương pháp ký hiệu (symbolically), không nhất thiết là một giá trị gắn với điểm gọi cụ thể nào. Với nghĩa vụ kiểu `push`, bạn sẽ đọc dạng tương tự, với các trường của `self` và giá trị được đẩy vào thay cho `result`/`x`.

Thông thường phản ví dụ sẽ chỉ ra một trường hợp biên mà bạn chưa tính đến (tràn số, tập hợp rỗng, NaN).

### Cờ chẩn đoán {#diagnostic-flags}

Yêu cầu bộ chứng minh tường thuật lại những gì nó đã làm:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

Mỗi dòng nêu tên chiến thuật (tactic), mục tiêu đối mặt và kết quả; lệnh `apply` còn báo cáo thêm cách bổ đề (lemma) được khởi tạo và, khi thất bại, cả hai vế của phép hợp nhất (unification). Điều này giúp phân biệt hai lỗi nhìn bề ngoài giống hệt nhau: một mục tiêu *khó*, và một mục tiêu *không bị ràng buộc* vì vị từ (predicate) của nó chưa bao giờ được phản chiếu (reflected).

Dùng `verum verify --dump-smt <DIR>` để lưu các truy vấn SMT-LIB được sinh ra cho việc kiểm tra ngoại tuyến và `--check-smt-formula <FILE>` để phát lại một truy vấn đơn lẻ.

Đo thời gian từng nghĩa vụ:

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← slow
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### Cẩm nang — "bộ giải không chứng minh được một nghĩa vụ đúng" {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. Nó có thực sự đúng không? {#1-is-it-actually-true}

Hiển nhiên nhưng thiết yếu. Lần theo từng bước bằng tay; viết một bài kiểm thử tính chất (property test):

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

Nếu bài kiểm thử tính chất tìm ra phản ví dụ, mệnh đề là sai.

#### 2. Thiếu bất biến {#2-missing-invariant}

Đối với vòng lặp: các mệnh đề `invariant` phải suy ra được hậu điều kiện khi kết hợp với điều kiện thoát. Những thiếu sót phổ biến:

- Cận của biến lặp (`0 <= i && i <= n`).
- Bất biến của biến tích lũy (`sum == i * (i+1) / 2`).
- Bất biến cấu trúc (`xs.iter().take(i).all(|x| pred(x))`).

Hãy viết trạng thái sau vòng lặp dưới dạng hội (conjunction); mỗi thành phần hội đều cần được hỗ trợ tường minh từ một bất biến.

#### 3. Thiếu `decreases` {#3-missing-decreases}

Tính dừng của vòng lặp không được chứng minh tự động cho các vòng lặp phức tạp. Hãy cung cấp mệnh đề `decreases measure;` tường minh.

#### 4. Vấn đề với lượng từ {#4-quantifier-trouble}

`forall x: Int. P(x)` — không có cận — buộc bộ giải phải tự tổng hợp các phép thể hiện (instantiation). Hãy giới hạn cận cho nó:

```verum
forall i in 0..n. P(i)               // có cận
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. Số học phi tuyến {#5-nonlinear-arithmetic}

Các bộ điều hợp bộ giải (solver adapter) khác nhau có sức mạnh khác nhau với bài toán phi tuyến. Bộ định tuyến năng lực đã chuyển các mục tiêu phi tuyến tới bộ điều hợp mạnh nhất hiện có, nhưng nếu vẫn chưa đủ, hãy nâng cấp chiến lược:

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)` bổ sung khả năng tổng hợp bất biến sâu hơn lên trên danh mục SMT hình thức, còn `@verify(reliable)` kiểm tra chéo các phán quyết của bộ giải trên nhiều bộ điều hợp. Nếu không được nữa, hãy cung cấp các bổ đề để tuyến tính hóa lập luận.

#### 6. Hàm trợ giúp chưa bao giờ được phản chiếu {#6-the-helper-never-reflected}

Nếu vị từ gọi một hàm trợ giúp, hàm trợ giúp đó phải đủ điều kiện để phản chiếu (thuần túy, một biểu thức duy nhất, có tham số hóa). Nếu không, bộ giải chỉ nhìn thấy một hàm không diễn giải (uninterpreted function) mà nó không thể khai triển — và mục tiêu bị không ràng buộc chứ không phải do khó. Các cảnh báo phản chiếu sẽ chỉ rõ hàm lá nào đã thất bại.

Xem [Các hàm logic](/vi/docs/cookbook/logic-functions).

#### 7. Quá nhiều nghĩa vụ trong một hàm {#7-too-many-obligations-in-one-function}

Hãy tách hàm ra. Mỗi nghĩa vụ được giải độc lập; các mục tiêu nhỏ hơn sẽ dễ giải hơn.

### Cẩm nang — "bộ giải bị hết thời gian" {#playbook-solver-times-out}

1. **Tăng ngân sách thời gian** (tạm thời, để xem có phải do giới hạn cứng hay không):

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **Đơn giản hóa thân hàm**. Tách các phép tính trung gian thành những hàm trợ giúp có hợp đồng riêng. Tách các hậu điều kiện dạng hội.

3. **Nâng cấp chiến lược**:

   ```verum
   @verify(thorough)    // danh mục SMT hình thức + kiểm tra bất biến đầy đủ
   @verify(reliable)    // đồng thuận liên bộ giải trên nhiều bộ điều hợp
   @verify(certified)   // chứng chỉ chứng minh được kiểm tra lại bởi nhân chứng minh
   ```

   Bộ định tuyến năng lực đã tự động chuyển các mục tiêu phi tuyến / chuỗi / tìm mô hình hữu hạn tới bộ điều hợp mạnh nhất hiện có, và chuyển các mục tiêu LIA / bitvector / mảng tới bộ điều hợp rẻ nhất, vì vậy bạn không cần ghim backend — nâng cấp chiến lược mới là đòn bẩy đúng đắn.

4. **Cung cấp gợi ý quy nạp**:

   ```verum
   // Chứng minh riêng một bổ đề; dùng nó trong chứng minh chính.
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **Chỉ dùng `assume` như một tiền đề `unsafe` bất đắc dĩ** (hãy ưu tiên một `lemma` đã chứng minh hoặc một `assert(...)` có kiểm tra bất cứ khi nào có thể — một `assume` sai sẽ gây ra hành vi không xác định lúc chạy):

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: bất biến của bên gọi bảo đảm `condition_that_holds` đúng tại đây.
   unsafe { assume(condition_that_holds); }
   // ... phần còn lại của hàm ...
   ```

### Cẩm nang — "phản ví dụ trông kỳ lạ" {#playbook-counter-example-is-weird}

"Kỳ lạ" thường rơi vào một trong các trường hợp sau:

- **Tràn số nguyên**: `Int` là số 64-bit; phản ví dụ có thể liên quan đến các giá trị gần `Int.MAX`. Hãy thêm cận tường minh.
- **NaN / vô cực**: Số thực dấu phẩy động cho phép NaN, vốn ≠ với mọi thứ. Hãy dùng điều kiện canh `is_finite()`.
- **Tập hợp rỗng**: kích thước bằng không làm gãy nhiều bất biến. Hãy thêm tinh chỉnh `self.len() > 0` hoặc xử lý trường hợp rỗng.
- **Trường ma (ghost field)**: một trường có giá trị không bị ràng buộc. Hãy thêm bất biến liên kết nó với trạng thái quan sát được.

### Cẩm nang — "bất đồng giữa các bộ giải" {#playbook-solver-disagreement}

Với `@verify(reliable)`, nhiều bộ điều hợp bộ giải cùng kiểm tra một nghĩa vụ và phải đồng thuận. Nếu hai bộ trả về phán quyết trái ngược nhau, đó có thể là lỗi của bộ giải chứ không phải khiếm khuyết trong mã của bạn. Cách xử lý:

1. **Kiểm tra các truy vấn thô và dấu vết giao thức** bằng `verum verify --dump-smt <DIR>` và `verum verify --solver-protocol`.
2. **Kiểm tra hết thời gian (timeout)** — đôi khi `unknown` dưới giới hạn tài nguyên biểu hiện khác nhau giữa các bộ điều hợp.
3. **Báo lỗi** kèm theo ví dụ tái hiện tối thiểu — gửi cho cả Verum lẫn người bảo trì bộ giải thượng nguồn.

### Mẹo chung {#general-tips}

- **Bắt đầu nhỏ**: kiểm chứng hoàn chỉnh một hàm ngắn trước khi thêm `@verify(formal)` trên toàn dự án.
- **Chứng minh tăng dần**: chứng minh các mệnh đề con dưới dạng các `lemma` có tên để định lý chính có thể `apply`.
- **Lưu ý bộ nhớ đệm (cache)**: nếu bạn chỉ sửa phần thân hàm mà bộ giải đột ngột báo lỗi, hãy thử `verum smt-stats --reset`.
- **In thông tin gỡ lỗi**: chạy `VERUM_TRACE_PROOFS=1 verum verify <file>` để xem dấu vết tìm kiếm chiến thuật, `verum verify --solver-protocol <file>` để ghi nhật ký mọi lệnh và phản hồi của bộ giải (`[→]` / `[←]`) ra stderr, hoặc `verum verify --profile-obligation --function <name> <file>` để đo thời gian từng mệnh đề hợp đồng trên một hàm.

### Xem thêm {#see-also}

- **[Kiểm chứng → Định tuyến SMT](/vi/docs/verification/smt-routing)** — bộ giải nào xử lý loại bài toán nào.
- **[Kiểm chứng → Chứng minh](/vi/docs/verification/proofs)** — khi SMT không đủ, hãy viết chứng minh.
- **[Kiến trúc → Đường ống kiểm chứng](/vi/docs/architecture/verification-pipeline)** — kiến trúc nội bộ của hệ thống con kiểm chứng SMT.
