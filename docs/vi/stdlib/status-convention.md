---
sidebar_position: 0
title: "Quy ước trạng thái"
description: "Các nhãn tuân thủ, phạm vi bao phủ API và backend, cùng bằng chứng cần thiết để cập nhật trạng thái mô-đun."
locale: "vi"
canonicalId: "stdlib/status-convention"
canonicalSha256: "89b5242854b8e97a"
slug: "/vi/docs/stdlib/status-convention"
---

# Quy ước trạng thái mô-đun thư viện chuẩn {#stdlib-module-status-convention}

Các trang mô-đun mô tả những API và backend thực thi được bao phủ bởi các
bộ kiểm thử tuân thủ trong `core-tests/`. Một trạng thái chỉ có ý nghĩa khi đi
kèm với phạm vi đó và các giới hạn còn lại.

Báo cáo kiểm tra (audit) theo từng mô-đun ghi lại bằng chứng,
`core-tests/INVENTORY.md` tóm tắt lại, và trang web trình bày hành vi được hỗ
trợ cho người dùng. Chỉ riêng việc chỉnh sửa tài liệu không tạo ra một kết quả
tuân thủ mới.

## Từ khóa trạng thái {#status-keywords}

Các hàng trong bảng kiểm kê và phần frontmatter của trang sử dụng những nhãn sau:

| Trạng thái | Ý nghĩa |
|---|---|
| `complete` | Hành vi API công khai, các quy luật đại số và tích hợp liên mô-đun đều được bao phủ, với các phát hiện từ kiểm tra đã được giải quyết hoặc ghi nhận tường minh. Mức hoàn chỉnh đòi hỏi kiểm tra đầu-cuối (end-to-end) trên cả đường dẫn trình thông dịch và AOT gốc. |
| `stable` | Bộ kiểm thử trình thông dịch được bao phủ đã đạt. Độ bao phủ rộng hơn và tính tương đương gốc (native parity) đòi hỏi bằng chứng riêng. |
| `partial` | Một tập con của API có độ bao phủ tuân thủ. Trang tài liệu và báo cáo kiểm tra chỉ rõ các đường dẫn chưa được kiểm thử hoặc đang lỗi. |
| `regression-only` | Các lỗi ở tầng trên (upstream) chặn phần lớn việc sử dụng API công khai. Các bài kiểm thử hồi quy ghi lại những dạng bị lỗi và tập con nào đang hoạt động. |
| `undocumented` | Bằng chứng tuân thủ chưa được lập thành tài liệu cho bề mặt API của mô-đun. Chỉ riêng tham chiếu mã nguồn không khẳng định được hành vi thời gian chạy. |
| `unverified` | Bảng kiểm kê không ghi nhận kết quả tuân thủ nào được khẳng định. Đây là sự thiếu vắng bằng chứng, không phải kết quả đạt hay trượt. |

Bảng trạng thái hiển thị nhãn `undocumented` trong bảng kiểm kê là
**`unaudited`**: chưa có đánh giá tuân thủ nào được công bố cho bề mặt này;
hãy tham khảo tài liệu mô-đun và các bài kiểm thử. Điều này không khẳng định
rằng không có bài kiểm thử nào tồn tại. Các nhãn khác giữ nguyên tên và ý
nghĩa trong bảng kiểm kê.

Các trang tổng hợp không được tuyên bố độ bao phủ mạnh hơn các mô-đun con của
chúng. Một hàng `unverified` không thể được coi là kết quả đạt khi đánh giá
một trang tổng hợp. Hãy tham khảo cổng đối chiếu của kho lưu trữ khi đối khớp
siêu dữ liệu của trang với bảng kiểm kê:

```sh
python3 scripts/ci/check_doc_status_matches_inventory.py
```

## Đọc bảng trạng thái {#reading-the-status-panel}

Trạng thái xác định mức độ bao phủ. Phần chi tiết của nó nêu rõ các API,
backend thực thi và những giới hạn còn lại. Khi bảng liệt kê các giới hạn đã
biết, mỗi hàng xác định khu vực bị ảnh hưởng và hành vi có thể quan sát được.
Những hàng đó vẫn là một phần trong hợp đồng của mô-đun ngay cả khi các kiểm
soát khác đều đạt.

Việc thiếu bảng trạng thái không ngụ ý độ bao phủ hoàn chỉnh hay ổn định. Hãy
tham khảo các ghi chú API và báo cáo kiểm tra tuân thủ của mô-đun trước khi
dựa vào một đường dẫn cụ thể.

## Quy ước cho trang tổng hợp {#aggregate-page-convention}

Các trang nhóm họ mô-đun như `base`, `collections` và `async` bao gồm một bảng
về độ bao phủ của các mô-đun con. Mỗi hàng liên kết tới bộ kiểm thử tuân thủ
của nó và nêu rõ backend cùng các đường dẫn mở được bằng chứng đó bao phủ.

Một hàm khởi tạo đạt kiểm thử không chứng minh tính đúng đắn của toàn bộ vòng
đời. Một kết quả trên trình thông dịch không chứng minh tính tương đương gốc.
Một phép kiểm soát tập trung trên mã gốc không chứng minh mọi API trong một
mô-đun.

## Quy trình cập nhật {#update-procedure}

Khi độ bao phủ đã xác minh thay đổi:

1. Ghi lại lệnh, tạo tác hoặc phạm vi mã nguồn đã kiểm thử, kết quả và các
   giới hạn còn lại trong bộ kiểm thử tuân thủ theo từng mô-đun dưới `core-tests/`.
2. Cập nhật hàng tương ứng trong `core-tests/INVENTORY.md` bằng bằng chứng đó.
3. Cập nhật tuyên bố độ bao phủ và các giới hạn API của trang để phản ánh hành
   vi đã được xác minh. Giữ lại các giới hạn chưa được giải quyết trừ khi có
   bằng chứng khép lại chúng.
4. Giữ cho bảng trạng thái và các bảng mô-đun con nhất quán với bằng chứng đó.
5. Commit thay đổi tài liệu nhất quán và kiểm tra các liên kết của nó.

Bằng chứng xác minh đi trước bảng kiểm kê và tài liệu tham chiếu công khai.
Việc thay đổi một từ khóa trạng thái đòi hỏi phải cập nhật các bên tiêu thụ
của nó và kiểm tra tài liệu tham chiếu đã kết xuất; một nhãn không phải là sự
thay thế cho việc xác thực.
