---
title: "Cơ bản về Async / await"
description: "Lời gọi async tức thì, future tường minh, tác vụ được spawn và xử lý hoàn tất đúng cách."
locale: "vi"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/vi/docs/cookbook/async-basics"
---

# Cơ bản về Async / await {#async-await-basics}

Phiên bản triển khai hiện tại có các đường dẫn hoàn tất khác nhau đối với lời gọi
`async fn`, giá trị tường minh triển khai `Future`, và các tác vụ được tạo bằng
`spawn`. Những giới hạn dưới đây rất quan trọng khi kết hợp chúng lại với nhau. Để xem
cú pháp, hãy tham khảo [Async và Đồng thời](/vi/docs/language/async-concurrency).

## Một hàm `async fn` {#an-async-fn}

**Giới hạn triển khai hiện tại:** việc gọi một hàm `async fn` sẽ chạy ngay phần thân
của nó (eagerly) và trả về kết quả. Quá trình hạ mức (lowering) không tạo ra một future
bị treo chờ `.await` mới bắt đầu chạy. Từ khóa bổ nghĩa `async` cho phép các điểm chờ
await bên trong hàm; nó không trì hoãn các tác dụng phụ của lời gọi.

Một khối `spawn` đưa thao tác vào một tác vụ con. Việc await handle tác vụ của từ khóa
này sẽ thu lấy kết quả của tác vụ đó:

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

Đầu ra dự kiến:

```text
before call
double ran
after call
double ran
async-basics: ok
```

