---
sidebar_position: 26
title: Biểu thức gộp
description: "Biểu thức gộp danh sách, luồng, ánh xạ, tập hợp và bộ sinh với cú pháp mệnh đề thống nhất."
locale: "vi"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/vi/docs/language/comprehensions"
---

# Biểu thức gộp {#comprehensions}

Verum có năm dạng biểu thức gộp (comprehension), tất cả đều dùng chung một
văn phạm mệnh đề. Điểm duy nhất khác biệt là **bộ chứa (container)** — tức giá
trị mà biểu thức tạo ra.

| Dạng                              | Cú pháp                                | Kiểu kết quả        |
|-----------------------------------|----------------------------------------|---------------------|
| Biểu thức gộp danh sách           | `[expr for p in iter …]`               | `List<T>`           |
| Biểu thức gộp luồng               | `stream[expr for p in iter …]`         | `Stream<T>`         |
| Biểu thức gộp ánh xạ              | `{key: val for p in iter …}`           | `Map<K, V>`         |
| Biểu thức gộp tập hợp             | `set{expr for p in iter …}`            | `Set<T>`            |
| Biểu thức bộ sinh                 | `gen{expr for p in iter …}`            | kiểu tồn tại `Iterator<T>` (`some I: Iterator<Item = T>`) |

Văn phạm mệnh đề được dùng chung:

```text
for pattern in iterable         // rút các phần tử
let pattern [: Type] = expr     // gắn kết giá trị trung gian
if condition                    // lọc
```

Số lượng mệnh đề bất kỳ có thể nối tiếp nhau, theo bất kỳ thứ tự nào, sau mệnh đề `for` đầu tiên.

Một danh sách háo hức (eager list), mảng cố định, ánh xạ hoặc tập hợp có thể lưu trữ các tham chiếu. Mỗi tham chiếu giữ nguyên thời gian sống của vùng nhớ mà nó trỏ tới, kể cả khi mệnh đề `let` gán cho nó một tên mới. Một hàm có thể trả về các tham chiếu vào một lát cắt (slice) đầu vào miễn là bên gọi vẫn giữ lát cắt đó còn sống. Một tham chiếu tới biến cục bộ hoặc tới giá trị theo từng vòng lặp sẽ hết hạn khi chủ sở hữu của nó rời khỏi phạm vi.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## Danh sách — `[expr for ... ]` {#lists-expr-for}

Biểu thức gộp danh sách được lượng giá háo hức (eagerly). Kết quả mặc định của nó là `List<T>`. Khi kiểu kỳ vọng là một mảng cố định, một dải nửa mở không qua bộ lọc có thể xác lập độ dài chính xác của mảng. Ví dụ, `let sequence: [Int; 3] = [i for i in 1..4];` lưu trữ 1, 2 và 3. Dải `0..N` cũng khớp với `[T; N]` khi `N` là cùng một tham số hằng. Cận chạy (run-time bound) hoặc bộ lọc không thể xác lập độ dài mảng.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

Trình biên dịch hợp nhất kiểu của biểu thức để xác định kiểu phần tử;
hãy chú thích kiểu cho gắn kết đích để giải nhập nhằng nếu suy luận kiểu thất bại.

## Luồng — `stream[expr for ...]` {#streams-stream-expr-for}

Cú pháp gộp lười biếng (lazy), theo cơ chế kéo (cũng chấp nhận `yield` tường minh, như trong `stream[yield n for n in source]`). Biểu thức kiểm tra kiểu thành `Stream<T>`.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="Giới hạn hiện tại đối với biểu thức gộp stream[...]"}
Trong trình kiểm tra kiểu hiện tại, biểu thức gộp `stream[...]` tạo ra kiểu tổng quát `Stream<T>`, vốn chưa trực tiếp phơi bày các bộ tổ hợp `StreamExt` (`take`, `collect`, `next`, …) hay triển khai `Iterator`:

- Gọi `.collect()`, `.take()`, hoặc `.next()` trên một giá trị `stream[...]` bị từ chối với lỗi `error<E400>: no method named ... found for type 'Stream<Int>'`.
- Lặp qua một giá trị `stream[...]` bằng `for` bị từ chối với lỗi `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator`.

Để dùng luồng bất đồng bộ hoạt động được với các bộ tổ hợp (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …), hãy tạo một luồng cụ thể bằng các hàm khởi tạo trong `core.async.stream` (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) và các giao thức `Stream` / `StreamExt`.
:::

Biểu thức gộp luồng chấp nhận mọi nguồn khả lặp hoặc `Stream<T>`, chẳng hạn các dòng từ văn bản:

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Xem [`stdlib/async`](/vi/docs/stdlib/async) để biết các bộ tổ hợp `Stream` và `StreamExt`
(`take`, `filter`, `map`, `chunks`, `throttle`, …).

