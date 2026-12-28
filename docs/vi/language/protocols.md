---
sidebar_position: 6
title: "Giao thức"
description: "Tài liệu Verum: Giao thức."
locale: "vi"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/vi/docs/language/protocols"
---

# Giao thức {#protocols}

**Giao thức (protocol)** là cơ chế giao diện của Verum — một tập hợp các chữ ký phương thức và
kiểu liên kết mà một kiểu có thể triển khai. Giao thức là
cầu nối giữa tính đa hình tĩnh mà bạn yêu cầu và cơ chế
điều phối mà trình biên dịch sắp xếp.

## Tổng quan các dạng điều phối {#dispatch-forms-at-a-glance}

| Dạng | Cú pháp | Điều phối | Phù hợp nhất cho |
|---|---|---|---|
| **Ràng buộc tổng quát tĩnh** | `fn f<T: Display>(x: &T)` | Đơn hình hóa (0 ns) | Đường dẫn nóng, tập hợp, trừu tượng hóa không chi phí |
| **Kiểu trả về tồn tại** | `fn items() -> some I: Iterator<Item = Int>` | Kiểu cụ thể tĩnh được ẩn sau giao thức | Trả về các bộ điều hợp iterator/future phức tạp một cách gọn gàng |
| **Đối tượng giao thức động** | `&dyn Widget`, `Heap<dyn Shape>` | Gián tiếp qua vtable | Tập hợp đa dạng kiểu, plugin, khả năng mở rộng lúc chạy |
| **Giao thức ngữ cảnh** | `context type Logger is protocol { ... }` | DI cục bộ theo tác vụ (`using [Logger]` / `provide`) | Dịch vụ có thể tráo đổi (DB, Clock, Logger, HTTP) xuyên suốt cây lời gọi |

## Định nghĩa một giao thức {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` khai báo giao thức.
- Chữ ký phương thức dùng `fn name(...) -> ReturnType` không có phần thân.
- **Các kiểu liên kết** (`type Item;`) cho phép các triển khai cung cấp
  các tham số ở cấp độ kiểu.
- `Self` tham chiếu tới kiểu đang triển khai; `Self.Item` tham chiếu tới
  kiểu liên kết của nó.

:::warning{title="protocol P { ... } đứng một mình không phải là văn phạm chuẩn"}

Văn phạm chỉ đi tới `protocol` thông qua một định nghĩa kiểu, do đó
`type P is protocol { ... };` là cú pháp bề mặt chuẩn mực. Việc viết

```verum
public protocol P {           // không theo văn phạm chuẩn
    fn f(&self) -> Int;
}
```

vẫn được bộ phân tích cú pháp chấp nhận và có thể kiểm tra kiểu được trong chính tệp đó,
nhưng các khai báo `protocol` trần không xuất khẩu đáng tin cậy qua các lệnh nhập
mô-đun.

Luôn sử dụng dạng `type P is protocol { ... };`.

:::

## Triển khai {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

Khi một đối tượng nhận (receiver) cụ thể có một phương thức nội tại áp dụng được, một lời gọi như
`g.reading()` sẽ chọn phương thức đó ngay cả khi một giao thức định nghĩa một thành viên có
cùng tên. Thứ tự của hai triển khai không ảnh hưởng tới
sự lựa chọn. Trong một hàm tổng quát với `T: Sample`, bộ kiểm tra sử dụng
chữ ký do `Sample` khai báo để kiểm tra các lời gọi trên `T`.

Một triển khai cụ thể bảo toàn các kiểu tổng đã khai báo của
tham số và kết quả. Các phương thức thực thể và phương thức liên kết của nó có thể trao đổi
các giá trị có cùng kiểu tổng. Hai khai báo riêng biệt vẫn tách biệt nhau
ngay cả khi chúng liệt kê cùng các biến thể với cùng các kiểu dữ liệu kèm theo.

Nhiều giao thức có thể kế thừa cùng một phương thức cho một đối tượng nhận cụ thể.
Khi chúng tham chiếu tới một khai báo và đối tượng nhận có một triển khai,
triển khai đó quyết định nơi một tham chiếu trả về trỏ tới.
Ví dụ, `ListIter<Int>.next()` có thể trả về một tham chiếu trỏ vào danh sách
gốc. Danh sách phải còn tồn tại trong suốt thời gian phần tử của nó được sử dụng.

