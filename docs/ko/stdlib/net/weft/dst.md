---
sidebar_position: 12
title: "결정론적 시뮬레이션 테스팅"
description: "Weft 서버를 위한 시드 기반 클록, 결정론적 PRNG, 장애 주입 네트워크 이벤트 스트림, 결정론적 태스크 스케줄러 및 불변식 검사기."
status: unverified
status_detail: "TestClock, SeededRng, SimNetworkConfig, NetworkEventStream, TaskSchedule, SimConfig 및 WeftSimulator가 core.net.weft.dst에 구현되어 있으며, INVENTORY.md에 하위 모듈별 전용 적합성 행은 아직 없습니다."
locale: "ko"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "adbeb79b3d3f1f5c"
slug: "/ko/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst`는 프로토콜 및 서버 로직을 재현 가능한 시간, 무작위성,
장애 주입 및 태스크 인터리빙 환경에서 실행할 수 있도록 결정론적 시뮬레이션
테스팅(Deterministic Simulation Testing, DST) 빌딩 블록을 제공합니다.

## 빠른 시작 {#quick-start}

시드된 `TestClock`을 전진시키고 동일한 시드를 가진 두 `SeededRng` 인스턴스가 동일한 난수 값을 생성하는지 검증합니다:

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

## 왜 DST인가? {#why-dst}

단위 테스트는 예상된 시나리오를 검증하는 반면, 시드 기반 시뮬레이션은 드문 인터리빙을 탐색합니다:

- 동시 자식 장애 상황에서의 슈퍼바이저 재시작 순서.
- 멈춘 다운스트림 피어와 상호작용하는 취소 유예 기간 만료.
- 높은 도착률과 느린 업스트림 상황에서의 백프레셔 포화.
- 유휴 타임아웃 및 피어 리셋과 경쟁하는 연결 풀 축출.

`core.net.weft.dst`는 비결정성의 네 가지 원천을 시드 기반 프리미티브로 대체합니다:

1. **시간** — `TestClock`은 나노초 단위로 결정론적으로 전진합니다.
2. **무작위성** — `SeededRng`는 재현 가능한 정수 및 동전 던지기 시퀀스를 생성합니다.
3. **네트워크 장애** — `SimNetworkConfig` + `NetworkEventStream`은 재현 가능한 패킷 손실, 순서 재정렬, 파티션(`until_ms: 500`) 및 지터가 적용된 지연 이벤트를 방출합니다(`NoEvent`, `LatencySpike` 및 `PeerReset` 배리언트도 커스텀 하네스를 위해 `NetworkEvent`에 정의되어 있습니다).
4. **스케줄링** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`)은 실행 가능한 태스크 폴링 순서를 제어합니다.

## `TestClock` {#testclock}

```verum
// `Clone`을 구현합니다.
public type TestClock is { /* 불투명 타입 */ };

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
// `Clone`을 구현합니다.
public type SeededRng is { /* 불투명 타입 */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

하나의 시드는 여러 번의 실행과 플랫폼 전반에 걸쳐 동일한 시퀀스를 생성합니다.

## `NetworkEvent`, `SimNetworkConfig` 및 `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms`는 `core.net.weft.dst` 외부에서 비공개입니다
    | PeerReset;

// 천분율 정수(1000당 비율)를 사용하여 플랫폼 간 부동소수점 편차를 방지합니다.
// 모든 필드는 비공개입니다. 빌더를 통해 생성하고 구성하십시오. `Clone`을 구현합니다.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us 지연, 손실/재정렬/파티션 0
    public fn chaos() -> SimNetworkConfig;     // 손실 0.5%, 지연 1 ms, 재정렬 1%, 파티션 0.1%
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// 필드는 비공개입니다. `NetworkEventStream.new(...)`를 통해 생성하십시오.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Weft의 `SimNetworkConfig`는 `core.net.quic.transport.SimNetwork`(인메모리 QUIC UDP 데이터그램 시뮬레이터)와는 별개의 타입입니다.

## 결정론적 스케줄러 (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// 두 타입 모두 `TaskSchedule`을 구현하며 필드는 비공개입니다.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` 및 `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// 필드는 비공개입니다. `SimConfig`를 `WeftSimulator.new(...)`에 전달하고
// `sim.clock()` 및 `sim.rng()`를 통해 복제된 핸들을 읽으십시오.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;
}

public type WeftSimulator is { /* 불투명 타입 */ };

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

`SimConfig`는 `clock`, `rng`, `network`를 비공개로 보유합니다(`scheduler` 필드는 없으므로 `RoundRobinSchedule`이나 `RandomSchedule`을 별도로 인스턴스화하십시오). `WeftSimulator`는 호출자 주도형으로 동작합니다. `advance(by)`로 가상 시간을 전진시키고, `check(|| ...)`에 인자 없는 클로저를 전달해 불변식을 기록한 뒤, 마지막에 `sim.invariants_ok()`를 단언하십시오.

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

## 표준 속성 이름 {#standard-property-names}

`core.net.weft.dst`는 테스트 보고용 표준 속성 식별자를 내보냅니다:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST vs 실시간 카오스 엔지니어링 {#dst-vs-live-chaos-engineering}

| 측면 | 실시간 카오스 테스팅 | 결정론적 시뮬레이션 (`dst`) |
| --- | --- | --- |
| 클록 속도 | 실제 벽시계 시간 | 가상 `TestClock` (자릿수가 다를 만큼 빠름) |
| 재현성 | 비결정적 | 단일 `UInt64` 시드로부터 비트 단위 정확한 리플레이 |
| 리소스 점유 | 다중 노드 클러스터 | 단일 프로세스 |
| 주된 가치 | 운영 및 인프라 검증 | 프로토콜, 동시성 및 상태 머신 불변식 |

## 알려진 제한 사항 {#known-limitations}

- 자동 반례 축소(shrinking)와 분산 시드 실행기 오케스트레이션은 `core.net.weft.dst`에 구현되어 있지 않으므로, 호출자가 시뮬레이션 루프를 직접 구동하고 실패한 시드를 기록해야 합니다.

## 함께 보기 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [리스너(Listener)](./listener)
- [백프레셔 및 부하 차단](./backpressure)
