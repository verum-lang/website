---
title: "Kênh truyền (MPSC, broadcast, one-shot)"
description: "Truyền thông điệp giữa các tác vụ — có giới hạn, không giới hạn, phát sóng, dùng một lần và các mẫu đi kèm."
locale: "vi"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/vi/docs/cookbook/channels"
---

# Kênh truyền {#channels}

Một kênh truyền là một hàng đợi thông điệp có kiểu giữa các tác vụ. `core.async` cung cấp
bốn loại chính:

| Hàm khởi tạo                | Bên gửi | Bên nhận  | Đảm bảo                                         |
|-----------------------------|---------|-----------|-------------------------------------------------|
| `bounded<T>(n)`             | nhiều   | một       | FIFO, giới hạn ở `n`, có áp lực ngược.          |
| `channel<T>()`              | nhiều   | một       | FIFO, không giới hạn — không có áp lực ngược.   |
| `broadcast_channel<T>(n)`   | nhiều   | nhiều     | Mọi bên nhận đều nhận mọi thông điệp; trễ sẽ bỏ thông điệp cũ nhất. |
| `oneshot<T>()`              | một     | một       | Một giá trị duy nhất; được giao hoặc bị hủy.    |

`bounded_channel<T>(n)` và `unbounded_channel<T>()` là các bí danh của hai dòng
đầu tiên — cùng một cặp hàm dưới tên gọi quen thuộc với lập trình viên đến từ ngôn ngữ khác.
Mỗi hàm đều nhận dung lượng theo vị trí tham số: đối số lời gọi trong Verum luôn là
một biểu thức, không bao giờ viết dạng `name: value`.

## Bắt đầu nhanh {#quick-start}

Tạo một kênh MPSC có giới hạn bằng `bounded<Int>(2)`, đẩy các phần tử vào cho đến khi áp lực ngược
được kích hoạt qua `try_send`, rồi rút hết chúng theo thứ tự FIFO với `try_recv`:

```verum
mount core.async.channel.{bounded};

fn main() {
    let (tx, mut rx) = bounded<Int>(2);
    assert(tx.try_send(10).is_ok());
    assert(tx.try_send(20).is_ok());
    assert(tx.try_send(30).is_err());

    assert_eq(rx.try_recv().unwrap(), 10);
    assert_eq(rx.try_recv().unwrap(), 20);
    assert(rx.try_recv().is_err());
    print("channels ok");
}
```

## MPSC — công cụ chủ lực {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Bên sản xuất — dạng chặn (blocking), từ một hàm thông thường:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // chặn khi hàng đợi đầy
}

// Bên tiêu thụ — dạng bất đồng bộ, từ một hàm async:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Mỗi chiều đều có một dạng chặn luồng và một dạng tạm ngưng tác vụ, và chúng là các
phương thức tách biệt nhau — không có gì bất đồng bộ ngầm định:

| Nhu cầu                      | Bên gửi                 | Bên nhận           |
|------------------------------|-------------------------|--------------------|
| chặn luồng                   | `send(v)`               | `recv()`           |
| tạm ngưng tác vụ             | `send_async(v).await`   | `recv_fut().await` |
| không bao giờ chờ            | `try_send(v)`           | `try_recv()`       |
| chặn kèm thời hạn            | `send_timeout(v, d)`    | —                  |

- **`send`** trả về `Result<(), SendError<T>>`; trên một kênh có giới hạn đã đầy, nó tạm dừng
  trên một futex cho đến khi có bên nhận lấy bớt phần tử.
- **`send_async`** trả về `SendFut<T>` có đầu ra là cùng kiểu `Result` đó — khi đầy, nó trả về
  `Pending` và đăng ký waker.
- **`try_send`** trả về `Result.Err(TrySendError.Full(value))` thay vì chờ, giao trả lại giá trị
  để không làm mất dữ liệu.
- **`send_timeout`** chờ tối đa `duration` để có chỗ trống trên kênh có giới hạn và trả về
  `Result.Err(SendError(value))` khi hết thời gian chờ hoặc kênh bị đóng.
