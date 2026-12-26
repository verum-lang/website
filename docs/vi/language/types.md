---
sidebar_position: 3
title: "Kiểu dữ liệu"
description: "Hệ thống kiểu thống nhất của Verum — kiểu nguyên thủy, bản ghi, kiểu tổng, bộ giá trị, mảng, lát cắt, hàm, kiểu tổng quát, kiểu tinh chỉnh, kiểu phụ thuộc và kiểu giới hạn quyền năng."
locale: "vi"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/vi/docs/language/types"
---

# Kiểu dữ liệu {#types}

Verum chỉ có một dạng định nghĩa kiểu duy nhất: `type Name is ...;`. Phần
theo sau `is` xác định loại kiểu bạn đang định nghĩa — bản ghi, kiểu
tổng, kiểu mới (newtype), bí danh kiểu, kiểu tinh chỉnh, cặp phụ thuộc hoặc giao thức:

```verum
type Point is { x: Float, y: Float };                     // bản ghi
type Shape is Circle { radius: Float } | Point;           // kiểu tổng
type UserId is (Int);                                     // kiểu mới (newtype)
type NonEmptyText is Text { self.len() > 0 };             // kiểu tinh chỉnh
type Show is protocol { fn show(&self) -> Text; };        // giao thức
```

Mọi kiểu tập hợp và chuỗi ngữ nghĩa đều sử dụng tên gọi thể hiện rõ mục đích —
`List<T>`, `Map<K, V>`, `Set<T>`, `Text`, `Maybe<T>`, `Result<T, E>`,
và `Heap<T>` — thay vì các tên gắn với chi tiết triển khai.

## Kiểu nguyên thủy {#primitives}

| Kiểu | Mô tả |
|------|-------------|
| `Bool` | `true` hoặc `false` (1 byte) |
| `Int` | số nguyên có dấu 64-bit chuẩn tắc |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | số nguyên có dấu có kích thước cố định |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | số nguyên không dấu có kích thước cố định |
| `ISize`, `USize` | số nguyên kích thước con trỏ theo nền tảng |
| `Float` / `Float64` | số thực dấu phẩy động IEEE 754 64-bit chuẩn tắc |
| `Float32` | số thực dấu phẩy động IEEE 754 32-bit (xem lưu ý Tầng 0 bên dưới) |
| `Char` | giá trị vô hướng Unicode (4 byte, U+0000..U+10FFFF) |
| `Text` | chuỗi UTF-8 (trong `core.text`) |
| `Byte` | bí danh cho `UInt8` |
| `()` | đơn vị (0 byte) |
| `!` / `Never` | không bao giờ (kiểu đáy không có phần tử cư ngụ) |
| `unknown` | kiểu đỉnh (phải được thu hẹp trước khi sử dụng) |