Việc dọn dẹp tự động sử dụng một triển khai của khai báo chuẩn
`core.base.protocols.Drop`; các lệnh `mount` định danh đầy đủ và đổi tên vẫn bảo toàn
định danh đó. Một giao thức không liên quan tên là `Drop` hoặc một phương thức nội tại tên là
`drop` không đăng ký dọn dẹp tự động.

## Kế thừa giao thức {#protocol-inheritance}

Các giao thức có thể mở rộng các giao thức khác:

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Đánh dấu: kiểu có thể sao chép tầm thường. Không có phương thức mới.
};
```

## Phương thức mặc định {#default-methods}

`PartialEq` khai báo các phương thức so sánh. `Eq` bổ sung hợp đồng phản xạ.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Các phương thức mặc định — có thể ghi đè trong các triển khai.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

Một phương thức có phần thân cung cấp mặc định mà các triển khai có thể ghi đè.
Một phương thức không có phần thân là bắt buộc. Hãy triển khai `eq` trong `PartialEq` và
`cmp` trong `Ord`. Một triển khai `Eq` cũng phải thỏa mãn `PartialEq`, và
một triển khai `Ord` phải thỏa mãn `Eq`. Mỗi nghĩa vụ cha đều
được kiểm tra với các đối số kiểu và các ràng buộc liên kết đã khai báo.

Bên trong một phương thức mặc định, `Self.number()` gọi phương thức `number` không có
đối tượng nhận do kiểu đang triển khai cung cấp. Giao thức có thể tự khai báo phương thức đó
hoặc kế thừa nó từ một giao thức cha. Lời gọi kiểm tra các đối số kiểu đã áp dụng của
giao thức cha và bất kỳ ngữ cảnh `using` bắt buộc nào. Nếu hai giao thức cha
khai báo các phương thức độc lập có cùng tên, lời gọi sẽ bị mơ hồ.

Ví dụ, một khóa số nguyên có thể cung cấp phép so sánh của nó rồi khai báo
tính bằng phản xạ.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` sử dụng thân so sánh mặc định. Đặt `eq` vào bên trong triển khai
đánh dấu sẽ tạo ra thông báo lỗi thiếu triển khai `PartialEq`.

## Chuyên biệt hóa {#specialisation}

