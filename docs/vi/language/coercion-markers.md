---
sidebar_position: 35
title: Giao thức đánh dấu ép kiểu
description: "Cách một kiểu đăng ký vào cơ chế ép kiểu liên kiểu của trình biên dịch — và lý do vì sao các container không bao giờ được phép đăng ký."
locale: "vi"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/vi/docs/language/coercion-markers"
---

# Giao thức đánh dấu ép kiểu {#coercion-markers}

Bộ hợp nhất (unifier) của Verum **không** tự đoán xem kiểu nào của bạn có thể thay thế cho một kiểu khác. Một kiểu phải tự đăng ký một cách tường minh bằng cách triển khai một giao thức đánh dấu (marker protocol) từ `core/base/coercion.vr`. Các giao thức đánh dấu này là những giao thức rỗng — không phương thức, không chi phí lúc chạy — để bề mặt ép kiểu là một **khai báo bạn có thể đọc được**, chứ không phải một bảng tra cứu ẩn giấu trong trình biên dịch.

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd giờ đây có thể thay thế cho Int

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

Các giao thức đánh dấu hoạt động cho kiểu do chính bạn định nghĩa, không chỉ dành cho các kiểu của thư viện chuẩn.

## Bắt đầu nhanh {#quick-start}

Đăng ký tường minh một kiểu bao mới (newtype) tùy chỉnh (`CustomFd`) vào cơ chế ép kiểu số nguyên bằng
`implement IntCoercible for CustomFd {}`:

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## Các giao thức đánh dấu {#the-markers}

| Giao thức đánh dấu | Quyền lợi khi triển khai | Triển khai cho |
|--------|---------------------------|------------------|
| `IntCoercible` | Kiểu hợp nhất với `Int` theo cả hai chiều. | Một kiểu bao mới (newtype) có biểu diễn lúc chạy **chính là** một số nguyên: `FileDesc`, `Port`, `Duration` (nano-giây), `MachPort`, `VmAddress`. |
| `SizedNumeric` | Các kiểu số có kích thước cố định tự động ép kiểu chéo với nhau (`USize` ↔ `UInt64`, `Int32` ↔ `Int64`, `Duration` ↔ `Int64`). | Các lớp bọc vô hướng số có kích thước cố định như `Duration` và `Instant`. Hiếm khi cần trong mã người dùng. |
| `TensorLike` | `Float ↔ Tensor<Float>` trong các phép số học, giúp `tensor + 1.0` không cần phép nâng (lift). | Các giá trị dạng tensor: `DynTensor`, `Vector`. |
| `RangeLike` | Kiểu hợp nhất với bộ `(start, end)`, nhờ đó ký pháp lát cắt (slice) kết hợp trơn tru. | Các kiểu biểu diễn hình thái khoảng: `Range`, `RangeInclusive`. |
| `ArrayCoercible` | Các hằng mảng (`[1, 2, 3]`) hợp nhất với kiểu tại các vị trí sử dụng. | Các container tuần tự: `List`, `Deque`. |
| `BytewiseFfi` | Kiểu hợp nhất với `[Byte]` / `[UInt8]` cho FFI. | Các kiểu có bố cục bộ nhớ **là** bản sao byte đóng gói của một struct C: `Sockaddr`, `SockaddrIn`. Không bao giờ dùng cho lớp bọc cấp cao hơn như `SocketStream`. |