:::warning{title="`Float32` không thu hẹp ở Tầng 0"}
Trong trình thông dịch VBC (mã byte Verum) Tầng 0, một giá trị `Float32` mang mẫu bit `f64`
và điều phối đến các phương thức của `Float`:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (mã hóa f64; f32 là 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1, không biểu diễn được ở f32
print(f"{y}");                  // 16777217 (f32 thực sự làm tròn thành 16777216)

let small: Float32 = 1e-40;     // số dưới chuẩn (subnormal) ở f32
print(f"{small.is_normal()}");  // true (được ước lượng trong dải f64)
```

Chú thích `Float32` được hệ thống kiểu kiểm tra, nhưng Tầng 0
vẫn giữ lưu trữ thời gian chạy 64-bit. Mọi phương thức của `Float32` mà kết quả
phụ thuộc vào độ rộng bit (`to_bits`, `from_bits`, `is_normal`,
`is_subnormal`, và các ranh giới làm tròn) đều được ước lượng ở độ chính xác 64-bit
trong trình thông dịch, trong khi các phép kiểm tra bất biến theo độ rộng (`is_finite`, `is_nan`)
cho kết quả đồng nhất ở cả hai độ rộng.
:::

## Kiểu rỗng {#empty-type}

Kiểu `!` không có giá trị nào. Một biểu thức phân kỳ (diverging) có thể được dùng ở bất cứ nơi nào kỳ vọng một kiểu kết quả; điều này không làm `!` bằng với kiểu đó.
Cả `()`, một giá trị `unknown`, hay một hằng bản ghi đều không thể khởi tạo được nó.
Các bí danh bảo toàn quy tắc này, trong khi cách viết của một kiểu định danh (nominal) không liên quan
cũng không mang lại hành vi đặc biệt nào.

`core.math.logic.Void` là một bí danh của `!`. Bản ghi `Proof<P>` của nó giữ lại
một giá trị thực sự của `P` làm chứng nhân của mình; một số nguyên tùy ý không
chứng minh được một mệnh đề tùy ý.

## Bản ghi (kiểu tích) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Hằng bản ghi:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

Một hằng bản ghi phải nêu tên **mọi** trường mà kiểu khai báo:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Quy tắc này áp dụng ở mọi nơi một hằng bản ghi xuất hiện và bất kể phần đầu của nó được viết như thế nào — `Point { … }`, `Self { … }` bên trong một khối `implement`, một gắn kết `let` có chú thích, hay biểu thức trả về của hàm.

Phép cập nhật bản ghi điền các trường còn lại từ một giá trị cơ sở và là dạng duy nhất có thể chỉ nêu tên một tập con các trường:

```verum
let p2 = Point { x: 3.0, ..p };    // sao chép y từ p
```

### Phạm vi hiển thị của trường {#field-visibility}

Việc xuất khẩu (export) một bản ghi giữ các trường không được đánh dấu ở trạng thái riêng tư đối với mô-đun khai báo chúng. Hãy đánh dấu một trường là `public` để cho phép truy cập trực tiếp từ các mô-đun khác. Thay vào đó, một hàm tạo (factory) công khai và các bộ truy cập có thể cung cấp quyền truy cập có kiểm soát. Các ví dụ trên sử dụng các trường ngay trong mô-đun khai báo của chúng.

Việc đọc, ghi hoặc nêu tên một trường trong một mẫu (pattern) đòi hỏi quyền truy cập vào trường đó.
Việc khởi tạo đòi hỏi quyền truy cập vào mọi trường, bao gồm cả những trường được cung cấp bởi `..base` hoặc giá trị mặc định. Bạn có thể truyền hoặc mượn một giá trị thuộc kiểu có tên của nó mà không cần truy cập vào các trường riêng tư của nó.

Việc chuyển đổi sang một bản ghi cấu trúc đóng (closed structural record) không thể làm lộ các trường riêng tư. Việc chuyển đổi ngược lại sang một kiểu có tên đòi hỏi quyền khởi tạo kiểu đó, ngay cả khi các trường có tên và kiểu giống hệt nhau.

### Đa hình hàng (Row polymorphism) {#row-polymorphism}

Các kiểu bản ghi có thể *mở rộng được* — chỉ định các trường đã biết và để phần còn lại mở thông qua một biến hàng (row variable) ở cuối. Các hàm đa hình hàng hoạt động với mọi bản ghi có ít nhất các trường được liệt kê:

```verum
// Chấp nhận mọi bản ghi có trường `x: Int`, bất kể nó còn chứa gì khác.
// Biến hàng `r` bắt giữ các trường còn lại.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // Hợp lệ — r hợp nhất với { y: Int }
get_x(p3d);  // Hợp lệ — r hợp nhất với { y: Int, z: Int }
```

Nhiều trường đã biết kết hợp với một biến hàng:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Đa hình hàng lồng nhau — mỗi bản ghi bên trong có thể mang biến hàng riêng của nó:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Một bản ghi đóng — không có biến hàng — đòi hỏi khớp chính xác tập hợp các trường; mã đa hình hàng được thiết kế để thoáng hơn một cách chặt chẽ. Lưu ý rằng dạng mở hiện tại *phân tích cú pháp được* mà chưa thực thi ràng buộc hiện diện trường: một bản ghi thiếu các trường được nêu tên hiện chưa bị từ chối. Xem **[Đa hình hàng](/vi/docs/language/row-polymorphism)** để biết trạng thái hiện tại.

## Kiểu tổng (biến thể) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Các biến thể không có tải trọng (payload), có trường đặt tên hoặc có tải trọng dạng bộ giá trị đều được hỗ trợ trong cùng một khai báo.

Các trường của biến thể đặt tên có phạm vi hiển thị riêng. Việc xuất khẩu một kiểu tổng không xuất khẩu các trường riêng tư của nó. Bên ngoài mô-đun khai báo, việc khởi tạo đòi hỏi quyền truy cập vào mọi trường trong tải trọng được chọn. Các mẫu có thể gắn kết các trường hiển thị và bỏ qua phần còn lại bằng `..`; việc nêu tên tường minh một trường riêng tư sẽ bị từ chối ngay cả với `_`. Các phép nhập đổi tên và bí danh kiểu bảo toàn phạm vi hiển thị trường của khai báo gốc.

Một hàm tạo có tải trọng dạng bộ giá trị sao chép một giá trị không hạn chế (unrestricted) được đọc từ một vị trí có tên hoặc phép giải tham chiếu tường minh. Một biến cục bộ affine hoặc tuyến tính chuyển giao quyền sở hữu của nó vào tải trọng. Một tải trọng tham chiếu giữ nguyên kiểu tham chiếu của nó và trỏ tới giá trị gốc. Một giá trị mới được tính toán trực tiếp trở thành tải trọng.

Đầu ra mã gốc (native) vẫn còn một hạn chế đối với các tải trọng bản ghi được khởi tạo từ phép giải tham chiếu tường minh: với `Choice.Value(*borrowed)`, phép biến đổi sau đó trên bản ghi gốc có thể làm thay đổi tải trọng.

Các hàm tạo nằm trong không gian tên dưới tên kiểu:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Một hàm tạo giữ lại kiểu tổng khai báo và các đối số kiểu của nó. Ví dụ, `Color.Red` có kiểu `Color`; các ràng buộc giao thức được kiểm tra đối chiếu với kiểu đã khai báo đó. Việc khởi tạo một nhánh (case) hoặc bản ghi bộ giá trị đã khai báo có thể cấp phát bộ nhớ và thất bại, nhưng không gọi hàm gọi lại (callback) của người dùng hay truy cập trạng thái bên ngoài, nên được phép trong `pure fn`. Các lời gọi dùng để tính toán tải trọng giữ nguyên các thuộc tính tính toán riêng của chúng; việc bọc một lời gọi bất đồng bộ hoặc không thuần khiết trong một hàm tạo không làm cho lời gọi đó trở nên thuần khiết. Một hàm che khuất (shadow) tên của một hàm tạo vẫn giữ hợp đồng riêng của hàm đó.

Các khai báo kiểu tổng phân biệt vẫn là các kiểu khác nhau ngay cả khi các nhánh và tải trọng của chúng trùng khớp, hoặc khi một khai báo chứa tất cả các nhánh của khai báo kia. Hãy chuyển đổi giữa chúng bằng cách khởi tạo tường minh các nhánh đích. Một [bí danh](#type-aliases) trong suốt giữ nguyên khai báo gốc; việc thanh tra các nhánh của nó bằng khớp mẫu không làm thay đổi danh tính đó.

## Bộ giá trị (Tuples) {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

Dấu phẩy ở cuối tạo thành một bộ giá trị một phần tử ở cả giá trị `(42,)` và kiểu `(Int,)`. Chỉ có dấu ngoặc đơn sẽ chỉ nhóm biểu thức hoặc kiểu bên trong.

Một thành phần của bộ giá trị có thể đặt tên cho giá trị được dùng để định kiểu cho một thành phần đứng sau. Trong `(key: Int, C.at(key))`, phương thức thuần khiết `C.at` chọn kiểu cho thành phần thứ hai. Một cặp `p` có `p.1: C.at(p.0)`. Việc phá hủy cấu trúc (destructuring) cả hai thành phần cùng lúc bảo toàn mối quan hệ đó. Việc trộn thành phần thứ nhất của cặp này với thành phần thứ hai của cặp khác đòi hỏi bằng chứng rằng các chỉ số của chúng khớp nhau.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Một phép ghi vào `p.0` hoặc một phép mượn khả biến đối với nó sẽ làm mất hiệu lực của `p.1`. Hãy thay thế toàn bộ cặp khi tải trọng cũ của nó có thể bị loại bỏ. Một kiểu tinh chỉnh thô chẳng hạn như `(key: Int, Int where |value| value == key)` sẽ nhận một thông báo chẩn đoán; hãy dùng một họ kiểu được kiểm tra (checked type family) cho sự phụ thuộc vào một giá trị đứng trước.

Việc chọn một trường affine từ một bộ giá trị vừa được trả về sẽ chuyển giao trường đó và hủy (drop) các thành phần anh em của nó. Ví dụ, `let sender = oneshot<Int>().0;` giữ lại phía gửi; phía nhận bị loại bỏ sẽ đóng kênh trước câu lệnh tiếp theo, và việc gọi `sender.send(73)` sau đó sẽ trả về `Result.Err(73)`.

Một khai báo như `type Position is (Int, Int);` đưa vào một bản ghi bộ giá trị có tên. Khởi tạo nó bằng `Position(12, 5)`. Biểu thức `(12, 5)` có kiểu vô danh `(Int, Int)`. Cả hai dạng đều hỗ trợ mẫu theo vị trí. Trong một mẫu như `(first, .., last)`, gắn kết cuối cùng chọn trường được khai báo cuối cùng, bao gồm cả khi kiểu tích được lồng bên trong một nhánh kiểu tổng.

## Mảng và lát cắt {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // mảng kích thước cố định
let zeros: [Int; 10] = [0; 10];                // phần tử lặp lại
let ys: &[Int]       = &xs[..];                // lát cắt (tham chiếu mang độ dài)
```

`[T; N]` là một kiểu **kích thước cố định**: `N` là một phần của kiểu đó, vì vậy `xs.len()` là một hằng số thời gian biên dịch và không thể thay đổi dưới một gắn kết.

Một mảng cố định có thể gọi các phương thức được khai báo trên lát cắt. Ví dụ, `mac.finalize().to_list()` ước lượng giá trị băm dạng mảng cố định một lần và sao chép các byte của nó vào danh sách. Một đối tượng nhận dùng chung có thể đọc mảng gốc; một phương thức lát cắt khả biến đòi hỏi một mảng có thể ghi hoặc một giá trị mảng mới.

Một tham số kiểu `[T; _]` để độ dài không xác định trong khi vẫn giữ nguyên kiểu phần tử `T`. Với `pairs: &[(Int, Bool); _]`, vòng lặp `for pair in pairs` đọc một `Int` từ `pair.0` và một `Bool` từ `pair.1`.

Một tham chiếu đến mảng **chuyển đổi kích thước động (unsizes) thành một lát cắt**. Cả ba cách viết dưới đây đều tạo ra một tham chiếu lát cắt mang độ dài, vì vậy một hàm nhận `&[T]` chấp nhận trực tiếp một mảng:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // tham chiếu trần — chuyển kích thước động thành độ dài 5
total(&xs[..]);     // lát cắt con toàn dải tường minh — độ dài 5
total(&xs[1..3]);   // cửa sổ hẹp hơn — độ dài 2
```

Một dải (range) trên mảng, lát cắt hoặc `List<T>` mượn các phần tử của nó. Cả `xs[1..3]` và `&xs[1..3]` đều tạo ra một `&[T]` dùng chung trên cùng hai phần tử đó. Khi `xs` có thể ghi, `&mut xs[1..3]` cho phép cập nhật các phần tử ấy. Khung nhìn (view) mượn vùng lưu trữ nền của nó trong suốt vòng đời của mình.

Việc ghi thông qua một lát cắt khả biến sẽ cập nhật mảng của bên gọi:

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys lúc này là [0, 10, 20, 30]
```

### Trả về mảng dưới dạng danh sách {#returning-an-array-as-a-list}

Đối với một hàm hoặc bao đóng có kết quả khai báo là `List<T>`, một mảng số đóng gói được trả về trực tiếp có thể được sao chép vào một danh sách mới. Phép trả về cấp phát bộ nhớ cho danh sách và sao chép từng phần tử, nhờ đó bên gọi có thể mở rộng kết quả bằng `push`. Một mảng rỗng tạo ra một danh sách rỗng cũng có thể mở rộng được. Phép sao chép tốn thời gian tỷ lệ thuận với số lượng phần tử.

Phép chuyển đổi này sử dụng khai báo `List` chuẩn tắc và phép khởi tạo được hỗ trợ của nó. Chỉ riêng một kiểu người dùng trùng tên, các đối số tổng quát trùng khớp hoặc dấu hiệu `ArrayCoercible` không cấp quyền cho phép chuyển đổi này.

Hỗ trợ này bao gồm câu lệnh `return` tường minh và biểu thức cuối (tail expression) đối với các mảng byte, số nguyên và số thực dấu phẩy động được khởi tạo cục bộ. Trình biên dịch phải theo dõi được quá trình khởi tạo mảng và các phép di chuyển giá trị trực tiếp tới điểm trả về, kể cả qua các khối lồng nhau đơn giản. Một bao đóng sử dụng kiểu kết quả khai báo riêng của nó.

Phép chuyển đổi tự động không được thiết lập cho các tham số mảng tùy ý, kết quả từ các lời gọi hàm khác hoặc các giá trị được chọn qua nhánh rẽ và vòng lặp. Chỉ riêng chú thích kiểu mảng không thiết lập phép chuyển đổi này. Việc trả về một danh sách sẵn có vẫn giữ nguyên vùng lưu trữ của danh sách đó; việc khai báo kiểu danh sách trên một đối số, trường bản ghi hoặc biến cục bộ không kích hoạt cùng phép chuyển đổi trả về ở vị trí khác đó.

### Bộ đệm byte và FFI {#byte-buffers-and-ffi}

Một hằng mảng byte có định kiểu tường minh sẽ tạo ra một bộ đệm đóng gói chứa `N` byte liên tiếp. Một biểu thức `[0; N]` không có chú thích sẽ sử dụng vùng lưu trữ danh sách thông thường. Việc chú thích một giá trị do lời gọi hàm trả về là `[Byte; N]` tự thân nó không sao chép giá trị đó vào một bộ đệm byte liên tiếp. Truy cập byte thô phải tuân theo
**[hợp đồng bộ đệm byte FFI](/vi/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**
đối với cách khởi tạo bộ đệm thực tế và backend đích.

```verum
let mut buf: [Byte; 128] = [0; 128];   // đóng gói, liên tiếp theo ABI
let ptr = buf.as_ptr();                 // trỏ tới buf[0], không phải một header
```

Đối với bộ đệm đóng gói ở trên, `.as_ptr()` và `.as_mut_ptr()` trả về địa chỉ của phần tử đầu tiên, dù được gọi trên bộ đệm hay trên một lát cắt con. Phép toán chỉ số con trỏ được bảo toàn: con trỏ của `&buf[1..]` nằm sau con trỏ của `&buf[..]` đúng một byte.

## Kiểu hàm {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

Các **kiểu** hàm bao gồm:

- dấu hiệu tùy chọn `async` hoặc `pure`,
- các kiểu tham số (có thể đặt tên tùy chọn cho các chữ ký phụ thuộc),
- kiểu trả về,
- mệnh đề ngữ cảnh `using [...]` tùy chọn,
- lượng từ hóa phổ quát bậc 2 cho các kiểu bậc cao hơn:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (bên gọi *không* được chọn `R` — hàm phải hoạt động với mọi `R`).

Kết quả của `async fn(A) -> B` là `B`: việc gọi nó không khởi tạo một future ngầm định. Một đối tượng khả gọi đồng bộ có thể đáp ứng một tham số khả gọi bất đồng bộ; chiều ngược lại đòi hỏi hợp đồng đồng bộ phải được thiết lập. Cả hai chú thích đều không cam kết tính thuần khiết. `using [...]` mô tả các phụ thuộc ngữ cảnh thời gian chạy, tách biệt với các thuộc tính tính toán được suy luận. Ranh giới lỗi có định kiểu thuộc về khai báo hàm; `throws(E)` không phải là cú pháp kiểu khả gọi.

## Bí danh kiểu {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Các bí danh mang tính trong suốt — trình biên dịch coi `UserId` và kiểu `Int` được tinh chỉnh bên dưới là cùng một kiểu trong quá trình hợp nhất.

Một lời gọi tĩnh thông qua bí danh kiểu vẫn giữ nguyên các kiểu tham số và thuộc tính tính toán của phương thức được chọn. Một hàm gọi lại đồng bộ có thể gọi cùng một phương thức đồng bộ qua bất kỳ cách viết nào. Một hàm tạo tải trọng được truy cập thông qua một bí danh cũng kiểm tra các phép tính trong các đối số của nó.

Một hàm tạo tổng quát có thể trả về một bản ghi chứa một hàm gọi lại. Ví dụ, `Rule<Int>.new(even)` có thể lưu hàm có tên `even` vào một `Rule<Int>`. Một hàm tạo lưu trữ một đối số được mượn cũng mang vòng đời của đối số đó vào bản ghi trả về.

Phạm vi ngôn ngữ bao gồm các bí danh cấp thấp `Epoch` (`Int`), `u32` (`UInt32`) và `RawPtr` (`*mut Int`). Các tham số kiểu đã khai báo, các khai báo kiểu cục bộ và các kiểu được mount tường minh có thể che khuất những tên này. Các khai báo lưu trữ định danh đầy đủ giữ nguyên chủ sở hữu của chúng thay vì thay thế một bí danh ngôn ngữ thông qua tên ngắn trùng khớp.

Biểu diễn ABI VBC của một con trỏ thô là mờ (opaque). Riêng bố cục của nó không thiết lập quyền sở hữu hay một chứng nhân sao chép/hủy có định kiểu. Siêu dữ liệu trường mã nguồn chỉ giữ lại một kiểu ngữ nghĩa khi mọi thành phần đều có biểu diễn đã khai báo; xem
`crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

:::note{title="`is` ở cấp cao nhất so với `=` cho kiểu liên kết"}
Các định nghĩa kiểu cấp cao nhất luôn dùng `is`, không bao giờ dùng `=`. Dạng `=` được dành riêng cho **các gắn kết kiểu liên kết bên trong các khối `implement` và `protocol`** (ví dụ: `type Item = WatchEvent<T>;` bên trong `implement Iterator for Watch { … }`). Xem
[Tham chiếu ngữ pháp — Định nghĩa kiểu](/vi/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)
để biết đầy đủ các quy tắc.
:::

## Kiểu mới (Newtypes) {#newtypes}

Một kiểu mới (newtype) là một kiểu định danh tách biệt bao bọc một tải trọng duy nhất:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` KHÔNG thể gán cho `Fahrenheit` nếu không có phép chuyển đổi.
```

Các kiểu mới sử dụng biểu diễn thời gian chạy của tải trọng của chúng. Việc sao chép giá trị và dọn dẹp cấu trúc tuân theo các quy tắc sở hữu đã khai báo của tải trọng; một tải trọng affine hoặc tuyến tính không trở nên sao chép được. Xem
**[sao chép các giá trị được sở hữu](/vi/docs/language/references#copying-owned-values)**.

Quá trình hủy có định kiểu hiện tại từ chối việc triển khai `Drop` tường minh trên một kiểu mới trong suốt thay vì bỏ qua hàm hủy đã khai báo bằng cách âm thầm chỉ hủy phần tải trọng.

## Kiểu đơn vị {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Một kiểu đơn vị có tên thông thường có kích thước và bước nhảy (stride) bằng không cùng căn chỉnh lề (alignment) một byte. Một kiểu đơn vị tổng quát có cùng bố cục cho mọi đối số kiểu.

## Kiểu tồn tại (kiểu mờ) {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

Bên gọi nhìn thấy *một* kiểu nào đó triển khai `Iterator<Item = Int>` mà không làm lộ kiểu cụ thể vào chữ ký.

## Đối tượng động (giao thức) {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` là một đối tượng giao thức đa hình tại thời gian chạy chưa xác định kích thước (unsized),
vì vậy các tập hợp không đồng nhất lưu trữ tay cầm sở hữu đóng hộp (`Heap<dyn P>`)
hoặc tham chiếu mượn (`&dyn P`) thay vì các giá trị chưa đóng hộp. `List<T>` được khởi tạo trực tiếp từ một hằng mảng `[a, b, c]` — không cần macro tập hợp nào. Xem **[Giao thức](/vi/docs/language/protocols)** để biết khi nào nên ưu tiên ràng buộc tổng quát tĩnh thay vì `dyn`.

## Kiểu tổng quát {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Các ràng buộc được viết bằng `:` và kết hợp bằng `+`. Ràng buộc phủ định dùng `!`:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Xem **[Kiểu tổng quát](/vi/docs/language/generics)** để biết đầy đủ cú pháp tham số kiểu.

## Kiểu tinh chỉnh (xem trước) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Được trình bày chi tiết trong **[Kiểu tinh chỉnh](/vi/docs/language/refinement-types)**.

## Kiểu phụ thuộc (xem trước) {#dependent-types-preview}

```verum
// Kiểu Sigma — vectơ được đánh chỉ số theo độ dài
type SizedVec is n: Int, data: [Int; n];

// Hàm tạo kiểu đường đi (cubical HoTT): các đường đi từ `a` đến `b` trong `A`
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Được trình bày chi tiết trong **[Kiểu phụ thuộc](/vi/docs/language/dependent-types)**.

## Mệnh đề where {#where-clauses}

Các tinh chỉnh giá trị cũng có thể được viết sau mệnh đề `where` khi cách viết đó dễ đọc hơn:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Kiểu affine {#affine-types}

Các kiểu thông thường trong Verum không bị hạn chế (sao chép theo giá trị). Thêm tiền tố `affine` (dùng tối đa một lần: chỉ di chuyển, có thể hủy) hoặc `linear` (dùng đúng một lần: bắt buộc phải được tiêu thụ tường minh) vào trước định nghĩa kiểu khi mô hình hóa một tài nguyên độc quyền:

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

Xem **[Tính tuyến tính](/vi/docs/language/linearity)** và
**[Mô hình bộ nhớ](/vi/docs/language/memory-model)**.

## Kiểu giới hạn quyền năng {#capability-restricted-types}

Một kiểu giới hạn quyền năng (`T with [...]`) thu hẹp tập các phương thức có thể được gọi trên một giá trị tại thời gian biên dịch:

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

Từ vựng quyền năng tích hợp sẵn bao gồm `Read`, `Write`, `ReadWrite`,
`Admin`, `Transaction`, `Network`, `FileSystem`, `Query`, `Execute`,
`Logging`, `Metrics`, `Config`, `Cache` và `Auth`, và bất kỳ định danh nào
cũng có thể định nghĩa một quyền năng tùy chỉnh.

Việc giảm trừ quyền năng (capability attenuation) có tính **thu hẹp đơn điệu**:
`Database with [Read, Write]` là một kiểu con của `Database with [Read]`, vì vậy
việc truyền một tay cầm (handle) nhiều quyền hơn vào nơi kỳ vọng tập quyền hẹp hơn sẽ thành công tự động, trong khi việc mở rộng quyền năng bị từ chối tại thời gian biên dịch. Các kiểu giới hạn quyền năng cũng kết hợp trực tiếp với các mệnh đề `using [...]` (ví dụ: `using [Database with [Read], Logger]`).

Xem **[Kiểu quyền năng](/vi/docs/language/capability-types)** để biết đầy đủ các quy tắc ở mức kiểu, và
**[Cấu trúc nội bộ CBGR → Các bit quyền năng](/vi/docs/architecture/cbgr-internals#capability-bits)**
để biết mặt nạ quyền năng 8-bit tại thời gian chạy được mang trên các tham chiếu CBGR.
