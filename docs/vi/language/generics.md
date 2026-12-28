---
sidebar_position: 7
title: "Kiểu tổng quát (Generics)"
description: "Tham số kiểu, ràng buộc, HKT, kiểu tồn tại, chú thích loại (kind), đa hình ngữ cảnh, đa hình vũ trụ."
locale: "vi"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/vi/docs/language/generics"
---

# Kiểu tổng quát (Generics) {#generics}

Kiểu tổng quát trong Verum tham số hóa các thành phần theo **kiểu**, **giá trị tại thời điểm biên dịch**, **loại (kind)**, **ngữ cảnh**, và (hiếm khi) **cấp độ vũ trụ**. Trang này đi qua từng dạng thức đó.

## Bắt đầu nhanh {#quick-start}

Tham số hóa một bản ghi (`BoxPair<A, B>`) và một hàm có ràng buộc (`max_of<T: Ord>`)
được phân giải bằng đơn hình hóa với chi phí bằng không:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## Tổng quan các loại tham số {#parameter-kinds-at-a-glance}

| Loại tham số | Cú pháp | Thời điểm phân giải | Chi phí lúc chạy |
|---|---|---|---|
| **Kiểu** | `<T: Ord>` | Đơn hình hóa lúc biên dịch | 0 ns |
| **Giá trị meta / hằng** | `<N: meta USize>` | Hằng số lúc biên dịch | 0 ns |
| **Bậc cao hơn (HKT)** | `<F<_>: Functor>` | Hàm tạo kiểu lúc biên dịch | 0 ns |
| **Đa hình ngữ cảnh** | `<using C>` | Tập DI được kế thừa / truyền lan | 0–30 ns |
| **Hàm đa hình bậc 2** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | Lượng từ hóa bên trong kiểu hàm | Điều phối tại điểm gọi |
| **Cấp độ vũ trụ** | `<universe u>` | Phân tầng lúc biên dịch (chứng minh) | 0 ns (được xóa bỏ) |

## Tham số kiểu {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

Theo quy ước:

- `T`, `U`, `V` — các kiểu phần tử dùng chung.
- `K`, `V` — khóa / giá trị của bảng ánh xạ (map).
- `A`, `B`, `C` — hợp thành kiểu curry (functor, transducer).
- `E` — kiểu lỗi.
- `F<_>`, `G<_>` — hàm tạo kiểu (HKT).
- `I` — bộ lặp (iterator); `S` — luồng (stream).

Trình biên dịch không cưỡng chế các quy ước này; thư viện chuẩn tuân theo chúng.

## Đối số kiểu tường minh {#explicit-type-arguments}

Đặt các đối số kiểu tường minh ngay sau tên hàm. Một lời gọi cũng có thể suy diễn chúng từ đối tượng nhận (receiver), các đối số giá trị hoặc kiểu kết quả kỳ vọng.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

Trong lời gọi đầu tiên, `<Int>` cố định kiểu của toán hạng. Trong lời gọi thứ hai, hậu tố `_i16` xác định `Int16` xuyên qua phép đảo dấu. Hai giá trị lần lượt chiếm tám và hai byte, nên `widths()` trả về `10`. Hãy cung cấp đối số kiểu tường minh khi các ràng buộc sẵn có chưa đủ để xác định một tham số.

## Ràng buộc {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

Ngữ nghĩa:

- `T: Bound1 + Bound2` — giao (cả hai đều phải thỏa mãn).
- `T: !Bound` — ràng buộc **phủ định**. Kiểu này **không** được triển khai `Bound`.
- `T: Protocol<A, B>` — ràng buộc có tham số.
- `T: Protocol<Item = U>` — ràng buộc kèm phép gắn kiểu liên kết.
- `F: fn(Float) -> Float` yêu cầu một thực thể khả gọi (callable) nhận một `Float` và trả về một `Float`. Một hàm vi phân số học có thể dùng ràng buộc này để gọi đối số của nó tại hai điểm lân cận. Trình biên dịch kiểm tra số lượng đối số, kiểu tham số và kiểu kết quả tại điểm gọi. Cả một hàm có tên lẫn một closure bắt giữ giá trị cục bộ đều có thể đáp ứng cùng chữ ký này. Phía gọi kích hoạt bất kỳ dạng nào trong hai dạng bằng `f(x)`.

