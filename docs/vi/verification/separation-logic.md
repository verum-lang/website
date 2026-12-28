---
sidebar_position: 10
title: "Logic tách biệt"
description: "Quyền sở hữu heap chính xác, các khẳng định tách biệt được hỗ trợ, và ranh giới giữa kéo theo SMT và kiểm chứng chương trình."
slug: "/vi/docs/verification/separation-logic"
locale: "vi"
canonicalId: "verification/separation-logic"
canonicalSha256: "e8338af9d44f4fb7"
---

# Logic tách biệt {#separation-logic}

Logic tách biệt mô tả những gì một chương trình sở hữu trong bộ nhớ. Một
khẳng định trỏ tới (points-to) sở hữu một ô nhớ; phép hội tách biệt kết hợp
các khẳng định trên các ô nhớ rời nhau. Điều này giúp có thể suy luận cục bộ:
một thao tác có thể bảo toàn một vùng không liên quan mà không cần mô tả từng
ô nhớ trong vùng đó.

Bộ mã hóa tách biệt SMT của Verum kiểm tra phép kéo theo giữa các khẳng định
heap. Bản thân nó không tự kiểm chứng quá trình thực thi thân hàm hay tạo ra
một chứng minh được nhân kiểm chứng. Sự phân biệt này rất quan trọng khi lựa
chọn bằng chứng cần thiết cho một khẳng định an toàn bộ nhớ.

## Bắt đầu nhanh {#quick-start}

Biến đổi các trường rời nhau một cách độc quyền thông qua một tham chiếu `&mut` duy nhất (`swap_slots`)
mà không có xung đột đa tham chiếu:

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## Mối liên hệ với thư viện chuẩn và các tầng kiểm chứng của Verum {#relationship-to-stdlib}

| Tầng | Vị trí | Nội dung cung cấp |
|---|---|---|
| Mô hình logic tách biệt đại số | [`core.logic.separation`](/vi/docs/stdlib/logic) | Các kiểu dữ liệu Verum thuần túy (`HeapPredicate`, phép hội tách biệt, mô hình quy tắc khung) cho công cụ người dùng và kiểm thử |
| Bộ mã hóa kéo theo SMT (trang này) | `verum_smt::separation_logic::SepLogicEncoder` | Các phép kiểm tra bộ giải tự động (`Valid` / `Invalid` / `Unknown`) trên các khẳng định `PartialHeap` |
| Bộ ba heap cấp chương trình | `verum_verification::separation_logic::verify_triple` | Kiểm tra lệnh heap tường minh đơn lẻ trên cùng đại số không gian |
| Chấp nhận chứng minh tin cậy | `verum_kernel` | Kiểm tra lại độc lập bởi nhân tin cậy, bắt buộc đối với các khẳng định chứng minh được chứng nhận |

## Các khẳng định heap {#heap-assertions}

Tầng cuối (backend) kiểm tra kéo theo là `verum_smt::separation_logic::SepLogicEncoder`.
Các phép toán không gian của nó dùng chung đại số `verum_smt::partial_heap::PartialHeap`.
Đại số này biểu diễn một heap bộ phận bằng một mảng giá trị và một ánh xạ
cấp phát Boolean, cả hai đều được đánh chỉ mục bằng địa chỉ 64-bit. Giá trị
là các từ 64-bit. Chỉ những ô đã được cấp phát mới thuộc về heap.

Ký hiệu bên dưới mô tả logic, không phải cú pháp Verum thực thi được.

| Khẳng định | Ý nghĩa |
|-----------|---------|
| `emp` | Miền sở hữu là rỗng. |
| `x ↦ v` | Miền sở hữu chỉ chứa đúng `x`, có giá trị là `v`. |
| `P ∗ Q` | Toàn bộ miền sở hữu tách thành hai phần rời nhau thỏa mãn `P` và `Q`. |
| `P ∧ Q`, `P ∨ Q` | Phép hội hoặc phép tuyển thông thường trên cùng một heap. |
| `pure(b)` | Một mệnh đề Boolean độc lập với quyền sở hữu heap. Nó không đòi hỏi một heap rỗng. |
| `∃x. P`, `∀x. P` | Lượng từ hóa trên các giá trị từ (word), có ràng buộc từ vựng và che khuất biến (shadowing). |
| `P −∗ Q` | Mọi phần mở rộng rời nhau thỏa mãn `P` đều làm cho heap kết hợp thỏa mãn `Q`. |
| Vị từ có tên | Một quan hệ mờ theo tên, tất cả các đối số và heap sở hữu. Nó không thể kiểm tra các giá trị không thuộc sở hữu. |

