---
sidebar_position: 14
title: capabilities — các ranh giới được hỗ trợ
description: Các ràng buộc năng lực ở mức giá trị, kiểm soát quyền tại runtime, các chú thích ủy quyền không được hỗ trợ, và sự phân biệt với nhãn phân loại tại runtime.
locale: "vi"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/vi/docs/stdlib/security/capabilities"
---

# Các ranh giới về năng lực và phân loại {#capabilities-and-classification-boundaries}

`core.security.capabilities` không phải là một mô-đun khả dụng trong thư viện
chuẩn, và `@cap(...)` không phải là một hợp đồng ủy quyền tích hợp sẵn. Đừng
sử dụng chúng để xác định ai được phép gọi một hàm hoặc giải phóng dữ liệu
nhạy cảm. Một thuộc tính không được nhận dạng có thể được chấp nhận kèm theo
cảnh báo; việc biên dịch thành công không chứng minh rằng chú thích đó thực
thi một chính sách. Xem [sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry).

Để kiểm tra quyền tường minh tại runtime đối với phạm vi lời gọi hệ thống
và tài nguyên, thư viện chuẩn cung cấp mô-đun riêng biệt
`core.security.permission` (`check_permission`, `PermissionScope`,
`PermissionDenied`), hoạt động độc lập với các kiểu năng lực ở mức giá trị
và các chú thích phân loại của trình biên dịch.

## Các ràng buộc năng lực trên giá trị {#capability-restrictions-on-values}

Ngôn ngữ có một dạng kiểu giới hạn năng lực riêng biệt là
`T with [Read, Write]`. Dạng này mô tả các ràng buộc trên một giá trị thay vì
cấp thẩm quyền cho một hàm. Xem
[giảm bớt năng lực](/vi/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
để biết quan hệ kiểu được hỗ trợ và các giới hạn của nó.

Các ràng buộc này không triển khai xác thực người dùng hay suy diễn quyền từ
nhãn bảo mật tại runtime. Mã ứng dụng phải kiểm tra tính hợp lệ của thông tin
xác thực và áp dụng chính sách ủy quyền của mình trước khi thực hiện thao
tác được bảo vệ.

## Nhãn tại runtime và giải mật {#runtime-labels-and-declassification}

[`core.security.labels`](/vi/docs/stdlib/security/labels) cung cấp các thẻ
phân loại tại runtime. Một `Labeled<T>` có một trường `Label` tại runtime,
chứ không phải một tham số kiểu nhãn. API của mô-đun này không có hàm
`declassify(Labeled<T>)`, trình trích xuất có kiểm soát năng lực, hay kiểm
toán tự động các thay đổi nhãn.

Hàm gọi lại `combine` của mô-đun nhận vào các giá trị thô. Thẻ đầu ra của nó
không ràng buộc những gì hàm gọi lại có thể gửi tới nhật ký hoặc các đầu ra
khác. Hãy rà soát trực tiếp các thao tác đó thay vì dựa vào chú thích `@cap`
hoặc báo cáo giải mật được suy diễn.

## Chú thích phân loại của trình biên dịch {#compiler-classification-annotations}

Cách trình biên dịch xử lý `@classification` và `@declassify` tách biệt với
các thẻ `Labeled<T>` tại runtime. Trong bộ duyệt luồng đi xuống phân loại,
`@declassify` trên một hàm khiến phần thân của hàm đó bị bỏ qua. Nó không
trích xuất `Labeled<T>`, không yêu cầu cấp quyền `@cap`, và cũng không chứng
minh rằng việc giải phóng dữ liệu là an toàn.

Quy trình biên dịch thông thường thực thi các kiểm tra khai báo và ranh giới
ngữ cảnh dưới mức `mls_level` được nâng cao. Bộ duyệt phân loại lời gọi không
được tích hợp vào quy trình đó, và cấu trúc phụ trợ phân loại của nó không
cung cấp khả năng theo dõi theo phạm vi từ vựng hoặc chữ ký được nhập. Do
đó, việc vượt qua các kiểm tra khai báo không chứng minh tính không can thiệp
hay ngăn chặn mọi rò rỉ liên thủ tục.

Trình đọc chú thích và bộ duyệt được định nghĩa trong
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
và
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Nhãn tại runtime không tự động cấu hình phép phân tích này. Hãy xem xét việc
xử lý chú thích, ủy quyền ứng dụng, và so sánh nhãn tại runtime như những
mối quan tâm tách biệt khi rà soát một luồng dữ liệu.

## Hướng dẫn liên quan {#related-guidance}

- [Nhãn](/vi/docs/stdlib/security/labels) — API được xuất, thứ tự thẻ, và
  các giới hạn của hàm gọi lại.
- [Hướng dẫn bảo mật](/vi/docs/guides/security) — các thực hành bảo mật ứng
  dụng.
- [Kiểu giới hạn năng lực](/vi/docs/language/types#capability-restricted-types)
  — cú pháp kiểu ở mức giá trị.