## Ánh xạ — `{key: val for ... }` {#maps-key-val-for}

Tạo ra `Map<K, V>`. Được phân biệt với giá trị hằng ánh xạ (map literal) nhờ từ khóa `for`
sau biểu thức giá trị.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Hoán đổi khóa/giá trị:
let inverse = {v: k for (k, v) in original};
```

Biểu thức khóa được lượng giá trước, sau đó đến giá trị; các khóa trùng lặp
tuân theo hành vi đã được tài liệu hóa của ánh xạ (xem [`stdlib/collections`](/vi/docs/stdlib/collections)).

## Tập hợp — `set{expr for ... }` {#sets-set-expr-for}

Tiền tố `set` giúp phân biệt với một khối lệnh và giá trị hằng ánh xạ. Tạo ra
`Set<T>`.

```verum
// `split_once` trả về `Maybe<(Text, Text)>` — hai nửa ở hai phía của
// dấu phân tách. Không có `Text.after_at`.
//
// Một mệnh đề là `if <expression>`, `let <pattern> = <expression>`, hoặc một
// `for` khác (văn phạm: `comprehension_clause`). Không có `if let`: điều kiện bảo vệ
// và gắn kết là hai mệnh đề riêng, theo đúng thứ tự đó.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="Mệnh đề let phải bất khả bác (irrefutable) — nó không dùng để lọc"}

Mệnh đề `let` của một biểu thức gộp gắn kết đúng một lần cho mỗi hàng và phải luôn khớp.
Việc viết một mẫu biến thể định danh khả bác (refutable) chẳng hạn như
`let Maybe.Some((_, domain)) = email.split_once(&"@")` bị từ chối tại
thời điểm biên dịch với `error<E429>: a qualified variant pattern cannot bind in a comprehension's 'let' clause — the clause binds once per row and must always match`.

Hãy lọc bằng mệnh đề `if` trước, rồi mới gắn kết bằng `let`:

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // `if` lọc trước, sau đó `let` gắn kết giá trị đã khớp.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## Bộ sinh — `gen{expr for ... }` {#generators-gen-expr-for}

