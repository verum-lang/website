---
sidebar_position: 4
title: Hợp đồng
description: "Tài liệu Verum: Hợp đồng."
locale: "vi"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/vi/docs/verification/contracts"
---

# Hợp đồng {#contracts}

Hợp đồng gắn các tiền điều kiện, hậu điều kiện và bất biến vào hàm
và vòng lặp. Chúng là cầu nối giữa «tôi nghĩ điều này đúng» và
«trình biên dịch đã chứng minh điều này đúng».

:::note{title="`verum check` không chạy pha kiểm tra nghĩa vụ SMT"}
`verum check` kiểm tra kiểu và đối với những gì không thể phân giải
tĩnh, nó quay về xác nhận lúc chạy (runtime assertion) — lệnh này
không gọi bộ giải, nên không thể báo cáo bất kỳ lỗi hợp đồng nào.
`verum verify` là điểm vào chuyên dụng để giải quyết các nghĩa vụ
`requires`/`ensures`/tinh chỉnh thông qua SMT và có thể thất bại trên
các nghĩa vụ đó. Nếu bạn đang cố gắng xem một vi phạm hợp đồng mà
`verum check` không báo gì, điều đó là bình thường — hãy dùng
`verum verify`.
:::

## Cú pháp mệnh đề tổng quan {#clause-syntax-at-a-glance}

Verum chấp nhận các mệnh đề hợp đồng ở hai dạng tương đương.

**Dạng trần (bare form)** — mỗi từ khóa mệnh đề đứng độc lập trên
dòng chữ ký riêng của nó. Mỗi tiền điều kiện dùng `requires` riêng;
mỗi hậu điều kiện dùng `ensures` riêng. Đây là dạng được sử dụng xuyên
suốt thư viện chuẩn và các đặc tả tuân thủ VCS trong
`vcs/specs/L1-core/proof/contracts/`:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

**Dạng `where`** — được chấp nhận cho chữ ký một dòng với một
mệnh đề `ensures`:

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Hai điểm cần lưu ý mà trình biên dịch áp đặt hiện nay:

1. `where requires` không phân tích cú pháp được — hãy dùng từ khóa
   `requires` trần trên dòng chữ ký riêng của nó.
2. Mỗi tiền điều kiện / hậu điều kiện dùng từ khóa riêng; việc nối
   bằng dấu phẩy trên một dòng (ví dụ `requires a, b, c` hoặc
   `ensures x, y`) sẽ thất bại khi phân tích cú pháp. Hãy lặp lại từ
   khóa cho mỗi mệnh đề.

## `requires` — tiền điều kiện {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Nhiều tiền điều kiện: lặp lại từ khóa `requires` (không nối bằng dấu
phẩy trên một dòng).

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Mọi bên gọi phải thiết lập hội của tất cả các mệnh đề `requires` — đó
là khẳng định mà mục này đưa ra, và hiện tại nó không đúng như khi kiểm
thử. Hàm `fn divide(a: Int, b: Int) -> Int requires b != 0 { a / b }`
được gọi với đối số hằng `0` đã được kiểm tra trực tiếp bằng
`verum verify`: cả `divide` và bên gọi của nó đều báo cáo `Proved`, chứ
không phải thất bại. **Bản ghi đầu ra từng đặt ở đây đã bị gỡ bỏ thay
vì chỉnh sửa** — nó chưa từng khớp với đầu ra thực tế của
`verum verify` về mặt hình thức (báo cáo theo từng hàm với phản ví dụ
thô, không phải khối `error[...]` neo vào mã nguồn), và vì bản thân
khẳng định đó không tái hiện được, việc hiển thị một bản ghi «đã sửa»
sẽ trình bày sai một phép kiểm tra đạt thành một phép kiểm tra lỗi.
Việc thiết lập tiền điều kiện ở phía bên gọi có được thực thi hay không
vẫn là một câu hỏi mở, chứ không phải thiếu sót về tài liệu.

