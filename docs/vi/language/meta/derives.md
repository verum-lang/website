---
sidebar_position: 7
title: Triển khai giao thức dẫn xuất
description: Tạo các triển khai được kiểm tra cho Clone, so sánh bằng, băm, thứ tự, giá trị mặc định và hàng cơ sở dữ liệu định kiểu từ các trường của một kiểu Verum.
locale: "vi"
canonicalId: "language/meta/derives"
canonicalSha256: "cd7b2aed8aaacfbd"
slug: "/vi/docs/language/meta/derives"
---

# Triển khai giao thức dẫn xuất {#derived-protocol-implementations}

Sử dụng `@derive` khi hành vi của một kiểu suy ra trực tiếp từ các trường được
lưu trữ của nó. Trình biên dịch sinh ra các khối `implement` thông thường đi qua
bộ kiểm tra kiểu chuẩn, nhờ đó bên gọi tổng quát (generic) có thể yêu cầu các
ràng buộc giao thức đó trong chữ ký của mình.

| Thuộc tính | Đối tượng áp dụng | Hành vi |
| --- | --- | --- |
| `@derive(Clone)` | Kiểu bản ghi danh định hoặc kiểu tổng | Tái tạo bản ghi hoặc biến thể đang hoạt động từ các trường của nó. |
| `@clone(copy)` | Trường có tên của một kiểu dẫn xuất `Clone` | Sao chép trực tiếp giá trị được lưu trữ. Yêu cầu `Copy` trên kiểu mang (carrier) và bảo toàn tinh chỉnh đã khai báo của trường. |
| `@derive(PartialEq)` | Kiểu bản ghi danh định hoặc kiểu tổng | So sánh các trường tương ứng thông qua phép so sánh bằng đã khai báo của chúng. Các biến thể khác nhau sẽ so sánh là không bằng nhau. |
| `@derive(Eq)` | Kiểu bản ghi danh định hoặc kiểu tổng | Sinh phép so sánh cấu trúc và yêu cầu tính bằng phản xạ (`Eq`) cho các thành phần của nó. |
| `@derive(Hash)` | Kiểu bản ghi danh định hoặc kiểu tổng | Băm các trường theo thứ tự khai báo. Kiểu tổng cũng băm bộ phân biệt (discriminator) của biến thể đang hoạt động. |
| `@derive(Ord)` | Bản ghi dự án không rỗng | Sinh phép so sánh theo thứ tự từ điển theo thứ tự khai báo. Thư viện chuẩn cung cấp `PartialOrd` thông qua triển khai bao quát (blanket implementation) cho `Ord`. |
| `@derive(Default)` | Bản ghi dự án không rỗng | Khởi tạo bản ghi bằng cách gọi `Default.default()` của từng kiểu trường. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | Bản ghi hàng cơ sở dữ liệu | Sinh các triển khai giải mã hàng SQL định kiểu cho các hàng kết quả PostgreSQL/SQLite hoặc MySQL. |

## Clone {#clone}

Phương thức được sinh ra mượn nguồn dữ liệu. Đối với mỗi trường thông thường, nó
gọi triển khai `Clone` của chính kiểu được lưu trữ đó. Một triển khai tùy chỉnh
có thể cấp phát, chia sẻ vùng nhớ, hoặc tính toán một giá trị mới; kiểu chứa sẽ
kế thừa các lựa chọn đó. Một kiểu tổng bảo toàn bộ phân biệt của nó và chỉ duyệt
phần dữ liệu (payload) của biến thể được chọn.

Một trường có tên có thể yêu cầu rõ ràng một phép sao chép giá trị chính xác bằng
`@clone(copy)`. Kiểu mang của trường phải triển khai `Copy`. Đối với trường có
tinh chỉnh, trình biên dịch đọc giá trị gốc ở đầy đủ kiểu đã khai báo, bảo toàn
vị từ (predicate) của nó. Việc gọi `clone` của một kiểu mang tùy ý sẽ không mang
lại bảo đảm như vậy.

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

Ở đây `sequence` được sao chép nguyên vẹn và `value` sử dụng triển khai `Clone`
của riêng nó. Bên gọi với `Sample<T>` phải cung cấp bằng chứng cho `T: Clone`.
Việc đặt cho một kiểu một phương thức nội tại tên `clone` chỉ cung cấp phương
thức đó; các ràng buộc giao thức đòi hỏi phải có một triển khai giao thức.

Hãy viết `implement Clone for T` thủ công khi việc sao chép phụ thuộc vào một
bất biến giữa các trường, hoặc khi một trường cần một thao tác đặc thù miền để
bảo toàn bất biến của nó. Triển khai phải xây dựng một giá trị hoàn chỉnh. Xem
[hợp đồng sao chép giá trị](/vi/docs/language/memory-model#copy-depth) để biết
ngữ nghĩa gán và vùng nhớ sở hữu.

## So sánh bằng và băm {#equality-and-hashing}

Sử dụng `PartialEq` cho quan hệ chấp nhận các giá trị phi phản xạ (chẳng hạn
như `NaN` của số thực dấu phẩy động). Chỉ chọn `Eq` khi mọi thành phần được lưu
trữ đều hỗ trợ phép bằng phản xạ.

Khi định nghĩa thủ công phép bằng hoặc hàm băm cho một khóa, hãy đảm bảo rằng
các khóa bằng nhau truyền dữ liệu giống hệt nhau vào bộ băm. Đối với kiểu tổng
được dẫn xuất, bộ phân biệt biến thể đang hoạt động đóng góp vào cả phép so
sánh bằng và hàm băm.

## Thứ tự và giá trị mặc định {#ordering-and-defaults}

Trong các bản dựng dự án, trình biên dịch sinh `Ord` và `Default` cho các bản
ghi không rỗng:

- `Ord` dẫn xuất nối chuỗi `self.<field>.cmp(&other.<field>)` với
  `Ordering.then` theo thứ tự khai báo. Thư viện chuẩn cung cấp `PartialOrd`
  thông qua triển khai bao quát `implement<T: Ord> PartialOrd for T`.
- `Default` dẫn xuất khởi tạo bản ghi bằng cách gọi `<FieldType>.default()`
  cho mỗi trường.

## Các derive không được hỗ trợ {#unsupported-derives}

Một yêu cầu `@derive(...)` không được áp dụng trong mã nguồn dự án sẽ phát ra
cảnh báo `W0507`. Điều này bao gồm các tên derive do người dùng định nghĩa và các
giao thức không có trình sinh mã nguồn thông thường (chẳng hạn như `Copy`,
`Debug`, `Display`, `Serialize`, `Deserialize` hoặc `Builder`). Hãy cung cấp một
khối `implement Proto for T` tường minh cho các giao thức đó. Xem
[sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry#derive) để có
bảng derive đầy đủ.
