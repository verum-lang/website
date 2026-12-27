---
sidebar_position: 8
title: "Hàm"
description: "Tài liệu Verum: Hàm."
locale: "vi"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/vi/docs/language/functions"
---

# Hàm {#functions}

## Bắt đầu nhanh {#quick-start}

Kết hợp một `pure fn`, một tham số hàm bậc cao (`fn(Int) -> Int`), và
một phép cập nhật tham số `&mut` trong cùng một ví dụ có thể chạy được:

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## Giải phẫu {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

Từ ngoài vào trong:

- `public` — phạm vi hiển thị; `pub` cũng được chấp nhận.
- `async` — cho phép các thao tác bất đồng bộ; lời gọi chạy háo hức (eagerly) và trả về kết quả đã khai báo.
- `fn` — khai báo hàm.
- `callback: async fn(&mut Int) -> Int` — một tham số khả gọi với khế ước bất đồng bộ tường minh.
- `counter: &mut Int` — một tham số tham chiếu khả biến.
- `-> Int` — kiểu kết quả, không có lớp bọc future ngầm định.
- `{ ... }` — phần thân; biểu thức cuối cùng cung cấp kết quả.

Tham số tổng quát (generic), yêu cầu ngữ cảnh `using [...]`, ranh giới lỗi
định kiểu, và tiền điều kiện hay hậu điều kiện là các thành phần chữ ký riêng
biệt. Ngữ cảnh cung cấp các phụ thuộc thời điểm chạy; thuộc tính tính toán mô
tả các thao tác được suy diễn từ phần thân. Một chú thích trên hàm khả gọi
không thiết lập tính thuần túy. Xem [tiêm ngữ cảnh](./context-system.md),
[xử lý lỗi](./error-handling.md), và
[bất đồng bộ và đồng thời](./async-concurrency.md).

## Bổ từ của hàm {#function-modifiers}

Phạm vi hiển thị đứng trước các bổ từ của hàm (`visibility` và `function_modifiers`
là hai quy tắc tách biệt trong `verum.ebnf`). Các dạng phạm vi hiển thị gồm `public`
(hoặc viết tắt `pub`), `public(cog)`, `public(super)`, `public(in path)`,
`internal` (hiện bị giới hạn trong mô-đun định nghĩa), `protected`, và
`private` (mặc định khi bỏ qua).

Thứ tự rất quan trọng đối với `function_modifiers`:

| Bổ từ | Ý nghĩa | Kéo theo |
|-------|---------|----------|
| `pure` | yêu cầu kiểm tra các thuộc tính tính toán được suy diễn | không mở rộng mệnh đề ngữ cảnh; xem các giới hạn bên dưới |
| `meta` / `meta(N)` | thực thi ở thời điểm biên dịch tại tầng N | `pure`; chỉ có thể `using` các ngữ cảnh meta |
| `async` | thực thi háo hức và trả về kết quả đã khai báo | dùng `spawn` cho tác vụ riêng biệt; future tường minh có khế ước thăm dò (polling) riêng |
| `cofix` | điểm bất động đồng quy nạp (đồng đệ quy - corecursive) | phải thỏa mãn kiểm tra tính sản sinh (productivity check) |
| `unsafe` | có thể thực hiện các thao tác không được kiểm tra | bên gọi bắt buộc phải có khối `unsafe { ... }` |

Các bổ từ và yêu cầu ngữ cảnh diễn đạt những khế ước khác nhau. Cụ thể,
`async` không yêu cầu tính thuần túy, và `using [...]` khai báo các phụ thuộc
thời điểm chạy thay vì một tập các thuộc tính tính toán.

### Mẫu thứ tự chữ ký hàm {#signature-order-template}

Mọi chữ ký hàm trong Verum đều tuân theo một thứ tự mệnh đề chuẩn (`grammar/verum.ebnf`):

```verum
@verify(formal)                                 // 1. attributes
public                                          // 2. visibility (public | pub | public(cog) | ...)
pure async unsafe                               // 3. modifiers (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. runtime DI contexts
    where T: Display                            // 6. generic bounds
    requires items.len() > 0                    // 7. preconditions
    ensures result >= 0                         // 8. postconditions
{
    items.len()
}
```

### Tính thuần túy và thuộc tính tính toán {#purity-and-computational-properties}

`pure fn` kiểm tra các yêu cầu tính toán của phần thân nó và các hàm khả gọi
mà nó triệu gọi. Quy tắc thuộc tính của nó loại trừ `IO`, `Async`, `Mutates`,
`ReadsExternal`, `WritesExternal`, `FFI` và `Spawns`. Nó cho phép
`Fallible`, `Divergent` và `Allocates`: tính thuần túy không khẳng định sự
dừng hay không có thất bại. Không phải mọi biến thể thuộc tính đặc thù cho
tài nguyên đều được bao phủ bởi quy tắc loại trừ này; xem
[phần cài đặt yêu cầu thuộc tính](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs).

