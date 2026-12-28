---
title: "Lập lịch công việc với chu kỳ và cron"
description: "Bộ định thời định kỳ (TimerInterval, Interval, AsyncInterval), lịch cron, jitter và heap hạn chót."
locale: "vi"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/vi/docs/cookbook/scheduler"
---

# Lập lịch công việc với chu kỳ và cron {#scheduling-work-with-intervals-and-cron}

Các công việc định kỳ — nhịp tim (heartbeat), thăm dò (polling), đẩy số liệu
đo đạc và các lịch trình dạng lịch — được xây dựng trên ba phần tử định thời
trong `core.async` kết hợp với biểu thức cron 5 trường chuẩn POSIX trong
`core.time.cron`:

| Phần tử gốc | Mô-đun | API nhịp | Dùng khi nào |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Các vòng lặp bất đồng bộ và nhánh `select`. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (chặn) | Các luồng chuyên dụng hoặc vòng lặp chặn cần kiểm tra số chu kỳ bị trễ. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Các đường ống luồng (bộ tổ hợp `StreamExt`). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Các lịch lặp lại theo đồng hồ thực tế. |

## Bắt đầu nhanh {#quick-start}

Phân tích một biểu thức cron 5 trường chuẩn POSIX bằng `CronExpr.parse` và tính
các dấu thời gian được lập lịch liên tiếp bằng `next_after_unix`:

```verum
mount core.time.cron.{CronExpr};

fn main() {
    let expr = CronExpr.parse(&"*/5 * * * *").unwrap();
    let t0 = 1700000000;
    let next1 = expr.next_after_unix(t0).unwrap();
    let next2 = expr.next_after_unix(next1).unwrap();
    assert(next1 > t0);
    assert_eq(next2 - next1, 300);
    print(f"scheduler ok: next1={next1}, delta={next2 - next1}s");
}
```

### Vòng lặp nhịp bất đồng bộ cơ bản {#basic-async-tick-loop}

Dùng `TimerInterval` (`core.async.timer`, cũng được tái xuất bởi `core.async`)
cho các vòng lặp định kỳ không chặn:

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;
mount core.time.Instant;

async fn heartbeat() using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    loop {
        let _fired_at: Instant = ticker.tick().await;
        Logger.info("still alive");
    }
}
```

`TimerInterval.tick().await` trả về hạn chót `Instant` mà tại đó nhịp được
kích hoạt và đẩy hạn chót tiếp theo tiến thêm `period`. Dùng
`TimerInterval.immediate(period)` nếu nhịp đầu tiên cần kích hoạt ngay lập
tức, và `ticker.reset()` để khởi động lại nhịp độ từ thời điểm hiện tại.

### Xử lý nhịp bị trễ (`Interval` chặn) {#handling-missed-ticks-blocking-interval}

Khi chạy một luồng chặn chuyên dụng — hoặc khi bạn cần biết chính xác có bao
nhiêu chu kỳ đã trôi qua trong lúc vòng lặp bận — hãy dùng `Interval` chặn từ
`core.async.interval`. Phương thức `tick()` của nó mang tính đồng bộ và trả về
số chu kỳ đã trôi qua (`Int`): `1` khi đúng giờ, hoặc lớn hơn `1` khi bên gọi
bị tụt lại phía sau.

Không có hàm thiết lập `set_missed_tick_behavior`; bên gọi trực tiếp quyết định
bỏ qua phần tồn đọng, phát lại từng chu kỳ bị trễ, hay khởi động lại nhịp độ
bằng `reset()`:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1 khi đúng giờ, >1 khi bị trễ
        if elapsed > 1 {
            // Bỏ qua tồn đọng (xử lý một lần), phát lại `elapsed` nhịp trong
            // vòng lặp cho event-sourcing, hoặc khởi động lại lịch từ hiện tại:
            ticker.reset();
        }
        poll_once();
    }
}
```

Đối với các bộ tổ hợp luồng, `core.async.interval.{interval, interval_ms}`
trả về một `AsyncInterval` triển khai `Stream<Item = ()>`.

### Chạy nhiều lịch trình đồng thời {#running-several-schedules-concurrently}

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;

