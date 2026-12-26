---
sidebar_position: 32
title: "Lượng từ"
description: "forall và exists — các biểu thức lượng từ phổ dụng và lượng từ tồn tại."
locale: "vi"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/vi/docs/language/quantifiers"
---

# Lượng từ {#quantifiers}

Verum có **các biểu thức lượng từ hạng nhất** — `forall` và
`exists` — có thể dùng ở bất kỳ nơi nào chấp nhận biểu thức: bên trong kiểu tinh chỉnh,
các mệnh đề `ensures` / `requires`, các kiểm tra `@verify`, và các phát biểu
định lý. Chúng **không** phải là các nguyên thủy thời gian chạy; trình biên dịch hạ bậc
chúng thành các biểu thức SMT cho bộ kiểm chứng.

## Ba dạng ràng buộc {#the-three-binding-forms}

```ebnf
forall_expr =
    'forall' , quantifier_bindings , '.' , expression ;

exists_expr =
    'exists' , quantifier_bindings , '.' , expression ;

quantifier_bindings =
    quantifier_binding , { ',' , quantifier_binding }
    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ]
    , [ 'where' , expression ] ;
```

Văn phạm thống nhất ba phong cách:

### Dạng theo kiểu — *tập hợp là kiểu* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Đọc là: "với mọi số nguyên `x`, `x + 0 == x`", "tồn tại một số thực dấu phẩy động `y`
sao cho `y² = 2`".

### Dạng theo tập hợp — *tập hợp là một giá trị* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Đọc là: "mọi phần tử của `xs` đều dương", "có một quản trị viên trong
`users`".

Biểu thức tập hợp phải triển khai `IntoIterator` và kiểu phần tử của nó
được suy luận tự động.

### Dạng kết hợp — *kiểu tường minh, miền tường minh* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Hữu ích khi kiểu của miền bị mơ hồ (kiểu tổng quát, hằng nguyên bản,
khoảng lát cắt).

## Điều kiện bảo vệ — `where Q(x)` {#guards-where-q-x}

Một mệnh đề `where` tùy chọn lọc miền giá trị:

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Về mặt ngữ nghĩa, `forall x in S where Q(x). P(x)` là `∀ x∈S. Q(x) ⇒ P(x)`;
`exists x in S where Q(x). P(x)` là `∃ x∈S. Q(x) ∧ P(x)`.

## Nhiều biến ràng buộc {#multiple-binders}

Lượng từ nhận một danh sách các biến ràng buộc phân tách bởi dấu phẩy:

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // danh sách có phần tử trùng lặp
```

Các biến ràng buộc đứng sau có thể tham chiếu tới các biến đứng trước — chúng được lồng từ trái
sang phải:

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // mảng đã sắp xếp
```

Tương đương với phép lồng tường minh `forall i. forall j. ...`.

## Nơi được phép sử dụng {#where-they-are-allowed}

### Trong kiểu tinh chỉnh {#in-refinements}

Các lượng từ trong kiểu tinh chỉnh của một trường ràng buộc mọi giá trị:

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="Vì sao cần dấu ngoặc đơn và vì sao chỉ trên một dòng"}

`self[i]` bên trong thân lượng từ bị từ chối — `unexpected operator
'=='` — trong khi `self[0] == 1` trong một kiểu tinh chỉnh không có lượng từ, và
`xs[i]` đối với một tham số bên trong lượng từ, đều phân tích cú pháp được. `(self)[i]` và
`self.get(i)` là hai cách viết hoạt động được hiện nay. Ngoài ra, danh sách biến ràng buộc phải nằm trên một
dòng: `forall i in …,` với `j in …` ở dòng tiếp theo sẽ bị từ chối.

:::

:::caution{title="Kiểu tinh chỉnh có lượng từ trên một KIỂU hiện chưa phân tích cú pháp được"}
Bản thân lượng từ không có vấn đề gì và `where` cũng vậy —
chính sự kết hợp của cặp này, ở vị trí kiểu, là thứ bộ phân tích cú pháp chưa tiếp nhận:

    type C is Int where value > 0;                        phân tích cú pháp được
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  phân tích cú pháp được
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

`grammar/verum.ebnf` cho phép điều này — `value_where_clause = 'where',
['value'], refinement_expr` và `refinement_expr = expression`, còn lượng từ
là một biểu thức. Vì vậy văn phạm và trang này thống nhất với nhau, chỉ có
bộ phân tích cú pháp là chưa theo kịp.