Một hàm thuần túy có thể cập nhật trường của một bản ghi mà nó sở hữu. Việc gán
cho cùng trường đó thông qua một tham chiếu khả biến sẽ làm thay đổi bản ghi
của bên gọi và đóng góp thuộc tính `Mutates`. Truy cập trường ngầm định qua
`DerefMut` tuân theo quy tắc tương tự. Việc đọc trường giữ nguyên ràng buộc
thuần túy.

Các biểu thức đối số mặc định và các mệnh đề `requires`/`ensures` cũng đóng
góp vào ràng buộc được kiểm tra của hàm. Các thao tác chưa biết trong những
biểu thức này vẫn giữ nguyên trạng thái chưa biết khi đi qua các lớp bọc
chuyển tiếp.

Một hàm đệ quy có thể thỏa mãn yêu cầu hàm gọi lại đồng bộ khi trình biên
dịch có thể lần theo mọi lời gọi có thể chạm tới và loại trừ khả năng tạm
dừng (suspension). Điều này cũng áp dụng cho các hàm đệ quy tương hỗ nằm ở
các mô-đun khác nhau. Một lời gọi bất đồng bộ hoặc chưa phân giải có thể chạm
tới sẽ để ngỏ ràng buộc. Một hàm đệ quy đồng bộ vẫn có thể chạy vô hạn.

Các yêu cầu của lời gọi xuất phát từ kiểu của hàm khả gọi được chọn. Dấu vết
thân hàm đã biết hoặc một giới hạn đã khai báo có thể thiết lập thuộc tính
cần thiết; thông tin bị thiếu không thể thiết lập tính thuần túy. Cụ thể,
không `fn(A) -> B` lẫn `async fn(A) -> B` một mình hứa hẹn một hàm gọi lại
thuần túy.

Một tham số có kiểu `pure fn(A) -> B` đòi hỏi một hàm gọi lại đồng bộ mà các
thao tác của nó thỏa mãn ràng buộc thuần túy. Ràng buộc tương tự áp dụng cho
một hàm gọi lại lượng tử hóa cục bộ như `pure fn<T>(T) -> T`.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

Việc gọi một hàm thuần túy được mượn sẽ kiểm tra lượt triệu gọi của nó. Việc
nhận quyền sở hữu cũng đòi hỏi tính toán việc dọn dẹp các biến bắt giữ
(captures) của nó. Trong một chỉ mục kiểu, một hàm gọi lại thuần túy không
phụ thuộc ngữ cảnh được áp dụng cho các đầu vào ổn định sẽ giữ nguyên danh
tính của hàm gọi lại và thứ tự các đối số của nó. Ví dụ, với
`p: C.at(f(x))`, việc trả về `p` dưới dạng `C.at(g(x))` đòi hỏi bằng chứng
rằng các giá trị chỉ mục khớp nhau.

Một closure hoặc một hàm có tên có thể thỏa mãn tham số hàm gọi lại đồng bộ
khi các phương thức nguồn cụ thể của nó gọi các thao tác đồng bộ khác. Khi
phần thân lặp qua một giá trị được sở hữu, bộ kiểm tra lần theo các phương thức
`into_iter` và `next` được chọn và kiểm tra việc dọn dẹp con trỏ lặp cùng
các phần tử của nó. Một hàm hoặc closure giải phóng các tham số truyền theo
giá trị mà nó vẫn sở hữu khi trả về. Việc trả về toàn bộ một tham số sẽ
chuyển giao quyền sở hữu cho bên gọi. Một hàm gọi lại có thể truyền các trường
duy nhất của hai bản ghi affine tới một hàm đồng bộ. Ví dụ, trong
`sink(left.take(), right.take())`, mỗi `take` tiêu thụ bản ghi của nó và trả về
trường của nó. Nếu một bản ghi có hàm hủy riêng hoặc một lệnh trả về sớm để
nó chưa được tiêu thụ, việc dọn dẹp nó vẫn được tính vào ràng buộc của hàm
gọi lại. Một hàm khởi tạo bản ghi lưu giữ bản sao của một hàm gọi lại sẽ giữ
các biến bắt giữ của nó còn sống trong bản ghi được trả về. Một bản ghi đầu
vào có `Drop` riêng vẫn có thể chạy hàm hủy đó khi bản sao gốc rời khỏi phạm
vi. Một thao tác chưa biết trên bất kỳ nhánh nào trong số này sẽ để ngỏ ràng
buộc của hàm gọi lại. Ví dụ, một hàm gọi lại có thể phân tích cú pháp một
`Text` bằng `parse_int()`, biến đổi giá trị thành công bằng `Result.map` và
biến đổi lỗi bằng `Result.map_err`. Cả hai phép biến đổi đều phải thỏa mãn
kiểu hàm gọi lại đồng bộ đã khai báo của chúng. Truyền một phép biến đổi bất
đồng bộ sẽ thất bại tại lời gọi đòi hỏi nó.

