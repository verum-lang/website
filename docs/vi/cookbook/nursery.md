---
title: "Đồng thời có cấu trúc với nursery"
description: "Nhóm các tác vụ con, hợp nhất chúng ở cuối một khối lệnh và khôi phục lỗi định kiểu."
locale: "vi"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/vi/docs/cookbook/nursery"
---

# Đồng thời có cấu trúc với `nursery` {#structured-concurrency-with-nursery}

Một **nursery** nhóm các tác vụ con lại với nhau. Trình thông dịch hợp nhất (join) chúng ở mọi lối thoát
khỏi phần thân, trong khi các giá trị cục bộ của phần thân vẫn còn sống. Một tác vụ con có thể báo cáo
một lỗi định kiểu cho khối `recover` bao quanh.

Văn phạm của `nursery` trong Verum:

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## Khôi phục lỗi từ tác vụ con {#recover-a-child-failure}

Tác vụ con và bên gọi cùng dùng chung khai báo `NurseryError`. Bên gọi
kiểm tra thông điệp thực tế và trả về `37`.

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

## Tùy chọn lập lịch {#scheduling-options}

Một giá trị timeout nguyên sẽ đặt ngân sách theo mili-giây. Trình thông dịch kiểm tra
hạn chót đơn điệu (monotonic deadline) khi một tác vụ con nhường quyền (yield) hoặc chờ công việc (`await`). Nếu hết
thời gian, nursery sẽ ngắt các công việc đang chờ và đợi chúng kết thúc.
Một tác vụ con tự xử lý việc ngắt hoặc chặn luồng của nó có thể kéo dài
thời gian chờ này. Trình thông dịch ghi nhận `max_tasks` và `on_error`. Hành vi
lập lịch của chúng được mô tả trong tài liệu tham chiếu ngôn ngữ. [Tùy chọn nursery](/vi/docs/language/async-concurrency#options)

## Song song có giới hạn {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// Cách dùng:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) cung cấp giới hạn đồng thời không chặn;
`Mutex.lock()` (`core.sync.mutex`) là đồng bộ và chỉ được giành lấy
sau khi `.await` hoàn tất. Ở lối thoát bình thường, nursery hợp nhất các tác vụ con.

## Bắn-và-quên với giám sát {#fire-and-forget-with-supervision}

Đối với các tác vụ nền chạy dài ngày cần ngữ nghĩa khởi động lại — hãy dùng
`Supervisor` thay cho `nursery`:

`Supervisor` là một **giao thức** không có trình triển khai nào trong cây mã;
`SupervisorHandle` là kiểu cụ thể. Hàm khởi chạy của một tác vụ con là một
đối số truyền cho `supervise`, chứ không phải một trường trong đặc tả của nó — `ChildSpec` chỉ mang
chính sách: `name`, `restart`, `shutdown_timeout_ms`, `max_restarts`,
`restart_window_secs`, `priority`.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // tối đa 5 lần khởi động lại mỗi 60 giây
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Các bộ giám sát mở rộng ngữ nghĩa của nursery bằng chính sách khởi động lại — xem
[`stdlib/runtime`](/vi/docs/stdlib/runtime).

## Bộ xử lý (Handlers) {#handlers}

Dùng `recover |error| { ... }` để xử lý lỗi của tác vụ con. Phần thân và biểu thức
khôi phục của nó phải tạo ra cùng một kiểu. Một `NurseryError` được ném ra
sẽ giữ nguyên biến thể và phần tải của nó. Hàm bao quanh sẽ nhận lấy
lỗi khi nursery không có bộ xử lý khôi phục.

Một lệnh trả về sớm sẽ đợi các tác vụ con trước khi giải phóng các giá trị cục bộ.
Việc hủy từ bên ngoài thông qua `on_cancel` đòi hỏi hỗ trợ từ bộ lập lịch.

## Các cạm bẫy {#pitfalls}

### Không vươn ra ngoài nursery để chạm vào tài nguyên do nó quản lý {#don-t-reach-outside-the-nursery-for-resources-it-manages}

Một nursery có thể hủy một tác vụ giữa chừng; việc vươn "ra ngoài" có thể làm rò rỉ
trạng thái xây dựng dở dang:

```verum
// Sai: `result` có thể chứa trạng thái dở dang không nhất quán khi bị hủy
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (bị từ chối về mặt cú pháp: `result` được chia sẻ khả biến mà không có Mutex)

// Đúng: gói phạm vi `result` vào phần thân nursery và chỉ khóa sau `.await`
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### Dùng `Supervisor` để khởi động lại {#use-a-supervisor-for-restart}

Các tác vụ của `nursery` không tự khởi động lại khi gặp lỗi. Đối với các dịch vụ
chạy dài ngày cần "nếu worker sập, hãy khởi động một worker mới", hãy dùng
`SupervisorHandle`.

### Một lệnh `spawn` không có `nursery` vẫn hợp lệ {#a-spawn-without-a-nursery-is-still-legal}

Một lệnh `spawn` trần không có nursery bao quanh sẽ trả về một `JoinHandle`
mà bên gọi phải `await`. Cách này đúng cho các phép hợp nhất hai tác vụ phát sinh cục bộ
(`let h = spawn work(); ...; h.await;`) — nhưng khiến ta không thể
đảm bảo tác vụ sẽ không sống lâu hơn bên gọi nó.

### Lồng các nursery {#nesting-nurseries}

Một nursery bên trong sẽ hợp nhất các tác vụ con của chính nó. Khi một tác vụ con tạo ra nursery riêng của nó, phạm vi bên ngoài sẽ đợi tác vụ con đó như một tác vụ đơn lẻ.

## Xem thêm {#see-also}

- **[async → nursery](/vi/docs/stdlib/async)** — tài liệu API đầy đủ.
- **[runtime → giám sát](/vi/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/vi/docs/language/async-concurrency)** —
  văn phạm và tài liệu tham chiếu chuẩn tắc.
- **[Khả năng phục hồi (Resilience)](/vi/docs/cookbook/resilience)** — thử lại, ngắt mạch,
  cách ly khoang (bulkheads) xếp lớp trên nursery.
- **[Kênh truyền (Channels)](/vi/docs/cookbook/channels)** — để giao tiếp giữa các tác vụ
  bên trong một nursery.
- **[Hướng dẫn pipeline bất đồng bộ](/vi/docs/tutorials/async-pipeline)** —
  ví dụ mang dáng dấp môi trường production.
