---
sidebar_position: 12
title: "Kiểm thử mô phỏng tất định (DST)"
description: "Đồng hồ có hạt giống, PRNG tất định, luồng sự kiện mạng tiêm lỗi, bộ lập lịch tác vụ tất định và trình kiểm tra bất biến cho máy chủ Weft."
status: partial
status_detail: "core-tests/net/weft/dst vượt qua dưới trình thông dịch, bao phủ việc tịnh tiến TestClock, phát lại tất định SeededRng và các trình dựng SimNetworkConfig; việc thực thi mô phỏng đa tác vụ đầy đủ và tính tương đương AOT gốc cần xác thực riêng biệt."
locale: "vi"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "12e0652e5b161db1"
slug: "/vi/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` cung cấp các khối dựng Kiểm thử Mô phỏng Tất định (Deterministic Simulation Testing — DST) để logic giao thức và máy chủ có thể được thực thi dưới thời gian, tính ngẫu nhiên, tiêm lỗi và sự xen kẽ tác vụ có thể tái lập hoàn toàn.

## Bắt đầu nhanh {#quick-start}

Tăng tiến một `TestClock` có hạt giống và kiểm chứng rằng hai thực thể `SeededRng` cùng hạt giống tạo ra các kết quả rút giống hệt nhau:

```verum
mount core.net.weft.dst.{SeededRng, TestClock};
mount core.time.duration.{Duration};

fn main() {
    let clk = TestClock.seeded(0x1234abcd_u64);
    clk.advance(Duration.from_millis(250));
    assert_eq(clk.now_ns(), 250_000_000);

    let r1 = SeededRng.new(42_u64);
    let r2 = SeededRng.new(42_u64);
    let a = r1.next_u64();
    let b = r2.next_u64();
    assert_eq(a, b);
    print(f"weft dst ok: now_ns={clk.now_ns()}, draw={a}\n");
}
```

## Vì sao cần DST {#why-dst}

Kiểm thử đơn vị bao phủ các kịch bản đã dự liệu trước, trong khi mô phỏng có hạt giống khám phá các kịch bản xen kẽ hiếm gặp:

- Thứ tự khởi động lại của bộ giám sát khi nhiều tiến trình con lỗi đồng thời.
- Thời gian ân hạn hủy bỏ hết hạn tương tác với các bên ngang hàng hạ lưu bị đình trệ.
- Bão hòa áp lực ngược dưới tốc độ đến cao và các upstream chậm chạp.
- Đẩy kết nối khỏi bể tranh đua với thời gian chờ nhàn rỗi và lệnh đặt lại từ bên ngang hàng.

`core.net.weft.dst` thay thế bốn nguồn bất định bằng các nguyên thủy có hạt giống:

1. **Thời gian** — `TestClock` tiến lên một cách tất định theo nano giây.
2. **Tính ngẫu nhiên** — `SeededRng` sinh ra các chuỗi số nguyên và tung đồng xu có thể tái lập.
3. **Lỗi mạng** — `SimNetworkConfig` + `NetworkEventStream` phát ra các sự kiện mất gói, đảo thứ tự, phân vùng (`until_ms: 500`) và độ trễ có nhiễu động có thể tái lập (các biến thể `NoEvent`, `LatencySpike` và `PeerReset` cũng được định nghĩa trên `NetworkEvent` cho các bộ khung kiểm thử tùy chỉnh).
4. **Lập lịch** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) kiểm soát thứ tự thăm dò các tác vụ sẵn sàng chạy.

## `TestClock` {#testclock}

```verum
// Triển khai `Clone`.
public type TestClock is { /* mờ (opaque) */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, delta: Duration);
    public fn now_ns(&self) -> Int;
    public fn as_instant(&self) -> Instant;
}
```

```verum
mount core.net.weft.dst.{TestClock};
mount core.time.duration.{Duration};

fn advance_clock() {
    let clk = TestClock.seeded(0x1234abcd_u64);
    clk.advance(Duration.from_millis(250));
    assert_eq(clk.now_ns(), 250_000_000);
}
```

## `SeededRng` {#seededrng}