Quy tắc tương tự áp dụng cho `@intrinsic(...)`: việc kiểm tra các toán hạng của
nó không thiết lập thuộc tính tính toán của thao tác. Nếu không có khế ước
thao tác đã biết, bộ kiểm tra giữ nguyên dấu vết không giới hạn và từ chối
dùng nó làm bằng chứng cho tính thuần túy. Các thao tác được hạ cấp thành hằng
số nhận khế ước thuần túy từ sổ đăng ký VBC chuẩn tắc; điều này không cấp
tính thuần túy cho các thao tác thời điểm chạy hoặc các đối số của chúng. Phép
cộng, trừ, nhân vô hướng có kiểm tra và phép chia có dấu có ràng buộc tạo
dựng giá trị: chúng có thể cấp phát kết quả `Maybe` và thất bại khi cấp phát,
nhưng không gọi mã người dùng hay truy cập trạng thái bên ngoài. Tràn số học
được biểu diễn bằng `Maybe.None`. Ràng buộc này cũng áp dụng cho các hàm khởi
tạo dữ liệu được chọn, độc lập với yêu cầu của các đối số của chúng. Các câu
lệnh bị loại trừ bởi vị từ `@cfg` của mục tiêu biên dịch không đóng góp thuộc
tính nào.

Một khai báo nội tại không có phần thân chỉ kế thừa ràng buộc được thiết lập
bởi phép hạ cấp VBC đã chọn của nó, bao gồm cả qua các bí danh được nhập. Một
chú thích nội tại trên phần thân mã nguồn không thay thế việc kiểm tra phần
thân đó. Một ràng buộc đồng bộ loại trừ việc tạm dừng; nó không thiết lập
tính thuần túy hay loại bỏ các yêu cầu của biểu thức đối số. Các thao tác chưa
được phân loại vẫn giữ nguyên trạng thái không giới hạn.

Độ dài byte của `Text` và các góc nhìn byte, độ dài lát cắt (slice), và các
góc nhìn con trỏ lát cắt/mảng dựng sẵn có ràng buộc tạo dựng giá trị. Chúng
đọc đầu vào được cung cấp và có thể cấp phát hoặc thất bại; các phép tính
toán hạng của chúng giữ nguyên yêu cầu riêng.

Một lớp bọc chỉ dùng tham chiếu có thể bảo toàn ràng buộc của một hàm nội tại
trước khi toàn bộ phần thân của nó được kiểm tra khi nó chuyển tiếp trực tiếp
các tham số đã khai báo tới thao tác được chọn đó. Các tham số tổng quát phải
thuộc về khai báo, các kiểu đối số phải khớp chính xác, và mọi phép chuyển đổi
vô hướng phải vượt qua kiểm tra ép kiểu thông thường. Công việc thực thi phụ
thêm, đầu vào ẩn hoặc phép chuyển đổi chưa được chứng minh sẽ không kế thừa
bằng chứng này.

Sau khi phần thân của một phương thức được kiểm tra, ràng buộc suy diễn của nó
vẫn gắn với phương thức đó cho các lời gọi trực tiếp và khi dùng như một giá
trị hàm. Một phương thức khác cùng tên không thể cung cấp bằng chứng đó.

Khi một trường bản ghi và một phương thức thực thể có cùng tên, biểu thức truy
cập thành viên sẽ đọc trường. Ngược lại, một phương thức được chọn như
`counter.read` giữ nguyên kiểu đối tượng nhận cụ thể khi nó trở thành một
hàm khả gọi. Các tham số thông thường, kết quả và ràng buộc bất đồng bộ của
nó vẫn áp dụng. Ví dụ, một phương thức `async fn read(&self, n: Int) -> Int`
có thể được lưu dưới dạng `async fn(Int) -> Int`. Một bên tiêu thụ đòi hỏi
`fn(Int) -> Int` sẽ từ chối nó. Một chữ ký `pure fn` được nhập sẽ cung cấp
ràng buộc đồng bộ ngay cả khi phần thân cài đặt của nó không khả dụng.

Thông tin thuộc tính suy diễn có thể không khả dụng đối với các lời gọi chuyển
tiếp và các khai báo được nhập. Do đó một lời gọi không đủ bằng chứng có thể
bị từ chối bên trong một hàm thuần túy ngay cả khi phần cài đặt của nó thuần
túy. Không có đảm bảo chung nào về việc suy diễn thuộc tính độc lập với thứ
tự khai báo hay truyền tải đầy đủ thuộc tính xuyên qua các thư viện đã biên
dịch.

