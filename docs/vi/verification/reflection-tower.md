---
sidebar_position: 9
title: "Tháp phản chiếu — chẩn đoán cấu trúc"
description: "Kiểm tra dấu vết vũ trụ đã khai báo và các mẫu phản chiếu hữu hạn mà không nhầm lẫn chúng với chứng minh toán học đã được kiểm chứng."
slug: "/vi/docs/verification/reflection-tower"
locale: "vi"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# Tháp phản chiếu {#reflection-tower}

`verum audit --reflection-tower` kiểm tra các dấu vết quy tắc đã khai báo
và các mẫu phản chiếu hữu hạn. Nó không thực hiện phát lại chứng minh về
tính nhất quán, sự ổn định phân loại meta, cận bản số (cardinal bound), hay
một tầng tuyệt đối rỗng. Trạng thái chứng minh của nó là `structural_only`,
ngay cả khi mọi điều kiện cấu trúc được quan sát đều đúng.

Sự phân biệt này quyết định cách sử dụng báo cáo. Nó có thể phơi bày sự sai
lệch trong siêu dữ liệu và các phép tính lấy mẫu. Nó không thể thiết lập một
định lý phổ quát từ một tập chỉ số hữu hạn, biến một trích dẫn thành chứng
minh, hay vượt qua các định lý bất toàn của Gödel.

## Các giai đoạn mô tả điều gì {#what-the-stages-describe}

Báo cáo giữ lại bốn giai đoạn có tên từ mô hình phản chiếu:

| Hàm tạo | Dữ liệu được kiểm tra | Điều gì không được thiết lập |
|---|---|---|
| `Base` | Các tiên đề theo từng quy tắc đã khai báo và dấu vết bản số bất khả đạt. | Rằng quy tắc có thể suy diễn từ các giả định đó. |
| `StableUnderUniverseAscent` | Các cờ nhân chứng lấy mẫu tại các chỉ số vũ trụ được chọn. | Sự ổn định tại mọi chỉ số hoặc tính tương đương của các lý thuyết nền. |
| `BoundedByOneInaccessible` | Phép so sánh các chỉ số bản số đã khai báo với ngưỡng trần đã cấu hình. | Một định lý nhất quán tương đối cho toàn bộ tháp phản chiếu. |
| `AbsoluteBoundaryEmpty` | Điều kiện biên và trích dẫn được ghi nhận của mô hình. | Sự không tồn tại của một đối tượng toán học thỏa mãn phát biểu gốc. |

Những cái tên như `ConstructiveMetaStabilisationWitness` và các trường kế
thừa chứa `discharge` thuộc về API của mô hình. Các giá trị Boolean của chúng
là các quan sát, không phải phần tử cư ngụ của các mệnh đề được mô hình đặt tên.
Trạng thái chứng minh có thẩm quyền luôn đi kèm tường minh với chúng.

## Chạy chẩn đoán {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

Lệnh này ghi tệp `target/audit-reports/reflection-tower.json`. Nó thoát với
mã khác 0 vì báo cáo chứa các nghĩa vụ chứng minh chưa được kiểm chứng. Một
quan sát cấu trúc dương tính không làm cổng chứng minh đó vượt qua.

Báo cáo sử dụng `schema_version: 4` và tách bạch các trường sau:

| Trường | Ý nghĩa |
|---|---|
| `proof_status` | `structural_only`: không có chứng minh toán học nào được phát lại bởi lượt kiểm toán này. |
| `load_bearing` | `false`: các chẩn đoán cấu trúc không giải quyết các nghĩa vụ đã nêu. |
| `structurally_consistent` | Liệu các điều kiện cấu trúc được kiểm tra có nhất quán với nhau không. |
| `structurally_positive_stage_count` | Số lượng giai đoạn có chẩn đoán dương tính. |
| `structurally_positive_sample_count` | Số lượng chỉ số lấy mẫu có chẩn đoán dương tính. |
| `discharged_stage_count` | Bằng không; không phải bí danh cho số giai đoạn dương tính. |
| `constructive_discharged_count` | Bằng không; không phải bí danh cho số mẫu dương tính. |
| `base_footprint.declared_footprint_within_ceiling` | Liệu dấu vết đã khai báo có nằm trong ngưỡng trần đã cấu hình không. |

Mỗi mục trong `stages` chứa `diagnostic_holds`,
`proof_status: "structural_only"`, và `discharges: false`. Các mục trong
mảng kế thừa `constructive_discharges_at_sampled_indices` cũng có sự tách
bạch tương tự. Các tài liệu tham khảo thư mục và đường dẫn mã nguồn xác
định phần toán học dự kiến; chúng không chứng thực bản dịch hay chứng minh
của phần toán học đó.

## Ranh giới tin cậy {#trust-boundary}

`VerificationVerdict::StructuralOnly` ngăn cơ chế tổng hợp coi một chẩn
đoán dương tính là một chứng minh. Một chứng chỉ được chấp nhận cho một
phát biểu khác không thể giải quyết các nghĩa vụ còn lại này.

Để thiết lập một trong các khẳng định toán học đó, hãy cung cấp phát biểu
hình thức chính xác của nó, toàn bộ các giả định, và một hạng tử chứng minh
đã được kiểm tra đối chiếu với phát biểu đó. Tuyến chứng minh gốc (native)
phát lại các phán đoán bằng bộ kiểm tra phép thế và chuẩn hóa trong
`verum_proof`. Việc chứng nhận ở mức mã nguồn cũng đòi hỏi chi tiết hóa trung
thực khai báo nguồn đã chọn. Không tuyến nào suy diễn được một định lý bên
ngoài từ các cờ của mô hình phản chiếu.

Phần triển khai nằm trong `crates/verum_kernel/src/reflection_tower.rs`;
tuần tự hóa CLI và hành vi mã thoát nằm trong
`crates/verum_cli/src/commands/audit.rs`.

## Tài liệu liên quan {#related-documentation}

- [Kiểm toán tính trung thực của chứng minh](./proof-honesty.md): hình dạng thân chứng minh và kiểm kê bằng chứng.
- [Xuất chứng minh](./proof-export.md): tương ứng mã nguồn và ranh giới chứng chỉ.
- [Bản đồ mô-đun nhân](./kernel-module-map.md): các bề mặt kiểm chứng và kiểm toán riêng biệt.
- [Giao thức kiểm toán](../architecture-types/audit-protocol.md): cách diễn giải báo cáo theo từng cổng.