async fn scheduler() using [Logger] {
    let mut fast = TimerInterval.new(500.millis());
    let mut slow = TimerInterval.new(10.secs());
    let mut hourly = TimerInterval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### Kết hợp tín hiệu dừng {#with-a-stop-signal}

```verum
mount core.async.timer.{TimerInterval, sleep};
mount core.base.memory.Shared;
mount core.context.standard.Logger;
mount core.sync.{AtomicBool, MemoryOrdering};

async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    while !stop.get().load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await      => do_work().await,
            _ = sleep(50.millis()).await => continue,   // kiểm tra nhanh cờ dừng
        }
    }
}
```

### Bộ định thời có nhiễu jitter {#jittered-timers}

Hiệu ứng bầy đàn (nhiều máy khách tải lại cùng một lúc) gây quá tải cho các
máy chủ hạ nguồn. Hãy thêm jitter ngẫu nhiên quanh chu kỳ cơ sở:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30 giây ± 5 giây nhiễu jitter
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Lịch cron {#cron-schedules}

`core.time.cron` (cũng được tái xuất từ `core.time`) cung cấp bộ phân tích và
đánh giá cron 5 trường chuẩn POSIX (`CronExpr`, `CronError`). Các trường gồm
`minute hour day-of-month month day-of-week`, hỗ trợ `*`, giá trị hằng,
`a-b`, `a-b/s`, `*/s`, danh sách cách nhau bằng dấu phẩy, `JAN..DEC` và
`SUN..SAT` không phân biệt hoa thường, cùng ngữ nghĩa OR kiểu vixie-cron chuẩn
khi cả ngày-trong-tháng và ngày-trong-tuần đều bị ràng buộc.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Chạy `task` tại mỗi lần kích hoạt của một biểu thức cron 5 trường theo UTC.
async fn run_cron<F: Future<Output = ()>>(
    spec: &Text,
    task: fn() -> F,
) -> Result<(), CronError>
    using [Clock]
{
    let cron = CronExpr.parse(spec)?;
    loop {
        let now_unix = Clock.system_time().timestamp();
        let next_unix = cron.next_after_unix(now_unix)?;
        let wait_secs = next_unix - now_unix;
        if wait_secs > 0 {
            sleep(Duration.secs(wait_secs)).await;
        }
        task().await;
    }
}

// Ví dụ: mỗi 5 phút trong giờ làm việc ngày thường (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` phân giải giây Unix theo UTC mà không cần tra cứu cơ sở dữ
liệu múi giờ; hãy dịch `after_unix` theo độ lệch UTC địa phương của bạn nếu
lịch trình được định nghĩa theo giờ địa phương. `core.time` cũng đi kèm
`Rfc3339Time` (`core.time.rfc3339`) để phân tích và định dạng dấu thời gian
ISO 8601 / RFC 3339, và `core.time.julian` cho số học lịch ngày Julian.

### Lập lịch độ chính xác cao {#high-precision-scheduling}

Đối với các hạn chót dưới mức mili-giây, độ phân giải bộ định thời của hệ điều
hành quá thô. Hãy dùng vòng lặp xoay (spin loop) dựa trên `Instant` trong các
đợt ngắn:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

Đừng chạy vòng lặp xoay trên một luồng worker dùng chung của bộ thực thi bất
đồng bộ — nó sẽ làm đói tài nguyên các tác vụ khác. Hãy đẩy nó sang một luồng
chuyên dụng bằng `core.async.task.spawn_blocking`.

### Quản lý nhiều hạn chót độc lập {#managing-many-independent-deadlines}

Khi một bộ lập lịch đơn lẻ theo dõi hàng trăm hoặc hàng nghìn hạn chót độc lập
(như thời gian chờ theo từng kết nối hoặc hàng đợi thử lại), hãy lưu một bản ghi
có tên triển khai `Ord` trong một min-heap bằng
`core.collections.heap.{BinaryHeap, Reverse}` (tuple không triển khai `Ord`, và
trường bên trong của `Reverse` là riêng tư — hãy trích xuất nó bằng
`into_inner()`) và chỉ đặt một `sleep_until` duy nhất cho mục sớm nhất:

```verum
mount core.async.timer.sleep_until;
mount core.base.ordering.Ordering;
mount core.collections.heap.{BinaryHeap, Reverse};
mount core.time.Instant;

@derive(PartialEq, Eq)
type ScheduledTask is {
    deadline: Instant,
    task_id: Int,
};

implement Ord for ScheduledTask {
    fn cmp(&self, other: &ScheduledTask) -> Ordering {
        match self.deadline.cmp(&other.deadline) {
            Ordering.Equal => self.task_id.cmp(&other.task_id),
            ord            => ord,
        }
    }
}

async fn drain_deadlines(mut queue: BinaryHeap<Reverse<ScheduledTask>>) {
    while let Maybe.Some(entry) = queue.pop() {
        let task = entry.into_inner();
        sleep_until(task.deadline).await;
        fire_timeout(task.task_id).await;
    }
}
```

Việc chèn một hạn chót mới và lấy hạn chót đến hạn tiếp theo đều có độ phức tạp
`O(log n)`, không cần sinh một tác vụ định thời riêng cho mỗi mục đang chờ.

### Xem thêm {#see-also}

- **[time](/vi/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → bộ định thời](/vi/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/vi/docs/cookbook/nursery)** — nếu lịch trình của bạn sinh ra
  các tác vụ con.