Các yêu cầu ngữ cảnh là tách biệt. `using [C]` khai báo một phụ thuộc thời
điểm chạy và bị cấm trong một hàm thuần túy. `using [!C]` không phải là chú
thích về tính thuần túy, và việc loại trừ sử dụng ngữ cảnh khỏi phần thân
chưa được cưỡng chế đầy đủ. Các thuộc tính tính toán như IO không phải là
các khai báo ngữ cảnh khả dụng ngầm định. Xem
[tiêm ngữ cảnh](./context-system.md) để biết các kiểm tra ngữ cảnh được hỗ
trợ.

## Tham số {#parameters}

Mẫu tham số, không chỉ là tên:

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

Tham số đối tượng nhận (receiver) sử dụng các dạng chuyên biệt:

```verum
fn method(&self) { ... }               // mượn bất biến
fn mutate(&mut self) { ... }           // mượn khả biến
fn consume(self) { ... }               // theo giá trị
fn read_checked(&checked self) { ... } // mượn đã chứng minh an toàn
```


Trên một hàm đồng bộ an toàn, `@noescape` trên một tham số `&T` hoặc `&mut T`
có tên sẽ giới hạn phép mượn trong phạm vi lời gọi. Phần cài đặt có thể đọc
đối tượng được tham chiếu và có thể sửa đổi nó thông qua tham chiếu khả biến.
Việc trả về phép mượn, lưu nó trong một đối tượng còn sống sau lời gọi, hoặc
bắt giữ nó trong một closure được trả về là một lỗi thời gian sống. Một tham
chiếu vốn đã được lưu bên trong đối tượng được tham chiếu giữ nguyên thời gian
sống của chính nó khi được sao chép.

Một closure `move` có thể sở hữu một bản ghi và truyền nó cho một hàm có giới
hạn phạm vi trong mỗi lần gọi. Nếu hàm đó sao chép một tham chiếu dùng chung
từ bản ghi vào kết quả của nó, kết quả sẽ mượn đối tượng được tham chiếu gốc.
Một tham chiếu tới chính trường của biến bị bắt giữ vẫn nằm trong phạm vi lời
gọi.

Cùng thuộc tính đó trên `&self` hoặc `&mut self` giới hạn phép mượn đối tượng
nhận trong phạm vi lời gọi. Một phương thức có thể trả về một tham chiếu đã
lưu trước đó trong đối tượng nhận khi đối tượng được tham chiếu sống đủ lâu.
Việc mượn vùng lưu trữ của chính đối tượng nhận và trả về phép mượn đó là
một lỗi thời gian sống. Một phương thức như `pair.exchange(first, last)` có
thể trả về cả hai giá trị trước đó và lưu hai tham chiếu mới. Mỗi đối tượng
được tham chiếu mới phải còn sống trong suốt thời gian bên gọi sử dụng tham
chiếu được lưu tương ứng.

Một bản cài đặt giao thức kế thừa yêu cầu này tại vị trí đối tượng nhận hoặc
đối số, kể cả khi bản cài đặt sử dụng tên tham số khác. Bên gọi có thể truyền
một bộ đệm cục bộ thông qua ràng buộc giao thức tổng quát hoặc một đối tượng
nhận giao thức động.

### Giá trị tham số mặc định {#default-parameter-values}

