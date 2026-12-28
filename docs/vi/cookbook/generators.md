---
title: Bộ sinh (đồng bộ và bất đồng bộ)
description: 'fn* và async fn* — chuỗi lười biếng với yield, bộ tổ hợp, lan truyền lỗi, điều tiết ngược.'
locale: "vi"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/vi/docs/cookbook/generators"
---

# Bộ sinh {#generators}

Bộ sinh (generator) là một hàm tạo ra một chuỗi một cách **lười biếng** (lazily), tạm dừng giữa các giá trị thay vì tính toán toàn bộ ngay từ đầu. Verum có hai biến thể:

- `fn*` — bộ sinh đồng bộ, tạo ra một bộ lặp (`Iterator<Item = T>`).
- `async fn*` — bộ sinh bất đồng bộ, tạo ra một bộ lặp bất đồng bộ (`AsyncIterator<Item = T>`, tiêu thụ bằng `for await`). Thành phần tương ứng ở mức thấp hơn dựa trên thăm dò (poll) trong thư viện chuẩn là `Stream<Item = T>` (`core.async.stream`), với giao thức `StreamExt` cung cấp các bộ tổ hợp luồng.

Trình thông dịch mã byte có thể từ chối lần tiếp tục đầu tiên của một bộ sinh `fn*` khi nó có tham số giá trị, trước `yield` đầu tiên của nó. Thư viện chuẩn cũng cung cấp các bộ lặp và luồng dựa trên hàm gọi lại có thể phát giá trị, báo cáo công việc đang chờ và giải phóng trạng thái khi hoàn tất. [Các hàm khởi tạo bộ sinh trong thư viện chuẩn](/vi/docs/stdlib/async#generators).

Về khái niệm đối ngẫu đồng quy nạp (hướng quan sát), hãy xem [language/copatterns](/vi/docs/language/copatterns). Bộ sinh mang tính mệnh lệnh — bạn điều khiển chúng bằng `yield`; các hàm `cofix` mang tính quan sát — bên tiêu thụ điều khiển chúng bằng cách yêu cầu `.head` / `.tail`.

## Bộ sinh đồng bộ — `fn*` {#sync-generator-fn}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        let next = a + b;
        a = b;
        b = next;
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T` khai báo một bộ sinh. `yield value` tạo ra phần tử tiếp theo và tạm dừng; quá trình thực thi tiếp tục ở lần gọi `.next()` tiếp theo của bộ lặp.

### Có trạng thái {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Bên trong, trình biên dịch biên dịch bộ sinh thành một **máy trạng thái** — mỗi `yield` là một điểm tạm dừng. Các biến cục bộ của bộ sinh trở thành các trường của trạng thái.

### Tham số hóa {#parameterised}

```verum
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

Bộ sinh có thể nhận tham số và tương tác với các bộ lặp khác.

## Tiêu thụ bộ sinh đồng bộ {#consuming-sync-generators}

Điều khiển bộ sinh bằng `for`, hoặc kéo các giá trị bằng `next()` cho đến khi cạn:

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

Bộ sinh cũng là bộ lặp, nên chuỗi bộ chuyển đổi (adapter) cũng áp dụng được — dưới đây là trên một biểu thức bộ sinh, được vật chất hóa bằng `collect`:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Hãy chặn giới hạn một chuỗi vô hạn ngay tại nguồn — bằng vòng `while` có điều kiện thoát trong thân bộ sinh, hoặc một khoảng có giới hạn trong `gen{…}` — thay vì phụ thuộc vào bộ chuyển đổi phía sau để dừng nó.

Toàn bộ giao thức `Iterator` đều áp dụng được — `.map`, `.filter`, `.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. Xem [`stdlib/base`](/vi/docs/stdlib/base).

## Bộ sinh bất đồng bộ — `async fn*` {#async-generator-async-fn}

Dành cho các chuỗi có liên quan đến việc tạm dừng (mạng, tệp, luồng):

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` nhận đường dẫn dạng `&Text`, không phải `&Path`.
    // `BufReader<R: Read>` bọc đối tượng `File` bên dưới thông qua `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` trả về `IoResult<Maybe<Text>>` — EOF là
        // `Maybe.None`, không phải số lượng byte bằng 0. Không có
        // `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Tiêu thụ bằng `for await` {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await` là dạng tương ứng bất đồng bộ của `for`. Mỗi lần lặp sẽ chờ phần tử tiếp theo, nhờ đó bên tiêu thụ và bên sản xuất luân phiên nhường nhau một cách hợp tác.

### Luồng (Streams) thân thiện với bộ tổ hợp {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` mở rộng `Stream` với các bộ tổ hợp và điểm thu nhận (sink):

| bộ chuyển đổi | bộ chuyển đổi | bộ chuyển đổi |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Ví dụ: tải một danh sách URL qua đường ống `Stream` bằng `Http1Client`:

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

Dùng `.for_each_concurrent(Maybe.Some(16), |url| ...)` khi bạn cần mức độ song song có giới hạn trên các future đang chạy thay vì tuần tự hóa qua `.then(...)`.

## Đóng bộ sinh {#closing-a-generator}

Các bộ sinh ở cấp ngôn ngữ (`fn*`) giải phóng tài nguyên đã bắt giữ khi bị hủy (dropped) và không định nghĩa phương thức `.close()`. Các kiểu bộ sinh trong thư viện chuẩn thuộc `core.async.generator` (`Generator`, `AsyncGenerator`, `FnGenerator`, `UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`, `SuccessorGenerator`) cung cấp các phương thức tường minh `close()` và `has_next()` để dọn dẹp sớm một cách xác định:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // giải phóng trạng thái và đánh dấu đã cạn
assert(!g.has_next());
```

Sau khi gọi `close()`, các lần gọi `.next()` tiếp theo trả về `Maybe.None`.

## Lan truyền lỗi từ bộ sinh {#error-propagation-from-generators}

Một hàm `async fn*` phát ra `Result<T, E>` là mẫu rất phổ biến. Một hàm trợ giúp:

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
        }
    }
}
```

Với `throws(E)` trên `async fn*`, bộ sinh phát ra các giá trị `T`; khi có lỗi, việc lan truyền sẽ đoản mạch vòng lặp `for await`:

```verum
for await line in try_lines(path) {
    process(line);
}
// Nếu bộ sinh ném ra lỗi, `for await` sẽ trả về lỗi đó.
```

Tương đương với một bộ sinh phát ra `Result<T, E>`, nhưng thuận tiện hơn khi viết.

## Điều tiết ngược (Backpressure) {#backpressure}

Các bộ sinh bất đồng bộ tạm dừng tại các điểm `.await`. Một bên tiêu thụ kéo chậm sẽ tự động hãm tốc độ một bên sản xuất phát nhanh — **điều tiết ngược tích hợp sẵn**. Không cần kênh trung gian.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // nguồn sẽ đợi chúng ta
    }
}
```

## Biểu thức bộ sinh — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Đối với các chuỗi lười biếng dùng một lần, hãy sử dụng dạng biểu thức bộ sinh — không cần định nghĩa hàm:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Xem [language/comprehensions](/vi/docs/language/comprehensions) — `gen` là một trong năm dạng biểu thức bao hàm (comprehension).

## Các điểm dễ vướng {#gotchas}

### `yield` bên ngoài thân `fn*` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // LỖI BIÊN DỊCH: yield chỉ hợp lệ trong fn* / async fn*
}
```