Một triển khai tổng quát có thể có một bản ghi đè chuyên biệt hơn:

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // tổng quát
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // nhánh nhanh memcpy
        /* ... */
    }
}
```

Trình biên dịch chạy một pha kiểm tra tính nhất quán (coherence) ở mỗi lần biên dịch, được điều khiển bởi
`[protocols].coherence` trong `Verum.toml` (mặc định là `strict`, có thêm
`lenient` và `unchecked`). Pha này kiểm tra ba quy tắc:

- **Chồng lấn** — hai triển khai không được áp dụng cho cùng một
  cặp `(protocol, type)` nếu không có `@specialize`. Ở chế độ `strict` mặc định,
  các triển khai chồng lấn bị từ chối với `error<E405>` (và
  được hạ xuống thành cảnh báo ở chế độ `lenient`).
- **Tự nguyện gắn thẻ** — một chuyên biệt hóa chồng lấn phải mang `@specialize`.
- **Quy tắc mồ côi** — một triển khai phải nằm ở nơi định nghĩa
  giao thức hoặc nơi định nghĩa kiểu (hiện được báo cáo dưới dạng cảnh báo
  `[coherence]`; xem [Tính nhất quán (quy tắc mồ côi)](#coherence-orphan-rule)).

Điều mà pha này **không** kiểm tra là sự tương đương về hợp đồng. Không có gì xác minh
rằng phần thân chuyên biệt hóa thỏa mãn cùng các hợp đồng như phần thân tổng quát:
một bản ghi đè `@specialize` hoạt động khác với triển khai tổng quát
vẫn được chấp nhận — việc giữ cho hai bản có thể thay thế cho nhau là trách nhiệm của bạn.

## Phép chiếu kiểu liên kết — `Self.Item` {#associated-type-projections-self-item}

Một kiểu liên kết thuộc về giao thức khai báo nó. Trong
ví dụ này, `Samples` khai báo `Item`. Giao thức con `Readable` của nó dùng chính kiểu đó
làm kết quả của `read`.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

Mệnh đề `where` của một phương thức sử dụng kiểu liên kết từ giao thức khai báo của nó. Nếu cả `Supplier` và `Sibling` đều định nghĩa `Item` cho một kiểu cụ thể, một phương thức của `Supplier` với `where Self.Item: Enabled` sẽ kiểm tra kiểu được chọn bởi `Supplier`. Quy tắc tương tự áp dụng khi giao thức đến từ một mô-đun được nhập.

Khi một triển khai khai báo `S: Source` và `P: fn(&S.Item) -> Bool`, ràng buộc `Source` quyết định đối số cho `P`. Đối với một kiểu có `Source.Item = Int` và `Alternate.Item = Bool`, vị từ nhận `&Int`. Một phép bằng kiểu liên kết có thể cung cấp kiểu cụ thể của `S` trước khi trình biên dịch kiểm tra vị từ.

Một phương thức có thể giải cấu trúc một phần tử có hình dạng được cố định bởi một phép bằng kiểu liên kết. Với `where Self.Piece = (Int, Int)`, một phương thức đọc `Self.Piece` có thể tách nó bằng `let (left, right) = self.read();`. Với `where Self.Piece = Choice<Int>`, nó có thể khớp mẫu `Choice.Value(value)` và `Choice.Empty`. Tầm nhìn của trường tuân theo kiểu tổng đã khai báo.

Một phương thức mặc định có thể truyền phần tử của nó tới một hàm tổng quát có ràng buộc. Đối với một hàm được khai báo là `fn identity<T: Mark>(value: T) -> T`, cả `identity(value)` và `identity<Self.Item>(value)` đều sử dụng ràng buộc `Self.Item: Mark` của phương thức.

Một phương thức giao thức có thể dùng một kiểu liên kết làm đối số cho một bản ghi có
ràng buộc. Ví dụ, `Pool` cơ sở dữ liệu khai báo `type Conn: Connection`.
Ràng buộc đó cho phép phương thức `acquire` của nó trả về `PoolHandle<Self.Conn>` bên trong
một `Result`, vì `PoolHandle<C>` yêu cầu `C: Connection`.
[Giao thức pool cơ sở dữ liệu](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

Đối với `Sample<T>`, triển khai `Samples` gán `Item = T` bất cứ khi nào
`T: Sensor`. Cùng ràng buộc đó trên triển khai `Readable` xác lập rằng
phương thức `read` của nó trả về đúng kiểu yêu cầu. Nếu bỏ ràng buộc đó,
triển khai cha sẽ không được chứng minh.

Một triển khai phải bảo toàn mọi chữ ký phương thức áp dụng được, bao gồm cả
các chữ ký kế thừa, sau khi thay thế các đối số giao thức và các kiểu liên kết của nó.
Việc chọn `Item = Bool` không thể thỏa mãn một phương thức trả về `Self.Item`
bằng một phương thức trả về `Int`. Quyền sở hữu đối tượng nhận và chế độ bất đồng bộ cũng phải
khớp nhau. Tên tham số tổng quát cục bộ của phương thức có thể khác nhau, nhưng một triển khai không thể
đòi hỏi các ràng buộc mạnh hơn mức mà bên gọi giao thức phải cung cấp. Điều này
kiểm tra sự tuân thủ về kiểu; các quy luật hành vi vẫn cần các chứng minh riêng.

Đối với các kiểu tinh chỉnh số nguyên, sự tuân thủ của phương thức đòi hỏi cùng kiểu nền và
suy diễn được kiểm tra theo cả hai chiều. Việc lặp lại `Int{>=0}` ở các khai báo tách biệt
bảo toàn miền giá trị; thay nó bằng `Int{>0}` thì không.
Các vị từ nằm ngoài đoạn chứng minh được hỗ trợ cần một định danh chung đã được xác lập,
chẳng hạn cùng một bí danh đã khai báo; chỉ khớp nhau về mặt văn bản là không đủ.
Xem [kiểm tra suy diễn tự động](/vi/docs/language/refinement-types#automatic-implication-checks)
để biết các vị từ được hỗ trợ và các trường hợp từ chối.

Một ràng buộc trên một kiểu liên kết cung cấp các phương thức của nó cho bên gọi tổng quát. Nếu
`Source` khai báo `type Failure: Render;` và `issue(&self) -> Self.Failure`,
một bên gọi bị ràng buộc bởi `S: Source` có thể gọi `sample.issue().status()` khi
`Render` khai báo `status`. Triển khai được chọn thuộc về kiểu lỗi
thực tế. Một ràng buộc kế thừa `Source<Int>` cũng bảo toàn đối số `Int`
của `Render<Int>`. Nếu hai ràng buộc khai báo cùng một phương thức,
lời gọi không định danh đầy đủ sẽ bị mơ hồ.

### Tham số tổng quát cục bộ của phương thức dưới phép chiếu {#method-local-generics-under-projection}

Một phương thức giao thức có thể đưa vào các tham số tổng quát riêng, chúng
kết hợp với các kiểu liên kết của giao thức trong cùng một
chữ ký:

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` đến từ triển khai iterator. Mỗi lời gọi chọn
`U`. Kiểm tra chữ ký bảo toàn cả hai tầm vực. Quá trình hạ bậc VBC vẫn
từ chối một lời gọi như `self.iter.rfold(init, f)` trong `Rev.fold` của thư viện
chuẩn, nơi đối tượng nhận được biết thông qua một ràng buộc giao thức
và phương thức được chọn có các tham số kiểu riêng.