Các tham số ở cuối danh sách có thể khai báo biểu thức giá trị mặc định được
tính mỗi khi lời gọi bỏ qua các đối số đó:

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // tính ra 42 dùng hằng số seed của mô-đun khai báo
}
```

Việc tính giá trị đối số mặc định thực thi bốn khế ước ở thời điểm biên dịch:

- **Cô lập phạm vi từ vựng.** Một biểu thức mặc định bị bỏ qua được tính trong
  phạm vi từ vựng của mô-đun khai báo nó (phân giải các hằng số, hàm trợ giúp,
  kiểu và phạm vi đối tượng nhận của mô-đun khai báo). Nó không bao giờ bắt
  giữ các biến cục bộ của bên gọi, gắn kết của mô-đun bên gọi, gợi ý kiểu
  trả về của bên gọi hay gắn kết tổng quát của bên gọi.
- **Từ chối chu trình và giới hạn độ sâu.** Các chuỗi đối số mặc định tuần
  hoàn trực tiếp và tương hỗ bị từ chối ở thời điểm biên dịch, và quá trình
  triển khai đối số mặc định lồng nhau bị giới hạn ở độ sâu lồng nhau tối đa
  là 8.
- **Vật mang vô hướng được khai báo.** Các giá trị mặc định dạng chữ được
  tuần tự hóa được kiểm tra hợp lệ theo vật mang vô hướng ngữ nghĩa đã khai
  báo của tham số thay vì một khe ABI con trỏ bị xóa kiểu hay gợi ý kiểu dạng
  văn bản. Các bí danh số nguyên độ rộng con trỏ (`USize`, `UIntSize`, `usize`,
  `ISize`, `IntSize`, `isize`, và các bí danh kiểu trong suốt trên chúng) giữ
  nguyên tính có dấu và toàn bộ miền giá trị 64-bit
  (`0..=18446744073709551615` cho `USize`;
  `-9223372036854775808..=9223372036854775807` cho `ISize`). Hậu tố của số
  nguyên dạng chữ phải khớp với vật mang đã khai báo; các giá trị nằm ngoài
  miền, hậu tố không khớp, và giá trị mặc định vô hướng dạng chữ trên con trỏ
  thô hoặc tham chiếu không an toàn (`*const T`, `*mut T`, `&unsafe T`) đều bị
  từ chối.
- **Giá trị mặc định nhập từ archive.** Các giá trị mặc định vô hướng dạng chữ
  được tuần tự hóa trong siêu dữ liệu mô-đun và phát lại xuyên qua ranh giới
  archive đã biên dịch với kiểm tra vật mang đầy đủ. Các biểu thức mặc định
  không phải dạng chữ phụ thuộc vào phạm vi từ vựng định nghĩa chúng và bị từ
  chối bằng một chẩn đoán tường minh khi bị bỏ qua trong lời gọi tới một hàm
  nhập từ archive thay vì thất bại âm thầm hoặc báo lỗi sai số lượng đối số.

### Tên trong kiểu hàm {#names-in-function-types}

Một đầu vào có tên trong một kiểu hàm có thể xuất hiện trong các kiểu đầu vào
phía sau và trong kiểu kết quả. Mỗi lời gọi thay thế các đối số theo đúng thứ
tự chúng được truyền vào. Ở đây kết quả được lập chỉ mục bởi hai giá trị cung
cấp cho `op`.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

Một khai báo `pure fn` không phụ thuộc ngữ cảnh có thể cung cấp một chỉ mục.
Ví dụ, `difference(left, right)` và `difference(right, left)` chọn các chỉ
mục khác nhau. Một bí danh nhập khẩu bảo toàn danh tính của hàm gốc.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

Một kiểu hàm lồng nhau có thể sử dụng một đầu vào bên ngoài. Một đầu vào bên
trong có cùng tên sẽ che khuất nó. Một tên được đưa vào bên trong một biểu
thức tinh chỉnh như `Int where |x| true` mang tính cục bộ đối với vị từ của
nó.

## Trả về {#return}

Biểu thức cuối cùng trong phần thân là giá trị trả về. `return expr;`
là một toán tử luồng điều khiển để trả về sớm.

Chú thích kiểu trả về bị bỏ qua có thể được suy diễn từ phần thân hàm. Hãy
dùng kiểu trả về tường minh tại ranh giới công khai; một hàm không trả về giá
trị có kiểu `()`.

Một hàm tổng quát có thể trả về kết quả của một phương thức mượn trên tham số
mà nó sở hữu. Trong ví dụ này con trỏ lặp bị tiêu thụ khi `take_first` trả
về. Bản cài đặt `next` được chọn quyết định liệu phần tử của nó có thể sống
lâu hơn con trỏ lặp hay không.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

Một con trỏ lặp sinh ra một số nguyên có thể trả về nó theo giá trị. Một con
trỏ lặp sao chép một tham chiếu dùng chung từ một trường có thể trả về tham
chiếu đó miễn là đích gốc của nó còn sống. Việc trả về tham chiếu tới một
số nguyên được lưu bên trong con trỏ lặp tạo ra lỗi `E312` vì vùng lưu trữ
của con trỏ lặp kết thúc khi trả về. Kiểm tra tương tự cũng áp dụng qua một
hàm chuyển tiếp và qua một khai báo được nhập.

Một worker có thể giữ tham chiếu tới dữ liệu do bên gọi sở hữu qua một lượt
thăm dò đang chờ (pending poll). Ví dụ, một lớp bọc có thể gọi
`self.work.read(&mut self.clock)` và trả về worker cho bên gọi. Nếu phương
thức `read` được chọn lưu một tham chiếu tới đồng hồ của lớp bọc vào trong
worker được trả về, lời gọi tạo ra lỗi `E312` vì đồng hồ bị hủy cùng với lớp
bọc. Kiểm tra tương tự cũng áp dụng khi bên gọi nhập bản cài đặt từ một
archive.

Quy tắc tương tự áp dụng khi một hàm lấy worker ra khỏi một ô `Maybe<F>` khả
biến. Nó có thể đặt worker trở lại khi `Pending` và đọc kết quả từ dữ liệu do
bên gọi sở hữu ở lượt thăm dò tiếp theo. Việc lưu một tham chiếu tới ngữ cảnh
tạm thời của lượt thăm dò vào trong worker tạo ra lỗi `E312` ngay cả khi hàm
chỉ trả về một giá trị Boolean.

Một phương thức tĩnh có thể trả về cùng loại kết quả đó. Ví dụ, một bản cài
đặt của `Source<T>` có thể khai báo `origin<I: Feed<Item = T>>(input: I) -> T`.
Nếu phương thức `read` được chọn sao chép một tham chiếu sẵn có từ `input`,
`Source<&Int>.origin(input)` trả về một tham chiếu tới số nguyên gốc. Số
nguyên đó phải sống lâu hơn kết quả. Yêu cầu tương tự áp dụng khi `origin`
chuyển tiếp `input` tới một hàm trợ giúp tổng quát gọi `read`.

Một bộ (tuple) có thể mang kết quả phương thức song hành với đầu vào gốc của
nó. Ở đây `pair(73)` trả về `(73, 73)`. Đối với một bản ghi có trường tham
chiếu dùng chung, `clone` được chọn có thể sao chép tham chiếu sẵn có của
trường đó khi đích của nó sống lâu hơn cặp được trả về.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

Một kết quả `List<T>` đã khai báo hỗ trợ sao chép các mảng số đóng gói được
tạo trực tiếp vào một danh sách có thể mở rộng mới, tuân theo các
[giới hạn trả về mảng](./types.md#returning-an-array-as-a-list).
Điều này áp dụng tại chính ranh giới trả về của hàm hoặc closure.

Lan truyền lỗi bằng `?` sử dụng ranh giới trả về của hàm hoặc closure gần
nhất, trừ khi một `try` trong chính hàm khả gọi đó xử lý thất bại. Kiểu kỳ
vọng cho trường bản ghi, đối số và biến cục bộ có chú thích kiểu không thay
thế kiểu trả về của hàm khả gọi. Xem
[lan truyền lỗi](/vi/docs/language/error-handling).

## Hàm sinh (Generator) {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**Hàm sinh khai báo kiểu mà nó SINH RA (`yield`), không phải kiểu mà nó trả
về.** `fn* fibonacci() -> Int` là một hàm mà bên gọi nhận về một
`Iterator<Item = Int>`; phần `-> Int` mô tả một lần `yield`. Viết
`-> Iterator<Int>` có nghĩa là hàm sinh sinh ra cả các bộ lặp.

- `fn*` — hàm sinh đồng bộ; khai báo `-> T`, bên gọi nhận `Iterator<Item = T>`.
- `async fn*` — hàm sinh bất đồng bộ; khai báo `-> T`, bên gọi nhận
  `AsyncIterator<Item = T>`, vốn là một `Stream<T>`.

`grammar/verum.ebnf` nêu rõ quy tắc tại sản xuất `yield`
(`fn* range(n: Int) -> Int`), và thư viện chuẩn viết theo đúng cách đó:
`core/shell/command.vr` khai báo
`async fn* stream_lines(&self) -> Result<Text, ShellError>`, sinh ra từng kết
quả một.

## Bất biến vòng lặp và biểu thức giảm {#loop-invariants-and-decreases}

Vòng lặp bên trong các hàm được kiểm chứng nhận hai mệnh đề:

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` — phải đúng tại điểm vào và sau mỗi vòng lặp.
- `decreases` — một thước đo có thứ tự tốt (well-founded measure) giảm nghiêm
  ngặt sau mỗi vòng lặp. Chứng minh tính dừng.

