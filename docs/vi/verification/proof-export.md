---
sidebar_position: 9
title: "Xuất chứng minh"
description: "Tài liệu Verum: Xuất chứng minh."
locale: "vi"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/vi/docs/verification/proof-export"
---

# Xuất chứng minh {#proof-export}

`verum export` hiện **từ chối** các đích chứng minh Lean, Coq, Dedukti,
Metamath và Agda trước khi tạo tệp đầu ra. Trình xuất dự án hiện chưa chuyển
tải nguyên vẹn phát biểu nguồn đã định kiểu sang các trình kết xuất này. Việc
in ra `axiom name : Prop`, `sorry`, `Admitted` hay một thân chứng minh không
xác định sẽ không xác lập được phát biểu đó. Một trích dẫn nguồn hoặc tệp phụ
trợ nguồn gốc (provenance sidecar) cũng không thể bù đắp cho phần dịch bị thiếu
này.

Việc từ chối bảo toàn đầu ra đã có mà người dùng chọn và phát ra một chẩn đoán
không được hỗ trợ một cách tường minh. Việc lặp lại lệnh không ghi đè lên một
tạo tác cũ hoặc âm thầm thay thế nó bằng một giàn giáo. Các giàn giáo lịch sử
vẫn là các đầu vào di chuyển chưa hoàn chỉnh ở bất cứ nơi nào chúng từng được
lưu trữ trước đó.

## Các tạo tác riêng biệt {#distinct-artifacts}

| Tạo tác | Ý nghĩa |
|---|---|
| Phán quyết `verum-native/1` | Phát biểu và chứng chỉ gốc chính xác được phát lại bởi trình kiểm tra khả chuyển |
| Phán quyết `verum-native-funext/1` | Phát lại gốc dưới tính mở rộng hàm phụ thuộc được chọn tường minh |
| Vật mang `verum-source-pi-id/1` | Mã nguồn thực tế cộng với khai báo được chọn, được diễn giải chi tiết dưới một hồ sơ logic tường minh |
| Vật mang `verum-source-finite/1` | Thân hàm hữu hạn thực tế và các hợp đồng, được diễn giải chi tiết thành một phán quyết gốc cho mọi đầu vào |
| `.vproof` | Chứng chỉ đóng tối thiểu được `check-proof` chấp nhận theo hợp đồng đầu vào riêng của nó |
| `SmtCertificate` | Phong bì bộ giải với ranh giới tin cậy phát lại tách biệt; phát lại cấu trúc không phải thẩm quyền chứng minh |
| Typed IR | Biểu diễn chương trình, không phải chứng minh định lý ngoại lai |
| Đầu ra OWL 2 | Biểu diễn bản thể học, không tự động là chứng minh cho các hợp đồng nguồn |
| Tệp phụ trợ nguồn gốc lịch sử | Quy kết nguồn gốc, không phải chứng chỉ định lý |

Các trình kết xuất ngoại lai còn được giữ lại là các thành phần cài đặt, không
phải các đường dẫn chấp nhận chứng minh ở cấp dự án đã được bật. Các phép áp
dụng được hỗ trợ bảo toàn mọi đối số tường minh. Một trình kết xuất từ chối các
mệnh đề trung gian, các ràng buộc có phạm vi hoặc các khởi tạo tổng quát mà nó
không thể dịch một cách trung thực; nó không thể bỏ qua các bước đó để chỉ
chứng minh kết luận cuối cùng. Chỉ riêng các kiểm thử định dạng không xác lập
được việc trình kiểm tra đích chấp nhận. Một đối chứng Lean độc lập có mục tiêu
kiểm tra một phép áp dụng được kết xuất thực tế và từ chối chính phép áp dụng
đó với một đối số sai. Điều này không xác lập tính đúng đắn của phép dịch nói
chung. Để kiểm tra nguồn/gốc ngay hôm nay, hãy sử dụng
[hồ sơ hệ thống tri thức](./knowledge-systems.md) hoặc
[hồ sơ hàm nguồn hữu hạn](../tooling/native-proof-replay.md#finite-source-function-contracts) tường minh.

## Điều kiện để bật một đích chứng minh {#conditions-for-enabling-a-proof-target}

Một phép dịch hoàn chỉnh phải bảo toàn đầy đủ phát biểu nguồn: các biến ràng
buộc, vũ trụ, kiểu phụ thuộc, tiền đề, định nghĩa và các tiên đề được thừa
nhận. Một hạng tử chứng minh phải cư ngụ trong phát biểu đã dịch của nó; bản
thân một mệnh đề không phải là chứng minh của chính nó. Trình kiểm tra đích
phải phát lại hạng tử đó mà không có giả định chưa khai báo hoặc lỗ hổng được
thừa nhận nào. Danh tính nguồn/đích và kết quả của trình kiểm tra phải được giữ
lại.

Bảo toàn chứng minh yếu hơn tính bảo toàn (conservativity), tính trung thực
(faithfulness) hay sự tương đương về nền tảng. Những tính chất đó cần các chứng
minh riêng của chúng. Một nhãn khung làm việc đơn lẻ không thể xác lập bất kỳ
tính chất nào trong số đó.

Cổng chấp nhận cấp dự án nằm trong
[`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs).
Trình diễn giải chi tiết mã nguồn độc lập nằm trong
[`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof).