### Thân phương thức mặc định {#default-method-bodies}

Thân phương thức mặc định được kiểm tra dựa trên bề mặt
phép chiếu mà chúng khai báo, chứ không phải tinh chỉnh về sau của bên triển khai.
Một thân mặc định trả về `Maybe<Self.Item>` được kiểm tra kiểu
một lần tại thời điểm khai báo giao thức và được cụ thể hóa lại cho từng
triển khai; phần thân không thể phụ thuộc vào lựa chọn `Item`
của một bên triển khai cụ thể.

## Kiểu liên kết tổng quát (GATs) {#generic-associated-types-gats}

Một kiểu liên kết có thể nhận các tham số kiểu hoặc tham số giá trị. GATs được bật theo
mặc định (`[protocols].generic_associated_types = true` trong `Verum.toml`,
yêu cầu `associated_types = true`); các dự án tắt cờ này sẽ
từ chối các khai báo kiểu liên kết tổng quát. Giao thức sau ánh xạ
từng kiểu đầu vào sang một kiểu đầu ra.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

Triển khai phải ràng buộc kiểu liên kết với **cùng
số lượng** tham số mà giao thức đã khai báo. Ràng buộc
`type Out = Int` đối với khai báo `type Out<T>` là một lỗi tuân thủ
(`E405`), được báo tại vị trí ràng buộc.

Giá trị mặc định của kiểu liên kết có thể bao gồm kiểu tinh chỉnh: `type Size = Int{it > 0};`
đặt vị từ lên kiểu mặc định. Các ràng buộc đứng sau `:` đặt tên các giao thức;
một kiểu tinh chỉnh vô hướng không phải là một ràng buộc giao thức. Một khai báo liên kết có thể
đặt mệnh đề `where` của nó trước hoặc sau giá trị mặc định, nhưng không ở cả hai vị trí.

### Ràng buộc trên các họ liên kết {#bounds-on-associated-families}

Đối với các họ được tham số hóa bởi các kiểu thông thường, bộ kiểm tra mã nguồn kiểm tra
các ràng buộc giao thức và phép bằng kiểu liên kết cho mọi đối số được chấp nhận.
Một khai báo như `type Rows<R>: Stream<Item = R>;` cam kết rằng họ
được chọn triển khai `Stream` và `Item` của nó chính xác là `R`.
Một triển khai không thể thỏa mãn cam kết này bằng một luồng `Text` cho
`R` tùy ý, hoặc bằng một triển khai có điều kiện cần đến một giả định `R: Row` chưa khai báo.
Hãy khai báo yêu cầu đó trên họ của giao thức khi nó là một phần của API.
Một triển khai không thể tăng cường yêu cầu đó
ngay cả khi họ không có ràng buộc kết quả.