- **`recv`** trả về `Maybe<T>`; **`try_recv`** trả về `Result<T, TryRecvError>` và phản hồi
  `TryRecvError.Empty` ngay lập tức. `Receiver<T>` cũng triển khai `Future`, `Stream` và
  `AsyncIterator`, nên `for await e in rx { ... }` hoạt động trực tiếp.
- **`send_cancellable`** và **`recv_cancellable`** nhận một `&CancellationToken` để hủy bỏ
  hợp tác.
- **Đóng kênh** khiến các lời gọi `recv` đang chờ trả về `Maybe.None` và `send` trả về
  `Result.Err(SendError(value))` — lỗi mang theo chính giá trị đó trả lại.

### Có giới hạn so với không giới hạn {#bounded-vs-unbounded}

Hãy dùng kênh có giới hạn ở bất cứ nơi nào bên sản xuất có thể nhanh hơn bên tiêu thụ:

```verum
let (tx, rx) = bounded<Event>(100);                 // có giới hạn
let (tx, rx) = channel<Event>();                    // không giới hạn
```

Kênh không giới hạn chỉ phù hợp khi độ sâu hàng đợi vốn dĩ nhỏ theo thiết kế
(ví dụ: một tín hiệu cho mỗi nhịp tim heartbeat). Một kênh không giới hạn được cấp
dữ liệu bởi bên sản xuất nhanh là một **lỗi tràn bộ nhớ** chỉ chờ đúng mức tải để bùng phát.

### Nhiều bên gửi {#multiple-producers}

`tx.clone()` tạo ra một bên gửi khác; mọi bên gửi đều nạp vào cùng một hàng đợi.

```verum
let (tx, mut rx) = bounded<Event>(100);

for worker_id in 0..N {
    let tx = tx.clone();
    spawn async move {
        let events = produce(worker_id).await;
        for ev in events {
            tx.send_async(ev).await.unwrap();
        }
    };
}
drop(tx);      // hủy bản gốc để N bản sao == toàn bộ bên gửi biến mất khi xong việc
```

`Sender<T>` triển khai `Drop` và `clone` tăng cùng một bộ đếm, nên việc hủy bên gửi cuối cùng
chính là tín hiệu báo «không còn dữ liệu nữa»: hàm `recv` của bên tiêu thụ sẽ trả về `Maybe.None`
sau khi hàng đợi được rút cạn.

## One-shot — kênh phản hồi dùng một lần {#one-shot-single-use-reply-channel}

```verum
mount core.async.channel.{oneshot, OneshotSender, Sender};

type Job<T> is {
    req:   Request,
    reply: OneshotSender<Result<T, Error>>,
};

async fn with_reply<T>(jobs: &Sender<Job<T>>, req: Request) -> Result<T, Error> {
    let (tx, rx) = oneshot<Result<T, Error>>();
    jobs.send_async(Job { req, reply: tx }).await
        .map_err(|_| Error.new("worker queue closed"))?;
    rx.await.map_err(|_| Error.new("worker dropped"))?
}
```

Sử dụng khi bên nhận kỳ vọng **chính xác một** phản hồi cho một yêu cầu.
Kênh `oneshot` nhẹ hơn một kênh MPSC có dung lượng 1.

## Broadcast — phân tán nhiều đích {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` nằm trên bên gửi, và phát ra thêm một bên nhận nữa.
// Bên nhận riêng trong cặp ban đầu đã được đăng ký sẵn.
let rx_audit = tx.subscribe();

spawn async move {
    let rx = rx_first;
    while let Result.Ok(change) = rx.recv().await {
        apply_config(change);
    }
};

spawn async move {
    let rx = rx_audit;
    while let Result.Ok(change) = rx.recv().await {
        audit(change);
    }
};

// Phát tới mọi bên đăng ký. `send` ở đây là đồng bộ: nó trả về
// `Result<Int, BroadcastSendError<T>>`, với `Int` là số lượng
// bên nhận đã nhận được thông điệp.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

