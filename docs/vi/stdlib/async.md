---
sidebar_position: 1
title: async
description: Future, tác vụ, kênh truyền, luồng, bộ định thời, nursery, select, thực thi song song.
status: partial
status_detail: "Phạm vi kiểm thử tuân thủ khác nhau tùy theo API và backend. Một số chương trình bất đồng bộ biên dịch và chạy ở chế độ native, nhưng điều này không chứng minh sự tương đồng cho mọi bộ thực thi, thời hạn, đường dẫn hủy bỏ hay dọn dẹp tài nguyên. Chuỗi lệnh LocalExecutor được mô tả trên trang này sẽ gây panic ngay khi có tác vụ cần điều phối, và block_on cũng thất bại; sử dụng spawn kết hợp await trên handle thì hoạt động — xem mục LocalExecutor."
locale: "vi"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/vi/docs/stdlib/async"
---

# `core.async` — Thực thi bất đồng bộ {#core-async-asynchronous-execution}

**Kiểm tra backend:** các kiểm thử HTTP trên trình thông dịch bao phủ
phản hồi nhị phân, thời hạn tiêu đề, hủy bỏ trước khi đọc và thời hạn
tổng thể khi các tiêu đề đến chậm. Cùng đường dẫn HTTP hoàn chỉnh đó
hiện thiếu xác thực AOT native. Các kiểm tra native bao phủ trường hợp
hàm xử lý eager thành công, lỗi định kiểu và panic được bắt lại; chúng
không khẳng định tính đúng đắn chung cho việc hủy bỏ hoặc dọn dẹp tài nguyên. Xem
[đánh giá bất đồng bộ eager](/vi/docs/language/async-concurrency#async-functions)
và [vòng đời guard](/vi/docs/language/async-concurrency#mutex-rwlock).

Bộ công cụ bất đồng bộ đầy đủ trong **Ring 3 (`runtime`)**: giao thức `Future`, bộ thực thi (executor), kênh truyền (channel), luồng bất đồng bộ (stream), bộ định thời và chu kỳ (timer & interval), đồng thời có cấu trúc (`nursery`), đua tranh (`select`), giao thức I/O bất đồng bộ, hàng rào panic, chẩn đoán (diagnostics), cầu dao ngắt mạch (circuit breaker), chính sách thử lại, và các hàm hỗ trợ song song.

## Chọn nguyên thủy bất đồng bộ {#choosing-an-async-primitive}

Hãy bắt đầu với nguyên thủy bậc cao phù hợp với mô hình điều phối của bạn; chỉ hạ xuống `Poll<T>` và `Waker` bên dưới khi cần tự cài đặt future hoặc stream tùy chỉnh.

| Nhu cầu | Sử dụng | Mô-đun |
|---|---|---|
| Một thao tác bất đồng bộ đơn lẻ | `async fn` + `.await` | Tích hợp trong ngôn ngữ + `core.async.future` |
| Các tác vụ con đồng thời gắn với một phạm vi | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Tác vụ nền tách rời | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Truyền thông điệp điểm-tới-điểm (MPSC / có giới hạn) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Sự kiện phát tán một-tới-nhiều | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Đua tranh nhiều nhánh bất đồng bộ | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Chuỗi giá trị bất đồng bộ | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Giới hạn số thao tác đồng thời | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Tạm ngủ, quá thời gian hoặc nhịp định kỳ | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Cô lập panic bên trong một future tường minh | `panic_safe(future)` | `core.async.panic_fence` |

## Bắt đầu nhanh {#quick-start}

Viết trực tiếp `async fn` và `.await`, hoặc kết hợp các máy trạng thái `Poll<T>` định kiểu khi cài đặt các future tùy chỉnh:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Trạng thái mô-đun {#module-status}

Mỗi mô-đun `core.async.*` mang một trạng thái tuân thủ (conformance) rõ ràng
mô tả mức độ bao phủ đã đo đạc và phạm vi backend của từng bề mặt API.
Trạng thái này là bảng chân trị trên bề mặt API của mô-đun khi được thực thi
bởi `core-tests/async/<module>/` dưới cả `verum test --interp` (trình thông dịch VBC (mã byte Verum) Tầng 0)
và `verum test --aot` (LLVM AOT Tầng 1, `--test-threads 1`).

| Trạng thái | Ý nghĩa |
|---|---|
| **complete** | Mọi thứ mà **stable** yêu cầu, cộng với ngưỡng bao phủ mà bảng kiểm kê tuân thủ đặt ra cho mức cao nhất: các định luật đại số được ghim bằng kiểm thử thuộc tính, tích hợp liên thư viện chuẩn đã được xác minh, và các phát hiện kiểm toán của mô-đun đã được xử lý hoặc điều hướng. Mức hoàn chỉnh cũng yêu cầu kiểm tra đầu-cuối trên cả trình thông dịch và backend AOT native; riêng **stable** không hàm ý điều này. |
| **stable** | Bộ kiểm thử được bao phủ vượt qua dưới trình thông dịch. Phạm vi bao phủ native phải được nêu riêng; trạng thái này không thiết lập sự tương đồng giữa các backend. Xem [quy ước trạng thái dùng chung](./status-convention.md#status-keywords). |
| **partial** | Chỉ một tập con của API có mức độ bao phủ đã đo đạc. Hãy tham khảo các giới hạn cụ thể theo backend trước khi sử dụng; một kiểm thử vượt qua hoặc không bị bỏ qua tự thân không phải là đảm bảo an toàn cho môi trường sản xuất. |
| **regression-only** | Mô-đun đang bị chặn bởi các khiếm khuyết ở thư viện chuẩn thượng nguồn hoặc cấp ngôn ngữ. Các kiểm thử API công khai không vượt qua; chỉ có các kiểm thử hồi quy được đánh dấu `@ignore` ghim lại các dạng lỗi đã biết. Tránh dùng trong môi trường sản xuất. |
| **undocumented** | Tài liệu trong tham chiếu này là nguồn chuẩn xác, nhưng mô-đun chưa được đưa qua bộ kiểm thử tuân thủ `core-tests/`; hãy tham khảo phần khai báo mã nguồn để biết chi tiết thời gian chạy. |
| **unverified** | Bộ kiểm thử tuân thủ chưa được chạy trên mô-đun này, nên không có mục nào trên dòng này là kết quả đo đạc. Khác với **undocumented**: mô-đun ĐÃ được đưa vào `core-tests/`, nhưng chưa có kết quả nào được ghi nhận trong bảng kiểm kê tuân thủ. |

| Mô-đun | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy làm hàng rào bảo vệ bao phủ đại số hai trạng thái. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` so sánh địa chỉ dữ liệu và hai hàm callback đánh thức. Một bản sao (clone) so sánh bằng với bản gốc. Hai giá trị `noop_waker()` được khởi tạo độc lập có thể so sánh không bằng nhau trong trình thông dịch. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — khởi tạo, các biến thể `SelectResult` và tương tác với `Maybe`. Các future tự điều phối có thể trả về một giá trị sở hữu hoặc một tham chiếu được giữ cho bên gọi. `join` và `select` tổng quát có thêm các ràng buộc về quyền sở hữu. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — các biến thể `BackoffStrategy`, độ bao phủ khớp mẫu `match`, và các bộ sinh độ trễ ngẫu nhiên `Backoff` (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) dựa trên `random_u64` vượt qua dưới `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — định danh tác vụ và đại số lỗi join có độ bao phủ tập trung; thực thi bộ lập lịch hoàn chỉnh vẫn bị giới hạn bởi tích hợp runtime. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — các biến thể vòng đời `TaskLifecycleState`, phân hoạch, phân loại trạng thái kết thúc và biểu đồ tần suất `List`. Mô-đun kiểu dữ liệu thuần túy — không phụ thuộc runtime. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — một trình quan sát đang chờ có thể thay thế waker của nó hoặc hủy đăng ký khi bị hủy (drop). Việc hủy bỏ sẽ đánh thức các trình quan sát đã đăng ký và công bố lý do trước khi gọi các callback. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — đại số biến thể `TrySendError` và `TryRecvError`, khôi phục tải trọng (payload), và phân loại tín hiệu thử lại. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy`, và tương tác với `Maybe`. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError`, và ghi nhận kết quả đua tranh. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — các chính sách `NurseryErrorBehavior` và thứ tự ưu tiên/mức độ nghiêm trọng. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, thứ tự `Priority`, và phân loại khởi động lại. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — vòng đời cầu dao ngắt mạch `CircuitState` (`Closed` → `Open` → `HalfOpen` → `Closed`) và phân loại lần thử. |
| `executor.vr`      | **partial** (bề mặt cấu hình) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — bề mặt cấu hình vượt qua dưới `--interp`: khởi tạo `RuntimeBuilder`, các setter và chuỗi builder đầy đủ, các cấu hình mẫu `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) và bề mặt setter, các tập chứa số lượng lớn builder, và các định luật đại số mà các cấu hình mẫu tuân theo. Chu trình khép kín `block_on(future)` trực tiếp thiếu sự tương đồng ở runtime native. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy vượt qua dưới `--interp`, bao phủ các định luật `size_hint` tại các biên empty / once / repeat, tính bền vững khi cạn kiệt của vòng lặp poll, kết thúc do bộ sinh điều khiển qua `stream_from_fn`, rút cạn một `List` qua trình điều khiển poll thủ công, và nhân bản các phần tử tổng quát. Phạm vi bao phủ cho các bộ điều hợp nối chuỗi (`map` / `filter` / `take` lồng nhau) vẫn còn một phần đằng sau cơ chế điều phối `implement` có ràng buộc. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — gắn với runtime; đòi hỏi bao phủ trên môi trường kiểm thử bộ thực thi |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — bề mặt khởi tạo cho `Sleep`, `SleepUntil` và `Delay`, phân hoạch tức thời so với nhịp đầu tiên của `TimerInterval`, chu trình máy trạng thái debounce và throttle, từ chối thời điểm không đơn điệu, đặt lại rồi nhận trên các khoảng thời gian tiêu biểu, và đẳng thức `TimeoutError`. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — bù trôi cho `Interval.tick()` dạng chặn, các hàm khởi tạo `AsyncInterval`, `reset()`, và kẹp chu kỳ âm về 0; việc poll luồng `AsyncInterval` trực tiếp đòi hỏi một bộ thực thi đang hoạt động. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, và việc poll `WriteFuture<W>` thuộc quyền sở hữu qua các trạng thái pending, tiến triển từng phần, `WriteZero`, và lỗi I/O. |
| `parallel.vr` | **partial** (trình thông dịch) | Các hàm hỗ trợ tập hợp xử lý các phần tử theo thứ tự. Trình thông dịch hỗ trợ bắt giữ theo quyền sở hữu và từ chối bắt giữ ngăn xếp khả biến trong một visitor. [Kiểm thử tập hợp](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (trình thông dịch) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — bọc một future tường minh bằng `panic_safe(future)`. Một lần poll trả về pending có thể được thử lại. Một lần poll sẵn sàng trả về `Result.Ok(value)`, và một panic xảy ra trong lần poll bên trong trả về `Result.Err(info)` kèm thông điệp và vị trí tùy chọn. Cả hai kết quả đều kết thúc hàng rào bảo vệ. Poll lại nó sẽ gây panic. Hàng rào giữ future bên trong cho đến khi hàng rào bị hủy, vì vậy một giá trị sẵn sàng có thể mượn từ nó. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — việc nhận giấy phép theo hàng đợi, hủy bỏ, hoàn trả giấy phép và đóng semaphore. |
| `async_iterator.vr`| **complete** (bề mặt giao thức) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy vượt qua dưới trình thông dịch. Bao phủ việc gắn `AsyncIterator` và `IntoAsyncIterator`, các kiểu tổng quát ràng buộc giao thức (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), triển khai phủ tự chuyển đổi `IntoAsyncIterator`, phép chiếu kiểu liên kết `B.IntoAsyncIter` tại biên hàm, và các chữ ký khứ hồi `List<A: AsyncIterator>`. Một triển khai phủ `Stream`→`AsyncIterator` không được cung cấp; mỗi kiểu có dạng `Stream` tự mang triển khai `AsyncIterator` trực tiếp trong mô-đun sở hữu nó. |
| `intrinsics.vr`    | **partial**  | [Kiểm thử polling](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) bao phủ các tải trọng sẵn sàng, một future đang chờ và thông báo đánh thức do bên gọi cung cấp. Các thao tác spawn và sleep đòi hỏi một bộ thực thi đã được cấu hình. |

### Phạm vi kiểm tra của backend {#backend-coverage}

Một chương trình bất đồng bộ eager cơ bản biên dịch thành tệp thực thi native:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` tạo ra một tệp nhị phân native có đầu ra được ghi nhận là `async=42`.
Kiểm chứng đối chứng này xác nhận việc thực thi bất đồng bộ eager cơ bản, không phải tính đúng đắn đầy đủ của bộ thực thi hay việc dọn dẹp tài nguyên.

Một giấy phép (permit) semaphore đã nhận sẽ tiêu thụ một khe. Giải phóng tường minh và thoát khỏi phạm vi đều hoàn trả khe đó đúng một lần. Các tiến trình chờ nhận giấy phép theo thứ tự hàng đợi. Nếu một tiến trình chờ đã được thông báo bị hủy trước khi nhận giấy phép, tiến trình chờ còn sống tiếp theo sẽ được đánh thức. Đóng semaphore sẽ đánh thức các tiến trình đang chờ nhận với `SemaphoreError.Closed`.

## `Poll<T>` — đại số hai trạng thái {#poll-the-two-state-algebra}

> **Trạng thái: partial.**
> Được bao phủ bởi các bộ kiểm thử đơn vị, thuộc tính, tích hợp và hồi quy làm hàng rào bảo vệ
> dưới trình thông dịch (`--interp`) và AOT (`--aot --test-threads 1`).
> Bao phủ các định luật dạng `Functor` (đồng nhất, hợp thành, `Pending` là
> phần tử hấp thụ), chu trình đẳng cấu `Maybe`, và các giao thức `Eq` /
> `Clone` / `Default` trên một miền tải trọng `Int` đại diện.
> Bộ kiểm thử tuân thủ:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

Đại số trạng thái poll nền tảng. Mọi bề mặt bất đồng bộ trong thư viện chuẩn
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, kiểm tra hủy bỏ,
…) đều trả về `Poll<T>` làm tín hiệu hoàn thành trên đường dẫn nóng.

```verum
public type Poll<T> is
    | Ready(T)      // phép tính đã hoàn thành với giá trị
    | Pending;      // chưa hoàn thành — bên gọi phải poll lại
```

### Vị từ kiểm tra {#predicates}

```verum
p.is_ready() -> Bool         // O(1), được nội tuyến hóa
p.is_pending() -> Bool       // O(1), được nội tuyến hóa; is_ready ⊕ is_pending = true ∀ p
```

### Ánh xạ hàm tử (functorial map) {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` là phần tử hấp thụ: `Pending.map(f) == Pending` với mọi
`f`; closure không bao giờ được gọi. `Ready(t).map(f)` hiện thực hóa
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Trích xuất giá trị {#extraction}

```verum
p.unwrap(self)            -> T                  // panic nếu là Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` là cầu nối chuẩn mực sang `Maybe<T>`: `Ready(t) ↔ Some(t)`
và `Pending ↔ None`. Chiều ngược lại là triển khai `From<Maybe<T>>`
bên dưới; cả hai hợp lại tạo thành một đẳng cấu cấu trúc giữa
`Poll<T>` và `Maybe<T>` trên bề mặt quan sát được.

### Chuyển đổi kiểu {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Khởi tạo `Poll.Ready`.** Chỉ `From<Maybe<T>> for Poll<T>` được cung cấp
> để việc chuyển đổi từ `Maybe<U>` không bao giờ chồng chéo lên một triển khai phủ
> tổng quát `From<T>`. Hãy viết trực tiếp `Poll.Ready(value)` để bọc một giá trị cụ thể;
> cách viết này tường minh, không mơ hồ và hạ thấp trực tiếp thành hàm tạo biến thể.

### `Poll<Result<T, E>>` — kết hợp kết quả bất đồng bộ {#poll-async-result-composition}

`map_ok` / `map_err` nằm trên dạng `Poll<Result<T, E>>` để các hàm
bất đồng bộ có `Output` là `Result<T, E>` kết hợp được mà không cần
phân rã trung gian.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // viết tắt của Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // viết tắt của Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` vẫn là phần tử hấp thụ ở cả hai nhánh:
`Pending.map_ok(f) == Pending` và `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (không bọc lại); đối xứng
với `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Triển khai giao thức {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // theo cấu trúc trên Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Các định luật đại số {#algebraic-laws}

Tất cả đều được ghim bởi `core-tests/async/poll/property_test.vr`:

| Định luật | Phát biểu |
|---|---|
| **Đồng nhất hàm tử** | `p.map(\|x\| x) == p` |
| **Hợp thành hàm tử** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending hấp thụ map** | `Pending.map(f) == Pending` |
| **Khứ hồi Maybe** | `Poll.from(p.ready()) == p` |
| **Bảo toàn nhánh Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; đối xứng với `map_err` |
| **Eq phản xạ / đối xứng / bắc cầu** | các định luật đẳng thức chuẩn trên kiểu mang hai biến thể |
| **Bất biến Default** | `Poll.default() = Pending` với mọi kiểu tải trọng |

### Khớp mẫu {#pattern-matching}

`Poll<T>` vét cạn trên hai nhánh; lồng với `Maybe` hoặc `Result` cho
các mẫu tổ hợp phổ biến:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## Giao thức `Future` {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` gọi callback của nó đúng một lần, khi future đầu vào trả về `Ready`.
Ví dụ, giả sử `reading` trả về `Pending` hai lần, rồi `Ready(41)`.
Nếu `adjust` cộng thêm `32` vào một số nguyên, `reading.map(adjust).await` sẽ trả về `73`.

`FutureExt.block()` tiêu thụ future và poll nó bằng một waker không làm gì (no-op). Sau
`Pending`, nó nhường luồng hiện tại và poll lại. Hãy dùng nó cho các future
tự tiến triển qua các lần poll liên tiếp. Hãy dùng runtime bất đồng bộ cho các future cần
một sự kiện I/O, bộ định thời hoặc kênh truyền đánh thức chúng.

Một future có thể trả về một tham chiếu do bên gọi cung cấp. Ví dụ, một future
giữ `source: &Int` có thể trả về `Pending` trong khi cập nhật một trường `Bool`,
rồi trả về `Poll.Ready(self.source)`. Bên gọi phải giữ cho số nguyên gốc
còn sống trong suốt thời gian sử dụng kết quả. Một tham chiếu tới trường của chính
future bị tiêu thụ hoặc tới ngữ cảnh poll tạm thời không thể thoát ra khỏi `block()`.

Khi một future cụ thể trả về tham chiếu do bên gọi cung cấp, `.await`
bảo toàn vòng đời của tham chiếu đó qua `Pending` và `Ready`. Nếu
`poll` trả về `&self.value`, hãy giữ future trong một biến cục bộ. Sử dụng
tham chiếu trước khi poll hoặc thay đổi future đó lần nữa.

Trong trình thông dịch, việc await một future tạm thời sẽ hủy (drop) nó một lần khi việc poll
trả về `Ready` hoặc ném lỗi. Bên gọi nhận được giá trị được ném ban đầu.
Việc await một future có tên giữ nó sống cho đến khi chủ sở hữu hủy nó.

Việc await một tham số có kiểu `F: Future` sẽ gọi phương thức `poll` đã chọn của nó.
Một hàm bất đồng bộ tổng quát có thể chuyển tiếp future và trả về `F.Output`.
Đối với kết quả mượn một giá trị của bên gọi, hãy giữ giá trị đó sống qua
lần sử dụng cuối cùng của kết quả. Trong mã native, giải tham chiếu một tham chiếu được bắt giữ bởi
một nhánh `select` có thể trả về địa chỉ của nó.

Một hàm tổng quát có thể công bố future nào mà nó await. Ví dụ,
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` có thể được
nhập khẩu và gọi với một future trả về tham chiếu do bên gọi
cung cấp. Bên gọi cần bằng chứng rằng `poll` được chọn trả về tham chiếu
đó. Một kết quả trỏ vào future bị tiêu thụ hoặc ngữ cảnh poll tạm thời
của nó sẽ nhận lỗi `E312`. Một hàm chỉ trả về một giá trị dự phòng riêng biệt
có thể chấp nhận cùng future đó mà không cần poll nó.

Một triển khai được nhập khẩu mà tệp lưu trữ của nó chỉ cung cấp phần khai báo của
`poll` có thể tạo ra lỗi `E312` cho một kết quả tham chiếu, bao gồm cả tham chiếu do
`Poll.Ready(self.source)` trả về. Trình kiểm tra cần biết nguồn gốc của tham chiếu đó.

### Hàm khởi tạo {#factories}

```verum
ready(value) -> ReadyFuture<T>             // hoàn thành ngay lập tức
pending<T>() -> PendingFuture<T>         // không bao giờ hoàn thành
lazy(|| compute()) -> Lazy<F, T>           // closure trì hoãn
```

### Bộ tổ hợp (cũng có trên `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // cho các tác vụ con trả về Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // dừng sớm khi có Err
select(fut1, fut2)             -> Select2                 // tác vụ hoàn thành trước sẽ thắng
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // bên thắng; bên thua bị hủy
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` poll các future theo thứ tự đầu vào cho đến khi có một future
sẵn sàng. `value` và `index` đếm từ 0 của nó xác định bên thắng. Danh sách
`remaining` chuyển giao các future còn lại cho bên gọi theo đúng thứ tự
ban đầu. Đầu vào rỗng trả về `SelectError.EmptyInput`.

`core.async.select.try_first` await từng future theo thứ tự đầu vào cho đến khi có một future
thành công. Nó trả về giá trị đó và giải phóng các future chưa được poll. Nếu mọi
future đều thất bại, nó trả về `TryFirstError.LastError` kèm lỗi cuối cùng. Đầu vào
rỗng trả về `TryFirstError.EmptyInput`.

`try_join_all(futures).await` poll các tác vụ con theo thứ tự đầu vào. Khi một tác vụ con
trả về lỗi, lời gọi trả về lỗi đó ngay lập tức và giải phóng các tác vụ con
khác. Khi thành công, các giá trị xuất hiện theo thứ tự đầu vào ngay cả khi các tác vụ con sau
hoàn thành trước. Một đầu vào rỗng thành công với một danh sách rỗng.

`join(left, right).await` bảo toàn thứ tự của hai đầu vào. Nếu mỗi tác vụ con
trả về một tham chiếu do bên gọi cung cấp, cặp kết quả giữ hai tham chiếu đó.
Cả hai tham chiếu vẫn trỏ đến các số nguyên gốc. Ví dụ, giải tham chiếu
các kết quả cho các đầu vào tham chiếu tới `41` và `32` cho tổng bằng `73`.

Một lần poll pending giữ cho cả hai tác vụ con còn sống. Khi cả hai hoàn thành ở lần poll tiếp theo,
`join` trả về kết quả đầu ra của chúng và giải phóng mỗi tác vụ con một lần. Với `select`, nếu
nhánh trái đang pending và nhánh phải trả về `73`, kết quả là
`SelectResult.Right(73)`. Cả hai tác vụ con đều đã được giải phóng khi lần poll này trả về.

`core.async.future.select(left, right).await` poll nhánh trái trước.
Nếu cả hai đều sẵn sàng, nó trả về `SelectResult.Left` và hủy nhánh phải.
Nhánh thắng có thể trả về một tham chiếu tới giá trị do bên gọi sở hữu. Mỗi nhánh
phải giữ các tham chiếu tới trường của chính nó và tới ngữ cảnh poll nằm trong phạm vi
lần poll của nó. Nếu trình kiểm tra không thể xác lập vòng đời đó, lời gọi sẽ nhận lỗi `E312`.

---

## Tác vụ (Task) {#tasks}

Các API tác vụ được khai báo trong
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
Lấy `TaskId` từ `Task.id()`, `JoinHandle.id()`, hoặc `TaskId.new()` (trường
`public id: Int` của nó có thể đọc trực tiếp hoặc qua `as_int()`), và so sánh hoặc
băm các định danh thông qua `PartialEq`, `Eq`, `Hash`, và `Debug`. `JoinError`
triển khai `PartialEq`, `Eq`, `Debug`, và `Display`; các trường hợp của nó là `Cancelled`
và `Panicked`.

| Thao tác | Kết quả / hành vi |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` cho future được cung cấp |
| `spawn_blocking(f)` | `JoinHandle<T>` cho một hàm chặn trả về `T` |
| `spawn_detached(future)` | Khởi chạy một tác vụ không có join handle |
| `yield_now()` | `YieldNow`, một future lập lịch hợp tác |
| `h.cancel()` | Yêu cầu hủy bỏ một `JoinHandle` |
| `h.detach()` | Tách handle để tác vụ tiếp tục chạy độc lập |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` thông qua triển khai `Future` của handle |

Một callback chặn có thể chuyển quyền sở hữu một giá trị sang luồng công nhân (worker) của nó. Hãy truyền một hàm
đồng bộ có tên, hoặc truyền trực tiếp một closure `move` cho `spawn_blocking`.
Các giá trị được bắt giữ và kết quả phải triển khai `Send`. Ví dụ, nếu
`input` sở hữu một bản ghi `Send` có `n` bằng `74`, thì
`spawn_blocking(move || { input.n + 3 })` tạo ra một handle hoàn thành
với `Result.Ok(77)`. Việc bắt giữ một tham chiếu tới biến cục bộ của bên gọi
sẽ không vượt qua bước kiểm tra chuyển giao.

Triển khai `Future` của nó bổ sung kết quả join: với một tác vụ có `T` là
`Result<Value, WorkError>`, `Output` của nó là
`Result<Result<Value, WorkError>, JoinError>`. Lỗi ứng dụng và
lỗi join nằm ở các tầng khác nhau; `Cancelled` và `Panicked` không có
tải trọng.

**Giới hạn đã biết:** từ khóa `spawn` cũng có một đường dẫn task-handle của trình biên dịch
trả về trực tiếp kết quả thân tác vụ. Không được mặc định rằng các phương thức và `Future.Output`
của bản ghi thư viện áp dụng cho mọi handle của từ khóa, hoặc cố gắng đạt được bằng cách thêm chú thích. Xem
[hợp đồng hoàn thành tác vụ](/vi/docs/cookbook/async-basics#task-results-and-join-errors)
trước khi lưu trữ các handle trong một tập hợp hoặc một lớp bọc tổng quát.

### `JoinSet<T>` — tập tác vụ động {#joinset-dynamic-task-collection}

Mount `JoinSet` một cách tường minh từ `core.async.task` (gốc `core.async` không tái xuất nó):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// Bản thân `JoinSet<T>` CHÍNH LÀ future — `implement<T> Future for JoinSet<T>`
// với `Output = Result<T, JoinError>`. Await nó sẽ trả về tác vụ ĐẦU TIÊN
// hoàn thành và xóa tác vụ đó khỏi tập hợp, nên điều kiện lặp
// là kiểm tra rỗng. Không có `join_next`.
// Cũng cung cấp `len()`, `cancel_all()`, và `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // không có tải trọng
    }
}
```

---

## Kênh truyền (Channel) {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Mỗi đầu cuối là affine. Di chuyển một sender vào trong một bản ghi sẽ chuyển giao sender đó cho
bản ghi. Gọi `tx.clone()` khi hai chủ sở hữu cần gửi dữ liệu. Hủy bỏ một sender
vẫn giữ các sender ngang hàng khác được kết nối. Sau khi sender cuối cùng bị hủy, receiver
có thể rút cạn các thông điệp trong hàng đợi, rồi `try_recv()` báo `TryRecvError.Disconnected`.
Hủy bỏ receiver làm cho `try_send(value)` trả lại giá trị chưa gửi được trong
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // không giới hạn (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // bí danh trong `core.async.channel`
bounded_channel<T>(cap)                                 // bí danh trong `core.async.channel`

// API đồng bộ
tx.send(value)  -> Result<(), SendError<T>>               // chặn (futex) nếu kênh có giới hạn bị đầy
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // có thời hạn

// API bất đồng bộ — có thể await với áp suất ngược dựa trên waker
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; hoàn thành khi đóng

// Kiểm tra trạng thái
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Receiver (cũng triển khai Future<Output = Maybe<T>> và AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // chặn đồng bộ
rx.recv_fut() -> RecvFut<T>                               // Future bất đồng bộ tường minh
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // rút hàng loạt vào buf trong một khóa
rx.recv_batch(max) -> List<T>                             // rút hàng loạt trả về List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver triển khai Stream<Item = T> — dùng được với `for await msg in rx { ... }`
// và mọi bộ tổ hợp của StreamExt (map, filter, take, v.v.).
```

### Áp suất ngược bất đồng bộ {#async-backpressure}

Đầu gửi có thể được nhân bản. Đầu nhận có một chủ sở hữu duy nhất
và có thể được di chuyển. Một kênh có giới hạn chấp nhận `send_async(value)` ngay lập tức
khi còn chỗ trống. Một thao tác gửi sẵn sàng hoàn thành mà không cần nhân bản waker của nó. Khi
hàng đợi đầy, việc poll sẽ đăng ký waker của sender. Nếu có chỗ trống mở ra hoặc
receiver đóng lại trong quá trình đăng ký, sender sẽ lập lịch cho một lần poll khác.
Việc lấy một thông điệp ra sẽ đánh thức các sender đang chờ để thử lại. Hủy bỏ một lệnh gửi đang chờ
sẽ xóa đăng ký của nó.

Mỗi lần gọi `rx.recv_fut()` tạo ra một future với đăng ký đánh thức riêng.
Nhiều future nhận có thể cùng chờ trên một đầu cuối. Hủy một future sẽ hủy bỏ
lượt chờ của nó và giữ các trình đọc khác vẫn được đăng ký. Poll lại một lượt nhận đang chờ
sẽ thay thế waker của nó. Một thông điệp trong bộ đệm được chuyển giao một lần, và một kênh đã đóng,
đã rút cạn sẽ trả về `Maybe.None`. Cả hai đường dẫn sẵn sàng đều bỏ qua việc nhân bản waker.

Đóng receiver sẽ đánh thức các lệnh gửi đang chờ. Lần poll tiếp theo trả về
`Result.Err(SendError(value))` kèm theo giá trị chưa gửi ban đầu. Một tham chiếu
được lưu trong thông điệp giữ nguyên vòng đời của đối tượng được tham chiếu. Các thông điệp đã nằm
trong hàng đợi vẫn sẵn sàng cho receiver đọc. Lệnh đồng bộ
`send(value)` chờ trên cùng điều kiện sức chứa đó bằng một từ khóa chờ (wait word) của hệ điều hành.

### Tích hợp hủy bỏ {#cancellation-integration}

Cả hai biến thể bất đồng bộ đều nhận một tham số `&CancellationToken` qua
`*_cancellable` — khi token kích hoạt, future hoàn tất ngay lập tức
với `Err(CancellationError)` hoặc `Err(CancellableSendError.Cancelled(..))`,
hủy đăng ký waker và trả lại quyền điều khiển. Mẫu sử dụng:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // kênh đã đóng
        Err(_)      => return,   // shutdown đã kích hoạt
    },
    _ = idle_timeout.await => return,
}
```

### Kênh một lần — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Mỗi đầu cuối có một chủ sở hữu. `oneshot<T>()` đồng bộ hóa việc công bố dữ liệu
(`OneshotSender.send`), đóng kênh khi hủy sender (`Drop for OneshotSender<T>`),
poll từ receiver (`Future for OneshotReceiver<T>`), và hủy receiver
(`Drop for OneshotReceiver<T>`) dưới một khóa trạng thái duy nhất, do đó các bên gọi
đồng thời không thể gặp `RecvError` giả trong lúc sender đang công bố dữ liệu
và giá trị đã gửi được tiêu thụ tối đa một lần. Hủy một sender chưa gửi sẽ đánh thức một
receiver đang chờ với `Err(RecvError)`. Nếu receiver đã bị hủy từ trước,
`send(value)` trả lại giá trị chưa gửi trong `Err(value)`. Việc hủy
`OneshotReceiver` giải phóng ngay lập tức cả waker đang chờ lẫn mọi
giá trị đã gửi chưa tiêu thụ, và tất cả các callback waker cũng như việc hủy tải trọng hoặc waker
đều thực thi bên ngoài guard của mutex.

### Phát sóng (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Sender
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // trả về số lượng người nghe
tx.clone() -> BroadcastSender<T>                           // đa nhà sản xuất
tx.subscribe() -> BroadcastReceiver<T>                     // receiver mới bắt đầu từ hiện tại
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Receiver — triển khai cả Future VÀ Stream
rx.recv() -> BroadcastRecv<T>                              // future có thể await
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Chính sách trễ — `LagPolicy` {#lag-policies-lagpolicy}

Một receiver áp dụng chính sách trễ của nó ở lần poll tiếp theo hoặc khi gọi `try_recv()` sau khi bộ đệm vòng đã ghi đè lên một thông điệp chưa đọc.

| Biến thể | Ngữ nghĩa |
|---|---|
| `LagTolerant` (mặc định) | Trả về `BroadcastRecvError.Lagged(n)`; nhảy tới thông điệp cũ nhất còn khả dụng. |
| `DropOldest` | Âm thầm tiến lên; không bao giờ trả về `Lagged`. Các sender không bao giờ bị chặn. |
| `DropSlowReceiver` | Đóng đăng ký đó và giảm số lượng receiver hoạt động một lần. Các lần nhận sau trả về `Closed`. |

Mỗi đầu cuối là affine. Gán nó cho một biến mới sẽ chuyển giao handle.
Gọi `tx.clone()` cho nhà sản xuất thứ hai và `tx.subscribe()` cho một receiver
có con trỏ riêng. Một receiver mới bắt đầu tại vị trí công bố hiện tại.

Mỗi lần nhận lấy một bản sao định kiểu của giá trị đã công bố. Các trình đọc `Text` sở hữu
văn bản của riêng chúng, và các bản sao của `Shared<T>` giữ lại cùng vùng cấp phát. Để phân phối
quyền truy cập tới một đối tượng affine, hãy công bố một handle `Shared<T>` tới nó. Đọc một
giá trị affine không được bọc từ kênh phát sóng sẽ không vượt qua kiểm tra quyền sở hữu.

`BroadcastReceiver<T>` triển khai cả `Future<Output = Result<T, BroadcastRecvError>>`
(`.await` trực tiếp) và `Stream<Item = Result<T, BroadcastRecvError>>` (vòng lặp for-await
và các bộ tổ hợp). Hủy bỏ sender cuối cùng sẽ đóng kênh và đánh thức các receiver
đang chờ. Mỗi receiver có thể rút cạn các giá trị còn lại của nó trước khi thấy
`Closed`. Các waker chạy sau khi kênh giải phóng các khóa công bố và đăng ký của nó.

---

## Luồng (Stream) {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` tạo một future cho phần tử tiếp theo. Sau một lần poll trả về pending, việc hủy future sẽ giải phóng phần mượn đối với luồng. Một future mới có thể tiếp tục poll cùng luồng đó.

### Hàm khởi tạo {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // yêu cầu I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // vô hạn (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // chỗ giữ chỗ luồng gọn nhẹ; với chu kỳ định thời hãy dùng core.async.interval.interval(Duration)
```

`once_future(fut)` tiếp tục poll cùng future đó sau `Pending`. Nó phát ra một phần tử khi hoàn thành. Các lần poll sau trả về điểm kết thúc của luồng. Future được cung cấp vẫn sống cho đến khi luồng bị hủy.

`stream_repeat_n(item, n)` gọi `clone()` cho `n - 1` phần tử đầu tiên và di chuyển giá trị đã lưu ra ngoài ở lần poll cuối cùng. Số đếm không dương tạo ra một luồng rỗng với gợi ý kích thước chính xác bằng không.

`stream_unfold(initial, step)` gọi `step` với trạng thái hiện tại và poll
future mà nó trả về. `Maybe.Some((item, next_state))` phát ra phần tử và lưu
trạng thái tiếp theo. Mỗi con trỏ giữ nguyên bước của riêng nó qua `Pending`.
Hủy một con trỏ cũng hủy bước đang chờ của nó. Một khi một bước trả về `Maybe.None`,
các lần poll sau báo cạn kiệt mà không gọi lại hàm tạo nữa.

### Bộ điều hợp (trả về luồng mới) {#adapters-return-new-streams}

`first.chain(second)` nhận hai kiểu luồng có cùng kiểu phần tử. Khi
luồng thứ nhất trả về `Pending`, luồng thứ hai ở trạng thái nghỉ. Hủy bộ điều hợp
tại thời điểm đó sẽ giải phóng cả hai con trỏ. Một khi luồng thứ nhất báo cạn kiệt,
bộ điều hợp hủy nó và poll luồng thứ hai ngay trong cùng lời gọi.

Một luồng có thể xem trước (`peekable`) giữ phần tử sẵn sàng cho đến khi `poll_next` chuyển giao nó cho bên gọi.
Các lời gọi `peek` lặp lại mượn cùng một phần tử đó. Hủy con trỏ sẽ giải phóng phần tử
được đệm. Con trỏ cũng lưu đệm trạng thái kết thúc luồng. Sau `Pending`, lần
`peek` tiếp theo sẽ poll lại nguồn.

`then(make)` poll từng future đã ánh xạ một. Nếu future đó trả về `Pending`,
lần poll tiếp theo sẽ tiếp tục nó trước khi yêu cầu phần tử nguồn khác. Hủy bộ điều hợp sẽ giải phóng future đang chờ của nó.

Một nguồn trả về pending giữ nguyên số lần bỏ qua (`skip`). Trên đầu vào `3`, `5`, `7`, `9`,
`skip(2)` phát ra `7` và `9`. Một vị từ `skip_while` kiểm tra xem phần tử có nhỏ hơn
`6` hay không sẽ kiểm tra `3`, `5` và `7`. Nó phát ra `7` và `9` rồi kết thúc sau
ba lần gọi vị từ.

`intersperse(separator)` phát ra một bản sao của dấu phân cách giữa các phần tử liền kề.
Với một nguồn phát ra `2`, tạm dừng, rồi phát ra `3` và `5`, dùng
`0` làm dấu phân cách sẽ tạo ra `2, 0, 3, 0, 5`. Sau khi phát ra dấu phân cách,
bộ điều hợp giữ phần tử tiếp theo cho đến khi bên gọi poll lại hoặc hủy con trỏ.

`fuse()` hủy nguồn của nó ngay ở lần kết thúc luồng đầu tiên. Các lần poll sau trả về
`Poll.Ready(Maybe.None)` ngay lập tức. Hủy con trỏ trong khi nguồn của nó
đang pending cũng giải phóng nguồn.

`filter`, `take_while`, `find`, `any` và `all` truyền mỗi phần tử khả dụng cho vị từ theo tham chiếu dùng chung. Một nguồn pending giữ cho vị từ không bị chạm tới. Trên luồng gồm `41`, `6` và `8`, một vị từ số chẵn khiến `filter` phát ra `6` và `8` theo thứ tự. Với cùng đầu vào đó, `find` trả về `6` sau khi kiểm tra hai phần tử. `take_while` dừng ở `41`, và các lần poll tiếp theo giữ nguyên vị từ không bị gọi.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` gọi `into_stream()` một lần cho mỗi phần tử ngoài. Nó giữ con trỏ bên trong qua `Pending` và poll nó đến khi hoàn thành trước khi tiến tới luồng ngoài. Hủy bộ điều hợp cũng hủy con trỏ bên trong đang hoạt động của nó. `flat_map(f)` áp dụng `f` cho mỗi phần tử ngoài, chuyển đổi kết quả thành một luồng và giữ con trỏ đó qua `Pending`.

`inspect` quan sát mỗi phần tử sẵn sàng rồi phát ra nó nguyên vẹn. Với đầu vào `2`, `3` và `5`, một callback `scan` bắt đầu ở `10`, cộng từng phần tử và trả về `Maybe.Some(total)` sẽ phát ra `12`, `15` và `20`. Một lần poll nguồn pending giữ cả hai callback ở trạng thái nghỉ.

`buffered(capacity)` đọc trước tối đa `capacity` phần tử và phát ra chúng theo
thứ tự nguồn. Sức chứa `capacity` phải là số dương. Nếu nguồn trả về `Pending`,
bộ điều hợp vẫn có thể phát ra phần tử đã được đệm. Nó rút cạn bộ đệm trước khi
báo kết thúc luồng.

`StreamExt` không có phương thức `buffer_unordered` hay `timeout_each`. Để có
thời hạn cho từng phần tử, hãy bọc từng future trong một `timeout`.

### Bộ tiêu thụ (tác vụ kết thúc) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` trả về một future `StreamNext<Self>` có `Output`
là `Maybe<Self.Item>` (không có phương thức `try_next` trên `StreamExt`; đối với
các luồng có thể lỗi, hãy khớp mẫu `Result<T, E>` trả về bên trong `Maybe.Some`).

`for_each_concurrent(limit, f)` trả về một future gọi `f` cho từng phần tử
và poll các future kết quả. Mỗi future phải trả về `()`. Dùng `Maybe.Some(n)`
với `n` dương để giới hạn số lượng future chưa hoàn thành. `Maybe.None`
để số lượng đó không giới hạn.

Nếu nguồn trả về `Pending`, bộ tiêu thụ vẫn giữ trạng thái pending ngay cả khi không có
future con nào đang chạy. Nó hoàn thành khi nguồn đã kết thúc và mọi
future con đã xong. Với một số callback, trình biên dịch có thể từ chối các lời gọi lặp lại
tới `StreamForEachConcurrent.poll` với lỗi `E312`. Logic poll nằm trong
`core/async/stream.vr`.

### Ví dụ {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## Bộ sinh (Generator) {#generators}

Các hàm tạo trong `core.async.generator` sinh các phần tử theo nhu cầu. Tất cả
các kiểu bộ sinh đồng bộ (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>`, và
`SuccessorGenerator<T, F>`) đều triển khai cả `Iterator` lẫn `IntoIterator`, nên
chúng có thể được điều khiển trực tiếp trong các vòng lặp `for`. Một callback
đồng bộ truyền cho `Generator.from_fn` hoặc `generator_from_fn` phát ra từng
`Maybe.Some(item)`. Giá trị `Maybe.None` đầu tiên sẽ giải phóng callback và các biến nó bắt giữ.
`AsyncGenerator.from_fn` nhận một callback poll với chữ ký
`fn(&mut Context) -> Poll<Maybe<T>>`. Nó nhận ngữ cảnh của bên gọi ở mỗi
lần poll. `Pending` giữ callback sống, và `Ready(None)` kết thúc luồng.
`close()` giải phóng sớm một callback đang hoạt động. Các lần poll tiếp theo báo cạn kiệt.

| Hàm tạo | Chuỗi giá trị |
| --- | --- |
| `generator_range(start, end)` | Các số nguyên từ `start` đến cận loại trừ `end`. Một khoảng rỗng hoặc giảm dần không phát ra phần tử nào. |
| `generator_repeat(value)` | Các bản sao của hạt giống cho đến khi `close()` giải phóng nó. |
| `generator_successors(first, step)` | Hạt giống, sau đó là các kết quả kế tiếp của `step`. Phần tử triển khai `Copy` và callback nhận nó theo giá trị. |
| `generator_unfold(initial, step)` | Mỗi lần gọi nhận quyền sở hữu trạng thái và trả về `(item, next_state)`. Cách này chấp nhận trạng thái affine. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` trả về 15. Một vòng lặp `for` có thể điều khiển một
iterator mang callback đi qua nhiều phần tử. Hai biểu thức `next()` tách biệt trên cùng một
biến cục bộ mang callback có thể bị từ chối trong quá trình kiểm tra vòng đời, ngay cả với
một hàm có tên không bắt giữ biến nào.

Với bộ sinh dải giá trị, việc nối chuỗi `filter` và `map` có thể thất bại trong bước
tra cứu phương thức. Thu thập bộ điều hợp `take` vào một danh sách có thể thất bại trong trình thông dịch
khi nó phân giải `FromIterator`.

### Cú pháp hàm sinh {#generator-function-syntax}

Các hàm sinh được khai báo bằng `fn*` sử dụng một khung ngôn ngữ tạm dừng. Trình thông dịch
bytecode có thể từ chối lần tiếp tục đầu tiên của một hàm như
`fn* numbers(seed: Int) -> Int { yield seed; }` với lỗi
`incompatible owned parameter calling conventions`. Các hàm tạo callback
ở trên chạy thông qua các phương thức iterator và stream thông thường. [Cú pháp hàm sinh và
ví dụ](/vi/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — bộ sinh đồng bộ; trả về `Iterator<Item=T>`.
- `async fn* name(...) -> T` — bộ sinh bất đồng bộ; trả về `AsyncIterator<Item=T>` (một `Stream<T>`).

Bên trong một bộ sinh:

```verum
yield value;                // phát ra giá trị
// `return` (không có giá trị) kết thúc bộ sinh
```

Các bộ sinh bất đồng bộ hỗ trợ `.await`:

```verum
// `Http.get_streaming` và `body.next_chunk()` không tồn tại —
// `Response` giữ phần thân dưới dạng trường `List<Byte>` và một phản hồi được
// nhận đầy đủ vào thời điểm bạn nắm giữ nó. Phép `.await` mà bộ sinh có thể
// dùng chính là yêu cầu đó.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — đồng thời có cấu trúc {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // tên trường khớp với cú pháp bề mặt
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // lỗi từ một tác vụ đơn lẻ
    | Multiple(List<Heap<Error>>)            // WaitAll thu thập nhiều lỗi
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Bộ dựng (Builder)
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // bí danh cho new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Các hàm thư viện chuẩn theo phạm vi:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` truyền cho callback một `Shared<Nursery>`. Gọi
`scope.get().try_spawn(future)` để gửi một tác vụ con tới runtime đang hoạt động.
Future và đầu ra của nó phải thỏa mãn `Send`. Lời gọi thành công trả về một
`TaskHandle<T>` để await kết quả hoặc yêu cầu hủy bỏ bằng
`abort()`. Hủy handle đó vẫn để nursery chịu trách nhiệm về tác vụ con.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Mọi bản sao của handle đều quan sát cùng một trạng thái tiếp nhận. Sau khi
phạm vi hoàn thành bình thường, `try_spawn` trả về `NurseryError.Closed`. Hủy bỏ
trả về `NurseryError.Cancelled`. Đạt tới giới hạn đồng thời đã cấu hình
trả về `NurseryError.TaskLimitExceeded { limit, attempted }`. Phương thức tiện ích `spawn`
sẽ panic khi gặp các lỗi này.

### Thời hạn trên nursery theo phạm vi từ vựng {#a-deadline-on-a-lexical-nursery}

Trong trình thông dịch, hàm này trả về 504. Tác vụ đang ngủ bị ngắt tại điểm tạm dừng tiếp theo, và nursery chờ nó kết thúc trước khi trả về. Ngân sách thời gian dùng số nguyên mili-giây. Một thao tác chặn có thể kéo dài thời gian chờ.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Các đảm bảo {#guarantees}

- Các hàm theo phạm vi chờ cho đến khi mọi trình sinh đã tiếp nhận hoàn thành, thất bại hoặc
  xác nhận hủy bỏ. Việc hủy một `Nursery` sở hữu trực tiếp sẽ yêu cầu
  hủy bỏ các tác vụ con còn lại của nó.
- `spawned_count()` đếm số lượt tiếp nhận. `pending_count()` và
  `completed_count()` phản ánh việc rút lui của trình sinh một cách độc lập với việc
  tiêu thụ kết quả.
- `CancelAll` yêu cầu hủy bỏ các tác vụ ngang hàng ngay khi quan sát thấy lỗi đầu tiên.
  `WaitAll` thu thập mọi lỗi. `FailFast` giữ nguyên lỗi được quan sát thấy đầu tiên,
  rồi hủy và rút cạn các tác vụ con còn lại trước khi trả về.
- Hết thời gian chờ sẽ ghi nhận số lượng đang chờ và đã hoàn thành rồi bắt đầu hủy bỏ.
  Các hàm theo phạm vi sau đó chờ các trình sinh còn lại rút lui.
- Các tác vụ được khởi chạy kế thừa ngăn xếp ngữ cảnh.

---

## Hủy bỏ (Cancellation) {#cancellation}

Hủy bỏ hợp tác được triển khai bởi `core.async.cancellation`.
Một tác vụ bị hủy tiếp tục chạy cho đến khi chạm tới một *điểm hủy* — một phép
`.await` trên một future nhận biết hủy bỏ, một kiểm tra `throw_if_cancelled` tường minh,
hoặc khi thoát khỏi một `CancelScope`.

### Các kiểu cốt lõi {#core-types}

```verum
// Nguồn cho một cờ hủy bỏ.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // hàm tạo tĩnh; nguồn con lan truyền từ nguồn cha
  .token()     -> CancellationToken                  // handle quan sát (nhân bản rẻ)
  .cancel()                                          // với CancelReason.Cancelled mặc định
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Handle để quan sát hoặc hủy cờ dùng chung.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // callback đồng bộ; tự hủy đăng ký kiểu RAII
  .child_source() -> CancellationTokenSource          // cây lan truyền
  .combine(&[t1, t2, ...]) -> CancellationToken       // gộp kiểu bất kỳ-một (hàm tĩnh)
  .with_timeout(Duration) -> CancellationToken        // tự động hủy (hàm tĩnh)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // giá trị canh; không bao giờ kích hoạt
```

`CancellationTokenSource.token()` trả về một trình quan sát được sở hữu. Bạn có thể trả về nó cùng với nguồn của nó hoặc giữ nó sau khi nguồn đi ra khỏi phạm vi. Token do `core.net.shutdown.GracefulShutdown.token()` (trong [`core.net`](/vi/docs/stdlib/net), không phải `core.async.cancellation`) trả về cũng dùng chung cờ đó mà không mượn bộ điều khiển.

### Trạng thái dùng chung — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` là bản ghi trạng thái nguyên tử công khai được chia sẻ qua
`Shared<CancellationFlag>` giữa mọi `CancellationToken`,
`CancellationTokenSource` và `CancelScope` trong một nhóm hủy bỏ:

| Phương thức | Chữ ký | Hành vi |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Tạo một cờ đang hoạt động (chưa hủy) với các sổ đăng ký tiến trình chờ, callback và con yếu (weak-child) rỗng. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Kiểm tra `Acquire` không khóa dựa trên từ trạng thái hủy bỏ. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Trả về bản sao của lý do hủy bỏ thắng cuộc, hoặc `Maybe.None` khi đang hoạt động. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Chuyển trạng thái một lần từ hoạt động sang đã hủy, rút cạn các tiến trình chờ, callback đồng bộ và cờ con yếu bên ngoài khóa của chúng, và chỉ trả về `true` cho bên gọi thắng cuộc. |

`CancellationToken` triển khai `Clone`. Bản gốc và các bản sao của nó dùng chung một cờ hủy bỏ, kể cả khi một token được sao chép bên trong `Maybe<CancellationToken>`. Gọi `cancel()` trên bất kỳ handle nào trong số này làm cho `is_cancelled()` trở thành true đối với tất cả chúng. Một `CancellationToken.new()` riêng biệt có cờ riêng của nó.

### Lý do có cấu trúc {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` triển khai `Clone`, `Display`, `Debug`, `PartialEq`, và `Eq`,
đồng thời cung cấp `message(&self) -> Maybe<&Text>` và `is_timeout(&self) -> Bool`.
Con của một nguồn cha bị hủy sẽ thấy `ParentCancelled` — không phải lý do riêng
của nguồn cha. Điều này làm cho khả năng truy vết có cấu trúc trở nên tường minh.

### Tích hợp với `.await` {#awaitable-integration}

`token.cancelled()` trả về một `CancelledFuture` hoàn thành với
`CancelReason` của token. Kết hợp với `select`:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Các lần poll pending lặp lại với một waker tương đương giữ nguyên một đăng ký. Khi địa chỉ dữ liệu hoặc một callback đánh thức thay đổi, lần poll tiếp theo sẽ thay thế waker trước đó. Hủy token sẽ đánh thức waker hiện tại đúng một lần. Hủy future đang pending sẽ xóa đăng ký của nó.

### Cầu nối callback đồng bộ — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... thực hiện công việc ...
// Khi `reg` bị hủy, nó tự hủy đăng ký TRƯỚC khi lệnh hủy kích hoạt. Nếu việc hủy đã
// xảy ra trước đó, callback đã chạy đồng bộ ngay bên trong `register()`.
```

### Hủy bỏ theo phạm vi — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... công việc ...
// Hủy `scope` sẽ hủy `token` (trừ khi `scope.dismiss()` đã được gọi).
```

Các biến thể phạm vi:

```verum
CancelScope.new()                              // tự động hủy khi drop
CancelScope.linked_to(&parent_token)           // mẫu nguồn con
CancelScope.with_timeout(Duration)             // tự động hủy + thời hạn
scope.dismiss()                                // bỏ qua việc tự hủy khi drop
scope.cancel()                                 // hủy tường minh
```

### Quy tắc lan truyền (quy chuẩn) {#propagation-rules-normative}

1. **Cha → con**: `source.cancel()` lan truyền tới mọi token được liên kết
   qua `child_source()` / `linked_to()`. Các con kích hoạt với
   `CancelReason.ParentCancelled`.
2. **Gộp (`combine`)**: các token từ `CancellationToken.combine(&inputs)` kích hoạt khi
   bất kỳ đầu vào nào kích hoạt.
3. **Lũy đẳng**: các lời gọi `cancel_with()` tiếp theo sau một lần hủy không có tác dụng
   (no-op); lý do của lần gọi đầu tiên sẽ thắng.
4. **Các callback và waker đã đăng ký** được rút ra dưới khóa, sau đó
   được gọi khi không giữ khóa (không tái nhập).
5. **Các đăng ký / future bị hủy** sẽ tự động hủy đăng ký.

## Đăng ký tín hiệu bất đồng bộ — `core.signal` {#async-signal-subscription-core-signal}

Trên Linux và macOS, `ctrl_c()`, `terminate()` và `hup()` lần lượt chờ SIGINT, SIGTERM và SIGHUP. Cả ba đều trả về `Result<(), SignalStreamError>`. Các dịch vụ xử lý nhiều tín hiệu tắt máy có thể dùng tín hiệu trả về để quyết định tải lại cấu hình hay thoát.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Để nhận thông báo lặp lại, `signal_stream(&signals)?` tạo ra một `AsyncIterator` của `Result<Signal, SignalStreamError>`. Mỗi bên đăng ký có thể quan sát một lượt gửi độc lập, và các lần xuất hiện của cùng một tín hiệu có thể gộp lại với nhau. Xem [tài liệu tham khảo đăng ký tín hiệu](./signal.md).

## Bộ định thời (Timer) {#timers}

Các bộ định thời bất đồng bộ đơn điệu nằm trong `core.async.timer`, và các kiểu chu kỳ
định kỳ nằm trong `core.async.interval` (cũng như `TimerInterval` trong
`core.async.timer`).

### Ngủ, trì hoãn và hết thời gian chờ (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

Lưu ý rằng **`delay` và `timeout` nhận `duration` TRƯỚC và `future` SAU**:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### Các struct trạng thái `Debounce` và `Throttle` (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` và `Throttle` là các struct kiểm soát tốc độ có trạng thái (không phải hàm tự do
bọc một future đơn lẻ):

| Kiểu | Hàm tạo & phương thức | Ngữ nghĩa |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Mỗi lần `trigger()` đẩy thời hạn ra thêm `delay`; `settled().await` hoàn tất khi `delay` trôi qua mà không có lần kích hoạt mới hơn. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Cho phép tối đa một thao tác mỗi `interval`; lần gọi đầu tiên thành công ngay lập tức, các lần gọi sau chờ đến `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // chạy ngay ở lần gọi đầu tiên
    limiter.acquire().await;   // chờ đến 100 ms sau lần gọi trước
}
```

### So sánh các kiểu chu kỳ (Interval) {#interval-types-comparison}

Có bốn kiểu chu kỳ trong `core.async` dành cho các mô hình thực thi khác nhau —
hãy chọn kiểu phù hợp với nhu cầu dùng vòng lặp chặn, gọi `.tick().await` bất đồng bộ,
hay một `Stream` có thể tổ hợp:

| Kiểu / Hàm tạo | Mô-đun | Dạng API | Hành vi |
|---|---|---|---|
| `Interval` | `core.async.interval` | Hàm chặn `tick(&mut self) -> Int` | Cho **luồng đang gọi** ngủ qua `Time.sleep`; trả về số chu kỳ đã trôi qua (`1` bình thường, `> 1` nếu bỏ lỡ nhịp) và bắt kịp mà không bị trôi. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Luồng không chặn phát ra `()` mỗi `period` (chu kỳ âm được kẹp về `0`); tổ hợp được với các bộ tổ hợp `StreamExt`. |
| `TimerInterval` | `core.async.timer` | Hàm bất đồng bộ `tick(&mut self).await -> Instant` | Phương thức bất đồng bộ trả về `Instant` đơn điệu đã lên lịch của mỗi nhịp bằng `sleep_until`. Hàm tạo: `TimerInterval.new(period)` và `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Chỗ giữ chỗ luồng mili-giây số nguyên gọn nhẹ có `poll_next` hiện trả về `Poll.Ready(Maybe.Some(()))` ngay lập tức; hãy ưu tiên `core.async.interval.interval(Duration)` hoặc `TimerInterval` cho việc điều nhịp định thời thực thụ. |

### Chu kỳ định kỳ (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Bộ định nhịp luồng dạng chặn (trả về số nhịp đã trôi qua)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Bộ định nhịp phương thức bất đồng bộ (trả về Instant đã lên lịch)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Bộ định nhịp dựa trên Stream (tổ hợp với StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Kiểu | Hàm tạo & phương thức |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Runtime và bộ thực thi (Executor) {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` cũng đặt bí danh `SelectTimeoutError` là `TimeoutError`)
// ExecutionEnv nằm trong `core.runtime.env` (`core.runtime`), không nằm trong `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // không có biến thể kèm thời hạn
```

Bên trong một `AsyncRuntime` đang chạy, `.await` trên một `Future` cung cấp cho nó một waker. Trong khi future đó đang pending, runtime phục vụ các tác vụ trong hàng đợi và các bộ định thời đến hạn. Một tác vụ có thể await `JoinHandle` của tác vụ ngang hàng ngay sau khi khởi chạy nó. Bên ngoài một runtime đã đăng ký, việc await một future độc lập tiếp tục poll nó sau các lần nhường quyền hợp tác.

### Hàm hỗ trợ toàn cục {#global-helpers}

```verum
block_on(future) -> Output                 // vòng lặp poll độc lập với noop_context(); không đi vào AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Bộ thực thi đơn luồng cho các future `!Send`:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` KHÔNG nhận future và trả về
// số lượng tác vụ nó đã điều phối. Khởi chạy mọi thứ trước, rồi mới điều phối.
// Không có `run_until`.
let completed = exec.run_until_complete();
```

:::warning

**Giới hạn đã biết:** chuỗi lệnh trên gây panic ngay
khi có một tác vụ cần điều phối.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Mỗi lời gọi riêng lẻ đều ổn — `new()`, một lời gọi `spawn_local` đơn lẻ, và
`run_until_complete` trên một bộ thực thi rỗng đều trả về bình thường. Panic đòi hỏi phải có
một tác vụ được khởi chạy thực sự được điều phối, nên một phép thăm dò dừng lại trước bước
đó sẽ báo API hoạt động bình thường. `block_on` cũng thất bại, theo cách khác:
`method 'poll' not found on receiver of runtime kind Int`.

**Điều phối một future bằng `spawn` và `.await`:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` trả về một handle và việc await handle đó sẽ điều phối tác vụ tới khi
hoàn thành — việc await hoạt động được từ một hàm đồng bộ `fn main`. Đó là
điểm vào được hỗ trợ để điều phối các tác vụ bất đồng bộ.

:::

---

## Cấu hình khởi chạy tác vụ {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` gửi một future tới runtime đang hoạt động và trả về một `JoinHandle` cho đầu ra của nó. Cả future lẫn đầu ra của nó đều phải triển khai `Send`. Việc lập lịch sử dụng các giá trị mặc định của runtime đang hoạt động. Các thiết lập về độ ưu tiên, cô lập, phục hồi, khởi động lại, thời hạn và tên không có tác dụng lập lịch thông qua hàm này.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Thử lại và cầu dao ngắt mạch (Circuit breaker) {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` gọi một thao tác đồng bộ trả về `Result<T, Text>`. Sau mỗi lần thất bại, nó chờ theo độ trễ cơ bản nhân với số lần thất bại. Nó trả về kết quả thành công đầu tiên hoặc lỗi cuối cùng. Một ngân sách số lần thử rỗng trả về lỗi ngay lập tức.

`execute_with_retry_config(f, config)` áp dụng cơ chế lùi theo hàm mũ (exponential backoff). `RetryConfig.new` nhận tổng số lần thử, độ trễ ban đầu tính bằng mili-giây, độ trễ tối đa tính bằng mili-giây và hệ số tăng trưởng nguyên. Mức tối đa áp dụng cho mọi độ trễ, kể cả lần đầu tiên. Cấu hình mặc định cho phép ba lần thử, với độ trễ ban đầu 100 ms, hệ số bằng hai và trần 5 s.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Cầu dao ngắt mạch {#circuit-breaker}

`CircuitBreakerConfig.new` nhận số lần thất bại liên tiếp làm mở mạch, thời gian hạ nhiệt tính bằng mili-giây và số lần gọi thử tối đa trong quá trình phục hồi. Cả ba giá trị phải không âm. Ngưỡng thất bại bằng không sẽ mở mạch ngay ở lần thất bại đầu tiên. Giới hạn gọi thử bằng không khiến một mạch đang mở không tiếp nhận các lời gọi phục hồi.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Sau thời gian hạ nhiệt, mỗi lần kiểm tra `is_call_allowed()` thành công sẽ giữ chỗ cho một lần gọi thử. Các lần kiểm tra tiếp theo trả về `false` một khi đã đạt giới hạn gọi thử. Một lần thử thành công sẽ đóng mạch. Một lần thử thất bại bắt đầu một chu kỳ hạ nhiệt khác. Một kết quả thành công được báo cáo trong khi mạch đã mở vẫn giữ mạch ở trạng thái mở.

---

## Hàm hỗ trợ song song {#parallel-helpers}

Các hàm hỗ trợ tiêu thụ một danh sách theo thứ tự đầu vào. `parallel_map` trả về một giá trị
cho mỗi đầu vào, `parallel_filter_map` giữ lại từng tải trọng `Some`, và
`parallel_for_each` gọi visitor của nó một lần cho mỗi phần tử. Một hàm ánh xạ có thể trả về
một giá trị sở hữu hoặc một tham chiếu tới một đối số bên ngoài có vòng đời đủ dài.
Trình thông dịch hỗ trợ một visitor bắt giữ một `Shared<AtomicInt>` theo
giá trị. Nó từ chối một visitor làm biến đổi một biến ngăn xếp được bắt giữ.

`parallel_reduce` thực hiện phép gập trái (left fold) và trả về `Maybe.None` cho một
danh sách rỗng. Bốn hàm hỗ trợ này xử lý đầu vào tuần tự đối với mọi
số lượng worker, bao gồm cả bằng không.

`parallel_scan_exclusive` (được mount từ `core.async.parallel`) nhận một phép toán kết hợp và một giá trị
khởi tạo. Đầu ra đầu tiên của nó là giá trị khởi tạo và mỗi đầu ra tiếp theo
bao gồm các đầu vào đứng trước. Một danh sách rỗng tạo ra một danh sách rỗng.
Độ dài khác rỗng phải là lũy thừa của hai. Các độ dài khác gây panic.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Hàm nội tại mức thấp (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // được xuất lại từ core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` đọc khe ngữ cảnh cục bộ luồng `0` (`SLOT_RUNTIME = 0`)
thông qua `core.sys.common.ctx_get(0_u8)`, trả về `Maybe.Some(ExecutorHandle { handle: ptr as Int })`
khi một `AsyncRuntime` đang hoạt động trên luồng đó và `Maybe.None` trong trường hợp ngược lại.
`ExecutorHandle.in_async_context()` trả về `ExecutorHandle.current().is_some()`.

`future_poll_sync` poll một `Future` một lần. Nó trả về `Maybe.Some(output)` khi hoàn thành và `Maybe.None` khi đang pending. Future nhận waker từ `Context` của bên gọi. Đối với vòng lặp poll thủ công, hãy giữ waker sống và tạo một ngữ cảnh từ nó cho mỗi lần poll. Đầu ra được mượn tuân theo vòng đời của nguồn gốc nó. `yield_now()` trả về một future `IntrinsicsYieldNow` gọi `cx.waker().wake_by_ref()` và trả về `Poll.Pending` ở lần poll đầu tiên, sau đó trả về `Poll.Ready(())` ở lần poll tiếp theo.

---

## `Waker` và `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| Thao tác | Chữ ký / Hành vi |
|---|---|
| `noop_waker()` | `-> Waker` — tạo một waker không tác vụ |
| `noop_context()` | `-> Context` — tạo một ngữ cảnh poll được nâng đỡ bởi waker không tác vụ |
| `Context.from_waker(waker: &Waker)` | `-> Context` — bọc một waker được mượn để phục vụ việc poll |
| `cx.waker()` | `-> &Waker` — mượn waker từ `Context` |
| `waker.wake()` | tiêu thụ waker và đưa tác vụ vào hàng đợi |
| `waker.wake_by_ref()` | đưa tác vụ vào hàng đợi mà không tiêu thụ waker |
| `waker.will_wake(&other)` | `-> Bool` — báo cáo liệu hai waker có nhắm tới cùng một tác vụ hay không |
| `waker.clone()` | `-> Waker` — nhân bản handle thông báo |

Một bản sao sở hữu handle thông báo của riêng nó và có thể sống lâu hơn waker gốc hoặc
ngữ cảnh poll. Các bộ điều hợp triển khai callback thô khởi tạo waker
bằng `unsafe { Waker.from_raw(raw) }`. Bên gọi chuyển giao một handle đang sống
và đảm bảo rằng mỗi bản sao giữ lại dữ liệu và callback hợp lệ.
`wake_by_ref` bảo toàn handle. `wake` hoặc `drop` đều tiêu thụ nó.

---

## Kế thừa ngữ cảnh qua `.await` và `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` bảo toàn nguyên vẹn ngăn xếp ngữ cảnh hiện tại.
- `spawn` chụp nhanh ngăn xếp ngữ cảnh của tác vụ cha tại thời điểm spawn.
- `nursery { spawn ... }` — các tác vụ kế thừa các ngữ cảnh của nursery.
- Kênh truyền **không** lan truyền ngữ cảnh (chúng là các ống dẫn dữ liệu thuần túy).

Xem **[Ngôn ngữ → hệ thống ngữ cảnh](/vi/docs/language/context-system)** để biết các quy tắc.

---

## `semaphore` — bộ giới hạn tác vụ hợp tác {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Dùng `try_acquire()` để thử nhận giấy phép mà không phải chờ. Chuyển giao
giấy phép cho thao tác sở hữu khe đó, hoặc gọi `permit.release()` để
hoàn trả sớm. `add_permits(n)` tăng sức chứa khả dụng.
Đóng semaphore sẽ từ chối các lượt nhận mới và đánh thức các tiến trình đang chờ.

Các mô hình triển khai tiêu biểu:

  - phân nhánh gọi ra có giới hạn (N yêu cầu HTTP đồng thời)
  - mượn kết nối từ hồ kết nối cơ sở dữ liệu
  - giới hạn tốc độ các tác vụ bất đồng bộ nặng CPU (N lượt suy luận song song)
  - áp suất ngược nhà sản xuất/người tiêu dùng không cần kênh truyền

## `backoff` — chính sách trì hoãn thử lại {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Bốn chiến lược tiêu chuẩn công nghiệp:

| Chiến lược | Công thức | Ghi chú |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | tất định |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | mặc định của AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | tài liệu kỹ thuật AWS; tốt nhất cho cụm máy lớn |
| `FibonacciFullJitter` | `base × F(n+1)` có nhiễu ngẫu nhiên | đường tăng nhẹ nhàng hơn |

Số học nguyên có chống tràn trên đơn vị micro-giây. Một khi
`base × 2^attempt` vượt ngưỡng tràn `UInt64`, giá trị thô
sẽ bão hòa tại `cap_us` — các giá trị `max_attempts` quá lớn
sẽ chững lại ở mức trần đã cấu hình thay vì bị quay vòng.

---

## Giao thức I/O bất đồng bộ (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Các giao thức I/O bất đồng bộ dựa trên poll và các bộ điều hợp future dùng một lần thuộc quyền sở hữu
(xuất lại `IoResult`, `IoErrorKind` và `StreamError` từ `core.io.protocols`):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Bộ điều hợp / Hàm tạo | Chữ ký | Hành vi |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; poll `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; lặp qua các lần ghi từng phần cho đến khi ghi hết toàn bộ byte, báo `WriteZero` nếu ghi được 0 byte trên đầu vào khác rỗng và `InvalidData` nếu số byte vượt phạm vi hợp lệ. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; poll `writer.poll_flush(cx)`. |

Xem [`core.io`](/vi/docs/stdlib/io) để biết các giao thức đồng bộ `Read`/`Write`/`Seek`/`BufRead`
và các lớp bọc tệp/luồng cụ thể.

---

## Hàng rào panic bất đồng bộ (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` bọc một `Future` tường minh để các panic phát sinh trong `F.poll`
được bắt lại và chuyển thành `Result.Err(IntrinsicPanicInfo)` thay vì
làm bung ngăn xếp tác vụ của bộ thực thi một cách âm thầm:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Có thể thử lại khi đang pending:** `Poll.Pending` đặt lại cờ hoàn thành để các lần poll tiếp theo tiếp tục điều phối future bên trong bình thường.
- **Hoàn thành một lần:** Cả `Poll.Ready(Result.Ok(value))` lẫn một panic bị bắt (`Poll.Ready(Result.Err(info))`) đều kết thúc hàng rào; poll lại sẽ gây panic với `"PanicFence polled after completion"`.
- **Sở hữu tại chỗ:** Hàng rào giữ `inner` sống cho đến khi chính hàng rào bị hủy (drop), cho phép một giá trị sẵn sàng mượn từ `inner` hoặc ngữ cảnh của bên gọi.
- **Biên `Future` tường minh:** Truyền vào một giá trị `Future` tường minh; các lời gọi `async fn` eager thông thường thực thi ngay tại thời điểm gọi và cần một biên tại điểm gọi. Chỉ nên dành `panic_safe` cho các biên xử lý từng yêu cầu hoặc từng kết nối thay vì bọc tràn lan hạ tầng bộ thực thi.

---

## Chẩn đoán runtime (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Các ảnh chụp nội soi chỉ đọc về trạng thái tác vụ bất đồng bộ, không có bề mặt
biến đổi dữ liệu và không làm rò rỉ continuation (bổ trợ cho `core.mem.diagnostics` và
`core.diagnostics`):

### `TaskLifecycleState` {#tasklifecyclestate}

Triển khai `Display` (chữ thường `"pending"`..`"failed"`), `Debug`, `PartialEq` và `Eq`:

| Biến thể | Kết thúc? | Ý nghĩa |
|---|---|---|
| `Pending` | Không | Đã khởi chạy nhưng chưa được poll. |
| `Running` | Không | Đang thực thi trên một bộ thực thi. |
| `Parked` | Không | Đã trả về `Poll.Pending`; đang chờ trên một `Waker`. |
| `Completed` | Có | Đã kết thúc bình thường với một giá trị. |
| `Cancelled` | Có | Bị hủy tường minh trước khi tạo ra giá trị. |
| `Failed` | Có | Gây panic trong khi thực thi (thông điệp nằm trong `last_error`). |

### `TaskInfo` {#taskinfo}

Triển khai `Display` (tóm tắt log một dòng) và `Debug` (kết xuất hậu kiểm nhiều dòng):

| Thành phần | Chữ ký / Kiểu | Mô tả |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Khởi tạo một ảnh chụp tác vụ. |
| `id` | `fn id(&self) -> &TaskId` | Định danh tác vụ ổn định. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` đối với `Completed`, `Cancelled` hoặc `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Khối ngữ cảnh panic thụt lề hai dấu cách bao gồm `id`, `state`, `name`, `poll_count` và `last_error` tùy chọn. |

---

## Xem thêm {#see-also}

- **[sync](/vi/docs/stdlib/sync)** — các kiểu nguyên tử (atomic), mutex, condvar được mã bất đồng bộ sử dụng.
- **[runtime](/vi/docs/stdlib/runtime)** — `ExecutionEnv`, giám sát (supervision).
- **[time](/vi/docs/stdlib/time)** — `Duration`, `Instant`, các hàm nội tại thời gian.
- **[Ngôn ngữ → bất đồng bộ & đồng thời](/vi/docs/language/async-concurrency)** — cú pháp bề mặt (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Kiến trúc → các tầng runtime](/vi/docs/architecture/runtime-tiers)** — cấu tạo bên trong của bộ thực thi.
