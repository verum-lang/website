---
sidebar_position: 2
title: thời gian
description: "Duration, Instant, SystemTime, RFC 3339, cron, phân tích chuỗi khoảng thời gian và Ngày Julian — thời gian đơn điệu và thời gian đồng hồ thực."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua cho duration_parse, system_time, rfc3339, interval và cron (stable); duration, julian, stopwatch, instant và mod có độ bao phủ trình thông dịch ở mức partial đã được đo lường, trong khi tính tương đương AOT native được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/vi/docs/stdlib/time"
---

# `core.time` — Khoảng thời gian, thời điểm, lịch biểu {#core-time-durations-instants-calendars}

Thời gian đơn điệu (`Instant`), thời gian đồng hồ thực (`SystemTime`), khoảng thời gian
nano-giây có dấu (`Duration`), dấu thời gian RFC 3339, lập lịch crontab POSIX,
phân tích chuỗi khoảng thời gian dễ đọc cho người và chuyển đổi Ngày Julian.
`core.time` nằm ở **Vành 2 (`data`)**; các bộ định thời lặp lại (`Interval` và
`AsyncInterval`) nằm trong [`core.async.interval`](/vi/docs/stdlib/async#timers)
(Vành 3) vì `AsyncInterval` triển khai `Stream`.

| Tệp | Nội dung bên trong |
|---|---|
| `duration.vr` | `Duration` — khoảng thời gian nano-giây có dấu + các hàm tạo hậu tố cho `Int` |
| `duration_parse.vr` | Bộ phân tích chuỗi khoảng thời gian dễ đọc cho người (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — thời điểm đơn điệu |
| `stopwatch.vr` | `Stopwatch` — đồng hồ bấm giờ đơn điệu có thể tạm dừng (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, các hàm trợ giúp kỷ nguyên Unix (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | Bộ phân tích và định dạng dấu thời gian RFC 3339 |
| `cron.vr` | Bộ phân tích crontab 5 trường POSIX và bộ lập lịch lần kích hoạt tiếp theo |
| `julian.vr` | Chuyển đổi Ngày Julian ↔ Unix / Gregory (Richards 1998) |
| `mod.vr` | Không gian tên `Time` + các tái xuất |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.time.{Duration, Instant};
mount core.time.rfc3339.{parse as parse_rfc3339, format_rfc3339};
mount core.time.duration_parse.{parse as parse_duration};

fn main() {
    let budget: Duration = parse_duration(&"250ms").unwrap();
    assert_eq(budget.as_millis(), 250);

    let started = Instant.now();
    let elapsed = started.elapsed();
    assert(elapsed.as_nanos() >= 0);

    let ts = parse_rfc3339(&"2026-06-15T12:30:00Z").unwrap();
    assert_eq(format_rfc3339(&ts), "2026-06-15T12:30:00Z");
}
```

### Chọn kiểu thời gian {#choosing-a-time-type}

| Nhu cầu | Sử dụng | Bảo đảm đồng hồ |
|---|---|---|
| Khoảng thời gian, hết thời gian chờ hoặc hiệu số học | `Duration` (`core.time`) | Nano-giây có dấu (`Int`); phân tích chuỗi dễ đọc bằng `core.time.duration_parse.parse` |
| Đo độ trễ trôi qua hoặc hạn chót (deadline) | `Instant` / `Stopwatch` | Đơn điệu — không bao giờ nhảy lùi khi đồng bộ NTP hay đổi giờ DST |
| Dấu thời gian đồng hồ thực cho nhật ký hoặc lưu trữ | `SystemTime` / `core.time.rfc3339` | Lịch UTC / kỷ nguyên Unix; có thể điều chỉnh khi đồng bộ đồng hồ |
| Lịch biểu định kỳ theo lịch (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Tính toán lần kích hoạt tiếp theo theo crontab POSIX 5 trường thuần UTC |
| Ngày lịch sử / `julianday` của SQLite | `core.time.julian` | Chuyển đổi Gregory mở rộng ngược ↔ Ngày Julian / Ngày Julian Sửa đổi |
| Luồng nhịp định kỳ bất đồng bộ | [`core.async.interval`](/vi/docs/stdlib/async#timers) | Triển khai `Stream` trên bộ thực thi bất đồng bộ Vành 3 |

## Trạng thái mô-đun {#module-status}

Mỗi mô-đun `core.time.*` mang một trạng thái tuân thủ tường minh — cùng
hợp đồng như [`core.base`](./base.md#module-status) và
[`core.collections`](./collections.md#module-status). Hàng trạng thái là
bảng chân trị trên API công khai của mô-đun được kiểm thử bởi
`core-tests/time/<module>/` dưới cả Tầng 0 (trình thông dịch) và Tầng 1
(AOT). Sự sai khác giữa các tầng tự thân là một lỗi kiểm thử.

| Trạng thái | Ý nghĩa |
|---|---|
| **complete** | Mọi thứ mà **stable** yêu cầu, cộng với ngưỡng bao phủ mà danh mục tuân thủ đặt ra cho mức cao nhất: các luật đại số được ghim bằng kiểm thử thuộc tính, tích hợp liên thư viện chuẩn đã được kiểm chứng, và các phát hiện kiểm toán của mô-đun đã được xử lý hoặc điều tuyến. Một mô-đun **stable** thăng hạng lên **complete** khi các điều kiện đó hoàn tất — hai mức này không đồng nghĩa. |
| **stable** | Mọi phương thức công khai đã được kiểm thử tuân thủ dưới trình thông dịch + AOT; các luật đại số đã được ghim. |
| **partial** | Một tập con ổn định; phần còn lại bị chặn bởi lỗi thượng nguồn, được ghi nhận theo từng mô-đun. |
| **regression-only** | Các kiểm thử bị chặn bởi lỗi ở cấp ngôn ngữ (ánh xạ lại ID hàm trên lời gọi trợ giúp liên mô-đun, phân giải `monotonic_nanos` theo kho lưu trữ, …). |
| **undocumented** | Ảnh chụp từ mã nguồn; chưa có ghim tuân thủ thời gian chạy. |
| **unverified** | Bộ kiểm thử tuân thủ chưa được chạy trên mô-đun này, nên không có thông tin nào trên hàng của nó là kết quả đo. Khác với **undocumented**: mô-đun ĐÃ được điều tuyến vào `core-tests/`, nhưng chưa có kết quả nào được ghi nhận kể từ khi kiểm tra tính hoạt động bắt đầu yêu cầu điều đó. |

| Mô-đun | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — các hàm tạo/truy cập dựa trên bản ghi, phân tách có dấu, đầu ra Debug âm và bộ bảo vệ phép nhân `Int.MIN × -1` đã có độ phủ hồi quy. Sắp xếp bản ghi và `d / Int` trong luồng kiểm thử vẫn là các hạn chế đã ghim. Đang chờ tái kiểm chứng native trên diện rộng. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — đạt dưới trình thông dịch và bao phủ phân tích khoảng thời gian dễ đọc cho người và ISO 8601 cùng với các nhánh lỗi có cấu trúc; việc kiểm chứng tương đương AOT trên diện rộng vẫn đang được theo dõi. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` và `Time.monotonic` sử dụng `core.intrinsics.runtime.time.monotonic_nanos`. Phép toán có dấu, kiểm tra thời gian đã trôi qua và khứ hồi bản ghi đều đạt dưới trình thông dịch; các trường hợp biên bão hòa và sắp xếp bản ghi vẫn được theo dõi riêng. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — `Stopwatch` đa nền tảng được hỗ trợ bởi `monotonic_nanos` và `Duration`, bao phủ `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap`, và `is_running`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — `checked_add`/`checked_sub` có dấu được chuẩn hóa nhớ (carry) bảo toàn `nanos ∈ [0, 1e9)`, ngữ nghĩa trục thời gian có dấu trong đó `Maybe.None` báo hiệu tràn `Int64` trong khi các dấu thời gian trước kỷ nguyên vẫn hợp lệ (nhất quán với `from_timestamp(-100)`), và đầu vào âm được chuẩn hóa sàn (floor) trong `from_timestamp_millis`. Sắp xếp bản ghi vẫn là hạn chế đã biết. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — độ phủ trình thông dịch bao gồm định dạng UTC và phần bù múi giờ, tách ngày Euclid trước năm 1970, và phân tích khứ hồi. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — độ phủ trình thông dịch bao gồm ngữ nghĩa làm tròn sàn của `decompose` và căn chỉnh phút cho các thời điểm trước kỷ nguyên. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — các chuyển đổi lịch thuần `Int`/`Float` đạt dưới trình thông dịch và bao phủ gần như mọi trường hợp dưới AOT. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — các đối chứng trình thông dịch trọng tâm bao phủ thời lượng ngủ âm, khứ hồi hàm tạo/truy cập đồng hồ thực, và khoanh vùng đơn điệu/`Instant`; các trường hợp biên định dạng vẫn được theo dõi riêng. |

Độ phủ trình thông dịch và độ phủ native tách biệt nhau. Các bản kiểm toán theo từng mô-đun
ghi nhận những kiểm tra native đang chờ xử lý, bao gồm các nhánh lát cắt byte và điều phối phương thức.
Một kết quả `stable` trên trình thông dịch không chứng minh sự tương đương AOT; việc thăng hạng lên
`complete` đòi hỏi độ phủ được định nghĩa trong [quy ước trạng thái](./status-convention.md).

Bảng trạng thái là chân lý thời gian chạy, không phải chú thích `lifecycle` trong tệp:
`lifecycle: Lifecycle.Definition` trong `@arch_module(...)` là khai báo vòng đời của
mô-đun nguồn, trong khi bảng trên ghi nhận những gì thời gian chạy hiện đang cung cấp.
Khi hai bên khác nhau, bảng là nguồn chân lý cho bên gọi.

---

## `Duration` {#duration}

Khoảng thời gian với độ phân giải nano-giây.

### Khởi tạo {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Hàm tạo | Bí danh ngắn | Ý nghĩa |
|---|---|---|
| `Duration.zero()` | — | Khoảng thời gian bằng không (`0 ns`) |
| `Duration.max_value()` | — | Khoảng thời gian có dấu lớn nhất có thể biểu diễn (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` nano-giây (có dấu) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` micro-giây (có dấu) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` mili-giây (có dấu) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` giây (có dấu) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` phút (có dấu) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` giờ (có dấu) |
| `Duration.from_days(n)` | — | `n` ngày 24 giờ (có dấu) |
| `Duration.from_weeks(n)` | — | `n` tuần 7 ngày (có dấu) |
| `Duration.from_secs_f64(f)` | — | Số giây thập phân cắt gọn về phía không tới nano-giây |

`Duration` là kiểu **có dấu**, và mọi hàm tạo đều bảo toàn dấu:
`Duration.from_nanos(-1).as_nanos()` là `-1`, không phải số không. Phép trừ
giữ nguyên kết quả âm thay vì kẹp về không — hãy dùng
`saturating_sub` khi bạn muốn kẹp về không. Điều này cho phép
`duration_parse.parse(&Text.from("-15m"))` mang nghĩa mười lăm phút
về trước, và nhất quán với Go, Java và C++ thay vì Rust.

`Duration.zero()` và `Duration.max_value()` là các phương thức tĩnh (không có
hằng số liên kết `Duration.ZERO` hay `Duration.MAX`). Các hàm tạo ngắn
(`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`, `.hours`) ủy quyền trực tiếp
về cùng biểu diễn với các hàm `from_*` tương ứng của chúng.

### Cú pháp rút gọn trên số nguyên {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// Nhóm hàm này cố ý dừng lại ở `hours`: nó phản chiếu chính xác các
// hàm tạo ngắn của `Duration`, không có từ đồng nghĩa. Với khoảng dài hơn,
// hãy gọi tên hàm tạo — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Kiểm tra giá trị {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Số học {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// Phép nhân tỷ lệ dùng `Int`. Không có phép nhân hệ số thực và không có
// `saturating_div`: phép chia chỉ có thể lỗi khi số chia bằng không, điều mà
// `checked_div` đã báo cáo sẵn.
```

Triển khai `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug`, và `Display` (đồng thời phơi bày `public nanos: Int` cùng các hằng số tỷ lệ đơn vị `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`).
Tất cả các hàm tạo `Duration` thuần túy, các hàm truy cập đơn vị, `is_zero()`,
và các phương thức số học `checked_*` / `saturating_*` đều được khai báo `pure fn`,
vì vậy chúng kết hợp trực tiếp bên trong các bộ tổ hợp đồng bộ như
`Maybe.and_then` mà không gây ra lỗi ràng buộc `excludes {Async}`.

---

## `Instant` — thời gian đơn điệu {#instant-monotonic-time}

Luôn tiến về phía trước. Không bị ảnh hưởng bởi các điều chỉnh đồng hồ thực (NTP, DST,
thay đổi giờ thủ công). Dùng để đo thời gian đã trôi qua.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // kể từ thời điểm này
i.duration_since(earlier) -> Maybe<Duration>   // None nếu i < earlier
i.saturating_duration_since(earlier) -> Duration  // bằng không nếu i < earlier

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // so sánh
```

`Instant` triển khai `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug`, và `Display` (cộng thêm `Sub<Instant, Output = Duration>`).

Nạp `core.base.protocols.Ord` để so sánh hai thời điểm bằng `cmp`. Với
`early = Instant.from_nanos(17)` và `late = Instant.from_nanos(43)`,
`early.cmp(&late)` trả về `Ordering.Less`. Đổi chỗ hai đối số trả về
`Ordering.Greater`. So sánh một thời điểm với chính nó trả về `Ordering.Equal`.

### Đo lường điển hình {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — đo thời gian đơn điệu có thể tạm dừng {#stopwatch}

Đồng hồ bấm giờ đơn điệu đa nền tảng tuân theo cùng mẫu khai báo đơn nhất như
`Instant` và `Duration`. Các lần đọc đồng hồ được ủy quyền cho
`core.intrinsics.runtime.time.monotonic_nanos`, và các khoảng thời gian đã trôi qua trả về
các giá trị `Duration` chuẩn tắc. Triển khai `Clone` và `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // khởi tạo ở trạng thái đang chạy
Stopwatch.started() -> Stopwatch    // bí danh tường minh cho new()
Stopwatch.stopped() -> Stopwatch    // khởi tạo ở trạng thái tạm dừng tại 0 ns

sw.start()                          // tiếp tục (không làm gì nếu đang chạy)
sw.stop()                           // tạm dừng, giữ nguyên thời gian đã tích lũy
sw.reset()                          // xóa thời gian đã trôi qua và dừng
sw.restart()                        // xóa thời gian đã trôi qua và bắt đầu ngay lập tức
sw.elapsed() -> Duration            // tổng thời gian tích lũy + thời lượng lượt chạy hiện tại
sw.lap() -> Duration                // trả về thời gian đã trôi qua và đặt lại bộ đếm về không (giữ trạng thái đang chạy)
sw.is_running() -> Bool
```

```verum
mount core.time.{Stopwatch, Duration};

fn measure_phases() -> (Duration, Duration) {
    let mut sw = Stopwatch.started();
    let phase1 = sw.lap();
    sw.stop();
    let paused = sw.elapsed();
    sw.start();
    let phase2 = sw.elapsed();
    assert(paused >= Duration.zero());
    (phase1, phase2)
}
```

---

## `SystemTime` — thời gian đồng hồ thực {#systemtime-wall-clock-time}

Gắn với thời gian thế giới thực. Chịu ảnh hưởng của các điều chỉnh (NTP, DST, giây nhuận).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (hàm tĩnh)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // số giây Unix nguyên
t.timestamp_millis() -> Int              // mili-giây Unix
t.timestamp_nanos() -> Int               // nano-giây Unix
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` muộn hơn `self`
    | Overflow;                    // khoảng cách không vừa trong Int64 nano-giây

err.duration() -> Duration         // khoảng lùi ngược; bằng không đối với `Overflow`
```

`core.time.system_time` cũng xuất các hàm tiện ích tự do cho dấu thời gian Unix theo đồng hồ thực: `now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()`, và `epoch_seconds()` (bí danh cho `now_unix_s()`).

### Trợ giúp kỷ nguyên Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Khi nào dùng kiểu nào {#when-to-use-which}

| Nhu cầu | Sử dụng |
|---|---|
| Đo thời gian đã trôi qua | `Instant` |
| Đo thời gian có tạm dừng / tiếp tục / bấm vòng (lap) | `Stopwatch` |
| Lập lịch công việc tương lai | `Instant.now() + duration` |
| Dấu thời gian cho nhật ký, hiển thị cho người dùng | `SystemTime` |
| So sánh với `mtime` của hệ thống tệp | `SystemTime` |
| Lưu trữ dưới dạng bản ghi bền vững | `SystemTime` (chuyển đổi sang kỷ nguyên UNIX) |

---

## Ngủ (Sleep) {#sleep}

```verum
Time.sleep(duration)                            // chặn luồng (blocking)
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // bất đồng bộ (từ core.async)
sleep_until(instant).await
```

---

## Khoảng nhịp lặp lại (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (chặn `tick() -> Int`) và `AsyncInterval` (`Stream` với `Item = ()`) nằm trong **`core.async.interval`** (Vành 3), không nằm trong `core.time`, vì `AsyncInterval` phụ thuộc vào `core.async.poll` và `core.async.stream`.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Xem **[`core.async` → Bộ định thời và khoảng nhịp](/vi/docs/stdlib/async#timers)** để biết tài liệu tham chiếu API đầy đủ và bảng so sánh giữa `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval` và `core.async.stream.StreamInterval`.

---

## Không gian tên `Time` {#time-namespace}

Các phương thức tĩnh tiện ích. Thời gian đồng hồ thực cố ý không đặt tại đây:
đó là một năng lực (capability), được truy cập thông qua ngữ cảnh `Clock`, chứ không phải một hàm tĩnh
bất kỳ ai cũng gọi được. Để lấy thời điểm đơn điệu, hãy dùng `Instant.now()`.

```verum
Time.now() -> Duration                  // đơn điệu, tính từ kỷ nguyên
Time.monotonic() -> Int                 // nano-giây thô
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Các nội hàm cấp thấp {#low-level-intrinsics}

Các nội hàm `@requires_runtime` này nằm trong `core.intrinsics.runtime.time`
(không được tái xuất từ `core.time`) và làm nền tảng cho các API cấp cao hơn
`Instant`, `SystemTime`, `Stopwatch` và `Time`:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / tương đương
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / tương đương
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## Dấu thời gian cho nhật ký {#timestamps-for-logs}

Mẫu thường dùng — ghi lại thời gian tuyệt đối và thời gian đã trôi qua đơn điệu:

```verum
type LogLine is {
    wall_time: SystemTime,
    elapsed_ms: Int,
    message: Text,
};

fn now_line(msg: Text, program_start: Instant) -> LogLine {
    LogLine {
        wall_time: SystemTime.now(),
        elapsed_ms: program_start.elapsed().as_millis(),
        message: msg,
    }
}
```

---

## `rfc3339` — dấu thời gian ISO 8601 {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Phân tích.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Định dạng.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Văn phạm RFC 3339 đầy đủ với phép toán ngày civil-from-days của Howard Hinnant
(không phụ thuộc nội hàm toán học bên ngoài). Dấu phân cách
`T` / `Z` không phân biệt hoa thường, chấp nhận dấu cách thay cho `T`,
phần thập phân độ chính xác nano-giây (đệm/cắt gọn về 9 chữ số),
phần bù múi giờ được bảo toàn khi phân tích và áp dụng để dịch `unix_seconds`
về chuẩn UTC thực. `core.time.rfc3339` cũng xuất khẩu `format_utc_with_nanos`,
`format_iso8601_basic`, `now_utc`, `add_seconds`, và `diff_seconds`.
`Rfc3339Time` suy dẫn `Eq`, `Clone`, và `Debug`, còn `Rfc3339Error`
(`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`) triển khai
`Display`, `Debug`, `PartialEq`, và `Eq`. Giây nhuận `:60` trước năm 2012
được chấp nhận khi phân tích, thu gọn thành `:59` trong đầu ra unix-seconds.

## `cron` — trình đánh giá biểu thức crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Các lịch trình sai định dạng trả về `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, cài đặt `Display`, `Debug`, `PartialEq` và `Eq`).

Phân tích crontab 5 trường POSIX:

```
┌─── phút (0-59)
│ ┌── giờ (0-23)
│ │ ┌─ ngày trong tháng (1-31)
│ │ │ ┌ tháng (1-12; JAN-DEC)
│ │ │ │ ┌ ngày trong tuần (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Mọi dạng cú pháp (`*`, giá trị cụ thể, `a-b`, `a-b/s`, `*/s`, `a,b,c`),
các bí danh `JAN..DEC` / `SUN..SAT` không phân biệt hoa thường, và ngữ nghĩa OR của vixie-cron
khi cả DOM lẫn DOW đều bị ràng buộc tường minh
(hành vi mặc định của cron kể từ bản viết lại năm 1987 của Paul Vixie).

`next_after_unix` sử dụng lập lịch nhảy theo trường thô nhất để giảm
lượt quét trường hợp xấu nhất từ từng phút xuống từng tháng
khi còn cách xa điểm khớp. Trần tìm kiếm 8 năm bảo vệ chống lại
các đặc tả bệnh lý không bao giờ có lần kích hoạt nào.

---

## `duration_parse` — chuỗi khoảng thời gian dễ đọc cho người {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 giờ + 30 phút
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 giây
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // khoảng âm
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Nhận diện hai văn phạm:

| Dạng | Ví dụ | Ghi chú |
|------|---------|-------|
| Kiểu Go gọn nhẹ | `1h30m`, `500ms`, `2h 30m` | chấp nhận khoảng trắng; hỗ trợ phần thập phân |
| Khoảng thời gian ISO 8601 | `PT1H30M`, `P1D`, `PT0.5S` | tệp cấu hình đa ngôn ngữ |

### Các đơn vị được hỗ trợ {#supported-units}

| Đơn vị | Hậu tố | Ví dụ |
|------|--------|---------|
| nano-giây | `ns` | `100ns` |
| micro-giây | `us` / `µs` | `250us` |
| mili-giây | `ms` | `500ms` |
| giây | `s` | `30s` |
| phút | `m` | `5m` |
| giờ | `h` | `2h` |
| ngày | `d` | `7d` |
| tuần | `w` | `1w` |

Được dùng trong tệp cấu hình (`timeout = "30s"`), cờ CLI (`--interval 5m`),
và các API lập lịch. Đầu vào dài hơn `MAX_DURATION_INPUT_BYTES` (`256`)
bị từ chối trước khi phân tích. `DurationParseError`
(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)
triển khai `Display`, `Debug`, `PartialEq`, và `Eq`; lỗi đánh máy hiện ra dưới dạng
`DurationParseError.UnknownUnit` thay vì âm thầm dùng giá trị mặc định.

## `julian` — Ngày Julian ↔ Unix / Gregory {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

Ngày Julian (JD) là số đếm liên tục của các ngày kể từ trưa UTC ngày
4713-01-01 TCN (lịch Julian ngoại suy). `julianday(...)` / `strftime('%J', ...)` của SQLite
lưu dấu thời gian ở dạng này; các phép tính thiên văn học và lịch thiên văn
cũng sử dụng nó.

### Các hằng số kỷ nguyên {#epoch-constants}

| Hằng số | Giá trị | Mốc tham chiếu |
|----------|-------|-----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | Cơ sở Ngày Julian Sửa đổi (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Tỷ lệ ngày số nguyên (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` cho `Float64`) |

### Bề mặt chuyển đổi {#conversion-surface}

```verum
public fn julian_from_unix_ms(ms: Int64) -> Float64;
public fn unix_ms_from_julian(jd: Float64) -> Int64;
public fn julian_from_unix_secs(s: Int64) -> Float64;
public fn unix_secs_from_julian(jd: Float64) -> Int64;

public fn julian_from_ymd(year: Int, month: Int, day: Int) -> Float64;
public fn ymd_from_julian(jd: Float64) -> (Int, Int, Int);

public fn time_fraction_from_hms(hour: Int, min: Int, sec: Int, ms: Int) -> Float64;
public fn hms_from_julian(jd: Float64) -> (Int, Int, Int, Int);  // (h, m, s, ms)

public fn julian_from_gregorian(y: Int, mo: Int, d: Int,
                                h: Int, mi: Int, s: Int, ms: Int) -> Float64;
public fn gregorian_from_julian(jd: Float64)
    -> (Int, Int, Int, Int, Int, Int, Int);  // (y, mo, d, h, mi, s, ms)

public fn mjd_from_julian(jd: Float64) -> Float64;
public fn julian_from_mjd(mjd: Float64) -> Float64;
```

Các thuật toán theo Richards (*Mapping Time*, 1998). Nhánh số thứ tự ngày
dùng số học nguyên; chỉ phần thập phân của thời gian trong ngày dùng
`Float64` — phần định trị 53-bit của Float64 mang độ phân giải mili-giây
không mất mát trong khoảng ±80 triệu năm quanh năm 1970.

---

## Các hạn chế đã biết {#open-defects}

`Duration` là kiểu có dấu: `Duration.nanos(-1).as_nanos()` và
`Duration.from_nanos(-1).as_nanos()` đều trả về `-1`, và
`duration_parse.parse(&Text.from("-15m"))` chấp nhận một khoảng thời gian âm.
`duration_since` báo cáo `Overflow` khi vượt quá phạm vi nano-giây `Int64`
thay vì quay vòng kết quả. Các hạn chế còn lại được liệt kê bên dưới.

| Mô-đun | Hạn chế hiện tại | Ghi chú |
|---|---|---|
| `cron.vr` | Không hỗ trợ các phần mở rộng vixie-cron (`@hourly`/`W`/`L`/`#n`). | Chỉ phân tích các biểu thức crontab POSIX 5 trường tiêu chuẩn. |

## Xem thêm {#see-also}

- **[async → bộ định thời](/vi/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/vi/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/vi/docs/stdlib/sys)** — các hàm nền tảng `clock_gettime` / tương đương trên libSystem.
- **[`stdlib/database`](/vi/docs/stdlib/database)** — SQLite native tiêu thụ `julian` cho dấu thời gian `julianday(...)` / `date(...)`.