Các bên đăng ký bị tụt lại quá `capacity` thông điệp sẽ nhận được
`Result.Err(BroadcastRecvError.Lagged(n))` — một kiểu lỗi khác với phía MPSC,
gồm hai biến thể là `Closed` và `Lagged(Int)` — rồi tiếp tục đọc từ thông điệp
cũ nhất vẫn còn được giữ lại (dùng `broadcast_channel_with(capacity, policy)` với
`LagPolicy` nếu bạn muốn `DropOldest` hoặc `DropSlowReceiver`). Các chiến lược xử lý độ trễ:

- **Chấp nhận (Tolerate)**: đọc lỗi, bỏ qua và tiếp tục chạy.
- **Thoát (Bail)**: thoát vòng lặp — phía nguồn kỳ vọng bạn phải theo kịp.
- **Làm chậm bên sản xuất**: dùng một bộ giới hạn tốc độ riêng có quan sát tiến độ
  của bên đăng ký.

## `select` trên nhiều kênh {#select-over-multiple-channels}

```verum
mount core.async.{Receiver, sleep};

async fn merge(mut a: Receiver<Msg>, mut b: Receiver<Msg>) {
    loop {
        select {
            m = a.recv_fut().await => match m {
                Maybe.Some(msg) => handle_a(msg),
                Maybe.None      => break,
            },
            m = b.recv_fut().await => match m {
                Maybe.Some(msg) => handle_b(msg),
                Maybe.None      => break,
            },
            _ = sleep(5.secs()).await => {
                print("idle");
            }
        }
    }
}
```

`select` thăm dò đồng thời từng nhánh; nhánh nào sẵn sàng trước sẽ thắng.
Xem [language/async-concurrency](/vi/docs/language/async-concurrency#select).

## Mẫu áp lực ngược — hàng đợi công việc có giới hạn {#backpressure-pattern-bounded-work-queue}

Một kênh MPSC chỉ có **một** bên nhận — `Receiver<T>` không thể nhân bản (`clone`),
và phần khai báo đã nói rõ điều đó ngay tại chỗ. Do đó một nhóm worker sẽ nhận mỗi
worker một kênh, còn bên cấp việc phân phối xoay vòng (round-robin); áp lực ngược
vẫn giống hệt nhau, vì một hàng đợi worker đầy sẽ tạm ngưng bên cấp việc y như khi dùng
một hàng đợi chung.

```verum
mount core.async.{Future};
mount core.async.channel.{bounded, Sender};

async fn process<T, Fut: Future<Output = ()>>(
    items: List<T>,
    workers: Int { self > 0 },
    f: fn(T) -> Fut,
) {
    let mut senders: List<Sender<T>> = List.new();

    nursery {
        // Một hàng đợi có giới hạn cho mỗi worker.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Bên cấp việc — tạm ngưng trên bất kỳ worker nào đang bị chậm.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Bên gửi cuối cùng mất đi → vòng lặp của mọi worker kết thúc.
        senders.clear();
    }
}
```

Dung lượng của mỗi hàng đợi giới hạn khối lượng việc tồn đọng tại worker đó, và
`send_async` tạm ngưng khi worker được chọn chạy chậm — tạo ra áp lực ngược tự nhiên.
Nếu dùng một hàng đợi dùng chung thì sẽ cần một bên nhận mà nhiều tác vụ có thể đọc,
điều mà kênh này chủ đích không cung cấp; xem công thức `select` ở trên để biết cách
gộp nhiều kênh vào một bên tiêu thụ.

## Pub/sub — broadcast với bộ lọc chủ đề {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Bên đăng ký có bộ lọc — một bên nhận cho mỗi bên đăng ký, lấy từ bên gửi:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Đối với việc lọc phức tạp ở lưu lượng lớn, hãy cân nhắc một hệ thống pub-sub chuyên dụng;
broadcast của Verum dành cho phân tán nhẹ trong phạm vi một tiến trình.

## Kênh chứa kênh — yêu cầu/phản hồi {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// Worker:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` tiêu thụ bên gửi và trả lại giá trị
        // trong `Result.Err` nếu không còn ai lắng nghe nữa.
        let _ = req.reply.send(resp);
    }
};