## Khế ước {#contracts}

### `requires` — tiền điều kiện {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Nhiều tiền điều kiện có thể được phân tách bằng dấu phẩy trên một mệnh đề
`requires` duy nhất hoặc kết hợp hội bằng cách lặp lại từ khóa `requires` trên
các dòng riêng biệt.

### `ensures` — hậu điều kiện {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Nhiều hậu điều kiện có thể được viết phân tách bằng dấu phẩy trên một mệnh đề
`ensures` duy nhất hoặc bằng cách lặp lại từ khóa `ensures`; `where ensures <expr>`
cũng được chấp nhận cho hậu điều kiện (`where requires` không phân tích cú pháp
được). `result` tham chiếu tới giá trị trả về. Xem
**[kiểm chứng → khế ước](/vi/docs/verification/contracts)** để biết đầy đủ văn
phạm của mệnh đề.

### `old(expr)` trong hậu điều kiện {#old-expr-in-postconditions}

`old(expr)` chụp giá trị của `expr` tại thời điểm vào hàm — hữu ích cho các
khế ước "biến thiên" (delta):

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` — khế ước vòng lặp {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // đúng ở mọi vòng lặp
        decreases hi - lo                             // giảm nghiêm ngặt → dừng
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

`invariant` phải suy ra được hậu điều kiện khi kết hợp hội với phủ định của
điều kiện vòng lặp. Biểu thức `decreases` phải là một giá trị không âm, có
thứ tự tốt và giảm nghiêm ngặt qua mỗi vòng lặp — nó chứng minh vòng lặp sẽ
dừng.

### Cách khế ước được chứng minh và giải phóng {#how-contracts-are-discharged}

1. Các mệnh đề `requires` / `ensures` sinh ra nghĩa vụ SMT trong
   **Pha 3a** (khế ước) và **Pha 4** (phân tích ngữ nghĩa).
2. `invariant + decreases` sinh ra các nghĩa vụ cục bộ cho vòng lặp trong
   Pha 4.
3. Mỗi nghĩa vụ được điều phối tới một bộ chuyển đổi bộ giải đơn lẻ hoặc
   tập hợp bộ giải (portfolio) theo chiến lược `@verify(...)` của hàm.
4. Kết quả được lưu đệm theo dấu vân tay SMT-LIB và tái sử dụng qua các lần
   biên dịch tăng dần.

Xem **[kiểm chứng → khế ước](/vi/docs/verification/contracts)** để biết ngữ
nghĩa đầy đủ và **[cookbook → thêm kiểm chứng](/vi/docs/cookbook/adding-verification)**
để theo dõi hướng dẫn từng bước.

## Xử lý lỗi {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` lan truyền `Result.Err` hoặc `Maybe.None` qua phép chuyển đổi trả về
  của hàm khả gọi hoặc trình xử lý `try` cục bộ của nó.