Tham số của kiểu sở hữu, tham số của họ và tham số của phương thức có các tầm vực
tách biệt. Các ràng buộc kế thừa và giá trị mặc định của kiểu liên kết được kiểm tra bằng
tầm vực khai báo của chúng. Một triển khai chuyên biệt hóa có thể có phải bảo toàn
các phép bằng kiểu liên kết đã cam kết của họ. Bằng chứng thiếu, xung đột hoặc
không được hỗ trợ sẽ tạo ra một thông báo chẩn đoán tuân thủ.

**Ranh giới triển khai:** Các họ với tham số kiểu thông thường giữ nguyên
tầm vực của đối tượng nhận và tham số cục bộ tách biệt xuyên suốt khâu kiểm tra mã nguồn và
kho lưu trữ VBC. Phép áp dụng thay thế các tham số cục bộ của chính triển khai,
bao gồm cả các tham số được đổi tên hoặc che khuất, mà không thay thế
các kiểu cố định trong kết quả. Các tham số đối tượng nhận được sắp xếp lại vẫn giữ nguyên
định danh của chúng. Mỗi phép áp dụng kiểm tra số lượng đối số và miền đã khai báo;
các điều kiện triển khai, bao gồm hợp đồng hàm có thể gọi, cũng phải thỏa mãn.
Các họ kế thừa giữ nguyên các đối số thực tế của giao thức khai báo chúng.

Siêu dữ liệu kho lưu trữ lưu giữ phần đầu triển khai cùng các tham số cục bộ
và biểu thức kết quả của họ. Khâu xuất bản và nhập triển khai chữ ký này
trong mô-đun khai báo của nó và kiểm tra quyền sở hữu giao thức và đối tượng nhận,
miền đã khai báo và các ràng buộc kết quả. Bằng chứng khai báo thiếu hoặc không nhất quán
bị từ chối. Các kiểm tra này xác thực chữ ký và phép áp dụng kiểu;
sự tương ứng của triển khai tại thời gian chạy đòi hỏi xác minh riêng.

Một tham số giá trị như `type Cell<N: meta Int{>= 0}>;` đánh chỉ mục
kết quả bằng một số nguyên không âm cụ thể. Nếu một triển khai định nghĩa
`Cell<M>` là `Indexed<M>`, thì `Owner.Cell<3>` có kiểu `Indexed<3>`.
Bên gọi yêu cầu `Indexed<4>` sẽ nhận lỗi không khớp kiểu. Quy tắc tương tự
áp dụng cho chỉ mục ký hiệu và cho tham số Boolean khai báo bằng
`meta Bool`. Một triển khai phải chấp nhận mọi giá trị trong miền
đã khai báo của giao thức. Trình biên dịch kiểm tra các quy tắc này khi xuất bản thư viện
và khi phân giải một phép áp dụng từ kho lưu trữ của nó.

Các tham số họ bậc cao (higher-kinded) và tham số vòng đời vẫn chưa được hỗ trợ.
Các phép áp dụng họ định danh tường minh theo giao thức và các kiểu tinh chỉnh kết quả liên kết
không có chứng minh được kiểm tra sẽ bị từ chối. Tham chiếu tới các họ kế thừa
thông qua `Self` bên trong chính khai báo của một giao thức chưa được hỗ trợ đầy đủ.

### Vòng đời không tham số hóa một GAT {#lifetimes-do-not-parameterise-a-gat}

Bộ phân tích cú pháp chấp nhận `type Item<'a>`, nhưng khâu kiểm tra mã nguồn từ chối tham số
họ liên kết đó với `E405`. Đó không phải là một danh sách tham số rỗng
và không cung cấp lượng từ hóa vòng đời theo kiểu Rust. Hãy dùng một tham số
kiểu cho một họ có kết quả thay đổi theo một kiểu.

## Điều phối tĩnh và điều phối động {#static-vs-dynamic-dispatch}