Cho tới khi nó được cập nhật, hãy viết dạng có lượng từ trong `requires` /
`ensures` trên các hàm khởi tạo hoặc tiêu thụ giá trị — mục
bên dưới — vốn phân tích cú pháp được và được kiểm tra.
:::

### Trong `requires` / `ensures` {#in-requires-ensures}

Tiền điều kiện và hậu điều kiện của hàm:

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### Trong `@verify` {#in-verify}

Kiểm tra đặc tả dựa trên SMT:

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### Trong định lý và bổ đề {#in-theorems-and-lemmas}

DSL chứng minh sử dụng chúng thường xuyên — xem
[proof-dsl](/vi/docs/language/proof-dsl):

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Mẫu làm biến ràng buộc {#patterns-as-binders}

Biến ràng buộc là một **mẫu (pattern)**, không chỉ là một định danh, vì vậy bạn có thể
giải cấu trúc:

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Điều này hoạt động được vì mệnh đề ràng buộc lượng từ sử dụng quy tắc sinh `pattern`
của văn phạm.

## Dấu phân cách `.` {#the-separator}

Thân của một lượng từ được mở đầu bởi `.` (một dấu chấm nguyên văn). Nó
luôn bắt buộc — điều này giữ cho việc phân tích cú pháp giữa danh sách
biến ràng buộc và phần thân không bị mơ hồ:

```verum
forall x: Int. x * 2 == x + x        // hợp lệ
forall x: Int x * 2 == x + x         // lỗi cú pháp — cần `.`
```

## Ngữ nghĩa và tính dừng {#semantics-and-termination}

Lượng từ là **logic thuần túy**: chúng không có mô hình thực thi tại thời gian chạy.
Verum không tìm cách lượng giá chúng — nó kiểm tra chúng.

- Trên một tập hợp **hữu hạn** (dạng `in`), một bộ giải SMT thường
  sẽ khai triển lượng từ thành một phép hội hoặc phép tuyển.
- Trên một kiểu **vô hạn** (ví dụ `Int`), bộ kiểm chứng dựa vào
  lý thuyết SMT (`QF_LIA`, `QF_NIA`, `QF_LRA`, mảng, v.v.) để giải quyết
  mục tiêu.

Nếu bộ định tuyến SMT bỏ cuộc, hãy cân nhắc chuyển sang `@verify(thorough)`
(danh mục song song) hoặc viết chứng minh tường minh thông qua
[proof-dsl](/vi/docs/language/proof-dsl).

## Viết lượng từ mà bộ giải SMT có thể giải được {#writing-quantifiers-that-the-smt-solver-can-solve}

Một vài nguyên tắc kinh nghiệm:

1. **Ưu tiên miền bị chặn.** `forall i in 0..n. ...` hầu như luôn
   dễ hơn `forall i: Int. (0 <= i && i < n) => ...`.
2. **Làm phẳng hoặc sắp xếp lại các lượng từ lồng nhau.** `forall i. exists j. P` khó hơn
   `exists j. forall i. P` khi lựa chọn không phụ thuộc vào `i`.
   Hãy sắp xếp lại thứ tự nếu toán học cho phép.
3. **Dùng kiểu tinh chỉnh để lược bỏ lượng từ.** Một kiểu như
   `List<Int> { forall x in self. x > 0 }` đẩy lượng từ ra
   biên kiểu, cho phép mọi điểm gọi bỏ qua tiền điều kiện.
4. **Tránh `exists` trong hậu điều kiện.** Một `ensures` có `exists` là
   phép **Skolem hóa (skolemisation)** — bộ giải phải tạo ra một chứng nhân. Hãy cung cấp
   chứng nhân khi có thể.

## Bảng tra cứu nhanh ký hiệu {#notation-cheatsheet}

| Dạng ∀ / ∃                     | Cú pháp Verum                            |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## Xem thêm {#see-also}

- **[Kiểu tinh chỉnh](/vi/docs/language/refinement-types)**.
- **[DSL chứng minh](/vi/docs/language/proof-dsl)** — định lý, chiến thuật.
- **[Kiểu phụ thuộc](/vi/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/vi/docs/verification/smt-routing)**.