### `return value;` trong bộ sinh {#return-value-in-a-generator}

Bộ sinh không thể `return` một giá trị — chỉ có thể dùng `return` trần để kết thúc chuỗi. Nếu bạn cần một giá trị cuối cùng, hãy `yield` nó rồi sau đó `return`.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### Bộ sinh vô hạn khi gọi `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` sẽ chạy mãi mãi. Hãy thêm `.take(n)` trước `.collect()` nếu bạn muốn lấy một tiền tố hữu hạn.

### Chỉ hủy tại các điểm `.await` {#cancellation-only-at-await-points}

Bộ sinh bất đồng bộ chỉ đáp ứng việc hủy giữa các điểm `.await`. Một khối lệnh đồng bộ kéo dài bên trong `async fn*` sẽ làm trì hoãn việc hủy. Hãy chèn `yield_now().await` để bổ sung các điểm kiểm tra hủy.

## Thời điểm biên dịch so với thời điểm chạy — bộ sinh là VBC {#compile-time-vs-runtime-generators-are-vbc}

Bộ sinh được biên dịch thành máy trạng thái trong VBC (mã byte Verum). Các biến cục bộ bị bắt giữ của bộ sinh trở thành các trường dữ liệu; `yield` trở thành cặp trả-về-kèm-tiếp-tục. Mã sinh ra chạy rất nhanh — chi phí phụ trội gần tương đương với một bản ghi bộ lặp viết tay.

## Xem thêm {#see-also}

- **[language/async-concurrency](/vi/docs/language/async-concurrency#generators-fn-and-async-fn)** — ngữ pháp chi tiết.
- **[language/comprehensions](/vi/docs/language/comprehensions)** — các biểu thức `gen{ ... }`.
- **[language/copatterns](/vi/docs/language/copatterns)** — `cofix` như khái niệm đối ngẫu quan sát.
- **[`stdlib/base`](/vi/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/vi/docs/stdlib/async)** — `Stream`.
