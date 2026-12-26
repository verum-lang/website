---
sidebar_position: 29
title: Đồng mẫu & Đồng quy nạp
description: "Cấu trúc dữ liệu vô hạn thông qua quan sát — `cofix`, thân đồng mẫu và tính sinh sản."
locale: "vi"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/vi/docs/language/copatterns"
---

# Đồng mẫu & Đồng quy nạp {#copatterns-coinduction}

Hầu hết dữ liệu trong Verum đều mang tính **quy nạp (inductive)**: được xây dựng bởi các hàm tạo, được tiêu thụ bởi
khớp mẫu. Danh sách là `Nil | Cons(head, tail)`; bạn xây dựng chúng
từ dưới lên và giải cấu trúc từ trên xuống.

Dữ liệu đồng quy nạp (coinductive) thì ngược lại: **được xây dựng bởi các phép quan sát, được tiêu thụ
từng bước một, và có khả năng vô hạn**. Một `Stream<Int>` không phải là một
danh sách hữu hạn các số nguyên — đó là một lời hứa trả lời, với mọi số tự nhiên
*n*, câu hỏi "phần tử thứ n là gì?".

Cú pháp của Verum cho điều này là bổ từ hàm `cofix` đi kèm với một
**thân đồng mẫu (copattern body)**.

## Hình thái cơ bản {#the-basic-shape}

Định nghĩa quy nạp, để đối chiếu:

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

Đồng quy nạp — một `Stream<T>` được định nghĩa bởi các phép quan sát `.head` và
`.tail`:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

Mỗi nhánh trả lời một phép quan sát. Toàn bộ giá trị chính là *hàm
quan sát*: hỏi `.head`, nhận được `n`; hỏi `.tail`, nhận được phần tiếp nối.

Luồng kết quả mang tính lười biếng (lazy) — không có tính toán nào diễn ra cho đến khi một phép quan sát
được kích hoạt. `nats_from(0).tail().tail().head()` lượng giá thành `2` mà không cần
dựng một danh sách vô hạn.

## Văn phạm {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

Dạng thân này *chỉ* hợp lệ trên các hàm được đánh dấu `cofix`. Mỗi nhánh ghép đôi
một **phép quan sát** — một `.name` tham chiếu tới một phương thức giao thức — với
biểu thức cần trả về khi phép quan sát đó được kích hoạt.

## Tính sinh sản {#productivity}

Để một `cofix fn` được xác định hợp lệ, mọi phép quan sát đều phải **tạo ra
tiến triển** — nó phải sinh ra *một thứ gì đó* trước khi đệ quy. Kiểm tra
tính sinh sản (productivity) dựa trên cấu trúc:

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // tiến triển: trả về 1
    .tail => ones(),            // gọi đuôi vào chính nó, nhưng .head đã được phục vụ
}
```

Một định nghĩa đệ quy trong `.head` mà không có hàm tạo che chắn
được thiết kế để bị từ chối:

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // không có tiến triển
    .tail => bad(),
}
```

Đây là đối ngẫu của phép kiểm tra dừng (termination check) trong quy nạp: quy nạp đòi hỏi
đầu vào co lại; đồng quy nạp đòi hỏi đầu ra tăng lên.

:::warning{title="Giới hạn suy luận kiểu cho đồng mẫu"}
Bộ phân tích cú pháp chấp nhận các hàm `cofix` với thân đồng mẫu và trình biên dịch
đã nối kết bộ kiểm tra tính sinh sản cấu trúc (`check_cofix_productivity`), nhưng suy luận kiểu
cho biểu thức `copattern body` hiện chưa hoàn chỉnh và báo lỗi
`Type inference for expression kind 'copattern body' requires additional context`
cho cả các định nghĩa sinh sản lẫn không sinh sản trước khi bước kiểm tra tính sinh sản
kịp chạy.
:::

## Giao thức và kiểu đồng quy nạp {#coinductive-protocols}

Giao thức mà một hàm `cofix` đáp ứng có thể được khai báo như một giao thức thông thường:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

Ngữ pháp cũng cung cấp các định nghĩa kiểu `coinductive` và `codata` chuyên biệt (`coinductive_def`) để khai báo kiểu trực tiếp bằng các phép quan sát của chúng (dưới dạng các hàm hủy phương thức hoặc các trường bản ghi):

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// Cách viết dạng bản ghi (`codata` là định danh theo ngữ cảnh):
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

Bất kỳ giao thức hoặc kiểu đồng quy nạp nào có các phép quan sát trả về chính kiểu đó (hoặc một kiểu đồng quy nạp khác) đều được chấp nhận làm đích cho `cofix`.

