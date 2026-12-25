---
sidebar_position: 12
title: "Kiểm thử mô phỏng tất định (DST)"
description: "Kỹ thuật đảm bảo chất lượng cấp độ TigerBeetle. Đồng hồ có hạt giống, RNG, mạng mô phỏng với tiêm nhiễu hỗn loạn, phát lại chính xác từng bit từ một hạt giống duy nhất. Phát hiện lỗi logic mà kiểm thử đơn vị không thể tìm thấy."
locale: "vi"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "ddb3bb8d62d7b2eb"
slug: "/vi/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

Kiểm thử mô phỏng tất định (Deterministic Simulation Testing — DST) là cơ
chế đảm bảo chất lượng ít được đánh giá đúng mức đứng sau cụm VOPR 1000
nhân của TigerBeetle chạy 2 thiên niên kỷ mô phỏng mỗi ngày, tỷ lệ lỗi
lọt ra khách hàng gần như bằng không của FoundationDB và trình siêu giám
sát tất định thương mại của Antithesis.

Đối với một framework có thể kiểm chứng ngay từ khâu thiết kế như Weft,
SMT phát hiện các lỗi hiện thực còn DST phát hiện các lỗi logic trong đặc tả.

Mã nguồn: `core/net/weft/dst.vr`.

## Vì sao cần DST? {#why-dst}

Các bài kiểm thử đơn vị chứng minh phần hiện thực khớp với đặc tả trên
những trường hợp mà người viết kiểm thử nghĩ ra. Chúng bỏ sót:

- Tình trạng tranh đua (race condition) trong cây giám sát (OneForAll khởi
  động lại các tiến trình con sai thứ tự khi xảy ra lỗi đồng thời).
- Rò rỉ tác vụ khi hết thời gian ân hạn hủy bỏ dưới độ trễ hỗn loạn.
- Cạn kiệt bộ nhớ (OOM) trong đường dẫn áp lực ngược khi thượng lưu rất
  chậm còn tốc độ yêu cầu đến lại rất cao.
- Sự bất nhất khi tái sử dụng nhóm kết nối dưới tình huống hết thời gian
  chờ và đóng kết nối đồng thời.

DST thay thế ba nguồn bất tất định bằng các thành phần thay thế dùng hạt giống:

1. **Thời gian** — `TestClock` trả về thời gian mô phỏng, không phải đồng
   hồ thời gian thực.
2. **Tính ngẫu nhiên** — `SeededRng` cấp số cho mọi thành phần dùng ngẫu
   nhiên (rung lắc cân bằng tải, backoff, chọn giao thức con, quyết định HPACK).
3. **Mạng** — `SimNetwork` thay thế `TcpStream` bằng một đường ống mô
   phỏng có các núm tiêm nhiễu cho độ trễ, rớt gói, đảo thứ tự, chia cắt.

Cộng thêm một `TaskSchedule` ép mọi thứ tự sự kiện thăm dò / nhường quyền
khớp với một phép xen kẽ dùng hạt giống — hai hạt giống giống hệt nhau
sẽ tái tạo lại đúng cùng một tiến trình thực thi từng bit một.

## `TestClock` — thời gian có hạt giống {#testclock-seeded-time}

```verum
public type TestClock is { /* opaque */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

Bên trong một bài kiểm thử DST, mọi lời gọi `Instant.now()` đều trả về
thời gian mô phỏng. `TestClock.advance` đẩy mô phỏng tiến lên phía trước,
kích hoạt mọi bộ định thời có thời hạn nằm trong cửa sổ tiến tới đó.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — tính ngẫu nhiên tất định {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* opaque */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Bảo đảm tái lập: cùng một hạt giống sinh ra cùng một luồng byte qua mọi
lần chạy, bản dựng và nền tảng. Bộ mô phỏng sử dụng một thực thể RNG duy
nhất và truyền nó qua từng thành phần tiêu thụ, nên thứ tự tiêu thụ số
ngẫu nhiên là một phần của lịch biểu tất định.

## `NetworkEvent` — các phép nguyên thủy hỗn loạn {#networkevent-chaos-primitives}

```verum
// Một sự kiện là điều xảy ra với MỘT thao tác, không phải một quy tắc gắn
// xác suất — các xác suất nằm trong SimNetworkConfig và luồng sự kiện đã
// gieo xúc xắc sẵn cho chúng.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // drop this send or receive
    | Reorder                         // swap with the next pending op
    | LatencySpike(Duration)          // one-off long delay
    | PeerPartition { until_ms: Int } // fully partition from the peer
    | PeerReset;                      // force RST from peer
