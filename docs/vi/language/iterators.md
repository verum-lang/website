---
sidebar_position: 24
title: "Bộ lặp"
description: "Giao thức Iterator, các bộ điều hợp lười, bộ kết thúc và các quy tắc tham chiếu quyết định số dấu sao cần dùng cho tham số closure."
locale: "vi"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/vi/docs/language/iterators"
---

# Bộ lặp {#iterators}

Bộ lặp (iterator) là bất kỳ kiểu nào đáp ứng phương thức `next`:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Mọi thứ còn lại trên trang này — các bộ điều hợp, bộ kết thúc, vòng lặp `for`, biểu thức tổng hợp (comprehension) — đều được xây dựng dựa trên một phương thức duy nhất đó. Bất kỳ kiểu nào triển khai phương thức này đều tự động có được toàn bộ bề mặt API thông qua các phương thức mặc định của giao thức.

## Bắt đầu nhanh {#quick-start}

Điều khiển một bộ bước có trạng thái trả về `Maybe` bằng `while let` cùng với một
vòng lặp `for` mượn qua `&List<Int>`:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## Khởi tạo bộ lặp {#getting-one}

Phương thức `iter()` trên một tập hợp tạo ra một bộ lặp thực hiện **mượn**:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // sinh ra &Int — xs không bị thay đổi
```

Điều này quan trọng hơn vẻ bề ngoài ban đầu, và mục về [tham chiếu](#references-and-how-many-stars) bên dưới là phần bạn nên đọc nếu một closure gặp lỗi kiểm tra kiểu.

## Bộ điều hợp lười và phương thức háo hức {#lazy-adapters-vs-eager-methods}

Verum cung cấp cả hai dạng, và sự khác biệt thể hiện rõ ngay trong kiểu:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — chưa tính toán gì cả
let b = xs.map(|x| x + 1);          // List<Int>   — đã tính toán và cấp phát bộ nhớ
```

`xs.iter().map(f)` tạo một bản ghi nhỏ giữ bộ lặp nguồn và closure. Chưa có phần tử nào được chạm tới. `xs.map(f)` duyệt qua danh sách ngay lập tức và trả về một danh sách mới.

Hãy chọn dạng lười (lazy) khi bạn định nối chuỗi các phép biến đổi — nó gộp toàn bộ chuỗi thành một lần duyệt duy nhất và không cấp phát bộ nhớ trung gian:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // một lần duyệt, không tạo List trung gian
```

Hãy chọn dạng háo hức (eager) khi bạn muốn nhận trực tiếp chính vùng chứa kết quả và không có chuỗi nào cần gộp. `xs.map(f)` diễn đạt rõ ràng ý định đó và bỏ qua lớp bộ điều hợp.

Một chuỗi bộ lặp không làm gì cho đến khi một **bộ kết thúc** (terminator) yêu cầu giá trị. `count`, `sum`, `fold`, `collect`, `any`, `for` — chính chúng là thứ dẫn động chuỗi. Nếu thiếu bộ kết thúc, chuỗi chỉ là một giá trị nằm yên trong biến.

## Tham chiếu và số lượng dấu sao {#references-and-how-many-stars}

`iter()` sinh ra `&T`, vì vậy `Self.Item` là `&Int` đối với `List<Int>`. Có hai quy tắc hệ quả, và cùng nhau chúng giải thích cho mọi dấu `*` bạn sẽ viết:

**Phép toán số học nhìn xuyên qua tham chiếu.** Một closure nhận `Self.Item` sẽ nhận `&Int`, và phép toán số học tự đọc giá trị bên trong:

```verum
xs.iter().map(|x| x + 1)      // x là &Int; x + 1 cho 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Vị từ (predicate) nhận tham chiếu tới phần tử**, sâu hơn một cấp. `filter`, `any`, `all`, `find`, và `position` được khai báo là `fn(&Self.Item) -> Bool`. Khi gọi trực tiếp trên `xs.iter()`, `Self.Item` là `&Int`, nên tham số của chúng có kiểu `&&Int` và phép so sánh cần cả hai dấu sao (trong khi sau `.map(|x| x + 1)`, `Self.Item` là `Int` thuộc quyền sở hữu, nên `.filter(|x| *x > 12)` chỉ cần một dấu sao):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | không phải `*n`, không phải `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

Quy tắc cần nhớ: **closure biến đổi nhận chính phần tử đó, còn closure vị từ nhận tham chiếu tới phần tử đó.** Nếu phép so sánh báo lỗi, hãy thêm một dấu sao; nếu vẫn báo lỗi, bạn đang ở phía biến đổi và nên bớt đi một dấu sao.

Dấu `*` tường minh luôn được phép dùng tại nơi bạn muốn lấy giá trị, và rất đáng viết khi biểu thức dày đặc:

```verum
xs.iter().map(|x| *x * *x)    // giống |x| x * x, nhưng dễ đọc hơn
```

**Việc in ra cũng nhìn xuyên qua tham chiếu.** Lấy phần tử ra từ `match` sẽ ràng buộc một `&Int`, và cả chuỗi định dạng f-string lẫn dấu `*` tường minh đều đọc giá trị thay vì địa chỉ phía sau nó:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Điều tương tự cũng đúng với phần tử kiểu bản ghi: `p.x` trên một `&Point` đã được ràng buộc sẽ đọc thẳng trường đó mà không cần dấu sao.

## Các bộ điều hợp {#adapters}

Mỗi bộ điều hợp trả về một bộ lặp lười mới. Tất cả chúng đều kết hợp được với nhau và với bất kỳ bộ kết thúc nào.

