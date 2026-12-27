---
sidebar_position: 7
title: Triển khai giao thức dẫn xuất
description: Tạo các triển khai được kiểm tra cho Clone, so sánh bằng, băm, thứ tự, giá trị mặc định và hàng cơ sở dữ liệu định kiểu từ các trường của một kiểu Verum.
locale: "vi"
canonicalId: "language/meta/derives"
canonicalSha256: "cf9dcaa55c052053"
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

## Bắt đầu nhanh {#quick-start}

Dẫn xuất `Clone`, `PartialEq` và `Eq` trên một bản ghi tổng quát, kết hợp
`@clone(copy)` với một trường tinh chỉnh, và truyền bản ghi đó tới một bên gọi
tổng quát bị ràng buộc bởi `T: Clone`:

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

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

Trong `Sample<T>` ở trên, `sequence` được sao chép nguyên vẹn và `value` sử dụng
triển khai `Clone` của riêng nó. Bên gọi với `Sample<T>` phải cung cấp bằng
chứng cho `T: Clone`. Việc đặt cho một kiểu một phương thức nội tại tên `clone`
chỉ cung cấp phương thức đó; các ràng buộc giao thức đòi hỏi phải có một triển
khai giao thức.

Hãy viết `implement Clone for T` thủ công khi việc sao chép phụ thuộc vào một
bất biến giữa các trường, hoặc khi một trường cần một thao tác đặc thù miền để
bảo toàn bất biến của nó. Triển khai phải xây dựng một giá trị hoàn chỉnh. Xem
[hợp đồng sao chép giá trị](/vi/docs/language/memory-model#copy-depth) để biết
ngữ nghĩa gán và vùng nhớ sở hữu.

## So sánh bằng và băm {#equality-and-hashing}

Sử dụng `PartialEq` cho quan hệ chấp nhận các giá trị phi phản xạ (chẳng hạn
như `NaN` của số thực dấu phẩy động). Chỉ chọn `Eq` khi mọi thành phần được lưu
trữ đều hỗ trợ phép bằng phản xạ.

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

Khi định nghĩa thủ công phép bằng hoặc hàm băm cho một khóa, hãy đảm bảo rằng
các khóa bằng nhau truyền dữ liệu giống hệt nhau vào bộ băm (`a == b` kéo theo
đầu vào băm giống hệt nhau). Đối với kiểu tổng được dẫn xuất, bộ phân biệt biến
thể đang hoạt động đóng góp vào cả phép so sánh bằng và hàm băm, nhờ đó các
biến thể khác nhau không bao giờ va chạm do vô tình.

## Thứ tự và giá trị mặc định {#ordering-and-defaults}

Trong các bản dựng dự án, trình biên dịch sinh `Ord` và `Default` cho các bản
ghi không rỗng:

- `Ord` dẫn xuất nối chuỗi `self.<field>.cmp(&other.<field>)` với
  `Ordering.then` theo thứ tự khai báo. Vì thứ tự trường xác định mức độ ưu tiên
  sắp xếp, hãy đặt khóa so sánh quan trọng nhất lên trước. Thư viện chuẩn cung
  cấp `PartialOrd` thông qua triển khai bao quát `implement<T: Ord> PartialOrd for T`.
- `Default` dẫn xuất khởi tạo bản ghi bằng cách gọi `<FieldType>.default()`
  cho mỗi trường.

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## Chọn giữa triển khai dẫn xuất và triển khai thủ công {#choosing-derived-vs-manual}

| Tình huống | Cách tiếp cận khuyến nghị |
| --- | --- |
| Mọi trường đều tham gia bình đẳng vào phép nhân bản, so sánh bằng, băm hoặc sắp xếp thứ tự | Sử dụng `@derive(...)` để tránh mã lặp lại và giữ đồng bộ khi các trường thay đổi. |
| Một kiểu lưu đệm siêu dữ liệu dẫn xuất (chẳng hạn như giá trị băm tính sẵn hoặc dấu thời gian) không nên ảnh hưởng đến phép so sánh bằng | Viết thủ công `implement PartialEq`, `Eq` và `Hash` để các trường lưu đệm được loại trừ một cách nhất quán. |
| Một bản ghi có tinh chỉnh liên trường hoặc giá trị mặc định chuẩn tùy chỉnh (chẳng hạn như sức chứa hoặc cổng khác 0) | Viết thủ công `implement Default` để giá trị mặc định thỏa mãn mọi bất biến. |
| Một kiểu cần định dạng dễ đọc cho con người hoặc phục vụ chẩn đoán (`Display`, `Debug`) hay tuần tự hóa trên đường truyền | Viết các khối `implement Display` / `implement Debug` tường minh thay vì dựa vào `@derive`. |

## Các derive không được hỗ trợ {#unsupported-derives}

Một yêu cầu `@derive(...)` không được áp dụng trong mã nguồn dự án sẽ phát ra
cảnh báo `W0507`. Điều này bao gồm các tên derive do người dùng định nghĩa và các
giao thức không có trình sinh mã nguồn thông thường (chẳng hạn như `Copy`,
`Debug`, `Display`, `Serialize`, `Deserialize` hoặc `Builder`). Hãy cung cấp một
khối `implement Proto for T` tường minh cho các giao thức đó. Xem
[sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry#derive) để có
bảng derive đầy đủ.

## Xem thêm {#see-also}

- [Giao thức](/vi/docs/language/protocols) — viết các triển khai giao thức thủ công và triển khai bao quát.
- [Mô hình bộ nhớ và độ sâu sao chép](/vi/docs/language/memory-model#copy-depth) — quy tắc gán và sao chép giá trị cho vùng nhớ sở hữu.
- [Sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry#derive) — tài liệu tham chiếu trình biên dịch đầy đủ cho `@derive` và `@clone(copy)`.