// Bên gọi:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Mỗi yêu cầu mang theo kênh phản hồi một lần của riêng nó. Gọn gàng;
mở rộng tốt theo mức độ song song khả dụng lớn.

## Cạm bẫy thường gặp {#pitfalls}

### Hủy mọi bên gửi mà không rút cạn bên nhận {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() trả về Maybe.None sau khi đã rút cạn — không phải lỗi, chỉ là EOF
```

Đây là hành vi đúng — đó là cách các bên tiêu thụ phát hiện trạng thái «đã xong». Lưu ý
thứ tự: lượng tồn đọng trong hàng đợi không bị vứt bỏ, nên bên tiêu thụ vẫn đọc hết mọi thứ
đã được xếp hàng trước khi nhìn thấy `Maybe.None`. `rx.close()` là đầu bên kia của cùng
công tắc đó, dùng cho trường hợp chính bên tiêu thụ là phía kết thúc trước.

### Giữ bên nhận trong khi xử lý tác vụ chậm trên từng thông điệp {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` chặn toàn bộ luồng còn `recv_fut().await` tạm ngưng tác vụ; dù theo cách nào
thì bên tiêu thụ cũng không đọc tiếp trong khi đang xử lý. Nếu công việc đó chậm *trên từng
thông điệp*, các bên sản xuất sẽ bị dồn ứ chạm ngưỡng dung lượng. Hãy chuyển phần xử lý
đó sang một tác vụ riêng do nursery giám sát để vòng lặp nhận luôn phản hồi nhanh.

### Kênh không dùng cho trạng thái khả biến dùng chung {#channels-are-not-for-shared-mutable-state}

Đừng đặt một `Shared<T>` vào kênh để làm tay cầm trỏ tới bộ nhớ dùng chung.
Với trạng thái dùng chung, hãy dùng trực tiếp `Shared<Mutex<T>>`. Kênh dùng để
**trao tay một giá trị** từ tác vụ này sang tác vụ khác — chuyển giao quyền sở hữu,
không phải tạo bí danh (aliasing).

### Broadcast với bên tiêu thụ chậm {#broadcast-with-a-slow-consumer}

Bên đăng ký chậm nhất của một kênh broadcast sẽ chặn ngưỡng sử dụng bộ nhớ của toàn kênh
(lên tới `capacity`). Bên tiêu thụ chậm nhận được `BroadcastRecvError.Lagged(n)` — trong đó
`n` là số thông điệp bị bỏ lỡ — và đọc tiếp từ thông điệp cũ nhất còn giữ. Nếu bạn không thể
chấp nhận mất thông điệp, hãy cấp cho mỗi bên tiêu thụ một kênh MPSC riêng.

### Quên `drop(tx)` trong các worker {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // thiếu: drop(tx);  — nhưng biến này vẫn tự hủy khi tác vụ thoát
    };
}
drop(tx);    // hủy tay cầm chính
```

Khi tác vụ thoát, các giá trị bị bắt giữ (captured) sẽ tự động bị hủy; gọi `drop(tx)` tường minh
ở phía đầu cấp dữ liệu là cách chuẩn mực để báo hiệu kết thúc đầu vào cho các bên tiêu thụ.

## Xem thêm {#see-also}

- **[`stdlib/async`](/vi/docs/stdlib/async)** — API kênh truyền đầy đủ.
- **[Nursery](/vi/docs/cookbook/nursery)** — phân tán tác vụ có giám sát với
  các mẫu song song giới hạn.
- **[Bộ lập lịch (Scheduler)](/vi/docs/cookbook/scheduler)** — điều phối tác vụ
  có nhận biết độ ưu tiên.
- **[Khả năng phục hồi (Resilience)](/vi/docs/cookbook/resilience)** — thử lại / bộ ngắt mạch
  xếp lớp trên các mẫu kênh truyền.
- **[Hướng dẫn đường ống async](/vi/docs/tutorials/async-pipeline)** —
  ví dụ thực tế sử dụng cả bốn loại kênh.