| Bộ điều hợp | Sinh ra |
|---|---|
| `map(f)` | kết quả áp dụng `f` lên từng phần tử |
| `filter(p)` | các phần tử thỏa mãn `p` — `p` nhận `&Item` |
| `filter_map(f)` | các phần tử mà `f` trả về `Maybe.Some` |
| `flat_map(f)` / `flatten()` | ánh xạ mỗi phần tử sang một bộ lặp rồi làm phẳng |
| `take(n)` | `n` phần tử đầu tiên |
| `skip(n)` | mọi phần tử sau `n` phần tử đầu tiên |
| `take_while(p)` | các phần tử cho đến lần đầu tiên `p` trả về sai |
| `skip_while(p)` | các phần tử tính từ lần đầu tiên `p` trả về sai trở đi |
| `step_by(n)` | mỗi phần tử thứ `n` |
| `enumerate()` | các cặp `(index, item)` |
| `zip(other)` | các cặp phần tử, dừng lại ở phía ngắn hơn |
| `chain(other)` | bộ lặp này, sau đó đến bộ lặp kia |
| `rev()` | duyệt từ cuối lên đầu — cần `DoubleEndedIterator` |
| `peekable()` | bổ sung `peek()` / `peek_mut()`, xem trước mà không tiêu thụ |
| `inspect(f)` | giữ nguyên phần tử, đồng thời gọi `f` trên từng phần tử |
| `dedup()` | các phần tử sau khi gộp các giá trị trùng lặp liên tiếp |
| `copied()` / `cloned()` | các giá trị sở hữu từ một bộ lặp sinh `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // độ dài nhỏ hơn trong hai độ dài
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Các bộ kết thúc {#terminators}

Mỗi bộ kết thúc tiêu thụ bộ lặp và tạo ra một giá trị.

| Bộ kết thúc | Trả về |
|---|---|
| `count()` | số lượng phần tử (`Int`) |
| `sum()` / `product()` | tổng / tích (`Self.Item`, không cần đối số kiểu; ngoài ra còn có `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | gập trái `f` qua các phần tử |
| `reduce(f)` | tương tự `fold`, khởi đầu bằng phần tử đầu tiên — `Maybe<Self.Item>` |
| `collect()` | một vùng chứa triển khai `FromIterator<Self.Item>` |
| `any(p)` / `all(p)` | `Bool`, có đoản mạch (short-circuiting) |
| `find(p)` / `position(p)` | phần tử khớp đầu tiên / chỉ số của nó — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | hai vùng chứa — các phần tử thỏa `p`, rồi đến phần còn lại |
| `for_each(f)` | không trả về gì; gọi `f` trên từng phần tử |

`collect` cần biết phải xây dựng kiểu gì. Hãy chú thích kiểu cho biến ràng buộc (`let doubled: List<Int> = ...collect();`) — hoặc chỉ định kiểu vùng chứa ngay tại lời gọi trong ngữ cảnh biểu thức như `print(...)`:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` tuân theo cùng quy tắc — hai vùng chứa kết quả của nó được chỉ định qua chú thích kiểu ở phép ràng buộc:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Vòng lặp for {#for-loops}

Vòng lặp `for` ràng buộc từng phần tử với kiểu `Item` đã khai báo của nó. Đối với một tập hợp, `IntoIterator.IntoIter` chỉ định bộ lặp tạo ra các phần tử đó. Trong mã tổng quát, phía gọi phải thiết lập đầy đủ các ràng buộc cho phần triển khai được chọn. Ví dụ, việc lặp qua `BTreeMapIter<K, V>` yêu cầu `K: Ord` và sinh ra `(&K, &V)`.

Vòng lặp trên một lát cắt dùng chung `&[T]` sinh ra `&T` trỏ vào vùng lưu trữ gốc. Vòng lặp trên `&mut [T]` cấp quyền ghi vào từng ô qua `&mut T`. Thoát vòng lặp sớm vẫn bảo toàn mọi phần tử trong chủ sở hữu của nó. Nếu bản thân một ô chứa một tham chiếu, vòng lặp dùng chung sẽ mượn ô đó dưới dạng `&&T`.

Đối với danh sách số nguyên, bộ lặp hỗ trợ các phép toán số học trên các phần tử.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Tự viết bộ lặp {#writing-your-own}

Chỉ cần triển khai `next`, toàn bộ bề mặt API còn lại sẽ tự động đi theo:

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

Một kiểu có thể duyệt ngược từ cuối lên sẽ triển khai `DoubleEndedIterator`, giao thức này `extends Iterator` và bổ sung `next_back`. Đó là thứ mà `rev()` yêu cầu.

## Hạn chế hiện tại {#current-limitation}

`rev()` khi được áp dụng **sau** một bộ điều hợp hiện chưa mang theo phép biến đổi của bộ điều hợp đó:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — phép map bị mất
```

`rev()` trên một bộ lặp chưa qua bộ điều hợp (hoặc được áp dụng **trước** `map`) hoạt động như kỳ vọng:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

Cùng hình thái này cũng ảnh hưởng đến bất kỳ `DoubleEndedIterator` nào do người dùng tự viết mà trong `next_back` có nối chuỗi một phương thức trực tiếp lên `next_back()` của bộ lặp bên trong. Ràng buộc kết quả trung gian vào một biến cục bộ có chú thích kiểu là cách khắc phục ổn định:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## Xem thêm {#see-also}

- **[Biểu thức tổng hợp (Comprehensions)](/vi/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}`, và `gen{...}`.
- **[Hàm sinh (Generator)](/vi/docs/language/functions#generator-functions)** — `fn*` và `async fn*` với `yield`.
- **[`core.collections`](/vi/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set`, và các phương thức bộ lặp trên tập hợp.
