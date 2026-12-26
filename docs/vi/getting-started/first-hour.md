---
sidebar_position: 2
title: Giờ đầu tiên với Verum
description: Mở một không gian làm việc Studio, chạy chương trình và tập lệnh, đồng thời kiểm chứng hợp đồng hàm bị chặn.
locale: "vi"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/vi/docs/getting-started/first-hour"
---

# Giờ đầu tiên với Verum {#your-first-hour-with-verum}

Sử dụng Studio để chỉnh sửa và kiểm tra mã nguồn của bạn, sau đó dùng chính bộ công cụ Verum đó để chạy chương trình và kiểm chứng hợp đồng hàm. Mỗi ví dụ dưới đây là một tệp hoàn chỉnh.

## Mở không gian làm việc {#open-a-workspace}

[Cài đặt Verum](/vi/docs/getting-started/installation), tạo một thư mục trống và mở thư mục đó:

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

Mở URL được lệnh in ra. Giữ bí mật thông tin xác thực phiên làm việc của URL đó.
Nếu bản cài đặt của bạn không bao gồm lệnh Studio, hãy làm theo [hướng dẫn biên dịch Studio độc lập](/vi/docs/tooling/studio#start-a-workspace).

Studio cung cấp trình khám phá tệp, trình soạn thảo và bảng kết quả. Di chuột lên biểu tượng thao tác để xem nhãn và phím tắt của thao tác đó. Mở Settings để thay đổi ngôn ngữ giao diện hoặc tổ hợp phím tắt. Studio chạy cục bộ và thực thi các chương trình với quyền hạn của tài khoản bạn; hãy sử dụng không gian làm việc chứa mã nguồn mà bạn tin cậy.

## Chạy một chương trình hoàn chỉnh {#run-a-complete-program}

Lưu đoạn mã sau thành `main.vr` trong không gian làm việc của bạn, làm mới Explorer và mở tệp đó:

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

Chọn **Check source** (nút **Check**), sau đó chọn **Run source** (**Run**). Chương trình in ra `49`. Khi tiêu điểm đang ở trình soạn thảo, tổ hợp phím Command/Ctrl + Shift + Enter sẽ chạy **Check source** và Command/Ctrl + Enter sẽ chạy **Run source**. Cả hai thao tác đều sử dụng bộ đệm trình soạn thảo đã gửi, vì vậy một chỉnh sửa chưa lưu vẫn có thể cho kết quả riêng. Command/Ctrl + S lưu mã nguồn xuống đĩa.

Các lệnh terminal tương đương sử dụng tệp đã lưu:

```bash
verum check main.vr
verum run --interp main.vr
```

Đổi đối số thành `8` và chạy lại: kết quả đầu ra trở thành `64`. Hãy xem xét danh tính mã nguồn và trạng thái của lần chạy đã chọn trong Results trước khi dùng kết quả trước đó để đánh giá mã hiện tại của bạn. Một lần chạy thành công chỉ xác nhận điều gì đã xảy ra với đầu vào đó; nó không chứng minh hàm đúng cho mọi số nguyên.

## Thử nghiệm với tập lệnh {#experiment-with-a-script}

Lưu đoạn mã này thành `experiment.vr` và mở trong Studio:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Chọn **Run source** (**Run**) để in ra `42`. Dòng shebang chọn chế độ phân tích tập lệnh, cho phép viết các câu lệnh cấp cao nhất mà không cần `fn main()`. Chính tập lệnh đã lưu đó cũng có thể chạy trực tiếp:

```bash
verum experiment.vr
```

Tập lệnh dùng chung ngôn ngữ và thư viện chuẩn của Verum với các ứng dụng. Xem [chế độ tập lệnh](/vi/docs/getting-started/script-mode) để biết về đối số, quyền hạn và các backend thực thi.

## Kiểm chứng một hợp đồng bị chặn {#verify-a-bounded-contract}

Lưu chương trình hoàn chỉnh này thành `increment.vr`:

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

Tiền điều kiện giới hạn đầu vào được chấp nhận từ `0` đến `99`, nơi việc cộng thêm một không thể làm tràn `Int`. Hậu điều kiện yêu cầu giá trị trả về phải lớn hơn đầu vào. Trong terminal, yêu cầu kiểm chứng hàm này:

```bash
verum verify increment.vr --function increment --timeout 15
```

Dòng tóm tắt báo cáo riêng từng nhóm kết quả — đối với tệp này:
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
(trong đó `1 without obligations` là `main`). Hãy kiểm tra để chắc chắn `proved` là `1` và `failed`, `timeout` cùng `skipped` đều là `0`. Đây là kết quả từ bộ máy kiểm chứng hình thức cho hàm đã chọn và hợp đồng đã khai báo của nó dưới mô hình của trình kiểm chứng. Đây không phải là chứng minh cho toàn bộ ứng dụng, trình biên dịch hay mọi hành vi khi chạy. Trạng thái quá thời gian chờ (timeout) hoặc nghĩa vụ bị bỏ qua (skipped) không phải là một chứng minh thành công.

Thay `value + 1` bằng `value - 1` và chạy lại chính lệnh kiểm chứng đó. Hậu điều kiện sẽ thất bại; báo cáo cung cấp một phản ví dụ và lệnh thoát với mã lỗi không thành công. Khôi phục cài đặt ban đầu trước khi tiếp tục.

Thao tác **Check a declaration** của Studio (Alt + Shift + Enter) kiểm tra các khai báo **Logical theorem** và **Finite function contract** (các hàm kiểu Boolean và biến thể không có trường). Hãy dùng lệnh CLI `verum verify` ở trên cho các hợp đồng hàm số học nguyên như `increment`; việc kiểm tra mô-đun và thực thi thành công không thay thế cho kiểm chứng hình thức.

## Tiếp tục học {#continue-learning}

- [Chuyến tham quan ngôn ngữ](/vi/docs/getting-started/tour) — các kiểu dữ liệu, hàm và luồng điều khiển.
- [Studio](/vi/docs/tooling/studio) — điều hướng dự án, chẩn đoán lỗi, chỉnh sửa có kiểm duyệt của tác nhân và kết quả gắn với mã nguồn.
- [REPL](/vi/docs/tooling/repl) — phiên terminal cho các thử nghiệm ngắn.
- [Kiểm chứng tăng tiến](/vi/docs/verification/gradual-verification) — hợp đồng và các mức độ kiểm chứng.