Ràng buộc khả gọi có tính định hướng: một hàm đồng bộ có thể đáp ứng một yêu cầu cho phép gọi bất đồng bộ, trong khi một hàm bất đồng bộ không thể đáp ứng một yêu cầu chỉ cho phép đồng bộ. Các tham số khả gọi lồng nhau được kiểm tra theo chiều nghịch biến (contravariant) và kết quả khả gọi theo chiều hiệp biến (covariant); các thành phần khác giữ nguyên danh tính kiểu chính xác và các yêu cầu ngữ cảnh. Ngược lại, `where F = fn(A) -> B` là một đẳng thức kiểu chính xác, không phải một phạm vi cho phép khả gọi. Cả bộ kiểm tra mã nguồn lẫn các khai báo lưu trữ được giữ lại đều bảo toàn sự phân biệt này.

Một giao thức có thể đặt ràng buộc khả gọi lên một trong các tham số kiểu của chính nó. Chẳng hạn, `Family<A, R: fn(A, A) -> Bool>` chấp nhận `fn(Int, Int) -> Bool` cho `R` khi `A` là `Int`. Các bản triển khai và các kiểu giao thức động đều kiểm tra cùng ràng buộc khả gọi đó. Một tham số thứ hai có kiểu `Bool`, một kết quả `Int`, hoặc một thực thể khả gọi bất đồng bộ đều thất bại trong ví dụ này. Một bản triển khai tổng quát có thể cung cấp ràng buộc khả gọi phù hợp của riêng nó.

### Ràng buộc kiểu liên kết {#associated-type-bounds}

Ràng buộc kiểu liên kết của một giao thức:

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### Triển khai có điều kiện {#conditional-implementations}