Với một đối tượng nhận cụ thể, một lời gọi tổng quát bảo toàn kiểu của đối tượng nhận đó. Một đối tượng `dyn` cho phép bên gọi chọn giữa các kiểu đối tượng nhận khác nhau tại thời gian chạy. Các phép bằng kiểu liên kết giữ cho chữ ký phương thức luôn hiển thị qua ranh giới đó.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` kiểm tra lời gọi bằng ràng buộc trên `R`. Trong `read_dynamic`, bên gọi biết rằng `read()` trả về một `Int` và đối tượng chọn phương thức đang triển khai. Một triển khai có `Item = Bool` không thể truyền vào một trong hai hàm.

Khi một phương thức trả về `Self.Item`, hãy ràng buộc `Item` một cách tường minh trên đối tượng. Điều này cũng áp dụng khi kết quả chứa phép chiếu bên trong một bộ (tuple) hoặc một kiểu khác. Giá trị mặc định của kiểu liên kết cung cấp một lựa chọn cho các bên triển khai, và họ có thể ghi đè nó. Một phương thức tự nó trả về kiểu đối tượng nhận `Self` đòi hỏi một đối tượng nhận cụ thể.

Một tham chiếu đối tượng lưu giữ bằng chứng giao thức đã khai báo của nó tại các lời gọi tổng quát.
Một đối tượng nhận có kiểu `&dyn Reading<Item = Int>` cũng có thể truyền vào `read_static`.
Bằng chứng bao gồm giao thức định nghĩa, các phép bằng liên kết chính xác của nó
và các ràng buộc kế thừa với các đối số đã khai báo của chúng. Trình biên dịch bảo toàn
các yêu cầu này khi nạp một thư viện đã biên dịch.

Các đối số giao thức theo vị trí trong chú thích đối tượng, chẳng hạn
`dyn Policy<Int>`, hiện tạo ra `E405`. Các phép bằng kiểu liên kết có tên,
như `dyn Reading<Item = Int>`, mô tả hợp đồng kiểu liên kết
được hỗ trợ.

Quá trình hạ bậc VBC bảo toàn phép áp dụng giao thức đầy đủ khi phân giải một
đối tượng nhận thông qua một triển khai `Deref` đã khai báo hoặc một bí danh. `Self`
ẩn của đối tượng vẫn nằm trong tầm vực của đối tượng đó; nó không thể trở thành tham số tổng quát
của bên gọi. Hạn chế ở frontend nêu trên vẫn áp dụng. Việc mở kiểu tồn tại
tổng quát và các kết quả kiểu liên kết tùy ý đòi hỏi các chứng nhân khai báo
được hỗ trợ riêng của chúng.

Các tải trọng động có quyền sở hữu đòi hỏi một bộ mô tả tài nguyên cụ thể tại thời gian chạy.
Trình thông dịch từ chối một chứng nhân khai báo bị thiếu hoặc chưa phân giải với
`generic ownership requires a resolved declaration witness`. Các ràng buộc giao thức
mô tả các phép toán khả dụng; chúng không thiết lập bố cục cấp phát
hay kế hoạch hủy. Một vật chứa bao quanh phải giữ lại hợp đồng tài nguyên
đã khai báo của riêng nó. Các lời gọi phương thức trên đối tượng được mượn, bao gồm các phương thức trả về
một kiểu liên kết có ràng buộc, thực thi qua VBC và bảo toàn hợp đồng của chúng
sau khi tuần tự hóa.

Một `Heap<dyn P>` có quyền sở hữu giữ lại kiểu cụ thể được dùng bởi `Heap.new`.
Khi chủ sở hữu ra khỏi tầm vực, trình thông dịch và mã gốc chạy hàm hủy
cho giá trị cụ thể đó, bao gồm cả các trường mà nó sở hữu. Việc truyền
heap cho một hàm khác chuyển giao cùng một chủ sở hữu đó.

### Tham chiếu động khả biến {#mutable-dynamic-references}

Một tham chiếu động khả biến trực tiếp hỗ trợ các phương thức khai báo với `&mut self`.
Triển khai được chọn thao tác trên vùng lưu trữ của đối tượng nhận cụ thể.
Một phương thức như `fn measure(&mut self, q: &Quota) -> Int64` có thể cập nhật
đối tượng nhận và đọc `q.amount` từ bản ghi được cung cấp bởi mỗi lời gọi.
Một tham chiếu đối tượng khả biến cũng có thể được chuyển tiếp tới một tham số tổng quát `&mut T`
có ràng buộc khai báo các phương thức được gọi.

Các tham chiếu khả biến tới các vật chứa định danh giữ nguyên chính xác các đối số kiểu của chúng.
Đối với một bản ghi `type Carrier<T> is { value: T };`, một `&mut Carrier<Counter>`
không thể trở thành một `&mut Carrier<dyn Reading<Item = Int>>`. Một tham chiếu như vậy
sẽ cho phép thay thế `Counter` đang lưu bằng một triển khai khác.
Các bí danh, ép kiểu tường minh và chuyển đổi giá trị hàm đều bảo toàn quy tắc này.
Quy tắc áp dụng cho các tầng tham chiếu được quản lý, được kiểm tra và không an toàn.

Việc sao chép toàn bộ giá trị qua một tham chiếu bị xóa kiểu vẫn còn một hạn chế
chưa được giải quyết về kiểm tra vùng lưu trữ. Một hàm tổng quát gán `*destination = *source`
có thể chấp nhận các đối tượng nhận bị xóa kiểu độc lập có kiểu cụ thể khác nhau.
Các kiểm tra điều phối phương thức và tính bất biến của vật chứa không thiết lập tính đúng đắn của
phép toán đó. Hãy giữ nguyên kiểu đích cụ thể khi sao chép hoặc thay thế toàn bộ một
giá trị qua tham chiếu.

## Ràng buộc phủ định {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

Đọc là "`T` phải là `Send` nhưng _không_ được là `Sync`." Hữu ích cho các
API một-chủ-sở-hữu-mỗi-luồng.

## Giao thức ngữ cảnh {#context-protocols}

Một giao thức có thể được khai báo dưới dạng một ngữ cảnh:

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

Các giao thức ngữ cảnh vừa có thể được **yêu cầu** bởi các hàm (`using
[Logger]`), vừa được **triển khai** bởi các kiểu đóng vai trò là backend ghi nhật ký.
Xem **[Hệ thống ngữ cảnh](/vi/docs/language/context-system)**.

## Tính nhất quán (quy tắc mồ côi) {#coherence-orphan-rule}

Một triển khai `implement P for T` chỉ nhất quán nếu một trong hai điều sau đúng:
- Cog cung cấp triển khai đó định nghĩa giao thức `P`, hoặc
- Cog cung cấp triển khai đó định nghĩa kiểu `T`.

Việc hai cog cùng cung cấp một `implement P for T` sẽ khiến các lời gọi ở hạ nguồn
bị mơ hồ, đó chính là lý do quy tắc này tồn tại để ngăn chặn.

Các triển khai chồng lấn của cùng một giao thức cho cùng một kiểu cụ thể
mà không có `@specialize` bị từ chối với `error<E405>` ở chế độ `strict` mặc định.
Một triển khai mồ côi không chồng lấn hiện phát ra một cảnh báo
`[coherence]` nêu tên các cog liên quan và gợi ý một lớp bọc newtype:

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

Hãy viết mã như thể quy tắc mồ côi được thực thi nghiêm ngặt — lớp bọc
newtype là dạng đảm bảo tính khả chuyển.

## Giao thức đánh dấu {#marker-protocols}

Các giao thức không có phương thức dùng để truyền đạt một sự kiện cho bộ kiểm tra
kiểu. Từ `core/base/protocols.vr`:

```verum
type Send  is protocol {};                  // an toàn để di chuyển qua các luồng
type Sync  is protocol {};                  // an toàn để chia sẻ giữa các luồng
type Copy  is protocol extends Clone {};    // ngữ nghĩa sao chép tầm thường
type Sized is protocol {};                  // có kích thước xác định tĩnh
type Unpin is protocol {};                  // có thể di chuyển khi đang được ghim
```

Trình biên dịch tự động dẫn xuất các giao thức này ở nơi nó chứng minh được; bạn có thể
từ chối bằng `!Send`, `!Sync`, v.v.