```

`PacketLoss` và `Reorder` không mang dữ liệu kèm theo: vào thời điểm một
sự kiện tồn tại thì xúc xắc đã được gieo xong cho thao tác này. `PeerPartition`
cô lập nút ngang hàng cho đến một mốc thời hạn thay vì tách một tập điểm
cuối có tên — bộ mô phỏng mô hình hóa một kết nối đơn, nên không có các
danh sách `side_a` / `side_b`.

Các sự kiện mạng được đưa thành luồng vào bộ mô phỏng. Bộ mô phỏng áp dụng
chúng lên các byte khả dụng theo đúng thứ tự, một cách tất định.

```verum
// Số nguyên phần nghìn, không phải tỷ lệ Float: một bộ mô phỏng tất định
// nhận hạt giống không được so sánh số thực dấu phẩy động để quyết định có rớt gói hay không.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // quiet: 100 us, no loss
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0.5%
            mean_latency_us: 1_000,       // 1 ms
            reorder_permille: 10,         // 1%
            partition_permille: 1,        // 0.1%
        }
    }
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is { /* opaque */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## Bộ lập lịch {#schedulers}

`TaskSchedule` xác định tác vụ nào nhận được khe `poll` tiếp theo:

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, ready_count: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}
```

Một bài kiểm thử có thể chọn bộ lập lịch (round-robin để công bằng,
ngẫu nhiên để tạo hỗn loạn) cùng với hạt giống để điều khiển toàn bộ
quá trình xen kẽ.

## `WeftSimulator` — điểm vào mô phỏng {#weftsimulator-the-entry-point}

```verum
// Không có trường `scheduler` — tính tất định đến từ đồng hồ và rng
// có hạt giống, và không có TaskSchedule nào cần truyền vào.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // quiet network
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // chaos network
}

public type WeftSimulator is { /* opaque */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // run the user app inside the sim
    public fn advance(&self, by: Duration);              // step simulation
    public fn check<F>(&self, predicate: F);             // record a property to check
    public fn invariants_ok(&self) -> Bool;              // all checks held throughout
    public fn assert_invariant<F>(&self, predicate: F);  // single-shot assertion
}
```

## Mẫu kiểm thử thuộc tính {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` có đúng ba trường — clock, rng, network — và một hạt
    // giống điều khiển cả ba, đây chính là điều giúp một lần chạy có thể phát lại:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...hoặc `SimConfig.chaos_from_seed(seed)` cho cấu hình sẵn gồm mất gói +
    // độ trễ + đảo thứ tự + chia cắt. Để tinh chỉnh thủ công:
    //
    //   SimConfig {
    //       clock:   TestClock.seeded(seed),
    //       rng:     SeededRng.new(seed),
    //       network: SimNetworkConfig.default()
    //                    .with_packet_loss_permille(5)
    //                    .with_mean_latency_us(800)
    //                    .with_reorder_permille(2)
    //                    .with_partition_permille(1),
    //   }
    // Không có `run` và không có `assert_invariant`. BÊN GỌI tự điều phối:
    // `advance(by: Duration)` đẩy đồng hồ có hạt giống và tăng bộ đếm nhịp,
    // còn `check` ghi nhận vi phạm mà không hủy bỏ ngay.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` nhận một bao đóng KHÔNG
    // THAM SỐ — bộ mô phỏng không được truyền vào, nên vị từ đóng gói mọi
    // trạng thái mà nó cần.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` chỉ GHI NHẬN; hỏi lại ở cuối, và báo cáo số nhịp
    // để hạt giống lỗi có thể phát lại đúng tới từng bước.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

Cấu hình bộ mô phỏng sử dụng các kiểu và phương thức sau:

* trường mạng nhận **`SimNetworkConfig`**, không phải `SimNetwork`.
  `SimNetwork` là một kiểu khác trong một phân hệ khác
  (`core/net/quic/transport/abstraction.vr`, bộ mô phỏng datagram QUIC)
  và không có `with_events`. Núm điều chỉnh DST của Weft là
  `SimNetworkConfig`, với các cấu hình sẵn `default()` / `chaos()` và các
  hàm dựng theo từng chiều;
