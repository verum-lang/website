---
sidebar_position: 16
title: "Xử lý lỗi"
description: "Tài liệu Verum: Xử lý lỗi."
locale: "vi"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/vi/docs/language/error-handling"
---

# Xử lý lỗi {#error-handling}

Verum có cơ chế phòng vệ năm tầng đối với lỗi:

1. **Ngăn chặn bằng kiểu** — kiểu tinh chỉnh làm cho toàn bộ các lớp lỗi không thể biểu diễn được.
2. **Kiểm chứng tĩnh** — SMT chứng minh các nghĩa vụ trước thời điểm chạy.
3. **Xử lý tường minh** — `Result<T, E>` và `Maybe<T>` là các giá trị.
4. **Khả năng chịu lỗi** — giám sát, khởi động lại, cầu dao ngắt mạch.
5. **Cô lập hoảng loạn (`panic`)** — `panic` là phương án cuối cùng, được cô lập.

## `Result<T, E>` {#result}

Kiểu lỗi chuẩn tắc:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Lan truyền với `?` {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // khi gặp Err, trả về sớm
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` mở gói `Result.Ok` hoặc `Maybe.Some`. Bên ngoài khối `try` trong
cùng một hàm khả gọi (callable), một thất bại sẽ trả về sớm từ hàm hoặc
closure bao quanh gần nhất. Kiểu trả về của nó chọn phép chuyển đổi
`FromResidual`. Một trường của bản ghi, đối số hàm hoặc biến cục bộ có
chú thích kiểu có thể cung cấp kiểu kỳ vọng cho một biểu thức; điều đó
không làm thay đổi ranh giới trả về đó.

Một ràng buộc callback chẳng hạn như `F: fn(Int) -> Result<Int, E>` cung cấp
kiểu lỗi `E` của closure từ lời gọi được chọn. Một callback lồng nhau
lan truyền `?` thông qua kiểu kết quả của chính nó.

Một hàm tổng quát có tên cũng có thể cung cấp thao tác khôi phục. Với
`value: Result<T, ParseError>`, việc truyền `recover<X>(ParseError) -> Result<X, FrameError>`
vào `value.or_else(recover)` sẽ chọn `X = T` và tạo ra `Result<T, FrameError>`.
Mỗi tham số kiểu của hàm có tên phải được xác định bởi lời gọi.

Khi toán hạng và kiểu trả về sử dụng các kiểu lỗi khác nhau,
`Result<_, F>` lan truyền vào `Result<_, E>` thông qua `E.from(error)`
với ràng buộc `E: From<F>`. Lan truyền `Maybe.None` vào một `Result`
yêu cầu `E: Default` và trả về `Result.Err(E.default())`. Ngược lại,
lan truyền một `Result.Err` vào `Maybe` trả về `Maybe.None` và loại bỏ
lỗi. Hãy dùng `ok_or` hoặc `ok_or_else` trước `?` khi một giá trị vắng mặt
cần một lỗi cụ thể.

Xem [bảng chuyển đổi của thư viện chuẩn](/vi/docs/stdlib/base#controlflow-and-try)
để biết các khế ước `Try` và `FromResidual`.

### Thu thập và phân tách kết quả {#collecting-and-partitioning-results}

`collect_results` trả về các giá trị thành công theo thứ tự và dừng ngay
khi gặp lỗi. `partition_results` tiêu thụ toàn bộ đầu vào và giữ nguyên
thứ tự ban đầu trong mỗi danh sách đầu ra của nó.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Các nguồn lười (lazy source) tùy chỉnh cài đặt `core.base.iterator.ConsumingIterator`.
Khai báo `Item` của nó là `Result<T, E>`. Mỗi lời gọi tới
`into_next(self) -> Maybe<(Self.Item, Self)>` tiêu thụ con trỏ hiện tại.
Trả về `Maybe.Some((item, next_cursor))` cho một phần tử và `Maybe.None` ở
cuối. Điều này cho phép bộ thu thập giữ lại từng phần tử trong khi nó tiến lên
hoặc hủy phần còn lại của con trỏ. Một tham chiếu được trả về phải có đối tượng
được tham chiếu sống lâu hơn con trỏ đã bị tiêu thụ. Phương thức tùy chọn
`remaining_lower_bound` cung cấp gợi ý về dung lượng và mặc định bằng không.

## `throws` {#throws}

Một số hàm khai báo ranh giới lỗi định kiểu:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // có thể ném ParseError
    resolve(text_addr)?                    // có thể ném DnsError
}
```

- `throws(E)` khai báo các kiểu lỗi dự kiến sẽ ném. Một lệnh `throw` bên ngoài
  `try/recover` với khai báo `throws` bị thiếu hoặc không tương thích hiện tại
  tạo ra cảnh báo. Chú thích này không khẳng định rằng mọi thất bại đều được
  xử lý.
- `throw ErrorValue` khởi tạo và lan truyền lỗi.
- Nhiều kiểu lỗi được viết là `throws(A | B | C)` — trình biên dịch tổng hợp
  thành kiểu tổng.

## `try` / `recover` / `finally` {#try-recover-finally}

Xử lý lỗi có cấu trúc:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — khối có thể ném lỗi.
- `recover` — khớp mẫu (pattern-matching) trên lỗi.
- `finally` — luôn luôn chạy (thành công, thất bại, hoặc trả về sớm).

Biến thể kiểu closure:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Mỗi trình xử lý khôi phục sở hữu các biến gắn kết mẫu (pattern bindings) của nó.
Chúng khả dụng trong điều kiện canh (guard) và phần thân của trình xử lý đó,
và không khả dụng trong các trình xử lý ngang hàng hoặc sau `recover`. Một
điều kiện canh phải có kiểu `Bool`, bất kể kiểu của biểu thức bao quanh được
suy diễn hay được chú thích. Một trình xử lý có thể che khuất (shadow) một
biến gắn kết bên ngoài mà không thay thế nó sau khi trình xử lý kết thúc.

Khi một ngoại lệ rời khỏi phạm vi, quá trình dọn dẹp sẽ thu hồi các chủ sở hữu
đang hoạt động trước khi trình xử lý bao quanh nhận ngoại lệ. Nếu một hàm hủy
đồng bộ `Drop.drop` phát ra một `throw` tường minh trong quá trình thoát phạm vi
thông thường — bất kể là giá trị vô hướng hay bản ghi sở hữu một lần, bao gồm
cả hủy `Heap<T>` và hủy phần tử cùng bộ (tuple) — giá trị được ném sẽ được bảo
toàn xuyên qua `try ... recover` trên cả mã nguồn lẫn ảnh dây VBC (wire VBC),
tách biệt với các gói `PanicInfo` thời điểm chạy do `panic(...)` phát ra. Các
biến cục bộ có tên được sở hữu chuyển vào `throw` và các gắn kết được sở hữu do
`recover` bắt giữ đều được hủy sạch sẽ đúng một lần. Nếu một phương thức `Drop`
ném ngoại lệ trong khi một ngoại lệ trước đó đang được tháo ngăn xếp (unwind),
môi trường chạy sẽ báo cáo lỗi thứ cấp lên luồng lỗi chuẩn (standard error),
tiếp tục dọn dẹp và chuyển ngoại lệ gốc tới `recover`.


### Hàm khả gọi lồng nhau và khôi phục {#nested-callables-and-recovery}

Bên trong khối `try`, `?` định tuyến thất bại tới trình xử lý khôi phục trong
hàm khả gọi đó. Một hàm hoặc closure lồng nhau có phạm vi khôi phục riêng:
việc khai báo một closure bên trong `try` bên ngoài không làm cho `recover`
bên ngoài xử lý `?` của chính closure đó. Nếu không có `try` cục bộ, một
closure trả về `Result` sẽ trả lỗi của nó về cho bên gọi, kể cả khi được gọi
sau khi `try` bao quanh đã kết thúc.

Một khối `try` bên trong closure xử lý thất bại cục bộ. Hàm khả gọi bao quanh
giữ trình xử lý riêng cho các biểu thức tiếp theo. Nếu bên gọi áp dụng `?`
lên `Result` do closure trả về bên trong khối `try` của chính nó, phép lan
truyền riêng biệt đó sử dụng trình xử lý khôi phục của bên gọi.

## Ngăn chặn lỗi bằng kiểu tinh chỉnh {#preventing-errors-with-refinements}

Kiểu tinh chỉnh làm cho toàn bộ các nhóm lỗi trở nên không thể xảy ra:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Không có trường hợp `Err(DivByZero)` vì `b` không thể bằng không — việc gọi
`divide` với một `b` có thể bằng không là một lỗi kiểu.

## Giám sát {#supervision}

Đối với các hệ thống đồng thời chạy dài hạn, `SupervisorHandle` (triển khai
giao thức `Supervisor` trong `core.runtime.supervisor`) giám sát và khởi động
lại các tác vụ con bị lỗi theo một `SupervisionStrategy`:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` nhận vào một hàm tạo future (`fn() -> F`) để bộ giám sát có thể
khởi tạo một future mới ở mỗi lần khởi động lại, đi kèm một `ChildSpec` được
cấu hình với `SupervisorRestartStrategy` (`Permanent`, `Transient`, hoặc
`Temporary`). Gọi `sup.shutdown().await` để dừng bộ giám sát và toàn bộ các
tác vụ con đang được giám sát một cách gọn gàng.

Các chiến lược giám sát (`SupervisionStrategy`):
- `OneForOne` — chỉ khởi động lại tác vụ con bị lỗi, giữ các tác vụ ngang hàng tiếp tục chạy.
- `OneForAll` — khởi động lại tác vụ con bị lỗi và tất cả các tác vụ ngang hàng của nó.
- `RestForOne` — khởi động lại tác vụ con bị lỗi và tất cả các tác vụ con được khởi động sau nó.

## Cầu dao ngắt mạch {#circuit-breakers}

Dành cho các phụ thuộc hạ lưu không ổn định:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// Cầu dao không trực tiếp bọc closure — hãy kiểm tra độ sẵn sàng trước khi gọi.
// Nó trả lời liệu lời gọi có được phép hay không và được báo lại kết quả lời gọi.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` hoạt động tương tự với các giá trị ở trên.
Sau `failure_threshold` lần thất bại liên tiếp, cầu dao chuyển sang mở;
`is_call_allowed` trả về `false` cho đến khi hết `reset_timeout_ms`, sau đó
cho phép `half_open_max_calls` lần thăm dò trước khi đóng lại.

Việc tách biệt giữa quyết định và báo cáo là có chủ đích: cầu dao không bao
giờ sở hữu future, vì vậy nó hoạt động giống nhau đối với một lời gọi bất đồng
bộ, một lời gọi chặn, hoặc một lô tác vụ do bạn tự đếm.

## Thử lại {#retries}

Truyền chính sách qua tham chiếu khả biến và cung cấp một hàm tạo ra một
future cho mỗi lần thử. Future đó trả về giá trị hoặc lỗi của lần thử tương
ứng.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` và `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` gây hoảng loạn nếu `cond` sai (hoặc bị lược bỏ trong bản
  dựng phát hành với chứng minh `@cfg(release)` + `@verify(static)`).
- `panic(msg)` tháo ngăn xếp tác vụ hiện tại. Trong ngữ cảnh có giám sát,
  bộ giám sát quyết định cách phản hồi. Bên ngoài bộ giám sát, `panic` hủy bỏ
  tiến trình.

`unreachable()` và `todo()` là các `panic` với ngữ nghĩa thông lệ.

## Không dùng panic cho luồng điều khiển {#don-t-use-panic-for-control-flow}

Panic dành cho "điều này không bao giờ nên xảy ra." Hãy dùng `Result` / `Maybe`
cho "điều này có thể không thành công."

## Lỗi và `Drop` {#errors-and-drop}

Hãy coi `Drop.drop` như thao tác dọn dẹp không thể thất bại trong thiết kế API.
Mặc dù một `throw` tường minh phát ra trong một lần hủy đồng bộ thông thường
sẽ lan truyền tới trình xử lý `recover` bao quanh (và một lỗi hủy thứ cấp
trong quá trình tháo ngăn xếp được báo cáo lên luồng lỗi chuẩn trong khi giữ
nguyên ngoại lệ gốc làm ngoại lệ chính), thao tác dọn dẹp có thể thất bại hợp
lệ nên cung cấp một phương thức `close()` có thể lỗi trả về `Result` để bên
gọi xử lý lỗi một cách tường minh.

## Ví dụ thực hành — kết hợp năm tầng {#worked-example-composing-the-five-layers}

Một client có khả năng phục hồi cho một dịch vụ từ xa không ổn định chạm tới
mọi tầng theo đúng thứ tự:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Retry là một HÀM TỰ DO nhận vào một cấu hình, không phải phương thức trên
        // đối tượng `retry`: `execute_with_retry_config(f, config)` trong
        // `core.async.spawn_with`. Nó trả về sau `max_retries`, vì vậy
        // VIỆC CẠN LẦN THỬ CHÍNH LÀ `Err` — không có vị từ `retry.exhausted()`
        // nào để hỏi, và việc thử lại diễn ra bên trong.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Từng tầng một:

1. **Ngăn chặn** — `events: NonEmpty<Event>` loại bỏ trường hợp biên lô rỗng
   ngay tại ranh giới lời gọi.
2. **Kiểm chứng** — ngân sách thử lại được mang trong `RetryConfig` để trình
   biên dịch biết nhánh đó chỉ có thể đạt tới sau khi ngân sách thử lại đã
   dùng hết.
3. **Xử lý** — `Result` được truyền xuyên suốt, không dùng lối tắt `?` có thể
   che giấu tín hiệu cầu dao đang mở.
4. **Chịu lỗi** — `CircuitBreaker` và `RetryConfig` kết hợp với nhau; một bộ
   giám sát phía trên hàm này sẽ khởi động lại nó khi gặp hoảng loạn.
5. **Cô lập** — không có `panic` ở bất cứ đâu; bên gọi luôn nhận được một
   `Error` có kiểu rõ ràng.

Xem **[Cookbook → khả năng phục hồi](/vi/docs/cookbook/resilience)** để biết
cách nối cây giám sát xung quanh hàm này.

## Xem thêm {#see-also}

- **[Hàm](/vi/docs/language/functions)** — `throws`, `ensures`,
  `requires`.
- **[Thư viện chuẩn → base](/vi/docs/stdlib/base)** — `Result`, `Maybe`, các
  kiểu lỗi.
- **[Kiểm chứng → khế ước](/vi/docs/verification/contracts)** — cách khế ước
  biến lỗi thành nghĩa vụ ở thời điểm biên dịch.
- **[Cookbook → khả năng phục hồi](/vi/docs/cookbook/resilience)** — thử lại +
  cầu dao ngắt mạch + giám sát trong một đường ống hoàn chỉnh.
- **[Bất đồng bộ & đồng thời](/vi/docs/language/async-concurrency)** — đồng
  thời có cấu trúc và hủy bỏ tương tác với luồng lỗi như thế nào.
