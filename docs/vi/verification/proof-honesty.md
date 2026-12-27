---
title: "Kiểm toán tính trung thực chứng minh"
sidebar_position: 18
description: "Phân loại các axiom, theorem, lemma và corollary cấp cao nhất theo hình dạng thân chứng minh với verum audit --proof-honesty."
locale: "vi"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/vi/docs/verification/proof-honesty"
---

# Kiểm toán tính trung thực chứng minh {#proof-honesty-audit}

`verum audit --proof-honesty` phân loại các axiom, theorem, lemma và corollary
cấp cao nhất theo hình dạng thân chứng minh. Nó giúp định vị các thân bị thiếu,
các lớp bọc nông và các phụ thuộc tập trung. Nó không kiểm tra kiểu các hạng tử
chứng minh được báo cáo cũng không xác lập rằng một phát biểu hình thức diễn
đạt trung thực một định lý nguồn.

Một thân hàm dài có thể chứng minh sai mệnh đề. Một hạng tử một dòng có thể
chứng minh đúng mệnh đề. Hãy dùng số lượng bước để tổ chức việc rà soát. Phát
lại chứng chỉ là một phép kiểm tra tách biệt.

## Các kiểm toán đồng hành {#companion-audits-v2--v3-trusted-boundary-surfaces}

| Cờ | Bằng chứng quan sát được |
|---|---|
| `--proof-honesty` | Loại khai báo và hình dạng cú pháp của thân chứng minh. |
| `--kernel-discharged-axioms` | Các chú thích nội tại, tính toán chẩn đoán và trích dẫn. |
| `--apply-graph` | Các phụ thuộc được đặt tên và việc phân giải chúng. |
| `--reflection-tower` | Dấu chân vũ trụ được khai báo và các mẫu phản xạ hữu hạn. |
| `--bridge-admits` | Các giả định cầu nối đã đăng ký và nguồn gốc của chúng. |
| `--framework-soundness` | Siêu dữ liệu trích dẫn khung làm việc và phân loại của nó. |
| `--coord-consistency` | Tọa độ được gán cho các khai báo và các phụ thuộc của chúng. |

### Bằng chứng, không phải thẩm quyền chứng minh {#evidence-not-just-a-count}

`--kernel-discharged-axioms` sử dụng lược đồ phiên bản 3. Nó báo cáo
`proof_status: "structural_only"`, `discharge_count: 0` và một
`citation_count` tách biệt. Trường `evidence_breakdown` của nó bảo toàn nguồn
gốc bằng chứng:

- `computed`: một phép tính chẩn đoán đã chạy; chỉ riêng điều này không cung
  cấp hạng tử chứng minh nào cho định lý được chú thích.
- `cited`: một tham chiếu đã được ghi nhận; nội dung và phép dịch hình thức
  của nó chưa được kiểm tra chỉ bằng cách trích dẫn nó.
- `needs_structural_args`: bộ điều phối thiếu các đầu vào cấu trúc cần thiết
  cho chẩn đoán của nó.

Lệnh thoát với mã khác 0 khi gặp các nghĩa vụ nội tại chưa được kiểm chứng này
hoặc các chú thích sai định dạng. Tên lệnh mang tính lịch sử không làm thay đổi
hợp đồng này.

`--apply-graph` tương tự báo cáo `dependencies_resolved` tách biệt khỏi
`proof_status`, đếm `unverified_theorems`, và làm cổng chứng minh thất bại khi
các nghĩa vụ đó hiện diện. Một tên được phân giải không kiểm tra một phép áp
dụng, các đối số của nó, hay các tiền đề của nó.

Phán quyết nhân chung `StructuralOnly` bảo toàn ranh giới này trong quá trình
tổng hợp. Xem [Tháp phản xạ](./reflection-tower.md) để biết sự phân tách tương
tự giữa các mẫu dương tính và việc giải trừ chứng minh.

## Độ bao phủ chứng minh của thư viện chuẩn {#standard-library-proof-coverage}

Không có ước lượng độ bao phủ hợp lý nào thu được bằng cách đếm các khai báo
`theorem` hoặc trừ đi các khai báo `axiom`. Hãy rà soát từng kết quả được
khẳng định đối chiếu với phát biểu toán học, các đối tượng được lượng từ hóa,
các giả định và chứng minh thực tế của nó. Một hàm truy cập vật mang, cận số,
năm trích dẫn hoặc đánh dấu khai báo có thể biểu đạt siêu dữ liệu hữu ích mà
không hề chứng minh định lý mang tên đó.