Tiền điều kiện kết hợp tự nhiên với kiểu tinh chỉnh. Ví dụ trên tương
đương với:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Ưu tiên dạng tinh chỉnh khi tiền điều kiện liên quan đến một tham số
duy nhất; ưu tiên mệnh đề `requires` khi nó trải trên nhiều tham số
hoặc tham chiếu đến trạng thái bên ngoài:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — hậu điều kiện {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Mỗi từ khóa `ensures` nhận một biểu thức boolean; nhiều mệnh đề được
kết hợp theo phép hội bằng cách lặp lại từ khóa. `result` tham chiếu
đến giá trị trả về.

## `invariant` và `decreases` trong vòng lặp {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** đúng tại điểm vào và sau mỗi lần lặp.
- **`decreases`** là một độ đo có cơ sở tốt (well-founded) giảm ngặt
  sau mỗi lần lặp — dùng để chứng minh tính dừng.

Nếu không có `decreases` tường minh, trình biên dịch cố gắng suy diễn
một độ đo từ dạng vòng lặp (`while i < n` với `i += 1`). Khi suy diễn
thất bại, bạn cần tự cung cấp nó.

## `throw` và khung lỗi {#throw-and-the-error-frame}

Một hàm có `throws(E)` cam kết với một hợp đồng trên các trường hợp lỗi
của nó:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int64 = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## `forall` / `exists` trong hợp đồng {#forall-exists-in-contracts}

Các lượng từ giới nội là thực thể bậc nhất:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Các lượng từ không giới nội (`forall i: Int. ...`) được phép dùng
nhưng có thể làm giảm hiệu năng chứng minh; bộ giải thường sẽ cần các
mẫu kích hoạt (trigger).

## `old()` — tham chiếu trạng thái trước đó {#old-referring-to-prior-state}

Trong hậu điều kiện của các phương thức làm thay đổi trạng thái,
`old(self.field)` tham chiếu đến giá trị của trường tại thời điểm
bước vào lời gọi:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Kế thừa hợp đồng {#contract-inheritance}

Một giao thức có thể khai báo các hợp đồng; các bản triển khai phải
thỏa mãn chúng:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Mọi `implement Stack<T> for X` đều bắt buộc phải thỏa mãn các hợp đồng;
trình biên dịch phát sinh một nghĩa vụ cho mỗi phương thức trên mỗi
bản triển khai.

## Hợp đồng như tài liệu {#contracts-as-documentation}

Các hợp đồng vượt qua kiểm chứng đồng thời đóng vai trò là tài liệu.
Công cụ sinh tài liệu (`verum doc`) trích xuất chúng vào tài liệu
tham chiếu được tạo ra:

```verum
/// Transfers `amount` from `from` to `to`, assuming both accounts
/// are distinct and `from` has sufficient balance.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Logic tách (các trường hợp được chọn) {#separation-logic-selected-cases}

Các khẳng định tách (separation assertions) diễn đạt quyền sở hữu chính
xác đối với các ô heap và phép hợp rời rạc. API SMT tường minh là
`verum_smt::separation_logic::SepLogicEncoder`. Nó kiểm tra các phép
kéo theo giữa các khẳng định; tự bản thân nó không chứng minh các truy
cập bộ nhớ của thân hàm hay cung cấp chứng chỉ nhân có thể phát lại.
Các lời gọi mã nguồn giữ nguyên ngữ nghĩa đã khai báo; tên hàm không
lựa chọn ngữ nghĩa không gian.

Phần lõi được hỗ trợ bao gồm heap rỗng, quyền sở hữu đơn phần tử
(singleton), phép hội tách và logic vô hướng có phạm vi. Phân hoạch
mảng tổng quát và bố cục đệ quy không được bộ mã hóa này thiết lập.
Xem [Logic tách](./separation-logic.md) để biết ngữ nghĩa chính xác,
các trường hợp chưa được hỗ trợ và ranh giới tích hợp mã nguồn.

## Xem thêm {#see-also}

- **[Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)** —
  khi nào từng hợp đồng được kiểm tra.
- **[Phản chiếu tinh chỉnh](/vi/docs/verification/refinement-reflection)** —
  mở rộng từ vựng hợp đồng bằng các vị từ được phản chiếu.
- **[Chứng minh](/vi/docs/verification/proofs)** — khi hợp đồng cần được
  giải quyết thủ công.
