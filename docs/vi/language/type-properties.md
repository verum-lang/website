---
sidebar_position: 30
title: "Thuộc tính kiểu"
description: "Siêu dữ liệu kiểu tại thời điểm biên dịch thông qua T.size, T.alignment, T.name và các thuộc tính tương tự."
locale: "vi"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/vi/docs/language/type-properties"
---

# Thuộc tính kiểu {#type-properties}

Verum xem các kiểu dữ liệu như những giá trị hạng nhất tại thời điểm biên dịch. Mọi biểu thức kiểu đều mang theo một tập **thuộc tính** — các hằng số mô tả hình dạng, danh tính và các cận của nó — có thể truy cập bằng ký pháp dấu chấm thông thường:

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

Không cần dấu ngoặc đơn. Không cần hàm nội tại (intrinsic). Thuộc tính là các giá trị gắn liền với chính kiểu dữ liệu; trình biên dịch phân giải chúng từ phần khai báo và các đối số kiểu của nó. Các lời gọi tổng quát (generic) được thông dịch giữ lại các đối số đó làm chứng cứ (witness).

Bố cục bộ nhớ và danh tính sử dụng trực tiếp các thuộc tính này; không có các hàm thư viện chuẩn song song như `size_of<T>()`, `align_of<T>()`, `stride_of<T>()`, `bits_of<T>()`, `type_id<T>()` hay `type_name<T>()`. Các tên này không phải là hàm tích hợp ngầm định của trình biên dịch. Một dự án có thể tự khai báo các hàm với những tên này; các kiểm tra chữ ký và đối số thông thường vẫn được áp dụng. Các dạng `@size_of(T)` và `@align_of(T)` bị từ chối: hãy dùng `T.size` và `T.alignment`, hoặc `T.stride` khi tính khoảng cách các phần tử trong một mảng.

## Tập thuộc tính đầy đủ {#the-full-property-set}

Từ ngữ pháp:

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| Thuộc tính     | Kiểu     | Ý nghĩa                                                             |
|----------------|----------|---------------------------------------------------------------------|
| `T.size`       | `Int`    | Kích thước của một giá trị kiểu `T` tính bằng byte.                 |
| `T.alignment`  | `Int`    | Căn chỉnh bộ nhớ yêu cầu tính bằng byte.                            |
| `T.stride`     | `Int`    | Kích thước được làm tròn lên theo căn chỉnh — bước nhảy trong mảng. |
| `T.min`        | `T`      | Giá trị hữu hạn nhỏ nhất của một kiểu vô hướng số học.              |
| `T.max`        | `T`      | Giá trị hữu hạn lớn nhất của một kiểu vô hướng số học.              |
| `T.bits`       | `Int`    | Độ rộng lưu trữ của một kiểu số học, `Bool` hoặc `Char`.            |
| `T.name`       | `Text`   | Tên kiểu chuẩn dưới dạng chuỗi tại thời điểm biên dịch.             |
| `T.id`         | `UInt64` | Danh tính được kiểm tra của kiểu hoàn chỉnh trong một chương trình liên kết. |

Trình biên dịch phân giải các thuộc tính từ siêu dữ liệu khai báo. Các truy vấn tổng quát giữ lại chứng cứ kiểu của chúng cho đến khi chuyên biệt hóa hoặc thực thi thông dịch. Thiếu siêu dữ liệu là một lỗi; thuộc tính không phải là lời hứa rằng phép phản chiếu (reflection) tùy ý có thể chạy trong ngữ cảnh biểu thức hằng.

## Hoạt động trên mọi biểu thức kiểu {#works-on-any-type-expression}

Các thuộc tính có thể áp dụng phụ thuộc vào kiểu đã được phân giải. Các thuộc tính bố cục hoạt động trên cả kiểu do người dùng định nghĩa lẫn kiểu nguyên thủy.

