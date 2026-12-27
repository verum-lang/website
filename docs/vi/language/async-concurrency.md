---
sidebar_position: 15
title: "Bất đồng bộ & Đồng thời"
description: "Tài liệu Verum: Bất đồng bộ & Đồng thời."
locale: "vi"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/vi/docs/language/async-concurrency"
---

# Bất đồng bộ và Đồng thời {#async-and-concurrency}

Verum cung cấp cú pháp `async` / `.await`, future tường minh, tác vụ được sinh (spawned tasks), và đồng thời có cấu trúc (structured concurrency). Để kết hợp các cơ chế này một cách chính xác, cần phân biệt giữa một thao tác đã chạy xong với một giá trị vẫn cần được thăm dò (poll).

## Hàm `async` {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

Việc gọi một `async fn` thực thi thân hàm ngay lập tức (eagerly) và trả về kết quả đã khai báo. Đây là mô hình gọi hàm của ngôn ngữ trong cả trình thông dịch lẫn bước hạ tầng mã máy (native lowering). Từ khóa đánh dấu `async` không bọc kết quả đó thành một future, và việc thêm `.await` vào một lời gọi trực tiếp cũng không trì hoãn công việc đã được thực hiện.

Một khối `async { … }` tuân theo cùng quy tắc thực thi ngay lập tức đó: nó chạy ngay lập tức và có kiểu là kiểu kết quả của thân khối. Nó cho phép dùng `.await` bên trong khối mà không biến hàm bao quanh thành một ngữ cảnh bất đồng bộ. Các tham chiếu trả về từ khối vẫn giữ nguyên các ràng buộc mượn (borrowing) và vòng đời thông thường; `async` không kéo dài vòng đời của một giá trị cục bộ. Hãy dùng `spawn { … }` khi công việc cần thuộc về một tác vụ riêng biệt.

Các future tường minh và các tác vụ được sinh có cơ chế hoàn tất riêng biệt. Việc lập lịch, hủy bỏ và các giới hạn giữa các tầng thực thi của chúng được mô tả bên dưới; quy luật gọi hàm thực thi ngay lập tức không khẳng định rằng các cơ chế đó đã hoàn thiện toàn diện.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // Lời gọi thực thi ngay cung cấp trực tiếp giá trị Int.
    print(takes_int(answer()));
}
```

Điều này rất quan trọng khi truyền công việc vào một giới hạn thời gian (timeout), ranh giới hủy bỏ, hoặc trình xử lý panic: các đối số được đánh giá trước khi hàm tiếp nhận bắt đầu chạy. Một hàm bao (wrapper) nhận vào một `Result` đã được tính toán sẵn không thể ngắt quãng hay bắt giữ công việc đã tạo ra kết quả đó. Hãy sử dụng dạng thao tác trì hoãn của API (một closure hoặc một future tường minh) khi ranh giới cần bao bọc lấy chính thao tác đó. Việc trì hoãn lời gọi chỉ là điều kiện đầu tiên cho một timeout: một closure chặn luồng (blocking) vẫn có thể chiếm giữ luồng của nó cho đến khi trả về. Thao tác và API timeout phải hỗ trợ thăm dò hợp tác (cooperative polling) hoặc một cơ chế ngắt tường minh khác.

## `.await` {#await}

Có ba trường hợp riêng biệt:

| Biểu thức được await | Thứ điều khiển việc hoàn tất |
|---|---|
| Một giá trị tường minh triển khai `Future` | Phương thức `poll` của nó trả về `Poll.Pending` hoặc `Poll.Ready(value)`; `.await` thu về kiểu `Output` đã khai báo. |
| Một handle được suy luận từ từ khóa `spawn` | Sự hoàn tất của tác vụ được sinh, thu về kết quả thân khối của nó. |
| Một lời gọi `async fn` trực tiếp | Kết quả được tính toán ngay lập tức của nó; bản thân lời gọi không tạo ra một future. |

Giao thức tường minh được khai báo trong `core.async.future`. `Output` của nó là một kiểu liên kết (associated type), vì vậy một future có thể trả về một giá trị vô hướng, một bản ghi, hoặc `Result<T, E>`. `Poll.Ready(Result.Err(error))` có nghĩa là future đã hoàn tất với một lỗi; nó khác với `Poll.Pending`.

Các future thuộc quyền sở hữu từ tệp lưu trữ (owned archived futures) có `Output` mở rộng qua các bí danh kiểu tổng quát hoặc đổi tên — chẳng hạn `WriteFuture<TcpStream>` trả về `IoResult<Int>` — sẽ phân giải bố cục đầu ra thuộc quyền sở hữu trực tiếp tại `.await`, trong khi các future mang tham chiếu được mượn xuyên qua các ranh giới tạm dừng hoặc trả về bị từ chối bởi bước kiểm tra cho vay (`E312`).

**Giới hạn đã biết:** các đầu ra future tổng quát lồng nhau tùy ý và các tổ hợp kiểu liên kết tùy chỉnh nằm ngoài các lớp bọc thuộc quyền sở hữu đã được kiểm chứng đòi hỏi phải được kiểm chứng trong chế độ thực thi mà ứng dụng của bạn sử dụng.

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` tạo ra một task handle. Hãy dùng một khối lệnh khi bản thân thao tác phải thực thi bên trong tác vụ con:

```verum
let handle = spawn { fetch(url).await };
```

Sự hoàn tất của handle và `Future.poll` tường minh là hai cơ chế tách biệt với bước hạ tầng thực thi ngay của một lời gọi `async fn` trực tiếp.

Thư viện `core.async.task.JoinHandle<T>` khai báo `Future.Output` là `Result<T, JoinError>`. Biểu diễn tác vụ của từ khóa và kiểu bản ghi thư viện này không dùng chung một đường dẫn hoàn tất được kiểm tra: một handle từ khóa được suy luận có thể trả về trực tiếp `T`. Một chú thích kiểu thư viện không thiết lập hỗ trợ hủy bỏ hay chèn thêm một lớp lỗi join. Xem [ranh giới kết quả tác vụ](/vi/docs/cookbook/async-basics#task-results-and-join-errors) để nắm rõ sự phân biệt, đặc biệt khi bản thân `T` là một `Result`.

**Giới hạn đã biết:** việc await cùng một handle hai lần hiện vẫn được chấp nhận. Đừng dựa vào bộ kiểm tra để cưỡng chế kỷ luật handle tiêu thụ một lần (single-consumer). Hãy tiêu thụ các handle theo giá trị khi thu thập kết quả tác vụ.

### Chuyển tiếp ngữ cảnh {#context-forwarding}

Theo mặc định, một tác vụ được sinh **kế thừa ngăn xếp ngữ cảnh của tác vụ cha** — tác vụ con nhìn thấy cùng các ngữ cảnh `Database`, `Logger`, `Http` và các ngữ cảnh khác mà tác vụ cha có tại thời điểm gọi `spawn`.

Chuyển tiếp tường minh nêu rõ những ngữ cảnh nào được đi vào tác vụ con; phần còn lại bị loại bỏ:

```verum
spawn using [Database, Logger] async { ... }
// ─ tác vụ con chỉ thấy Database và Logger, không có Http / không có Clock / ...
```

Đây vừa là một tính năng an toàn (ngăn rò rỉ quyền năng qua ranh giới tác vụ) vừa là một công cụ kiểm toán (mỗi `spawn` liệt kê chính xác những gì tác vụ con được phép dùng).

## `select` {#select}

`select` thăm dò các giá trị `Future` tường minh hoặc các handle do từ khóa `spawn` tạo ra. Một nhánh sẵn sàng (ready) sẽ cung cấp kết quả của nó cho thân nhánh. Một nhánh đang chờ (pending) không ngăn các nhánh khác được thăm dò.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

Ví dụ này in ra `7`: nhánh đầu tiên đang chờ trong khi nhánh thứ hai trở nên sẵn sàng. Mỗi toán hạng đều phải dùng `.await`. Một kết quả `async fn` thực thi ngay trực tiếp không thể tham gia trừ khi bản thân giá trị trả về triển khai `Future`.

Các biểu thức canh gác (guard) chạy một lần, theo thứ tự mã nguồn, khi bước vào phép chọn. Một guard sai sẽ ngăn việc khởi tạo future của nhánh đó. Một kết quả đã hoàn tất nhưng không khớp với mẫu của nó sẽ vô hiệu hóa vĩnh viễn nhánh đó cho phép chọn này; nó không được thăm dò lại nữa. Một nhánh `else` sẽ chạy sau một lượt quét nếu không có nhánh khả dụng nào tạo ra kết quả sẵn sàng khớp mẫu. Nếu không có `else`, việc cạn kiệt mọi nhánh hợp lệ sẽ phát sinh lỗi.

Với `biased`, mỗi lượt quét bắt đầu từ nhánh đầu tiên. Ngược lại, phép chọn sẽ chọn ngẫu nhiên một nhánh bắt đầu và duyệt vòng tròn các nhánh. Thứ tự ngẫu nhiên không cung cấp giới hạn công bằng hay độ trễ tất định.

Các future có tên và các future được truy cập qua trường hoặc tham chiếu được mượn: các biến đổi do `poll` tạo ra, bao gồm việc thay thế đối tượng nhận (receiver), vẫn hiển thị với chủ sở hữu của chúng. Các future tạm thời thuộc về phép chọn. Việc dọn dẹp chúng chạy trước thân nhánh được chọn, và một kết quả sẵn sàng bị loại bỏ được dọn dẹp bằng kiểu đầu ra đã khai báo của nó. Siêu dữ liệu sở hữu không được hỗ trợ sẽ bị từ chối; các đồ thị khai báo thuộc quyền sở hữu đệ quy không được đường dẫn dọn dẹp này hỗ trợ.

**Giới hạn thực thi:** bộ điều phối nhường quyền thực thi hợp tác giữa các lượt quét đang chờ. Nó không ngủ chờ (park) trên các thông báo sẵn sàng. Một phương thức `poll` chặn luồng sẽ làm tắc bộ điều phối, và một phép chọn chờ vĩnh viễn sẽ tiếp tục thăm dò liên tục. Cần có bước hạ tầng máy trạng thái bất đồng bộ đầy đủ và tích hợp reactor để thực thi bất đồng bộ có khả năng mở rộng tổng quát.

## `nursery` — đồng thời có cấu trúc {#nursery-structured-concurrency}

Một nursery giới hạn phạm vi các tác vụ được sinh bên trong thân của nó. Trong trình thông dịch, mỗi lối thoát đều đợi các tác vụ con kết thúc trước khi giải phóng các giá trị cục bộ của thân. Điều này bao gồm lệnh `return` sớm, thoát vòng lặp và ngoại lệ. Một `spawn` thông thường bên trong tác vụ con cũng thuộc về phạm vi này. Một nursery lồng nhau theo dõi các tác vụ con của riêng nó và kế thừa thời hạn sớm hơn.

Tham số `recover` có kiểu `core.async.nursery.NurseryError`. Ví dụ dưới đây trả về `37`. Tác vụ con cung cấp thông điệp để tác vụ cha kiểm tra.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

### Tùy chọn {#options}

| Tùy chọn | Kiểu mã nguồn hoặc giá trị được chấp nhận | Hành vi của trình thông dịch |
|---|---|---|
| `timeout` | `Duration` hoặc số nguyên mili-giây | Một số nguyên đặt một thời hạn đơn điệu tính theo mili-giây. Hết hạn sẽ ngắt các tác vụ con đang chờ tại các điểm tạm dừng hợp tác và báo `NurseryError.Timeout` sau khi chúng kết thúc. |
| `max_tasks` | `Int` | Ghi nhận giới hạn đã cấu hình. Bộ lập lịch trình thông dịch có thể khởi chạy thêm nhiều tác vụ hơn. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | Ghi nhận chính sách. Tại cuối thân khối, trình thông dịch đợi các tác vụ con, bao gồm các tác vụ anh em còn lại sau một lỗi. Mặc định là `cancel_all`. |

### Hoàn tất và khôi phục {#completion-and-recovery}

Một nursery thành công trả về giá trị thân khối của nó. Khi một tác vụ con thất bại, tác vụ cha nhận được một `NurseryError`. Một khối `recover` có thể trả về một giá trị thay thế cùng kiểu với thân khối. Một nursery không có khối `recover` sẽ lan truyền lỗi ra ngoài. Một lệnh `throw 37` thoát ra từ tác vụ con sẽ xuất hiện dưới dạng `NurseryError.Panic` với thông điệp `unhandled exception: 37`.

Timeout ghi nhận có bao nhiêu tác vụ con trực tiếp đang chờ và có bao nhiêu tác vụ đã hoàn thành thành công tại thời điểm bộ lập lịch quan sát thấy hết hạn. Một tác vụ chặn luồng của nó, hoặc bắt giữ sự ngắt quãng, có thể kéo dài thời gian chờ. Ngoại lệ gốc từ thân khối vẫn tồn tại sau quá trình dọn dẹp. Cú pháp `on_cancel` đòi hỏi hỗ trợ hủy bỏ từ bộ lập lịch bên ngoài vốn không khả dụng trong trình thông dịch.

## Bộ sinh (Generators): `fn*` và `async fn*` {#generators-fn-and-async-fn}

Verum hỗ trợ bộ sinh như một tính năng ngôn ngữ hạng nhất, trực giao với bất đồng bộ. Một **bộ sinh đồng bộ** `fn*` tạo ra một trình lặp (iterator); một **bộ sinh bất đồng bộ** `async fn*` tạo ra một trình lặp bất đồng bộ.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### Tiêu thụ giá trị {#consumption}

```verum
// Bộ sinh đồng bộ → vòng lặp for thông thường:
for i in range(10) { print(i); }

// Bộ sinh bất đồng bộ → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### Văn phạm {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` chỉ hợp lệ bên trong thân hàm `fn*` hoặc `async fn*`.
- Các bộ sinh không được dùng `return expr` (chỉ được dùng `return` trần để dừng).
- Mọi biểu thức `yield` phải tạo ra các kiểu tương thích với nhau.

### Bộ sinh so với `cofix` {#generators-vs-cofix}

Bộ sinh là dạng sản sinh *mệnh lệnh*; `cofix` là dạng sản sinh *quan sát*. Xem [đồng mẫu (copatterns)](/vi/docs/language/copatterns) để biết khi nào mỗi dạng là lựa chọn tốt hơn.

## Hủy bỏ {#cancellation}

Việc hủy bỏ mang tính hợp tác (cooperative). Một tác vụ được đánh dấu đã hủy; lần `.await` (hoặc điểm kiểm tra hủy) tiếp theo sẽ quan sát cờ hiệu này và lan truyền ra ngoài. Hợp đồng đồng thời có cấu trúc bao gồm dọn dẹp và các trình xử lý `on_cancel`. Việc dọn dẹp tài nguyên ở tầng mã máy có giới hạn được mô tả tại mục [Mutex / RwLock](#mutex-rwlock); riêng cú pháp hủy bỏ không chứng minh rằng một guard đã được giải phóng.

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5`, và `join_all` đợi tất cả các future; `try_join`, `try_join3`, và `try_join_all` thất bại nhanh (fail fast) ngay tại lỗi `Err` đầu tiên.

## Kênh truyền (Channels) {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

Các loại kênh, phân theo hàm tạo xây dựng chúng:
- `bounded<T>(n)` / `channel<T>()` — MPSC: nhiều bên gửi, MỘT bên nhận. Cặp trả về là `(Sender<T>, Receiver<T>)`; `Sender` có thể nhân bản (clone), còn `Receiver` thì cố ý không thể.
- `broadcast_channel<T>(n)` — nhiều bên gửi, nhiều bên nhận (mỗi bên nhận đều thấy mọi thông điệp). Cặp trả về là `(BroadcastSender<T>, BroadcastReceiver<T>)`, và `tx.subscribe()` cấp thêm các bên nhận mới.
- `oneshot<T>()` — gửi một lần, nhận một lần: `(OneshotSender<T>, OneshotReceiver<T>)`. Việc phát hành, hủy bên gửi (sender drop), thăm dò bên nhận và hủy bên nhận đều đồng bộ hóa dưới một khóa trạng thái duy nhất sao cho giá trị đã gửi chỉ được tiêu thụ tối đa một lần mà không gây ra `RecvError` giả, việc hủy một trong hai đầu sẽ dọn dẹp kịp thời các waker đang chờ và giá trị chưa tiêu thụ, và mọi lệnh gọi lại waker cũng như thao tác hủy đều chạy bên ngoài khóa mutex guard.

Bản thân `Channel<T>` là bộ đệm vòng giới hạn thuần túy bên dưới — khởi tạo nó bằng `Channel.new(capacity)` khi bạn muốn một đối tượng duy nhất thay vì một cặp gửi/nhận.

Các kênh an toàn với `Send` khi `T: Send`.

## Send / Sync {#send-sync}

- `Send` — các giá trị thuộc kiểu này có thể được di chuyển xuyên qua các luồng.
- `Sync` — `&T` có thể được chia sẻ giữa các luồng (tương đương `&T: Send`).

Cả hai đều được tự động dẫn xuất. Dùng `!Send` / `!Sync` để chủ động từ chối.

## Nguyên tử (Atomics) {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` cung cấp các kiểu nguyên tử tiêu chuẩn với thứ tự bộ nhớ tường minh (`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`).

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` là một thao tác **đồng bộ, chặn luồng (blocking)**. Nó trả về `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`; nó không trở thành bất đồng bộ chỉ bằng việc viết `.await` sau lời gọi. Tránh làm tắc luồng của bộ thực thi hợp tác khi chờ một khóa đang bị tranh chấp.

Một guard cấp quyền truy cập vào giá trị được bảo vệ thông qua `Deref`. Quyền truy cập và vòng đời tài nguyên là hai hợp đồng tách biệt: việc đọc thành công qua một guard không chứng minh rằng hủy nó sẽ mở khóa mutex.

**Giới hạn đã biết:** vòng đời của guard chưa hoàn chỉnh ở cả hai backend. Trình thông dịch có thể báo một mutex đã mở khóa trong khi guard của nó vẫn còn trong phạm vi. Dọn dẹp ở tầng mã máy có thể để lại khóa vẫn bị giữ sau khi thoát phạm vi. Hãy xác minh quyền sở hữu trong suốt lúc dùng guard cũng như khi giải phóng; cơ chế RAII tổng quát ở tầng mã máy và dọn dẹp khi hủy bỏ chưa được thiết lập. Xem [tham chiếu và vòng đời tài nguyên](/vi/docs/language/references#resource-lifetime).

## Bộ thực thi đánh cắp công việc (Work-stealing executor) {#work-stealing-executor}

Môi trường chạy chứa một bộ lập lịch đánh cắp công việc và các trình điều khiển I/O nền tảng. Các thành phần đó không biến thân một hàm thực thi ngay thành có thể tạm dừng được. Để một thao tác tham gia vào cơ chế thăm dò hợp tác, API của nó phải thực sự trả về một future và báo cáo trạng thái sẵn sàng thông qua future đó.

Trình thông dịch và backend mã máy cần được kiểm chứng riêng biệt cho API được chọn. Xem [các chế độ thực thi](/vi/docs/architecture/runtime-tiers#axis-1-execution-mode).

## Cấu hình môi trường chạy {#runtime-configurations}

Cấu hình bộ lập lịch sử dụng mục `[runtime]`:

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # tự động xác định số luồng worker
```

Chế độ thực thi được chọn riêng thông qua `[codegen].tier` hoặc các cờ CLI. Các hồ sơ môi trường chạy được đề xuất được mô tả tại [hồ sơ môi trường chạy](/vi/docs/architecture/runtime-tiers#axis-3-runtime-profiles); `[runtime] kind = "full"` không phải là một bộ chọn hồ sơ được hỗ trợ.

## Các mẫu thiết kế thực hành {#worked-patterns}

### Phân tán / Gom tụ (Fan-out / Fan-in) với độ đồng thời giới hạn {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

Xem **[Sổ tay mẫu → nursery](/vi/docs/cookbook/nursery)** để biết thêm chi tiết.

### Bên sản xuất / Bên tiêu thụ với áp lực ngược (backpressure) {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // tạm dừng nếu đầy
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

Quy trình đầy đủ xem trong **[hướng dẫn pipeline bất đồng bộ](/vi/docs/tutorials/async-pipeline)**.

### Chạy đua với giới hạn thời gian (timeout) {#racing-with-timeout}

Hãy khởi động timeout bao quanh một thao tác trì hoãn. Nếu `fetch(url)` là một `async fn` thực thi ngay, việc truyền `fetch(url)` vào một hàm hỗ trợ timeout sẽ đánh giá `fetch` trước khi hàm hỗ trợ đó bắt đầu chạy. Việc truyền một closure hoặc một future tường minh chỉ hữu ích khi API của hàm hỗ trợ đó chấp nhận và điều khiển nó. Một closure chặn luồng mà không nhường quyền (yielding) không tự nhiên trở nên ngắt được chỉ vì được truyền dưới dạng callback.

Đối với một thao tác nhiều bước, hãy quyết định xem thời hạn bao phủ toàn bộ thao tác hay từng lần thử riêng lẻ. Ví dụ, việc đặt lại timeout sau mỗi byte nhận được cho phép một đầu kết nối chậm kéo dài tổng thời gian yêu cầu vô thời hạn.

Xem [Sổ tay mẫu → khả năng phục hồi](/vi/docs/cookbook/resilience) để nắm từ vựng kết hợp, và kiểm tra hợp đồng đánh giá của từng API.

## Xem thêm {#see-also}

- **[Thư viện chuẩn → async](/vi/docs/stdlib/async)** — các future, bộ thực thi, bộ định thời.
- **[Thư viện chuẩn → sync](/vi/docs/stdlib/sync)** — nguyên tử, khóa, rào chắn (barriers).
- **[Hệ thống ngữ cảnh](/vi/docs/language/context-system)** — cơ chế lan truyền.
- **[Các tầng môi trường chạy](/vi/docs/architecture/runtime-tiers)** — cơ chế hoạt động.
- **[Kiến trúc → môi trường thực thi (θ+)](/vi/docs/architecture/execution-environment)**
  — cấu trúc ngữ cảnh trên từng tác vụ.
- **[Sổ tay mẫu → kiến thức bất đồng bộ cơ bản](/vi/docs/cookbook/async-basics)**
- **[Sổ tay mẫu → kênh truyền](/vi/docs/cookbook/channels)**
- **[Sổ tay mẫu → bộ sinh](/vi/docs/cookbook/generators)**
- **[Sổ tay mẫu → nursery](/vi/docs/cookbook/nursery)**
- **[Sổ tay mẫu → bộ lập lịch](/vi/docs/cookbook/scheduler)**
- **[Hướng dẫn pipeline bất đồng bộ](/vi/docs/tutorials/async-pipeline)**