Bản thân các phần triển khai cũng có thể mang tính tổng quát theo các ràng buộc:

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` triển khai `Display` **chỉ khi** `T` cũng triển khai `Display`.

### Điều phối theo từng thể hiện hóa {#per-instantiation-dispatch}

Khi một khối `implement` nội tại ghim một hoặc nhiều tham số kiểu vào một kiểu cụ thể, các phương thức định nghĩa trong đó **chỉ** khả dụng trên các thể hiện hóa khớp đúng. Đây là cách `core.sys.mmio` mô hình hóa các kiểu có gắn thẻ quyền truy cập như `MmioRegister<T, MODE>` (và `VerifiedRegister<T, MODE>`):

```verum
// `read` chỉ tồn tại khi MODE = ReadOnly / ReadWrite / WriteOneToClear.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` chỉ tồn tại khi MODE = WriteOnly / ReadWrite / …
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly có `read`
    status.write(0x0001);        // ✗ E400 khi kiểm tra kiểu — ReadOnly không có `write`
}
```

Phép đối khớp sử dụng toàn bộ kiểu đối tượng nhận của phần triển khai được chọn:

- Các tham số của phần triển khai được suy diễn từ đối tượng nhận và phải thỏa mãn các ràng buộc đã khai báo của chúng. Những lần xuất hiện lặp lại của cùng một tham số phải thống nhất với nhau.
- Các đối số cụ thể và lồng nhau giữ nguyên danh tính khai báo, quyền tham chiếu và ràng buộc khả gọi của chúng. Bí danh (alias) được phân giải về đích khai báo của chúng.
- Các đối số giá trị giữ nguyên loại vô hướng và miền đã khai báo của chúng. Các vị từ tinh chỉnh phải mô tả cùng tập giá trị được phép theo cả hai chiều.
- Các biến suy diễn thông thường tại điểm gọi có thể được suy diễn. Một tham số được lượng từ hóa phổ quát của phía gọi vẫn giữ nguyên danh tính và không thể bị chuyên biệt hóa bởi một phần triển khai ứng viên.

Các tham số phương thức được suy diễn từ lời gọi phương thức đó một cách độc lập với các tham số đối tượng nhận của phần triển khai.

## Mệnh đề where {#where-clauses}

Khi các ràng buộc trở nên phức tạp, hãy chuyển chúng sang `where`:

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // ràng buộc kiểu liên kết
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

Bốn dạng mệnh đề xếp chồng được trên một hàm — hai dạng dưới `where` (ràng buộc / meta) và hai mệnh đề khế ước (từ khóa trần, cộng thêm `where ensures` cho hậu điều kiện):

- `where T: Bound` — các ràng buộc tổng quát (sau từ khóa `where`).
- `where meta <expr>` — các vị từ thời điểm biên dịch trên tham số tổng quát.
- `requires <expr>` — mệnh đề tiền điều kiện. Viết trần trên dòng chữ ký riêng; nhiều vị từ có thể ngăn cách bằng dấu phẩy (`requires a, b`) hoặc lặp lại từ khóa `requires`.
- `ensures <expr>` — mệnh đề hậu điều kiện. Viết trần (`ensures p, q` hoặc lặp lại các mệnh đề `ensures`), hoặc viết với `where ensures <expr>` (các mục `ensures` ngăn cách bằng dấu phẩy).

Dạng `where requires` **không** phân tích cú pháp được — luôn viết tiền điều kiện bằng từ khóa trần `requires`.

Xem [language/functions](/vi/docs/language/functions#contracts) và [verification → contracts](/vi/docs/verification/contracts) để biết đầy đủ văn phạm.

## Tham số meta {#meta-parameters}

Một **tham số meta** là giá trị tại thời điểm biên dịch tham gia vào danh tính kiểu. Hãy viết `N: meta Int` để khai báo một tham số giá trị có kiểu mang `Int`. Tham số kiểu và tham số giá trị chiếm các vị trí khai báo riêng; một giá trị không thể thay cho một đối số kiểu, và một kiểu không thể thay cho một đối số giá trị.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

Mỗi lời gọi thể hiện hóa tham số của chính hàm đó. Trong `inferred_call`, `Cell<7>` xác định `N`; trong `forward`, kết quả giữ lại `M` của phía gọi. `Cell<1>` và `Cell<2>` là các kiểu khác nhau. Hai tham số được khai báo độc lập không trở nên bằng nhau chỉ vì cả hai đều có kiểu mang `Int` hoặc trùng tên.

Một mảng kích thước cố định có thể mang một tham số giá trị ở phần độ dài của nó. Với tham số `bytes: &mut [Byte; N]`, một lời gọi có mảng 12 byte có thể truyền `<12>` tường minh hoặc để đối số tự xác định `N`. Truyền `<16>` cho mảng đó sẽ gây ra lỗi không khớp độ dài.

### Miền giá trị {#value-domains}

Một kiểu tinh chỉnh giới hạn những giá trị nào có thể được truyền vào:

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

Danh tính và miền là hai nghĩa vụ tách biệt:

- Một hằng số phải thỏa mãn phần tinh chỉnh đã khai báo. `Extent<-1>` bị từ chối.
- Miền đã khai báo của một đối số ký hiệu phải suy ra được miền được yêu cầu. Ở đây `M > 0` và `M >= 7` đều chứng lập được `M >= 0`. Một `M: meta Int` không có ràng buộc không thể được dùng làm đối số của `Extent<M>`.
- Các đối số hàm tường minh và suy diễn đều phải thỏa mãn cùng một miền. Phép suy diễn không miễn trừ cho phần tinh chỉnh. Bí danh bảo toàn các nghĩa vụ này.

Một miền meta nội tuyến có thể nêu tên tham số của nó một cách tường minh. Trong `N: meta USize {N > 0}`, `N`, `it` và `self` đều chỉ cùng giá trị đó. Ràng buộc vẫn gắn liền với khai báo của nó xuyên qua các lệnh nhập, lời gọi hàm và phạm vi triển khai; phía gọi có thể dùng một tên tham số khác. Một phần tinh chỉnh kế thừa từ bí danh kiểu vẫn giữ ràng buộc tên của chính bí danh đó. Một bộ ràng buộc tinh chỉnh tường minh chỉ ràng buộc duy nhất tên đã khai báo của nó.

Kiểm tra miền ký hiệu hỗ trợ các tổ hợp boolean của phép so sánh giữa các tham số số nguyên nguyên thủy và các hằng số nguyên được biểu diễn chính xác trong phạm vi của kiểu mang. Các vị từ không xác định và các biểu thức không được hỗ trợ sẽ bị từ chối; văn bản vị từ giống hệt nhau tự thân không phải là một chứng minh.

### Kiểu tổng quát hằng (Const generics) {#const-generics}

Cách viết cũ `const N: Int` cũng khai báo một tham số giá trị. Hãy ưu tiên `N: meta Int` trong mã mới; `const` được giữ lại cho các khai báo sẵn có.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### Biểu thức hằng ở vị trí tổng quát {#const-expressions-in-generic-positions}

Phép số học đóng như `2 + 3` được lượng giá trước khi kiểm tra một đối số giá trị. Việc truyền một tham số sẵn có bảo toàn danh tính của tham số đó. Phép số học chỉ số ký hiệu tổng quát không được biểu diễn: `Extent<N + 1>` và `Extent<N - 1>` bị từ chối, kể cả khi kết quả của chúng sẽ thỏa mãn miền yêu cầu. Chúng không thể bị âm thầm coi như `Extent<N>`.

Các họ kiểu liên kết cũng hỗ trợ tham số giá trị (`meta Int`, `meta Bool`,
miền giá trị tinh chỉnh, và telescope kiểu/giá trị hỗn hợp) với danh tính
kiểu mang thuộc sở hữu khai báo và kiểm tra miền; xem
**[Giao thức → Kiểu liên kết tổng quát](/vi/docs/language/protocols#generic-associated-types-gats)**.

### Ranh giới thực thi và thư viện {#runtime-and-library-boundaries}

VBC (mã byte Verum) bảo toàn các tham số giá trị thuộc sở hữu khai báo xuyên suốt chữ ký hàm, lời gọi và quá trình tuần tự hóa mã byte. Đối số tường minh, suy diễn từ đối số định danh và chuyển tiếp từ một hàm tổng quát khác đều dùng chung các khe chứng nhân (witness slot). Các tham số cục bộ của một phương thức vẫn tách biệt với các tham số của đối tượng nhận, kể cả khi chúng trùng tên.

VBC lưu trữ đối số giá trị nguyên trong một khe có dấu 64-bit. Khai báo cung cấp kiểu số nguyên. Do đó một chiều `USize` được suy diễn vẫn giữ miền không dấu của nó khi một phương thức chuyển tiếp nó. Một giá trị phải vừa vặn trong cả kiểu đã khai báo lẫn khe lưu trữ. Chẳng hạn, `UInt8` có thể mang giá trị 255, trong khi các giá trị `UInt64` vượt quá 9,223,372,036,854,775,807 vượt quá giới hạn khe.

Bộ kiểm tra mã nguồn hiện từ chối một đối số tường minh như `7_u8` trong một lời gọi tự do với `N: meta UInt8`. Suy diễn từ một đối tượng nhận định danh hoạt động bình thường với các chiều ma trận `USize` dương.

Siêu dữ liệu thư viện phải giữ lại các tham số giá trị và miền của khai báo. Các kiểu thời điểm thực thi đã bị xóa không thể chứng lập những bảo đảm đó. Hãy biên dịch lại các thư viện có siêu dữ liệu thiếu khai báo nguồn thay vì dựa vào tên tham số suy diễn hoặc một kiểu thay thế không có ràng buộc.

## Kiểu bậc cao (HKT) {#higher-kinded-types-hkt}

Các hàm tạo kiểu — những kiểu nhận vào các kiểu khác — là thực thể hạng nhất:

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` là một hàm tạo kiểu có loại `Type -> Type`. `F<A>` áp dụng nó.