Ví dụ, `x ↦ a ∗ y ↦ b` đòi hỏi hai địa chỉ phân biệt và sở hữu đúng hai ô.
Nó không kéo theo `x ↦ a`: kết luận đó sẽ làm rơi mất ô sở hữu thứ hai. Ngược
lại, `P ∗ emp` và `emp ∗ P` có cùng nghĩa với `P`. Các nhân chứng phân hoạch
có tính cục bộ trong từng khẳng định, bao gồm cả các khẳng định ở phần kết luận.

Các biến tự do lặp lại giữ nguyên định danh của chúng xuyên suốt một nghĩa vụ.
Các biến ràng buộc chỉ che khuất biến bên ngoài trong phần thân lượng từ của
chúng. Các vị từ có tên không có định nghĩa ngầm định: việc giả sử một vị từ
không thiết lập được một tên khác, các đối số khác hay một hình dạng cụ thể nào.

## Biểu thức vô hướng và bố cục chưa được hỗ trợ {#scalar-expressions-and-unsupported-layouts}

Bộ mã hóa chấp nhận logic Boolean, phép bằng và so sánh có dấu trên từ, cùng
phép cộng, trừ, nhân và đảo dấu trên từ. Số học được tính theo modulo kích
thước từ 64-bit. Hằng số nguyên phải nằm trong phạm vi 64-bit có dấu và không
có hậu tố hoặc có hậu tố tường minh là `i64`. Các độ rộng khác, hậu tố không
dấu, hậu tố đơn vị, lời gọi hàm tùy ý và các dạng biểu thức chưa được hỗ trợ
sẽ tạo ra lỗi mã hóa. Một biến không thể vừa là Boolean vừa là từ trong cùng
một nghĩa vụ. Đây là ngữ nghĩa của bộ mã hóa, không phải bảo đảm dịch cho mọi
kiểu mã nguồn tùy ý hoặc số học có kiểm tra tràn.

Trường hợp cơ sở của đoạn danh sách rỗng đòi hỏi hai đầu mút bằng nhau và
một heap rỗng. Các đoạn danh sách khác rỗng, cây, khối và đoạn mảng thiếu định
nghĩa bố cục/miền chính xác trong bộ mã hóa này nên bị từ chối. Việc tăng ngân
sách mở rộng không cung cấp định nghĩa còn thiếu đó. Khi chạm giới hạn xử lý,
khẳng định chưa hoàn tất không bao giờ bị thay thế bằng `true`.

## Kết quả và bằng chứng {#results-and-evidence}

`verify_entailment` kiểm tra xem tiền đề và phủ định của kết luận có thể
cùng đúng hay không:

| Kết quả | Diễn giải |
|--------|----------------|
| `Valid` | Bộ giải thấy điều kiện phản ví dụ đã mã hóa là không thỏa mãn được (unsatisfiable). |
| `Invalid` | Bộ giải tìm thấy một phản ví dụ cho phép kéo theo đã mã hóa. |
| `Unknown` | Bộ giải không thể quyết định, bao gồm hết thời gian chờ hoặc hỗ trợ lý thuyết chưa đầy đủ. |
| Lỗi mã hóa | Khẳng định sử dụng ngữ nghĩa mà bộ mã hóa không thể biểu diễn. |

API diễn giải AST tường minh trong `verum_smt::separation_recognizer` ánh xạ
các lỗi mã hóa thành `Unknown`. Nó không phân giải các khai báo mã nguồn. Một
kết quả từ bộ giải là bằng chứng về các khẳng định đã được mã hóa. Việc chứng
nhận bằng nhân (kernel certification) đòi hỏi thêm một chứng minh cho cùng mệnh
đề đó mà nhân tin cậy kiểm tra được.

## Các lệnh heap tường minh {#explicit-heap-commands}

API tương thích Rust `verum_verification::separation_logic::verify_triple` và
biến thể chẩn đoán dùng bộ giải của nó kiểm tra một lệnh heap tường minh đơn lẻ
bằng cùng đại số không gian đó. Tầng đầu (frontend) này dùng địa chỉ và giá trị
số nguyên toán học. Nó không âm thầm đổi chúng thành từ máy quay vòng (wrapping)
hay thiết lập sự tương ứng với một thân hàm Verum tùy ý.