Một bản kiểm kê độ bao phủ ở mức mã nguồn phải phân biệt rõ giữa một phát biểu
chưa được kiểm tra, một phát biểu được giả định, một phán quyết đã kiểm tra dưới
các giả định tường minh, và một phán quyết đã kiểm tra có sự tương ứng đã được
xác thực với mã nguồn của nó. Hãy luôn giữ sẵn các giả định và danh tính trình
kiểm tra cho từng kết quả được chấp nhận.

## Bắt đầu nhanh {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

Dùng kết quả để chọn các khai báo cần kiểm tra. Chạy xác nhận chứng minh thực
tế một cách riêng biệt; lệnh này không ngầm thực hiện việc đó.

### Hợp đồng thực chất có thể chạy được {#runnable-substantive-contract}

Viết các hậu điều kiện không rỗng (non-vacuous) liên hệ trực tiếp đầu ra với đầu vào để trình kiểm tra tính trung thực chứng minh chấp nhận định lý mà không báo chẩn đoán hằng đúng (tautology):

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## Ngữ nghĩa phân loại {#classification-semantics}

| Loại | Điều kiểm toán tìm thấy |
|---|---|
| `axiom-placeholder` | Một khai báo axiom, bao gồm cả khai báo riêng tư (private). |
| `theorem-admitted` | Một `admit` hoặc `sorry` trong thân, kể cả bên trong một chiến thuật lồng nhau. |
| `theorem-vacuous` | Kiểm tra hợp đồng đã gắn cờ phát biểu, chẳng hạn vì kết luận lặp lại một tiền đề. |
| `theorem-no-proof-body` | Khai báo không có thân chứng minh. |
| `theorem-trivial-true` | Thân không chứa bước được đếm nào. Nhãn này không nói lên gì về chân lý của mệnh đề. |
| `theorem-axiom-only` | Đầu chứng minh duy nhất khớp với một khai báo axiom trong cùng tệp. Một tham số định lý có cùng tên được ưu tiên hơn. |
| `theorem-single-application` | Một phép áp dụng đơn lẻ với đích khác, bao gồm cả một tên chưa phân giải được. |
| `theorem-single-step` | Một bước khác, chẳng hạn một chiến thuật bộ giải hoặc một giả thiết trần. |
| `theorem-multi-step` | Nhiều hơn một bước được đếm. |

Bộ duyệt đếm các lời gọi lồng nhau và các bao đóng trong hạng tử chứng minh và
biểu thức `exact`. Nó đếm `apply` là một chiến thuật, bao gồm các đối số của
nó. Nó đi thăm các nhánh ngay cả khi một lượt thực thi cụ thể có thể bỏ qua
chúng. Một sự thừa nhận (admission) được ưu tiên hơn mọi phân loại thân hàm khác.

Phần đầu (head) là một manh mối cú pháp. Kiểm toán không thể xác lập một lời
gọi phân giải tới khai báo được nhập nào hoặc một chứng chỉ sử dụng bắc cầu
những tiên đề nào. Một tham số có thể cung cấp bằng chứng, và một mệnh đề
`requires` có thể làm kết quả trở nên có điều kiện. Không điều nào trong số đó
xác lập rằng một nhân chứng thực sự tồn tại.

## Lược đồ JSON (v3) {#json-schema-v3}

| Trường | Nội dung |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | Số tệp đã kiểm tra và số tệp có cây cú pháp dùng được. |
| `parse_errors`, `parse_error_details` | Các tệp mà bản kiểm kê không thể đọc hoặc phân tích cú pháp, kèm đường dẫn và lý do. |
| `rejected_files`, `source_errors`, `source_error_details` | Các tệp đã phân tích cú pháp có chẩn đoán chặn, số lượng chẩn đoán và chi tiết của chúng. Các hàng từ những tệp đó vẫn hiển thị. |
| `totals`, `by_lineage` | Số đếm theo loại. Các thành phần đường dẫn `msfs` và `diakrisis` định nghĩa hai nhóm dòng dõi. |
| `rows` | Tệp, tên khai báo, loại, số đếm bước, `parameter_count` và `requires_count`. |

Đối với một bước được đặt tên đơn lẻ, `head` cho biết tên và `head_origin` mô tả
khai báo hoặc tham số khớp. Một tên không khớp có nguồn gốc là `unresolved`.
Hai trường này là null khi không có một tên trần đơn lẻ. Cờ `review_required`
làm nổi bật các thân nông hoặc bị thiếu, các phép thừa nhận, các phát hiện hợp
đồng và các khai báo axiom. Giá trị false vẫn để chứng minh ở trạng thái chưa
được kiểm chứng.