```verum
// Triển khai `Clone`.
public type SeededRng is { /* mờ (opaque) */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Một hạt giống duy nhất tạo ra cùng một chuỗi qua mọi lần chạy và nền tảng.

## `NetworkEvent`, `SimNetworkConfig`, và `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` riêng tư bên ngoài `core.net.weft.dst`
    | PeerReset;

// Số nguyên phần nghìn (permille) tránh sai lệch dấu phẩy động giữa các nền tảng.
// Tất cả các trường đều riêng tư; khởi tạo và cấu hình qua các bộ dựng. Triển khai `Clone`.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // độ trễ 100 us, 0 mất/đảo/phân vùng
    public fn chaos() -> SimNetworkConfig;     // 0.5% mất, 1 ms độ trễ, 1% đảo thứ tự, 0.1% phân vùng
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// Các trường đều riêng tư; khởi tạo qua `NetworkEventStream.new(...)`.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Lưu ý rằng `SimNetworkConfig` của Weft khác với `core.net.quic.transport.SimNetwork` (bộ mô phỏng datagram UDP QUIC trong bộ nhớ).

## Bộ lập lịch tất định (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Cả hai kiểu đều triển khai `TaskSchedule`; các trường đều riêng tư.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` và `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// Các trường đều riêng tư; truyền `SimConfig` vào `WeftSimulator.new(...)` và đọc
// các handle được nhân bản qua `sim.clock()` và `sim.rng()`.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;
}

public type WeftSimulator is { /* mờ (opaque) */ };

implement WeftSimulator {
    public fn new(config: SimConfig) -> WeftSimulator;
    public fn clock(&self) -> TestClock;
    public fn rng(&self) -> SeededRng;
    public fn advance(&self, by: Duration);
    public fn check<F: fn() -> Bool>(&self, invariant: F);
    public fn invariants_ok(&self) -> Bool;
    public fn ticks(&self) -> Int;
}
```

`SimConfig` giữ riêng tư `clock`, `rng` và `network` (không có trường `scheduler`; hãy khởi tạo riêng `RoundRobinSchedule` hoặc `RandomSchedule`). `WeftSimulator` do bên gọi điều khiển: tiến thời gian ảo bằng `advance(by)`, ghi nhận bất biến thông qua closure không tham số truyền vào `check(|| ...)`, và khẳng định `sim.invariants_ok()` ở cuối.

```verum
mount core.net.weft.dst.{
    SimConfig, SimNetworkConfig, WeftSimulator, NetworkEventStream, RandomSchedule,
};
mount core.time.duration.{Duration};

fn run_simulation_seed(seed: UInt64) {
    let cfg = SimConfig.chaos_from_seed(seed);
    let sim = WeftSimulator.new(cfg);
    let events = NetworkEventStream.new(sim.rng(), SimNetworkConfig.chaos());
    let _sched = RandomSchedule.new(sim.rng());

    let mut step = 0;
    while step < 1_000 {
        let _ev = events.next_event();
        sim.advance(Duration.from_millis(1));
        sim.check(|| true);
        step = step + 1;
    }

    assert(sim.invariants_ok(), &f"invariant violated after {sim.ticks()} ticks (seed={seed})");
}
```

## Tên tính chất chuẩn {#standard-property-names}

`core.net.weft.dst` xuất ra các định danh tính chất chuẩn tắc để báo cáo kiểm thử:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST so với kỹ thuật hỗn loạn trực tiếp {#dst-vs-live-chaos-engineering}

| Khía cạnh | Kiểm thử hỗn loạn trực tiếp | Mô phỏng tất định (`dst`) |
| --- | --- | --- |
| Tốc độ đồng hồ | Đồng hồ thực tế | `TestClock` ảo (nhanh hơn nhiều bậc độ lớn) |
| Khả năng tái lập | Bất định | Phát lại chính xác từng bit từ một hạt giống `UInt64` |
| Dấu chân tài nguyên | Cụm đa nút | Một tiến trình duy nhất |
| Giá trị chính | Xác thực vận hành và hạ tầng | Bất biến giao thức, đồng thời và máy trạng thái |

## Giới hạn đã biết {#known-limitations}

- Thu gọn phản ví dụ tự động và điều phối trình chạy hạt giống phân tán chưa được cài đặt trong `core.net.weft.dst`; bên gọi tự điều khiển vòng lặp mô phỏng và ghi lại các hạt giống thất bại.

## Xem thêm {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Áp lực ngược & xả tải](./backpressure)