Lời gọi `double` đầu tiên chạy trước khi `"after call"` được in ra. Lời gọi thứ hai
chạy bên trong khối được `spawn`. `.await` trên một lời gọi async trực tiếp là một điểm
nhường quyền (yield point) xoay quanh một giá trị đã được tính tức thì; `.await` trên
handle của từ khóa sẽ đợi tác vụ con hoàn tất. Xem thêm
[ngữ nghĩa lời gọi async](/vi/docs/language/async-concurrency#async-functions)
và [bộ xử lý await của từ khóa](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs).

## Điều phối một future tường minh {#driving-an-explicit-future}

Một future tường minh triển khai `core.async.future.Future`. Phương thức `poll` của nó
trả về `Poll.Pending` khi công việc vẫn còn và `Poll.Ready(output)` khi hoàn tất.
`.await` trả về kiểu liên kết `Output`; bản thân đầu ra đó có thể là một `Result`.

Điều này khác với việc gán kết quả của một lời gọi async tức thì vào một biến. Việc thêm
chú thích giao thức `Future` không làm trì hoãn một lời gọi `async fn` tức thì.

`block_on` (`core.async.executor.block_on`) là một API bộ thực thi (executor) dành cho
future tường minh. Đừng truyền một kết quả async đã được tính toán từ trước với kỳ vọng
bộ thực thi sẽ chạy các tác dụng phụ trước đó của nó. Hãy tham khảo
[các giới hạn của executor](/vi/docs/stdlib/async#localexecutor) trước khi chọn hướng này;
`block_on` và các API executor tường minh không có mức độ kiểm chứng phủ rộng như ví dụ
dùng từ khóa ở trên.

## Kết quả tác vụ và lỗi join {#task-results-and-join-errors}

Phiên bản triển khai hiện tại cung cấp hai đường dẫn hoàn tất khác nhau:

| Giá trị đang được await | Giá trị hoàn tất |
|---|---|
| Một handle suy diễn từ từ khóa `spawn` | Kết quả `T` của phần thân tác vụ trên đường dẫn từ khóa hiện tại. Nếu phần thân trả về `Result<T, E>`, đó chính là kết quả bạn nhận được. |
| Kiểu thư viện `core.async.task.JoinHandle<T>` thông qua phần triển khai `Future` đã khai báo | `Result<T, JoinError>`. Nếu `T` đã là `Result<Value, WorkError>`, kết quả hoàn tất sẽ có hai lớp `Result`. |

Hàm thư viện `core.async.task.spawn(future)` lập lịch cho giá trị `Future + Send` được
cung cấp lên `AsyncRuntime` đang hoạt động (`current_runtime()`) và trả về
`JoinHandle<F.Output>`. Việc gọi `core.async.task.spawn` bên ngoài một `AsyncRuntime`
đang hoạt động sẽ gây panic tường minh. Ngược lại, ví dụ có thể chạy ở trên dùng từ khóa
`spawn { ... }`, vốn chạy trên đường dẫn tác vụ từ khóa của trình biên dịch và trả về
`T` trực tiếp.

Đối với hợp đồng của `JoinHandle<T>` trong thư viện, `Result.Ok(Result.Ok(value))` là
thành công ở mức ứng dụng, `Result.Ok(Result.Err(error))` là từ chối ở mức ứng dụng, và
`Result.Err(JoinError.Cancelled)` hoặc `Result.Err(JoinError.Panicked)` là lỗi join.
Hai biến thể của `JoinError` không mang tải trọng (payload). Phương thức hủy của nó là `cancel()`.

**Giới hạn đã biết:** biểu diễn tác vụ từ khóa và bản ghi `JoinHandle<T>` của thư viện
không thể thay thế cho nhau. Các chú thích kiểu tường minh, trường bản ghi và các lớp bọc
tổng quát được nạp vào có thể chọn một đường dẫn kiểm tra hoặc await khác. Đừng thêm
chú thích handle của thư viện vào một tác vụ từ khóa để có khả năng hủy hay thêm một lớp
lỗi. Cụ thể, một lỗi ở tác vụ từ khóa không được đảm bảo sẽ đi qua `JoinError` chỉ vì
biến thể đó được khai báo trong thư viện. Sự khác biệt này thể hiện rõ trong
[quy tắc await của bộ kiểm tra kiểu](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs),
[hạ mức await](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)
và [phần triển khai task trong thư viện](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).

Các handle từ khóa có thể được gom vào một danh sách được suy diễn kiểu, chẳng hạn như
danh sách khởi tạo bằng `let mut pending = List.new()`. Hãy giữ nguyên kiểu handle được
suy diễn thay vì chú thích tập hợp bằng bản ghi thư viện không liên quan.

Khi thu thập kết quả tác vụ, chỉ tiêu thụ mỗi handle đúng một lần. Nếu thao tác của bạn
phải hoàn thành mọi tác vụ con trước khi xác nhận dữ liệu, hãy giữ lại các lỗi trong khi
join các tác vụ con còn lại, sau đó mới quyết định có xác nhận hay không. Việc trả về ngay
khi gặp lỗi ứng dụng đầu tiên không đảm bảo các tác vụ anh em khác đã kết thúc. Các ví dụ
chỉ chạy nhánh thành công không chứng minh được cơ chế dọn dẹp khi panic hoặc hủy; hãy xác
thực các nhánh đó trong chế độ thực thi mà bạn triển khai.

## Thời gian chờ và hủy bỏ {#timeouts-and-cancellation}

Các đối số được ước lượng trước khi hàm nhận chúng. Việc truyền một lời gọi async tức thì
vào `timeout`, `join` hoặc một bộ tổ hợp future khác không làm lời gọi đó trở nên lười (lazy).
Hãy dùng một future tường minh hoặc dạng thao tác trì hoãn được tài liệu hóa của API khi ranh
giới cần bao bọc lấy thao tác. Ngay cả một lời gọi chặn được trì hoãn cũng cần một cơ chế
ngắt hoặc thăm dò hợp tác (cooperative polling) thì thời gian chờ mới dừng được công việc của nó.

Một `.await` không phải là điểm kiểm tra hủy bỏ phổ quát. Việc hủy và dọn dẹp phụ thuộc vào
từng thao tác, bộ thực thi và backend. Hãy giữ các tác vụ chặn (blocking) ra khỏi đoạn găng
(critical section), và tránh giữ khóa (lock) trong khi chờ các thao tác I/O không liên quan.
Xem thêm [các API hủy bỏ](/vi/docs/stdlib/async#cancellation) và
[giới hạn vòng đời guard](/vi/docs/language/async-concurrency#mutex-rwlock).

## Kết quả bị bỏ qua {#discarded-results}

Bỏ qua kết quả của một lời gọi async tức thì vẫn khiến phần thân của nó chạy. Bỏ qua một
future tường minh sẽ không thúc đẩy phần triển khai `poll` của nó, và bỏ qua một handle
tác vụ không đảm bảo tác vụ con của nó đã hoàn thành. Hãy xử lý kết quả ở mức ứng dụng
và giữ lại future hoặc handle tác vụ liên quan cho đến khi các yêu cầu hoàn tất của thao tác
được đáp ứng.

## Xem thêm {#see-also}

- [Async và Đồng thời](/vi/docs/language/async-concurrency) — cú pháp và ranh giới thực thi.
- [`core.async`](/vi/docs/stdlib/async) — chữ ký API và các giới hạn backend.
- [Nursery](/vi/docs/cookbook/nursery) — các phạm vi tác vụ.
- [Kênh truyền (Channels)](/vi/docs/cookbook/channels) — giao tiếp giữa các tác vụ.
- [Bộ sinh (Generators)](/vi/docs/cookbook/generators) — `fn*` và `async fn*`.