### Chú thích loại tường minh {#explicit-kind-annotations}

Hai cú pháp tương đương:

```verum
// Dạng giữ chỗ (placeholder):
type Functor<F<_>> is protocol { ... };

// Dạng chú thích loại (kind-annotation):
type Functor<F: Type -> Type> is protocol { ... };
```

Các loại bậc cao hơn:

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## Kiểu tồn tại {#existential-types}

Ẩn kiểu cụ thể đằng sau các ràng buộc giao thức:

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

Phía gọi chỉ thấy "*một* bộ lặp nào đó của `Int`" — họ có thể lặp qua nó, nhưng không biết kiểu cụ thể là gì. Ba khái niệm liên quan nhưng tách biệt:

- `some I: P` (ở vị trí trả về) — chính là kiểu tồn tại: hàm này ẩn một kiểu cụ thể đằng sau ràng buộc `P`, do hàm lựa chọn và mờ đục đối với phía gọi.
- Một ràng buộc tổng quát thông thường, `<T: P>` (ở vị trí tham số) — phía gọi chọn kiểu cụ thể; hàm được đơn hình hóa (monomorphised) theo từng kiểu, giống như [Điều phối tĩnh và động](/vi/docs/language/protocols#static-vs-dynamic-dispatch). Tham số tường minh `<T: P>` là phong cách chuẩn tắc, đồng thời văn phạm cũng chấp nhận các kiểu giao thức tĩnh được viết là `implement P` (hoặc bí danh theo ngữ cảnh `impl P`).
- `dyn T` — đa hình thời điểm thực thi qua bảng ảo (vtable); kém hiệu quả hơn nhưng dùng được cho các tập hợp dị biệt.

Bí danh kiểu tồn tại:

```verum
type Plugin is some P: PluginInterface;
```

Xem [language/types](/vi/docs/language/types#existential-opaque-types).

## Hàm ở cấp độ kiểu {#type-level-functions}

Tính toán kiểu từ các kiểu khác tại thời điểm biên dịch:

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

Vế phải là một biểu thức kiểu sử dụng các tham số; không có thân hàm nào để chạy — trình biên dịch thay thế trực tiếp khi thể hiện hóa.

## Tham số ngữ cảnh {#context-parameters}

Một hàm có thể trừu tượng hóa *ngữ cảnh nào* nó sử dụng:

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// Phía gọi chuyên biệt hóa:
forward<Kafka>(msg);
forward<Redis>(msg);
```

Đa hình ngữ cảnh cho phép bạn viết các bộ tổ hợp bậc cao **lan truyền** ngữ cảnh từ hàm gọi lại (callback) ra phía gọi:

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // phía gọi cũng phải cung cấp C
{
    items.iter().map(f).collect()
}
```

## Đa hình bậc 2 {#rank-2-polymorphism}

Một trường có kiểu `fn<R>(...)` giữ một hàm hoạt động với mọi `R`. Mỗi lời gọi tự cung cấp kiểu bộ tích lũy của riêng nó. Trường này có thể giữ nguyên cùng các giá trị đã bắt giữ xuyên suốt các lời gọi đó.

Một hàm bậc 2 đồng bộ có thể được truyền theo giá trị vào một tham số chấp nhận `async fn<R>` có cùng kiểu đối số, kiểu kết quả và yêu cầu ngữ cảnh. Một tham số khai báo với `fn<R>` đòi hỏi một hàm đồng bộ.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

Cả hai lời gọi đều tiêu thụ các phần tử số nguyên. Bộ rút gọn thứ nhất cộng chúng vào một bộ tích lũy số nguyên. Bộ thứ hai cập nhật một giá trị Boolean khi một phần tử bằng bảy. Việc gán một hàm đã chuyên biệt hóa cho bộ tích lũy số nguyên vào `step` sẽ thất bại vì trường này cũng phải chấp nhận các kiểu bộ tích lũy khác.

Tên `R` nằm trong phạm vi bên trong kiểu hàm của trường. Khi khởi tạo trường, tham số closure `sink` nhận kiểu của nó từ khai báo đó.

Trong các chữ ký định lý phụ thuộc được kiểm tra theo `verum-source-pi-id/1`, một kiểu hàm bậc 2 cũng có thể lượng từ hóa thuần túy trên các tham số meta với danh sách tham số giá trị rỗng — chẳng hạn `fn<i: meta X>() -> E(w(r(i)), w(i))` — mà không cần tham số thời điểm thực thi giả. Phép áp dụng hạng tử tường minh (`law(j)`) thể hiện hóa tham số meta bị ràng buộc và khai triển thành cùng một tích phụ thuộc như `forall i: X. ...` dưới cơ chế phát lại chứng minh gốc; xem [Hồ sơ kiểm chứng hệ tri thức](/vi/docs/verification/knowledge-systems#exact-verum-source-profile).

## Tham số vòng đời / vùng {#lifetime-region-parameters}

Văn phạm chấp nhận một vòng đời (lifetime) ở bất cứ nơi nào có thể xuất hiện tham số kiểu, nên đoạn mã sau phân tích cú pháp hợp lệ:

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**Nó không ràng buộc điều gì cả.** Các chú thích vòng đời được phân tích cú pháp rồi loại bỏ: `&'static Text` và `&Text` được kiểm tra giống hệt nhau, và một chữ ký có các chú thích mâu thuẫn nhau vẫn được chấp nhận y hệt một chữ ký có các chú thích nhất quán. An toàn tham chiếu trong Verum đến từ CBGR và phân tích thoát (escape analysis) vốn đọc trực tiếp mã nguồn — không đến từ các chú thích.

Chỉ nên viết chúng như tài liệu minh họa, nếu thực sự cần viết, và đừng bao giờ coi đó là một khẳng định mà trình biên dịch sẽ ràng buộc bạn. *Suy diễn* vùng mới là nơi nắm giữ bảo đảm an toàn; xem [Tham chiếu](/vi/docs/language/references).

## Đa hình vũ trụ {#universe-polymorphism}

Các vũ trụ (universe) phân biệt các kiểu với những vũ trụ chứa chúng. Tham số cấp độ tường minh đòi hỏi thiết lập hệ thống kiểu của dự án:

```toml
[types]
universe_polymorphism = true
```

Một hàm tự do có thể bảo toàn vũ trụ của một giá trị cấp độ kiểu:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

Cách viết thay thế khai báo cùng một loại tham số cấp độ:

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

Mỗi lời gọi thể hiện hóa `u` một cách độc lập; khi kiểm tra thân hàm thì giữ `u` cố định (rigid). Một tham số cấp độ không phải là tham số kiểu thông thường cũng không phải giá trị thời điểm thực thi. Các ràng buộc hình thành vũ trụ như `A: Type(u)` và các chữ ký bậc cao hơn mang vũ trụ hiện không được chấp nhận. Đối với đa hình giá trị thông thường, hãy dùng `fn identity<A>(value: A) -> A { value }`.

Xem [vũ trụ](/vi/docs/language/universes) để biết phân cấp vũ trụ, chữ ký được nhập, suy diễn cấp độ có kiểm tra và các giới hạn của nó.

## Giá trị mặc định trên tham số tổng quát {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

Giá trị mặc định được dùng khi phía gọi bỏ qua đối số kiểu (lưu ý rằng
bản thân `core.collections.Map<K, V>` nhận hai tham số kiểu và sử dụng
`DefaultHasher`):

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H mặc định là DefaultHasher

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H được chỉ định tường minh là CustomHasher
```

Một giá trị mặc định đứng sau có thể sử dụng các đối số kiểu đứng trước. Ví dụ, với `Packet<A, B = Boxed<A>, C = B>`, việc viết `Packet<Int>` gán cho cả `B` lẫn `C` kiểu `Boxed<Int>`. Viết `Packet<Int, Bool>` gán cho `C` kiểu `Bool`.

Một giá trị mặc định như `V = S.Item` chọn `Item` thông qua ràng buộc giao thức được khai báo trên `S`. Điều này cũng đúng ngay cả khi kiểu cụ thể triển khai một giao thức khác cũng có kiểu liên kết tên là `Item`.

## Tính nhất quán và quy tắc mồ côi {#coherence-and-orphan-rules}

`implement P for T` chỉ nhất quán khi *hoặc*:

- `T` được định nghĩa trong `cog` hiện tại, *hoặc*
- `P` được định nghĩa trong `cog` hiện tại.

Đây là **quy tắc mồ côi** (orphan rule): nó ngăn hai `cog` khác nhau cùng triển khai một giao thức cho cùng một kiểu bên ngoài theo những cách không tương thích.

Các vi phạm hiện được báo cáo dưới dạng cảnh báo `[coherence]` thay vì bị từ chối — mã vẫn biên dịch và chạy được. Xem [Giao thức → Tính nhất quán](/vi/docs/language/protocols#coherence-orphan-rule) để biết chẩn đoán và cách viết thay thế.

Phân cấp chuyên biệt hóa cho phép các khối triển khai *cụ thể hơn* ghi đè lên các khối *tổng quát hơn*:

```verum
implement<T: Display> MyProto for T { ... }          // khối implement tổng quát
@specialize
implement MyProto for Text { ... }                    // thắng khi T = Text
```

Xem [language/protocols](/vi/docs/language/protocols#specialisation).

## Những điểm dễ nhầm lẫn khi đồng nhất kiểu tổng quát {#generic-unification-gotchas}

### `T: U` thay vì `T = U` {#t-u-instead-of-t-u}

`T: U` là một ràng buộc (*T triển khai U*). `T = U` là một ràng buộc đẳng thức (*T là chính kiểu U*). Chúng trông tương tự nhưng làm những việc khác nhau:

```verum
where T: Into<U>     // T có thể được chuyển đổi sang U
where T = U          // T chính xác là U (hạn chế chặt)
```

### Phương sai {#variance}

Verum không phơi bày chú thích phương sai (variance) trên các tham số kiểu. Quan hệ kiểu con giữa `Container<T>` và `Container<U>` đòi hỏi `T = U`, ngoại trừ một số ít kiểu trong thư viện chuẩn (`&T` hiệp biến theo `T`, `fn(T) -> U` nghịch biến theo `T` + hiệp biến theo `U`). Điều này giữ cho hệ thống kiểu đơn giản; đánh đổi lại là đôi khi bạn cần một vài phép chuyển đổi tường minh mà nếu khác đi đã có sẵn miễn phí.

### Độ sâu suy diễn kiểu {#type-inference-depth}

Các kiểu tổng quát lồng sâu có thể làm đình trệ quá trình suy diễn. Hãy chú thích các kiểu trung gian khi bộ giải báo lỗi:

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## Xem thêm {#see-also}

- **[Kiểu dữ liệu](/vi/docs/language/types)** — văn phạm của kiểu.
- **[Giao thức](/vi/docs/language/protocols)** — kiểu liên kết, GAT.
- **[Kiểu phụ thuộc](/vi/docs/language/dependent-types)** — Σ / Π / đường dẫn.
- **[Kiểu quyền năng](/vi/docs/language/capability-types)** — `T with [...]`.
- **[Kiểu tinh chỉnh](/vi/docs/language/refinement-types)** — tinh chỉnh trên các tham số.