- `throw E` khởi tạo và lan truyền một lỗi. Bên ngoài khối `try ... recover`,
  việc dùng `throw` trong một hàm không có mệnh đề `throws(...)` khớp sẽ phát
  ra cảnh báo của trình biên dịch (hãy khai báo `throws(...)` trên chữ ký hoặc
  xử lý lỗi trong `try ... recover`).

## Closure {#closures}

Một giá trị `fn(T) -> U` thông thường có thể biểu diễn một hàm có tên hoặc
một closure có môi trường dùng chung. Một closure sử dụng `|parameters| expression`;
viết `|| expression` khi không có tham số.

Khế ước của hàm khả gọi cung cấp kiểu cho các tham số closure bị lược bỏ.
Khi bạn chú thích một tham số, nó phải chấp nhận mọi đầu vào mà bên gọi có
thể truyền. Ví dụ, một closure nhận `Bool` không thể điền vào tham số
`fn(Int) -> Int`. Quy tắc tương tự áp dụng cho `fn<A>(A) -> A` với mọi lựa
chọn của `A`.

Phép ép sang một kiểu hàm đòi hỏi một hàm khả gọi có chữ ký tương thích. Một
số nguyên hay con trỏ thô không thể đóng vai trò hàm gọi lại, ngay cả bên
trong `unsafe`.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

Hàm này trả về `7`. Việc tạo closure kiểm tra kiểu khai báo gốc của từng giá
trị bị bắt giữ. Các biến bắt giữ được sở hữu phải có mức sử dụng không giới
hạn: một tài nguyên affine hoặc tuyến tính không thể đi vào một hàm khả gọi
dùng chung thông thường. Thiếu bằng chứng kiểu là một sự từ chối, không phải
sự cho phép sao chép. Kiểu tham số và kiểu kết quả của hàm không mô tả quyền
sở hữu môi trường của nó.

Trong trình thông dịch, một biến bắt giữ bất biến sở hữu một bản sao được tạo
bằng các quy tắc sao chép giá trị thông thường của kiểu bị bắt giữ. Việc sao
chép hàm khả gọi kết quả vẫn giữ nguyên môi trường đó. Các giá trị bị bắt giữ
của nó bị hủy khi chủ sở hữu cuối cùng của hàm khả gọi được giải phóng. Việc
gắn kết một hàm khả gọi đọc từ một trường bản ghi cũng giữ một chủ sở hữu;
việc kết thúc gắn kết đó không làm mất hiệu lực hàm khả gọi của bản ghi.

Một hàm tổng quát có thể trả về một closure gọi một hàm được cung cấp. Khi
hàm đó trả về bản sao của một tham chiếu dùng chung bị bắt giữ, tham chiếu
trả về vẫn trỏ tới giá trị gốc. Trong ví dụ này `later(4)` trả về tham chiếu
tới `value`, và `probe_reference()` đọc được `73`.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

Giá trị gốc phải sống qua lần sử dụng cuối cùng của tham chiếu. Nếu hàm được
cung cấp mượn một trường của đối tượng nhận bị bắt giữ của chính nó, đối tượng
nhận đó cũng phải còn sống trong khi kết quả đang được sử dụng.

Các hàm gọi lại thuần túy mang cùng các yêu cầu lưu trữ khi một closure được
trả về gọi chúng. Ràng buộc đầu vào `A: Copy` cho phép mỗi lần triệu gọi
truyền đối số của nó cho hàm gọi lại thứ nhất và giải phóng đối số gốc một
cách đồng bộ.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