`ArrayCoercible` thiết lập tính tương thích kiểu. Việc triển khai nó không cung cấp một phép chuyển đổi lúc chạy cho container hay làm thay đổi vùng lưu trữ của một giá trị đang có. Cơ chế [chuyển đổi mảng thành danh sách khi trả về](./types.md#returning-an-array-as-a-list) được hỗ trợ sẽ cấp phát và sao chép tại ranh giới trả về của một hàm hoặc closure. Các vị trí sử dụng khác cần sự hỗ trợ chuyển đổi riêng.

`Indexable` cũng nằm trong `core/base/coercion.vr`, nhưng nó **chỉ là một đánh dấu khai báo thuần túy** — bộ hợp nhất không đọc nó, và việc triển khai nó không kích hoạt bất kỳ hành vi ép kiểu nào của trình biên dịch. Phép đánh chỉ mục (`xs[i]`) hoạt động mà không cần nó.

## Khi nào không nên triển khai một giao thức đánh dấu {#when-not-to-implement}

| Tình huống | Hành động khuyến nghị | Lý do |
|---|---|---|
| Lớp bọc miền nghiệp vụ cần ngăn việc trộn lẫn vô ý (`UserId` so với `OrderId`) | **Không** triển khai `IntCoercible` | Bảo toàn sự phân biệt ở mức kiểu thay vì gộp ngược lại thành `Int` |
| Handle mạng hoặc I/O cấp cao (`TcpStream`, `File`) | **Không** triển khai `BytewiseFfi` | Chỉ các bản sao byte struct C đóng gói phẳng mới được phép hợp nhất với `[Byte]` |
| Container tổng quát cần chuyển đổi lúc chạy | Triển khai `From` / `Into` thay vì `ArrayCoercible` | Giao thức đánh dấu chỉ dẫn hướng hợp nhất; chúng không tổng hợp logic chuyển đổi lúc chạy |

## Quy tắc cốt lõi {#the-rule-that-matters}

> Chỉ triển khai một giao thức đánh dấu cho một kiểu khi nó thực sự **chính là** thứ mà nó ép kiểu sang.

`IntCoercible` nói rằng "một giá trị thuộc kiểu này có thể được dùng ở bất cứ nơi nào khai báo `Int`, và ngược lại". Điều đó đúng với một mô tả tệp (file descriptor). Nó không đúng với `Maybe`, `List`, hay một khoảng (range) — những thứ đó *chứa đựng* các phần tử, chúng không phải là số nguyên.

Sự phân biệt này không mang tính hình thức. Gắn một đánh dấu lên một container sẽ vô hiệu hóa kiểm tra kiểu cho mọi giá trị của kiểu đó, và lỗi xảy ra âm thầm:

```verum
// Nếu Maybe<T> triển khai IntCoercible:
let m: Maybe<Int> = xs.first();
let z: Int = m;        // được chấp nhận — không có gì chuyển đổi gì cả
print(z + 1);          // in ra một con số lớn khác nhau ở mỗi lần chạy
```

`z` giữ biểu diễn thô của `Maybe`, và `z + 1` thực hiện cộng một vào một con trỏ. Không panic, không cảnh báo, mã thoát là 0. Một bài kiểm thử chỉ *chạy* đoạn mã này sẽ vượt qua; chỉ một bài kiểm thử kiểm tra kết quả đầu ra mới phát hiện ra lỗi.

Tình huống tương tự áp dụng cho `let y: Int = xs;` đối với một danh sách, và cho đối số hàm tạo: `Maybe.Some(xs.first())` tạo ra `Maybe<Maybe<Int>>` ở nơi đang hứa hẹn `Maybe<Int>`.

Cả ba trường hợp đều bị bộ kiểm tra kiểu từ chối:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## Đánh chỉ mục không cần ép kiểu {#indexing-does-not-need-a-coercion}

Một nhầm lẫn phổ biến là suy luận rằng: "`xs[i]` trả về một số nguyên có kích thước, nên container phải ép kiểu được với `Int`". Điều đó không suy ra như vậy. Một biểu thức chỉ mục tạo ra **phần tử**, và việc mở rộng kiểu giữa phần tử với `Int` — `slice[i] + 1` khi phần tử có kiểu `USize` — là điều mà `IntCoercible` và `SizedNumeric` đã xử lý trên kiểu phần tử. Bản thân container không bao giờ tham gia vào phép so sánh đó:

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // phần tử, không liên quan tới ép kiểu container
let n: Int = xs.len();
for i in 0..3 { ... }    // các khoảng cũng tương tự
```

## Danh sách kiểm tra trước khi đánh dấu {#marker-checklist}

Trước khi thêm `implement <Marker> for MyType {}`, hãy trả lời những câu hỏi sau:

1. **Biểu diễn lúc chạy có phải là cùng một thứ không?** Một kiểu bao mới trên `Int` đủ điều kiện cho `IntCoercible`; một bản ghi chứa `Int` cùng với các trường khác thì không.
2. **Vị trí sử dụng có cần chuyển đổi lúc chạy không?** Một mình giao thức đánh dấu không cung cấp phép chuyển đổi nào. Hãy kiểm tra xem trình biên dịch hay một phương thức cụ thể có cung cấp phép chuyển đổi cần thiết tại vị trí sử dụng đó không; riêng tính tương thích kiểu là chưa đủ.
3. **Một phương thức có rõ ràng hơn không?** `fd.as_int()` chỉ tốn một lời gọi và không thể bị áp dụng do vô ý. Hãy ưu tiên nó khi phép ép kiểu chỉ nhằm mục đích tiện lợi thay vì đồng nhất bản chất.

## Xem thêm {#see-also}

- [Kiểu dữ liệu](./types.md) — các dạng khai báo, kiểu bao mới, bí danh
- [Kiểu tổng quát (Generics)](./generics.md) — cách các tham số kiểu hợp nhất
- [FFI](./ffi.md) — `BytewiseFfi` và ranh giới bộ đệm byte
