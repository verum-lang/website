---
title: "Vị từ thân thiện với phản ánh"
description: "Viết các hàm thuần túy mà bộ giải có thể khai triển, và cách xử lý khi một vị từ nằm ngoài phân mảnh được hỗ trợ."
locale: "vi"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/vi/docs/cookbook/logic-functions"
---

# Vị từ thân thiện với phản ánh {#reflection-friendly-predicates}

Các kiểu tinh chỉnh và mục tiêu định lý sẽ hữu ích hơn nhiều khi chúng có thể gọi
các vị từ mà chương trình của bạn đã định nghĩa sẵn. Điều đó hoạt động khi vị từ
được **phản ánh** (reflected) — biến thành một định nghĩa SMT mà bộ giải
tự khai triển. Quá trình phản ánh diễn ra tự động: bạn không cần viết thuộc tính nào. Thứ
bạn kiểm soát là liệu một hàm *có đủ điều kiện* hay không.

Cơ chế, phân mảnh chính xác được dịch và mã SMT-LIB phát ra
được trình bày trong
**[Kiểm chứng → Phản ánh tinh chỉnh](/vi/docs/verification/refinement-reflection)**.
Trang này nói về cách viết mã để hàm của bạn nằm đúng về phía được hỗ trợ.

## Bắt đầu nhanh {#quick-start}

Định nghĩa các vị từ thuần túy, không phụ thuộc ngữ cảnh đạt chuẩn cho phản ánh tinh chỉnh SMT
và đánh giá trực tiếp chúng tại thời điểm chạy:

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## Dạng hàm đạt chuẩn {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

Có bốn yêu cầu, tất cả đều được kiểm tra một cách cơ học:

- **Không phụ thuộc ngữ cảnh** — không có ngữ cảnh `using [...]`. Một hàm mà kết quả của nó có thể
  phụ thuộc vào trạng thái được tiêm vào thì không có nghĩa cố định để tiên đề hóa.
- **Có tham số và có phần thân** — hàm không tham số (nullary) là một hằng số chứ không phải
  một định nghĩa được khai triển, còn khai báo không có thân thì không có gì để khai triển.
- **Gấp gọn được thành một biểu thức** — phần thân là một biểu thức đơn, hoặc một khối lệnh
  kết thúc bằng một biểu thức đuôi mà các câu lệnh của nó chỉ gồm các gắn kết `let` tuyến tính,
  phép gán lại `=` thuần túy cho các biến được khai báo cục bộ,
  các chốt bảo vệ trả về sớm (`if c { return e; }`), và vòng lặp `while` có số lần lặp là hằng số
  (được trải phẳng trong ngân sách câu lệnh và nút hữu hạn của phép gấp).
- **Nằm trong phân mảnh** — phép toán số học, phép toán bit trên số nguyên 64-bit (`&`, `|`,
  `^`), phép so sánh, phép nối logic boolean, `if`/`else`, lời gọi tới các hàm được phản ánh khác,
  `match` không có điều kiện bảo vệ trên các biến thể không tải và có tải,
  ép kiểu mở rộng, truy cập trường bản ghi, truy cập theo vị trí trên tuple/newtype (`a.0`),
  đánh chỉ mục (`xs[i]`), và lời gọi phương thức của giao thức/impl.

Một hàm được khai báo `pure` (và không phải `async`, generator, `extern`, hay `throws`)
có tham số và phần thân nằm ngoài phân mảnh này sẽ không bị từ chối — nó
nhận một **khai báo mờ (opaque declaration)** `(declare-fun f …)` không có tiên đề định nghĩa,
nên tính tương đẳng (`f(x) == f(x)`) vẫn đúng và các mục tiêu nhắc đến nó vẫn
hợp lệ về dạng, dù phần thân của nó sẽ không được khai triển. Các hàm không `pure`, không tham số,
không có thân, hoặc có mang ngữ cảnh sẽ bị từ chối hoàn toàn. Sự im lặng đó là điều cần chú ý.

Các gắn kết `let` tuyến tính và chốt bảo vệ trả về sớm tự động gấp vào biểu thức đuôi:

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## Vị từ trên bản ghi {#predicates-over-records}

Phép truy cập trường có thể phản ánh được, vì vậy vị từ trên một bản ghi chứng nhân chỉ là một
hàm bình thường:

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

Cả hai đều phản ánh được: hàm đầu thông qua phép chiếu trường, hàm thứ hai thông qua
phép chiếu đó cộng với một lời gọi tới hàm đầu.

## Vị từ trên đối tượng nhận của giao thức {#predicates-over-protocol-receivers}

Lời gọi phương thức cũng phản ánh được, bao gồm cả chuỗi lời gọi — kiểu đối tượng nhận của một
lời gọi bên ngoài chính là kiểu trả về của lời gọi bên trong:

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## Kết hợp vị từ {#composing}