Với việc nhân đôi rồi cộng ba, phép hợp ánh xạ 20 thành 43. Đảo ngược các
hàm gọi lại sẽ ánh xạ 20 thành 46 và 11 thành 28. Nếu một hàm gọi lại tổng
quát có thể trả về tham chiếu vào vùng lưu trữ bị bắt giữ của chính nó, bên
gọi phải chứng minh được tham chiếu vẫn hợp lệ. Việc nhập phép hợp từ một
mô-đun đã biên dịch bảo toàn kiểm tra này.

Một phương thức thực thể cũng có thể được lưu dưới dạng hàm khả gọi. Việc
ước lượng `let read = make_counter().read` thực thi `make_counter()` một lần
và giữ đối tượng nhận kết quả khả dụng cho mỗi lần gọi. Giá trị tạm thời gốc
và bản sao của hàm khả gọi đều tuân theo các quy tắc hủy thông thường. Để lưu
một phương thức nhận `&mut self` trên một bản ghi, hãy gắn kết nó thông qua
một tham chiếu khả biến đang sống, chẳng hạn
`let loan = &mut counter; let update = loan.update;`. Các lời gọi qua `update`
khi đó sẽ làm thay đổi `counter`. Một bản ghi khả biến vốn đòi hỏi một ô bắt
giữ có quyền sở hữu sẽ nhận được chẩn đoán lỗi khi ô đó không có vòng đời
được định kiểu.

Các biến bắt giữ khả biến sử dụng ô dùng chung (shared cells). Kiểm tra áp
dụng cho nội dung của ô, nên việc đóng hộp (boxing) một tài nguyên không vượt
qua được giới hạn sở hữu của nó:

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

Hàm này trả về `9`: cả hai lời gọi đều truy cập cùng một ô. Việc chia sẻ một
hàm khả gọi không hứa hẹn trạng thái độc lập hay an toàn luồng. Các tham chiếu
tường minh giữ nguyên kiểu tham chiếu của chúng và vẫn chịu sự chi phối của
các quy tắc mượn và thời gian sống; kiểm tra quyền sở hữu này tự nó không
chứng minh các quy tắc đó. Các ô bắt giữ khả biến không mang vòng đời được
định kiểu cần thiết cho đối số khả gọi được sở hữu hoặc chủ sở hữu khả gọi bị
bắt giữ. Các ranh giới đó từ chối vật mang không được hỗ trợ; việc triệu gọi
cục bộ dựa trên ô vẫn khả dụng trong trình thông dịch.

Các closure tổng quát giữ lại chính xác các đối số kiểu của trình tạo ra
chúng, độc lập với các giá trị bị bắt giữ. Các đối số đó vẫn khả dụng sau khi
trình tạo trả về, kể cả khi closure tạo ra một closure khác:

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

Hàm này trả về `7`. Các phiên bản khởi tạo khác nhau giữ các đối số kiểu riêng
biệt. Việc triệu gọi, hàm gọi lại đồng bộ và khôi phục hoảng loạn sử dụng
bằng chứng của riêng closure. Chuyên biệt hóa mã gốc đi theo việc tạo closure
và chuyên biệt hóa các thân lồng nhau, loại bỏ các đối số kiểu động. Thực thi
mã gốc đòi hỏi bên tạo ra chính xác của hàm khả gọi phải vẫn khả dụng đối với
bộ hạ cấp. Các môi trường bất biến được tạo và sao chép cục bộ có vòng đời
được định kiểu; giá trị khả gọi đi qua tham số, giá trị trả về, vùng lưu trữ
tổng hợp hoặc điểm hợp nhất luồng điều khiển bị từ chối khi không thể xác lập
khế ước bên tạo ra nó. Không một chữ ký khớp nhau hay một con trỏ có hình
dạng kỳ vọng nào tự cấp thẩm quyền còn thiếu đó. Việc thu hồi hoàn toàn mọi
giá trị hàm có tên và các môi trường khả biến nằm ngoài khế ước hạ cấp mã
gốc.

Thiếu đối số, kiểu liên kết chưa phân giải và các khe tổng quát kế thừa mơ
hồ đều bị từ chối. Một giá trị hàm tổng quát có tên cần một chữ ký khả gọi kỳ
vọng đầy đủ để xác định các đối số kiểu của nó. Mã byte cũ có các giá trị bị
bắt giữ nhưng không có kiểu bắt giữ được khai báo phải được biên dịch lại.

Một closure có ranh giới trả về và khôi phục riêng. Toán tử `?` của nó sử
dụng kiểu trả về của chính nó, dù được viết tường minh hay suy diễn từ chữ ký
khả gọi của nó. Một khối `try` bên ngoài bao quanh biểu thức closure không trở
thành trình xử lý của closure. Xem
[hàm khả gọi lồng nhau và khôi phục](/vi/docs/language/error-handling#nested-callables-and-recovery).

## Khai báo chuyển tiếp {#forward-declarations}

Trong các khối `extern` và phần thân giao thức, `fn` kết thúc bằng `;` thay vì
phần thân:

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
