---
title: "Lập lịch công việc với `Interval`"
description: "Lập lịch dựa trên nhịp (tick), lặp lại kiểu cron và jitter."
locale: "vi"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
slug: "/vi/docs/cookbook/scheduler"
---

# Lập lịch với `Interval` {#scheduling-with-interval}

Các công việc định kỳ — nhịp tim (heartbeat), thăm dò (polling), đẩy số liệu
đo đạc — được xây dựng trên `Interval`.

### Vòng lặp nhịp cơ bản {#basic-tick-loop}

```verum
mount core.async.*;
mount core.time.*;

async fn heartbeat() using [Logger] {
    let mut ticker = Interval.new(1.secs());
    loop {
        ticker.tick().await;
        Logger.info(&"still alive");
    }
}
```

`ticker.tick().await` trả về một `Instant` — thời điểm nhịp được phát ra.
Chu kỳ có độ chính xác cao: nếu `tick().await` bị trễ 50 ms, nhịp tiếp theo
vẫn phát đúng lịch (không bị lùi thêm 50 ms).

### Hành vi "bắt kịp các nhịp bị lỡ" {#catch-up-on-missed-ticks-behaviour}

`Interval` (`core.async.interval`) cung cấp `Interval.new(period)`,
`Interval.immediate(period)`, `tick()`, `period()`, và `reset()`. Không có
hàm cấu hình chính sách xử lý nhịp bị lỡ (`set_missed_tick_behavior` không
tồn tại). Thay vào đó, `tick()` báo cáo có bao nhiêu chu kỳ đã trôi qua kể
từ nhịp trước — `1` khi đúng giờ, hoặc lớn hơn `1` khi bên gọi bị tụt lại —
nhờ vậy bên gọi trực tiếp quyết định nên bỏ qua phần tồn đọng, phát lại từng
chu kỳ bị lỡ, hay đặt lại nhịp từ thời điểm hiện tại:

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // 1 khi đúng giờ, >1 khi bị trễ
if elapsed > 1 {
    // Bỏ qua phần tồn đọng (mặc định bằng cách xử lý một lần), phát lại `elapsed` nhịp
    // trong một vòng lặp cho event-sourcing, hoặc khởi động lại lịch từ bây giờ:
    ticker.reset();
}
```

### Chạy đồng thời nhiều lịch trình {#running-several-schedules-concurrently}

```verum
async fn scheduler() using [Logger] {
    let mut fast = Interval.new(500.millis());
    let mut slow = Interval.new(10.secs());
    let mut hourly = Interval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### Kết hợp tín hiệu dừng {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // kiểm tra nhanh cờ dừng
        }
    }
}
```

### Bộ định thời có jitter {#jittered-timers}

Hiệu ứng bầy đàn (nhiều client cùng nạp lại vào đúng một thời điểm) gây hại
cho các máy chủ phía sau. Hãy thêm jitter:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 giây jitter
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // dùng `millis`, không phải `milliseconds`
        reload_config().await;
    }
}
```

### Lặp lại kiểu cron {#cron-like-recurrence}

Thư viện chuẩn không đi kèm bộ phân tích cron đầy đủ, nhưng với các trường
hợp đơn giản:

```verum
/// Chạy `task` mỗi ngày vào lúc HH:MM (giờ địa phương).
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` có UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos. Không có `next_at`,
        // và `core/time` hoàn toàn không cung cấp kiểu lịch nào — không `Date`,
        // không `DateTime` — nên "HH:MM tiếp theo" là phép tính bạn tự thực hiện
        // trên giây epoch, bao gồm cả các vấn đề lệch múi giờ địa phương và
        // giờ mùa hè (DST) mà thư viện chuẩn không tự giải quyết hộ bạn.
        let now  = Clock.system_time();
        let secs = now.timestamp();
        let today_midnight = secs - (secs % 86_400);          // UTC
        let mut target = today_midnight + hour * 3600 + minute * 60;
        if target <= secs { target = target + 86_400; }
        let wait = Duration.secs(target - secs);
        sleep(wait).await;
        task().await;
    }
}
```

### Lập lịch độ chính xác cao {#high-precision-scheduling}

Đối với lập lịch dưới mức mili-giây, `Interval` không phải lựa chọn lý tưởng
do độ phân giải bộ định thời của hệ điều hành. Hãy dùng vòng lặp xoay (spin-loop)
dựa trên `Instant` trong các đợt ngắn:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

Đừng làm điều này trên một bộ thực thi dùng chung — nó sẽ chặn luồng worker.
Hãy dành riêng một luồng (`spawn_blocking`).

### Bánh xe định thời (Timer wheels) {#timer-wheels}

Nếu bạn cần hàng nghìn hạn chót độc lập (ví dụ: bộ định thời truyền lại TCP),
xem `time.TimerWheel` (ở cấp thư viện): chèn và hết hạn với độ phức tạp O(1)
thay vì O(n) trên mỗi bộ định thời.

### Xem thêm {#see-also}

- **[time](/vi/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → timers](/vi/docs/stdlib/async#timers)** — `sleep`,
  `timeout`, v.v.
- **[Nursery](/vi/docs/cookbook/nursery)** — nếu lịch trình của bạn sinh ra
  các tác vụ con.