Đây là dạng lười biếng nhất trong các dạng bộ chứa — không vật chất hóa, không đường ống luồng,
chỉ thuần giao thức bộ lặp (iterator). Một biểu thức `gen{…}` lượng giá
thành `Generator<T>`; một hàm có thể trả về nó dưới tên cụ thể đó
hoặc ẩn nó sau cú pháp kiểu trả về tồn tại chuẩn tắc
`some I: Iterator<Item = T>` (văn phạm cũng chấp nhận `implement Protocol`
và `impl Protocol` cho các kiểu giao thức tĩnh, trong khi `some` là
dạng tồn tại chuẩn mực; xem
[Kiểu tổng quát → Kiểu tồn tại](/vi/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Tiêu thụ một bộ sinh thông qua giao thức bộ lặp (hoặc ẩn nó sau
`some I: Iterator<Item = T>`):

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="Giới hạn hiện tại đối với biểu thức gen{...}"}
Mặc dù `core.async.generator.Generator<T>` có triển khai `Iterator`, kiểu
`Generator<T>` tổng quát được suy luận cho một biểu thức `gen{...}` hiện
chưa nối kết điều phối phương thức `Iterator` trong trình kiểm tra kiểu: gọi
`.collect()` hoặc `.next()` gây ra lỗi `error<E400>` và điều khiển nó bằng
`for` gây ra lỗi `error<E405>`. Để có bộ lặp lười biếng chạy được, hãy dùng các
hàm khởi tạo trong `core.async.generator` (`Generator.from_fn`,
`generator_from_fn`, `generator_unfold`, `generator_range`,
`generator_repeat`, `generator_successors`) hoặc định nghĩa một hàm sinh
(`fn*`).
:::

Một lưu ý về bộ phân tích cú pháp: nếu đặt trực tiếp ở vị trí nguồn lặp (`for v in gen{…}`),
dấu `{` sẽ được đọc như thân vòng lặp — hãy gắn bộ sinh vào một biến `let` trước,
hoặc đặt trong ngoặc đơn `(gen{…})`. Đây là cùng quy tắc giải nhập nhằng như
giá trị hằng bản ghi trong điều kiện `if`.

Biểu thức bộ sinh là cách đơn giản nhất để trả về một bộ lặp
mà không phải định nghĩa một kiểu bộ lặp có tên. Đối với các bộ lặp có trạng thái — những bộ lặp
có điểm `yield` — hãy định nghĩa hàm sinh (`fn*`) thay thế. Xem
**[Bộ sinh trong hàm](/vi/docs/language/functions#generator-functions)**.

## Chi tiết về các mệnh đề {#clauses-in-detail}

### Mệnh đề `for` {#for-clause}

Biểu thức gộp danh sách sử dụng cùng kiểu bộ lặp và kiểu phần tử như vòng lặp `for`. Lặp qua một danh sách được mượn sẽ cho mượn từng phần tử, vì vậy biểu thức có thể kiểm tra các trường của phần tử trong khi bên gọi vẫn giữ danh sách đó.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Nhiều mệnh đề `for` lồng vào nhau (mệnh đề ngoài cùng nằm bên trái nhất):

```verum
[(a, b)
    for a in xs
    for b in ys]       // Tích Descartes của xs × ys
```

### Mệnh đề `let` {#let-clause}

Gắn kết một giá trị trung gian — tránh phải tính toán lại một giá trị trong thân và
các mệnh đề tiếp theo:

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### Mệnh đề `if` {#if-clause}

Dùng để lọc. Chạy sau khi tất cả các mệnh đề `for`/`let` đứng trước đã nằm trong phạm vi:

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // hình tròn bán kính r
```

## Giá trị hằng luồng {#stream-literals}

Ngoài biểu thức gộp, luồng còn có cú pháp **giá trị hằng (literal)** cho các dạng
thông dụng:

```verum
let fives  = stream[5, 5, 5, ...];       // chu kỳ vô hạn của 5
let nats   = stream[0, 1, 2, ...];       // phát hiện quy luật: 0, 1, 2, 3, ...
let counts = stream[0..];                // dải tăng dần vô hạn
let lazy_r = stream[0..100];             // [0, 100) lười biếng
let inc    = stream[0..=100];            // [0, 100] lười biếng
```

Giá trị hằng luồng được bộ phân tích cú pháp chấp nhận (`stream_literal_expr`) và
đã có bước hạ bậc sang VBC, mặc dù việc suy luận kiểu độc lập cho giá trị hằng luồng
hiện vẫn cần thêm ngữ cảnh kiểu. Để có luồng chạy được,
hãy dùng các hàm khởi tạo trong `core.async.stream` (`iter`, `stream_once`,
`stream_empty`, `stream_repeat`, `stream_repeat_n`, `stream_from_fn`,
`stream_unfold`, `interval`; xem [`stdlib/async`](/vi/docs/stdlib/async)).

## Mẫu luồng {#stream-patterns}

Người bạn đồng hành của giá trị hằng luồng và biểu thức gộp luồng là **khớp mẫu**
trên các tiền tố của luồng:

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` là một định danh bắt giữ phần luồng còn lại (vẫn
lười biếng). `stream[...all]` gắn kết toàn bộ luồng mà không tiêu thụ nó.

Mẫu luồng tiêu thụ các phần tử một cách **lười biếng**: `stream[a, b, ...rest]`
kéo chính xác hai giá trị và để `rest` sẵn sàng cho việc lặp
tiếp theo.

## Khử đường cú pháp (dành cho người tò mò) {#desugaring-for-the-curious}

Một biểu thức gộp tương đương với các lời gọi lồng nhau trên giao thức
bộ lặp bên dưới. Ví dụ:

```verum
[f(x) for x in xs if p(x)]
```

được khử đường cú pháp thành:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

Trình biên dịch phát sinh trực tiếp dạng lồng nhau cho các bộ chứa không phải
danh sách: `Stream`, `Map`, `Set`, và kiểu tồn tại
`some I: Iterator`. Không có `List` trung gian nào được cấp phát.

## Khi nào nên chọn dạng nào {#when-to-choose-which}

| Nếu bạn cần                                              | Hãy dùng                |
|----------------------------------------------------------|-------------------------|
| Một tập hợp trong bộ nhớ ngay lập tức                    | **biểu thức gộp danh sách** |
| Đầu vào vô hạn hoặc tốn kém                              | **biểu thức gộp luồng** |
| Một cấu trúc tra cứu đánh khóa bằng khóa tính toán       | **biểu thức gộp ánh xạ** |
| Loại bỏ phần tử trùng lặp                                | **biểu thức gộp tập hợp** |
| Một bộ lặp để chuyển cho bộ tổ hợp khác                  | **biểu thức bộ sinh**   |

## Văn phạm {#grammar}

Từ [tài liệu tham khảo văn phạm](/vi/docs/reference/grammar-ebnf):

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## Xem thêm {#see-also}

- **[Mẫu](/vi/docs/language/patterns)** — giải cấu trúc trong các mệnh đề `for`/`let`.
- **[Hàm → bộ sinh](/vi/docs/language/functions#generator-functions)** — dạng `fn*`.
- **[`stdlib/async`](/vi/docs/stdlib/async)** — API của `Stream`.
- **[`stdlib/collections`](/vi/docs/stdlib/collections)** — `List`, `Map`, `Set`.