Một thao tác ghi cập nhật giá trị tại địa chỉ và bảo toàn các ô còn lại. Một
thao tác đọc gán giá trị được chọn vào đích sau khi tính địa chỉ; thao tác giải
phóng loại bỏ ô đó khỏi miền sở hữu. Mỗi thao tác đều phải thiết lập được quyền
sở hữu, ngay cả khi hậu điều kiện là `true`. Thao tác cấp phát đòi hỏi một địa
chỉ còn trống, bảo toàn các ô đang có, và kiểm tra hậu điều kiện cho mọi lựa chọn
mới. Việc cạn kiệt bộ nhớ không thể làm nghĩa vụ tự động vượt qua một cách rỗng
tuếch.

Các hạng tử vô hướng được hỗ trợ gồm hằng số nguyên và biến, cộng, trừ, nhân,
đảo dấu, giá trị tuyệt đối và biểu thức điều kiện trên các phép so sánh số nguyên
được hỗ trợ. Lượng từ không gian ràng buộc số nguyên theo phạm vi từ vựng. Các
trường cần một bố cục đã khai báo; các giá trị heap có cấu trúc và Boolean cần
biểu diễn tường minh. API từ chối các diễn giải bị thiếu này và các công thức thuần
túy không được hỗ trợ. Trạng thái bất định của bộ giải vẫn là một lỗi. Các hàm
trợ giúp sinh công thức ký hiệu cũ hơn không nằm trong nhánh kiểm chứng lệnh này.

## Tích hợp mã nguồn và suy luận cục bộ {#source-integration-and-local-reasoning}

Các định lý mã nguồn và phép dịch SMT tổng quát giữ nguyên lời gọi hàm ở dạng đã
khai báo của chúng. Các tên như `emp` và `points_to` không tự mang thẩm quyền
logic đặc biệt nào. Bộ kiểm chứng định lý kiểm tra mệnh đề thực tế và thân chứng
minh của nó; việc khớp tiền điều kiện và hậu điều kiện không thể thay thế cho mệnh
đề đó hay đi vòng qua một chiến thuật bị lỗi.

Trình biên dịch trả về một `ProofSummary` chứa mục tiêu đã chi tiết hóa, các giả
thiết ban đầu và loại bằng chứng: giả định, giải quyết bằng chiến thuật hoặc thừa
nhận tường minh. Siêu dữ liệu này không phải là chứng chỉ nhân. Bước chi tiết hóa
gắn với khai báo của các vị từ không gian và chuỗi chứng minh từ mã nguồn tới nhân
riêng cho logic tách biệt hiện chưa được triển khai. Chỉ sử dụng API khẳng định SMT
tường minh đúng theo cách diễn giải đã được ghi nhận trong tài liệu.

Các cấu trúc mang `HeapPredicate` và `HoareTriple` trong `core/logic/separation.vr`
và `verum_kernel::separation_logic` mô tả các khẳng định và bộ ba. Sự tồn tại
của chúng không thiết lập việc chi tiết hóa không mất mát đối với tải văn bản, kiểm
chứng thân hàm, hay phát lại chứng minh. Văn bản mờ không phải là một mô hình heap
thực thi được.

Quy tắc khung (frame rule) bảo toàn một vùng heap không liên quan khi một thao tác
không thể sửa đổi vùng đó. Áp dụng quy tắc đó cho các chương trình thực tế đòi hỏi
dấu vết quyền sở hữu đầy đủ và các truy cập bộ nhớ thực sự của thao tác. Các hàm trợ
giúp dấu vết hiện có chưa thiết lập được điều này cho các bố cục tùy ý hoặc các vị từ
có tên. Không nên suy đoán là có sẵn cơ chế đóng khung tự động tổng quát và chứng minh
vùng mảng từ hỗ trợ kiểm tra kéo theo cốt lõi được mô tả ở đây.

Đối với hợp đồng chương trình thông thường, hãy bắt đầu với [Hợp đồng](./contracts.md).
Đối với bằng chứng chứng minh và ranh giới tin cậy của nó, xem [Nhân tin cậy](./trusted-kernel.md).