* `SimConfig` **không có trường `scheduler`**. Chính sách lập lịch là
  một đối tượng riêng biệt — `RoundRobinSchedule.new()` hoặc
  `RandomSchedule.new(rng)` — và `TaskSchedule` được sinh ra sẽ được đưa
  vào lượt chạy, không đưa vào cấu hình.

Mỗi vòng lặp:

1. Sinh một hạt giống mới.
2. Sinh danh sách sự kiện và lịch biểu từ hạt giống.
3. Khởi động ứng dụng máy chủ của người dùng bên trong bộ mô phỏng.
4. Điều phối mô phỏng đến khi hoàn tất (các hàng đợi cạn sạch, không còn
   bộ định thời treo, mọi tác vụ đã sinh đều hoàn thành).
5. Đánh giá bất biến. Thất bại sẽ xuất hạt giống ra để phát lại.

## Danh mục thuộc tính {#property-catalogue}

Mô-đun DST đăng ký sẵn các thuộc tính chuẩn tắc của framework theo tên
ký hiệu để cụm máy CI có thể tổng hợp tỷ lệ lỗi:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text =
    "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text =
    "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text =
    "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

Một bất biến mới gia nhập danh mục bằng cách thêm nó vào đây — đó là
bước "đăng ký".

## Phát lại từ hạt giống {#replay-from-seed}

Khi một thuộc tính thất bại, bộ mô phỏng xuất ra:

- hạt giống,
- vết lịch biểu,
- luồng sự kiện mạng,
- ảnh chụp trạng thái cuối cùng.

Lần gọi thứ hai với cùng hạt giống sẽ tái lập lỗi chính xác từng bit.
Bộ mô phỏng bao gồm một lượt thu gọn (shrinking pass) giúp tối giản hóa
danh sách sự kiện một cách tất định mà vẫn bảo toàn vi phạm thuộc tính.

## Mục tiêu quy mô CI {#ci-scale-targets}

Nhịp độ dự kiến:

| Đường ống | Số vòng lặp | Thời gian thực | Nhịp độ |
|---|---|---|---|
| Mỗi PR | 1.000 hạt giống duy nhất cho mỗi thuộc tính | ~10 phút | Mọi PR |
| Hằng đêm | 1.000.000 hạt giống cho mỗi thuộc tính | ~6 giờ trên cụm 64 nhân | Hằng đêm |
| Liên tục | không giới hạn, phân tán trên cụm 1000 nhân | chạy nền 24/7 | Luôn bật |

Các phản ví dụ được đưa vào kho hồi quy để các bản dựng tương lai chạy
lại các hạt giống dễ lỗi trước tiên.

## Khác biệt so với kỹ thuật hỗn loạn thực tế {#differences-from-chaos-engineering}

| Khía cạnh | Hỗn loạn thực tế (ví dụ: Jepsen) | DST |
|---|---|---|
| Tốc độ | Đồng hồ thời gian thực | Nhanh hơn 1000 lần (không I/O) |
| Tính tất định | Bất tất định, khó phát lại | Phát lại chính xác từng bit |
| Chi phí tài nguyên | Cụm nhiều nút | Một tiến trình đơn |
| Phạm vi | Mức hệ thống phân tán | Tính đúng đắn trên một tiến trình |
| Phù hợp nhất cho | Hành vi vận hành, độ trễ thực tế | Bất biến logic, tình trạng tranh đua |

Cả hai đều có giá trị. DST nằm ở thượng nguồn — nó bắt những lỗi mà
kiểm thử đơn vị bỏ sót trước khi lãng phí một lượt chạy hỗn loạn thực tế
vào chúng.

## Trạng thái {#status}

- **Hiện thực**: các phép nguyên thủy mô phỏng (`TestClock`, `SeededRng`,
  `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`) đã được hiện thực;
  thực thi CI phân tán đa nút, tự động tuyển chọn kho mẫu theo từng thuộc
  tính và thu gọn phản ví dụ chưa được hiện thực.
- **Tuân thủ**: bài kiểm thử `dst_basic` đạt.

## Tài liệu liên quan {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Áp lực ngược](./backpressure)