Một kiểm tra tệp thất bại tạo ra trạng thái thoát khác 0 ngay cả khi bản kiểm
kê JSON có chứa các hàng. Hãy kiểm tra cả mã trạng thái thoát lẫn các mảng chẩn
đoán trước khi sử dụng các số đếm.

## Mẫu cổng CI {#ci-gate-pattern}

Một dự án có thể dùng bản kiểm kê để từ chối các thân chứng minh bị thiếu hoặc
các khai báo axiom ngoài ý muốn. Các kiểm tra như vậy thực thi vệ sinh mã
nguồn. Đừng yêu cầu nhiều bước chứng minh hơn như một thước đo thay thế cho
tính đúng đắn: làm vậy sẽ khuyến khích tách một hạng tử thành các ràng buộc
trung gian vô nghĩa.

Để chấp nhận chứng minh, hãy yêu cầu một phát biểu hình thức khớp nhau, các giả
định tường minh và phát lại chứng chỉ thành công. Hãy thêm các đối chứng phủ
định làm thay đổi kết luận, một tiền đề hoặc một biến bị ràng buộc và yêu cầu
phải từ chối. Bản kiểm kê cú pháp và cổng chứng chỉ phục vụ các mục đích khác
nhau.

## Thăng cấp `axiom` lên `theorem` {#promoting-axiom-to-theorem}

1. Phát biểu khẳng định toán học gốc với đầy đủ phạm vi và các giả định của nó.
2. Định nghĩa các vật mang và quan hệ mang lại ý nghĩa hình thức cho các từ ngữ
   đó.
3. Xây dựng một hạng tử chứng minh cho đúng phát biểu đó. Bất kỳ tiền đề nào
   còn lại đều là một phần của định lý có điều kiện thu được và phải luôn hiện
   hữu rõ ràng.
4. Kiểm tra hạng tử, bảo toàn sự tương ứng nguồn của nó, và kiểm chứng rằng
   các kết luận bị thay đổi đáng kể đều bị từ chối.

Việc thay thế một khẳng định bằng hàm truy cập trả về `true`, giả định luôn kết
luận, hoặc thêm các bước `apply` không hoàn thành quá trình này. Một định lý
trừu tượng hữu ích có thể lượng từ hóa trên một giao thức/giao diện, nhưng việc
áp dụng nó cho một mô hình cụ thể vẫn đòi hỏi phải xác lập các điều kiện của
giao diện đó.

## Các giao thức vật mang đi kèm trong `core.math` {#carrier-protocols-shipped-in-core-math}

Các mô-đun như `core.math.s_definable.class_s_s`, `core.math.absolute_layer`,
`core.math.strata` và `core.math.diakrisis_primitive` cung cấp các giao diện
vật mang. Tên và các hàm truy cập Boolean của chúng không chứng nhận các kết
quả toán học tương ứng. Chẳng hạn, một trường độ sâu bao đóng không âm không
xác lập tư cách thành viên trong một lớp bao đóng ngữ nghĩa nếu thiếu các chứng
minh biểu diễn và bao đóng.

## Các khai báo `theorem` tổng hợp {#aggregator-theorem-declarations}

Việc kết hợp các kết quả đã đặt tên đòi hỏi phải kiểm tra chính xác các kiểu và
tiền đề của các phép áp dụng của chúng. Phân giải mọi phụ thuộc trong một đồ thị
`apply` là hữu ích, nhưng không chứng minh được kết luận tổng hợp. Quy tắc
tương tự áp dụng khi một số phụ thuộc đã có chứng chỉ gốc hợp lệ: phán quyết
của chúng phải khớp với các phát biểu được chứng minh tổng hợp sử dụng.

## Các bề mặt liên quan {#related-surfaces}

- [Xuất chứng minh](./proof-export.md): các định dạng được chấp nhận và chứng
  nhận liên kết nguồn.
- [Tiên đề khung làm việc](./framework-axioms.md): bản kiểm kê tin cậy tường
  minh.
- [Bản đồ mô-đun nhân](./kernel-module-map.md): các trình kiểm tra và mô-đun
  chẩn đoán.
- [Giao thức kiểm toán](../architecture-types/audit-protocol.md): bằng chứng
  theo từng cổng và hành vi thoát.