## Ví dụ minh họa: Dãy số Hamming {#worked-example-hamming-numbers}

Dãy Hamming (các số có dạng 2^i · 3^j · 5^k) là một
định nghĩa đồng quy nạp kinh điển trong sách giáo khoa.

:::caution{title="Định nghĩa đồng quy nạp mang tính minh họa"}
`merge3` và `map_stream` là các bộ tổ hợp luồng do người dùng tự định nghĩa chứ không phải
các hàm xuất khẩu từ `core/` (`map_stream` và `take` được trình bày ở mục tiếp theo;
`core.async.stream` cung cấp một kiểu `Stream` bất đồng bộ không liên quan). Thân đồng mẫu
cũng chịu giới hạn suy luận kiểu đã nêu ở trên, vì vậy hãy xem
định nghĩa này như phần minh họa cho hình thái đồng mẫu hơn là một đoạn mã
có thể chạy trực tiếp.
:::

```verum
// Hình thái đồng mẫu minh họa (phụ thuộc vào `merge3` và `map_stream` do người dùng
// định nghĩa, và chịu giới hạn suy luận đồng mẫu nêu trên).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## Các bộ tổ hợp: `take`, `zip`, `map_stream` {#combinators-take-zip-mapstream}

Một thư viện đồng quy nạp trông rất quen thuộc:

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` là một hàm thông thường (quy nạp): nó bóc tách một tiền tố hữu hạn ra khỏi
luồng. Bạn tiêu thụ một giá trị đồng quy nạp bằng đệ quy quy nạp và
tạo ra nó bằng đệ quy đồng quy nạp — hai cơ chế này không bao giờ trộn lẫn trên cùng một
phía của định nghĩa.

## Chứng minh song mô phỏng {#bisimulation-proofs}

Chứng minh hai luồng bằng nhau đòi hỏi phép song mô phỏng (bisimulation): sự trùng khớp trên `.head`, và một
quan hệ song mô phỏng trên hai phép quan sát `.tail`. Mặc dù hệ thống con kiểm chứng
có bao gồm bộ kiểm tra song mô phỏng đồng quy nạp nội bộ
(`CoinductiveChecker`), `bisimulation` không phải là một chiến thuật bề mặt trong
`grammar/verum.ebnf` — việc viết `proof by bisimulation` trong mã nguồn Verum sẽ bị
bộ phân tích bước chứng minh từ chối.

Xem [verification/cubical-hott](/vi/docs/verification/cubical-hott) để biết về
đẳng thức đường đi và chiến thuật `cubical`.

## `cofix` và `async` {#cofix-and-async}

`cofix` kết hợp được với `async`. Một hàm bất đồng bộ đồng quy nạp tạo ra
một `Stream` mà các phép quan sát của nó thực hiện I/O:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

Mỗi phép quan sát thực hiện một lần đọc trên bus; luồng là vô hạn cho đến khi
bus bên dưới gặp lỗi.

## Mối quan hệ với hàm sinh (`fn*`) {#relationship-with-generators-fn}

Hàm sinh (`fn*`) là phiên bản mang tính mệnh lệnh tương ứng. Một hàm sinh dùng
`yield` để tạo ra từng giá trị từng bước một, nhưng hình thái của nó là một
**hàm** trả quyền điều khiển về cho bên gọi tại mỗi điểm `yield`.
Một định nghĩa `cofix` lại là **dữ liệu**: một đối tượng trả lời các phép quan sát theo
yêu cầu.

| Tính năng                         | Hàm sinh `fn*`         | Luồng `cofix`         |
|-----------------------------------|------------------------|-----------------------|
| Hình thái                         | mệnh lệnh với `yield`  | dựa trên quan sát     |
| Giao thức yêu cầu                 | `Iterator`             | do người dùng định nghĩa |
| Kết quả tự nhiên                  | `Iterator<T>`          | kiểu đồng quy nạp     |
| Chứng minh song mô phỏng          | gián tiếp              | trực tiếp qua `cofix` |
| Kết hợp với `async`               | có                     | có                    |

Hãy dùng hàm sinh cho các bộ sinh nặng về luồng điều khiển; hãy dùng `cofix` cho
các giá trị vô hạn nặng về luồng dữ liệu.

## Xem thêm {#see-also}

- **[Mẫu](/vi/docs/language/patterns)** — dành cho giải cấu trúc **quy nạp**.
- **[Hàm → bộ sinh](/vi/docs/language/functions#generator-functions)**.
- **[DSL chứng minh](/vi/docs/language/proof-dsl)** — chứng minh có cấu trúc và các chiến thuật bề mặt.
- **[verification/cubical-hott](/vi/docs/verification/cubical-hott)**.