```verum
// Kiểu nguyên thủy
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (giá trị vô hướng Unicode)

// Kiểu do người dùng định nghĩa
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// Mảng và lát cắt
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// Tham chiếu — hằng số tại thời điểm biên dịch cho từng tầng
&Int.size                      // 16  (ThinRef: ptr + generation + caps)
&checked Int.size              // 8   (tầng 1: con trỏ thô)
&unsafe Int.size               // 8   (tầng 2: con trỏ thô)
&[Int].size                    // 32  (FatRef: ThinRef + metadata + offset + reserved)

// Kiểu tổng quát trong hàm đa hình
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

Một kiểu tổng thông thường dành riêng tám byte cho thẻ biến thể và số lượng trường. Mỗi trường của biến thể lớn nhất bổ sung thêm một khe giá trị tám byte. Một kiểu tổng chỉ gồm các biến thể đơn vị (unit) có kích thước bằng tám. Một kiểu tổng có biến thể lớn nhất mang ba trường có kích thước và bước nhảy (stride) bằng 32 và căn chỉnh bằng tám. Phần tải trọng tổng quát chiếm cùng các khe này. Các thuộc tính này không bao gồm phần đầu cấp phát (allocation header).

Một kiểu tổng có thẻ phân biệt không dấu tường minh có thể sử dụng bố cục này khi mọi biến thể đều mang dữ liệu. Trình biên dịch kiểm tra rằng mọi thẻ đều vừa với độ rộng đã chỉ định. Ví dụ, `@repr(UInt8)` chấp nhận các số thứ tự từ 0 đến 255. Phần tải trọng vẫn bắt đầu ở khe tám byte tiếp theo. Do đó một biến thể hai trường vẫn cần 24 byte.

Truy vấn bố cục hỗ trợ một chỉ thị `@repr(UInt8)`, `@repr(UInt16)` hoặc `@repr(UInt32)` duy nhất trên kiểu tổng như vậy. Với một biến thể đơn vị, một chỉ thị bố cục bổ sung hoặc một biểu diễn không được hỗ trợ, chỉ riêng độ rộng thẻ tường minh không thể xác lập được kích thước và căn chỉnh.

Bên trong `describe<T>`, mỗi lần đơn hình hóa (monomorphisation) thay thế `T` cụ thể — có một phiên bản cho mỗi `T` mà bên gọi cung cấp, mỗi phiên bản có `T.size` được gộp thành hằng số của nó.

## Thuộc tính số học {#numeric-properties}

`T.min` và `T.max` trả về các giá trị hữu hạn nhỏ nhất và lớn nhất của một kiểu vô hướng số nguyên hoặc dấu phẩy động đã đăng ký. Khai báo đã phân giải cung cấp biểu diễn, độ rộng và tính có dấu. Các bí danh trong suốt (transparent alias) bảo toàn các cận đó, bao gồm toàn bộ 128 bit của `Int128` và `UInt128`.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

Ở đây `probe` trả về `2^128 - 1`. Một kiểu được đặt tên giống kiểu số học không tự có biểu diễn số học. Chỉ triển khai `Numeric` cũng không cung cấp các cận vô hướng: kiểu bản ghi, `Bool` và `Char` không thể dùng `min` hoặc `max`. Một truy vấn cụ thể không được hỗ trợ sẽ gây ra lỗi biên dịch.

Đối với kiểu dấu phẩy động, `min` là giá trị hữu hạn âm nhất, và `max` là giá trị hữu hạn dương lớn nhất. Không thuộc tính nào trả về vô cực; `min` không có nghĩa là giá trị dương nhỏ nhất.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

Biểu thức này trả về cận dưới hữu hạn của `Float32`, xấp xỉ `-3.4028235e38`. Các cận tương ứng của `Float64` xấp xỉ `-1.7976931348623157e308` và `1.7976931348623157e308`.

Một truy vấn tổng quát vẫn bị hoãn lại cho đến khi quá trình chuyên biệt hóa hoặc thực thi thông dịch cung cấp đầy đủ chứng cứ kiểu:

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

Hàm `probe` đã chuyên biệt hóa trả về `-2^127`. Một lời gọi được thông dịch sẽ thất bại nếu thiếu chứng cứ hoặc phân giải ra một kiểu không có cận vô hướng.

`T.bits` mô tả độ rộng lưu trữ và cũng khả dụng cho `Bool` và `Char`; khả năng đó không mang lại cực trị số học cho hai kiểu này.

## Tên và định danh {#names-and-identifiers}

`T.name` là văn bản chẩn đoán được suy xuất từ khai báo đã phân giải. Các kiểu danh nghĩa (nominal) bao gồm tên mô-đun của chúng; các bí danh sử dụng tên đích, và các đối số tổng quát vẫn hiển thị. Tên chẩn đoán không cấp quyền ép kiểu hay xác lập danh tính.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` định danh một kiểu đã phân giải hoàn chỉnh **trong một chương trình liên kết**. Trên một giá trị bản ghi, `entry.id` đọc trường đã khai báo với kiểu riêng của nó. Việc tra cứu trường thông qua chủ sở hữu giải tham chiếu tuân theo cùng quy tắc. Các bí danh chuẩn hóa về kiểu đích của chúng. Các khai báo danh nghĩa phân biệt, đối số tổng quát, độ dài mảng và tính khả biến hoặc tầng an toàn của tham chiếu vẫn giữ sự phân biệt. Tên hiển thị không xác lập danh tính. Kiểu đơn vị (unit) có thể được dùng làm đối số tổng quát trong truy vấn danh tính. Các truy vấn danh tính cần khai báo của chương trình đã liên kết; trình đánh giá meta độc lập không thể hiện thực hóa danh tính từ cách viết mã nguồn.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

