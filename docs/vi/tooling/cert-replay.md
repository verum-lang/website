---
sidebar_position: 20
title: Kiểm tra chứng chỉ SMT
description: "Tài liệu Verum: Kiểm tra chứng chỉ SMT."
locale: "vi"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/vi/docs/tooling/cert-replay"
---

# Kiểm tra chứng chỉ SMT {#smt-certificate-inspection}

`verum cert-replay` kiểm tra các định dạng chứng chỉ SMT và thu thập kết quả từ các bộ điều hợp (adapter). Bộ điều hợp chỉ-nhân (`kernel-only`) kiểm tra hàm băm phần thân, lý thuyết được nhận diện, cú pháp và tên các quy tắc đã đăng ký. Nó **không** kiểm chứng tính đúng đắn logic của từng bước suy diễn từ tiền đề tới kết luận. Kết quả thành công của nó là `StructuralOnly`, không phải `Accepted`.

Một chứng chỉ có thể chứa một kết luận sai cùng một hàm băm được tính mới và khớp hoàn toàn. Tương tự, việc nhận diện tên `refl` không chứng minh rằng hai hạng từ trong kết luận của nó là bằng nhau. Kiểm tra tính toàn vẹn và độ phủ tên quy tắc là những công cụ chẩn đoán hữu ích, nhưng cả hai đều không loại bỏ bộ giải SMT khỏi cơ sở tính toán tin cậy.

Đối với các hạng từ chứng minh gốc, hãy sử dụng [phát lại phán quyết gốc](./native-proof-replay.md), công cụ kiểm tra một phát biểu chính xác bằng cả hai trình kiểm tra gốc của Verum.

## Các lệnh {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` và `cross-check` luôn giữ lại kết quả kiểm tra của nhân. Cả hai đều trả về mã thoát khác 0 khi chỉ có bằng chứng cấu trúc, bao gồm cả `cross-check` khi không có `--require-consensus`. Báo cáo vẫn khả dụng ở dạng văn bản thuần, JSON và Markdown khi thất bại. Việc thiếu bộ điều hợp hoặc công cụ được yêu cầu cũng ngăn chặn thành công; việc bỏ `--require-consensus` không bỏ qua các yêu cầu này.

Các bộ điều hợp phát lại suy diễn bên ngoài chưa được hiện thực hóa. Chọn bất kỳ bộ điều hợp phát lại bộ giải bên ngoài nào đều tạo ra `Error` nêu tên bộ điều hợp bị thiếu. Việc cài đặt tệp thực thi bộ giải không làm cho bộ điều hợp được hiện thực hóa. Các đối tượng giả lập kiểm thử (test doubles) chỉ tồn tại trong các bản dựng kiểm thử đơn vị và không thể được chọn bởi CLI. Việc liệt kê một backend hoặc định dạng không hàm ý hỗ trợ phát lại ngữ nghĩa.

## Thẩm quyền kết quả {#result-authority}

| Kết quả | Ý nghĩa |
| --- | --- |
| `StructuralOnly` | Đã kiểm tra tính toàn vẹn và cú pháp; chưa xác lập tính đúng đắn của suy diễn. |
| `Accepted` | Bộ điều hợp được chọn báo cáo phát lại thành công. Hiện thực và ranh giới tin cậy của nó phải được xác định rõ. |
| `Rejected` | Quá trình kiểm tra hoặc phát lại đã từ chối tạo tác; hãy kiểm tra giai đoạn chẩn đoán. |
| `ToolMissing` | Bộ điều hợp được yêu cầu không thể chạy. |
| `Error` | Quá trình phát lại không tạo ra kết quả khả dụng. |

Việc chứng nhận định lý gốc đòi hỏi một phát biểu hợp thức, một hạng từ chứng minh được kiểm tra đối chiếu với nó, các giả định tường minh và một phép triển khai trung thực từ mã nguồn. Chứng nhận liên định dạng còn đòi hỏi thêm một phép dịch bảo toàn phát biểu và sự kiểm tra thực tế từ hệ thống đích. Cả tên tệp chứng chỉ lẫn một lệnh xuất thành công đều không xác lập các nghĩa vụ này.