Hãy tự do kết hợp; mỗi hàm được phản ánh là một định nghĩa độc lập
và một hàm tổ hợp chỉ đơn giản là một lời gọi dưới góc nhìn của bộ giải.

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

Hãy giữ các hàm lá nhỏ gọn. Một hàm lá rơi ra ngoài phân mảnh sẽ kéo
các hàm gọi nó trượt theo — xem bên dưới.

## Khi một hàm lá thất bại, hàm tổng hợp sẽ được báo cáo {#when-a-leaf-fails-the-aggregate-is-reported}

Sổ đăng ký phản ánh đóng kín theo đồ thị lời gọi của nó: nếu một hàm lá không thể
phản ánh, mọi hàm gọi tới nó cũng bị loại bỏ theo, bởi vì một
khối chứa ký hiệu chưa khai báo sẽ khiến bộ giải từ chối toàn bộ khối đó.
Cảnh báo sẽ chỉ rõ tên **hàm lá**:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Hãy đọc nó như một chỉ dẫn trỏ tới `helper`, chứ không phải là phán quyết đối với
`chain_predicate`. Làm cho hàm lá đạt chuẩn thì hàm tổng hợp sẽ tự động theo sau.

## Đệ quy {#recursion}

Các vị từ đệ quy hiện **chưa** được phản ánh: hiện chưa có
mã hóa đệ quy được kiểm tra `decreases`, nên một hàm tự gọi chính nó
sẽ giữ nguyên trạng thái chưa diễn giải (uninterpreted). Do đó, các tính chất cấu trúc trên dữ liệu đệ quy
(tính có thứ tự của danh sách cons, tính cân bằng của cây) được biểu diễn dưới dạng
phương thức giao thức hoặc trường bản ghi và được suy luận thông qua phép chiếu của chúng.

Khi bạn bắt buộc phải dùng công thức đệ quy, hãy giữ hàm đó ở trạng thái
không phản ánh và phát biểu những gì nó đảm bảo bằng các mệnh đề `requires` /
`ensures` tường minh trên định lý sử dụng nó. Cách đó trung thực hơn:
nghĩa vụ được chuyển tới nơi người đọc nhìn thấy rõ, thay vì dựa vào một phép khai triển
không hề xảy ra.

## Khi một mục tiêu chứng minh không đóng được {#when-a-goal-will-not-close}

Hãy hỏi bộ chứng minh xem nó đã làm gì:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

Dấu vết (trace) nêu tên từng chiến thuật (tactic), mục tiêu mà nó đối mặt, cách một bổ đề
được thể hiện hóa, và cả hai vế của một phép hợp nhất thất bại. Hai lỗi trông giống hệt nhau
từ bên ngoài nhưng trái ngược bên trong: một vị từ chưa bao giờ được phản ánh
(mục tiêu không bị ràng buộc) và một tiền đề thực sự không nằm trong các giả thiết.
Chạy với `VERUM_LOG=debug` để xem cổng phản ánh nào đã từ chối một hàm
hoặc khai báo nó là mờ.

## Các cạm bẫy {#pitfalls}

- **Hàm thời điểm chạy và định nghĩa là cùng một thứ.**
  Vì việc phản ánh là tự động và đọc đúng phần thân bạn viết, chúng không bao giờ bị
  lệch pha — nhưng điều đó cũng có nghĩa là sửa một `pure fn` là sửa một tiên đề.
  Hãy coi các chỉnh sửa như vậy là có ảnh hưởng tới chứng minh.
- **Vị từ bậc cao.** Một hàm được phản ánh không thể nhận tham số là một
  hàm; hãy chuyên biệt hóa nó.
- **Lượng từ tồn tại không giới hạn ở vị trí phủ định.** `!exists x: Int.
  P(x)` yêu cầu bộ giải chứng minh sự vắng mặt trên toàn bộ tập số nguyên; hãy giới hạn
  miền tìm kiếm hoặc cung cấp một chứng minh.
- **Số học phi tuyến tính dưới các lượng từ.** Hãy nâng cấp chiến lược —
  xem **[kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)**
  để biết các bậc thang và chi phí của từng bậc.

## Xem thêm {#see-also}

- **[Kiểm chứng → phản ánh tinh chỉnh](/vi/docs/verification/refinement-reflection)**
  — phân mảnh, các sort, mã SMT-LIB phát ra, và cổng đóng kín.
- **[Tính trung thực của chứng minh](/vi/docs/verification/proof-honesty)** — một phán quyết
  được phép khẳng định điều gì và phải chỉ rõ nguồn gốc của nó ra sao.
- **[proof](/vi/docs/stdlib/proof#refinement-reflection-reflection-vr)** —
  các kiểu dữ liệu nội bộ.