Mỗi định danh thu gọn được kiểm tra đối chiếu với khóa chuẩn đầy đủ của nó. Một xung đột sẽ báo lỗi thay vì đồng nhất hai kiểu. Chứng cứ chưa phân giải, khai báo bị thiếu, bí danh vòng tròn và lồng nhau quá mức cũng báo lỗi. Các kiểu có thể gọi (callable) mà siêu dữ liệu bỏ qua hợp đồng tính toán đầy đủ không thể được định danh.

Hãy dùng danh tính để so sánh các kiểu đã phân giải bên trong chương trình. Chúng không ổn định qua các lần biên dịch, các chương trình được liên kết riêng biệt hoặc các phiên bản trình biên dịch khác nhau; đừng lưu trữ chúng làm định danh lược đồ cơ sở dữ liệu hay thẻ giao thức mạng. Chỉ riêng sự bằng nhau của hai con số không cấp quyền ép kiểu hay thay thế cho một chứng cứ kiểu đã kiểm tra.

## Tham chiếu, lát cắt và bộ giá trị {#references-slices-and-tuples}

Các kiểu tham chiếu có kích thước xác định rõ theo từng tầng:

| Dạng tham chiếu              | Kích thước | Ghi chú                                                 |
|------------------------------|------------|---------------------------------------------------------|
| `&T` (tầng 0, có kích thước) | 16 byte    | ThinRef — con trỏ + thế hệ + quyền năng                 |
| `&T` (tầng 0, không kích thước) | 32 byte | FatRef — ThinRef + siêu dữ liệu + độ dời + dự phòng     |
| `&checked T` (tầng 1)        | 8 byte     | con trỏ trần                                            |
| `&unsafe T` (tầng 2)         | 8 byte     | con trỏ trần                                            |

Một lát cắt `&[T]` luôn mang dạng FatRef (32 byte).

Các bộ giá trị (tuple) được bố trí như các bản ghi ẩn danh:

```verum
(Int, Bool).size               // 16 — 8 cho Int + 1 cho Bool + 7 byte đệm
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## Sử dụng trong tinh chỉnh và kiểu dữ liệu {#use-in-refinements-and-types}

Các thuộc tính kiểu tham gia vào vị từ tinh chỉnh và cận mảng:

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

Vì các thuộc tính là hằng số, bộ giải SMT xử lý chúng như các literal số học cụ thể trong quá trình kiểm chứng.

## Ví dụ {#examples}

### Định cỡ arena {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### Gỡ lỗi phản chiếu {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### Khẳng định tại thời điểm biên dịch {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## Xem thêm {#see-also}

- **[Kiểu dữ liệu](/vi/docs/language/types)** — ngữ pháp kiểu.
- **[Kiểu tinh chỉnh](/vi/docs/language/refinement-types)** — sử dụng `T.size` trong vị từ.
- **[`stdlib/mem`](/vi/docs/stdlib/mem)** — các thao tác bộ nhớ.
- **[Siêu lập trình](/vi/docs/language/meta/overview)** — lập trình tại thời điểm biên dịch.
