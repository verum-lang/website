---
sidebar_position: 12
title: "결정론적 시뮬레이션 테스팅"
description: "TigerBeetle 수준의 품질 공학. 시드 기반 클록, RNG, 카오스 주입이 가능한 시뮬레이션 네트워크, 단일 시드로부터의 비트 단위 정확한 리플레이. 단위 테스트로 잡을 수 없는 논리 버그를 포착합니다."
locale: "ko"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "ddb3bb8d62d7b2eb"
slug: "/ko/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

결정론적 시뮬레이션 테스팅(Deterministic Simulation Testing, DST)은
하루에 시뮬레이션 시간 2,000년을 실행하는 TigerBeetle의 1,000코어 VOPR,
고객 유출 버그 수가 거의 0에 가까운 FoundationDB, 그리고 Antithesis의 상용 결정론적
하이퍼바이저 뒤에 있는 과소평가된 품질 메커니즘입니다.

Weft처럼 구조에 의한 검증이 가능한 프레임워크에서 SMT는 구현 버그를 잡아내고,
DST는 명세 자체의 논리 버그를 잡아냅니다.

소스 파일: `core/net/weft/dst.vr`.

## 왜 DST인가? {#why-dst}

단위 테스트는 테스트 작성자가 떠올린 사례들에 대해 구현이 명세와 일치함을 증명합니다.
하지만 다음은 놓칩니다:

- 슈퍼바이저 트리(supervisor tree)의 경쟁 조건(동시 장애 상황에서 `OneForAll`이 자식들을 "잘못된" 순서로 재시작하는 경우).
- 카오스 지연(chaos latency) 아래에서 취소 유예 기간(grace period)이 경과할 때 발생하는 태스크 누수.
- 업스트림이 매우 느리고 도착률이 매우 높을 때 백프레셔 경로에서 발생하는 OOM.
- 동시 타임아웃과 종료 상황에서 발생하는 연결 풀 재사용의 불일치.

DST는 비결정성의 세 가지 원천을 시드 기반(seeded) 대안으로 대체합니다:

1. **시간** — `TestClock`은 실제 벽시계 시간(wall clock)이 아닌 시뮬레이션 시간을 반환합니다.
2. **무작위성** — `SeededRng`는 모든 무작위 소비자(로드 밸런싱 지터, 백오프, 서브프로토콜 선택, HPACK 결정)에 난수를 공급합니다.
3. **네트워크** — `SimNetwork`는 `TcpStream`을 지연, 패킷 손실, 순서 재정렬, 파티션 주입 노브(knob)가 있는 시뮬레이션 파이프로 교체합니다.

여기에 모든 폴(poll) / 양보(yield) 이벤트 순서를 시드 기반 인터리빙에 맞추도록 강제하는
`TaskSchedule`이 더해져, 동일한 두 시드는 비트 단위로 똑같은 실행을 재현합니다.

## `TestClock` — 시드 기반 시간 {#testclock-seeded-time}

```verum
public type TestClock is { /* 불투명 타입 */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

DST 테스트 내부에서 모든 `Instant.now()` 호출은 시뮬레이션 시간을 반환합니다.
`TestClock.advance`는 시뮬레이션을 앞으로 진행시켜, 진행 구간 내에 마감 시한이 놓인
모든 타이머를 발동시킵니다.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — 결정론적 무작위성 {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* 불투명 타입 */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

재현성 보장: 동일한 시드는 실행, 빌드 및 플랫폼을 넘어 동일한 바이트 스트림을 생성합니다.
시뮬레이터는 단일 RNG 인스턴스를 사용하여 모든 소비자에게 전달하므로,
난수 소비 순서 자체가 결정론적 스케줄의 일부가 됩니다.

## `NetworkEvent` — 카오스 프리미티브 {#networkevent-chaos-primitives}

```verum
// 이벤트는 확률이 붙은 규칙이 아니라 단일 연산에 일어나는 일입니다 —
// 확률은 SimNetworkConfig에 있으며 스트림이 이미 주사위를 굴려 결정했습니다.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // 이 송신 또는 수신을 드롭
    | Reorder                         // 다음 대기 중인 연산과 교체
    | LatencySpike(Duration)          // 일회성 긴 지연
    | PeerPartition { until_ms: Int } // 피어로부터 완전히 격리
    | PeerReset;                      // 피어로부터 RST 강제 발생
```

`PacketLoss`와 `Reorder`는 추가 데이터를 담지 않습니다. 이벤트가 생성될 시점에는
이미 해당 연산에 대한 주사위가 던져진 상태이기 때문입니다. `PeerPartition`은 이름 붙은
엔드포인트 집합을 분할하는 대신 마감 시한까지 피어를 격리합니다 — 시뮬레이터는
단일 연결을 모델링하므로 `side_a` / `side_b` 목록이 없습니다.

네트워크 이벤트는 시뮬레이터로 스트리밍됩니다. 시뮬레이터는 가용 바이트에
이벤트를 순서대로 결정론적으로 적용합니다.

```verum
// Float 비율이 아닌 천분율(per-mille) 정수: 시드를 받는 결정론적
// 시뮬레이터는 드롭 여부를 결정하기 위해 부동소수점을 비교해서는 안 됩니다.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // 조용함: 100 us, 손실 없음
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

public type NetworkEventStream is { /* 불투명 타입 */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## 스케줄러 {#schedulers}

`TaskSchedule`은 어떤 태스크가 다음 `poll` 슬롯을 얻을지 정의합니다:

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

테스트는 스케줄(공정성을 위한 라운드 로빈, 카오스를 위한 무작위)과 함께
전체 인터리빙을 구동할 시드를 선택할 수 있습니다.

## `WeftSimulator` — 진입점 {#weftsimulator-the-entry-point}

```verum
// `scheduler` 필드 없음 — 결정론은 시드된 클록과 rng에서 나오며,
// 전달할 TaskSchedule이 없습니다.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // 조용한 네트워크
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // 카오스 네트워크
}

public type WeftSimulator is { /* 불투명 타입 */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // 시뮬레이터 내부에서 사용자 앱 실행
    public fn advance(&self, by: Duration);              // 시뮬레이션 단계 진행
    public fn check<F>(&self, predicate: F);             // 검사할 속성 기록
    public fn invariants_ok(&self) -> Bool;              // 모든 검사가 일관되게 유지되었는지 여부
    public fn assert_invariant<F>(&self, predicate: F);  // 단발성 단언
}
```

## 속성 테스트 패턴 {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig`는 정확히 세 개의 필드(clock, rng, network)를 가지며
    // 하나의 시드가 세 필드를 모두 구동하므로 실행을 리플레이할 수 있습니다:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...또는 손실 + 지연 + 순서 재정렬 + 파티션 프리셋을 위해
    // `SimConfig.chaos_from_seed(seed)`를 사용합니다. 수동으로 튜닝하려면:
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
    // `run`이나 `assert_invariant`는 없습니다. 호출자가 직접 구동합니다:
    // `advance(by: Duration)`은 시드된 클록을 이동시키고 틱(tick) 카운터를 증가시키며,
    // `check`는 중단하지 않고 위반을 기록합니다.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)`는 인자가 없는(NULLARY)
    // 클로저를 받습니다 — 시뮬레이터가 전달되지 않으므로 술어는 필요한 상태를
    // 클로저로 캡처합니다.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check`는 기록만 수행합니다. 마지막에 상태를 확인하고, 실패한 시드를
    // 해당 단계까지 리플레이할 수 있도록 틱 수를 보고하십시오.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

시뮬레이터 설정은 다음 타입과 메서드를 사용합니다:

* 네트워크 필드는 `SimNetwork`가 아니라 **`SimNetworkConfig`**를 받습니다.
  `SimNetwork`는 다른 서브시스템(`core/net/quic/transport/abstraction.vr`,
  QUIC 데이터그램 시뮬레이터)에 있는 다른 타입이며 `with_events`가 없습니다.
  Weft DST 노브는 `default()` / `chaos()` 프리셋과 차원별 빌더를 갖춘
  `SimNetworkConfig`입니다.
* `SimConfig`에는 **`scheduler` 필드가 없습니다**. 스케줄링 정책은 별도의
  객체(`RoundRobinSchedule.new()` 또는 `RandomSchedule.new(rng)`)이며,
  생성된 `TaskSchedule`은 설정이 아니라 실행에 전달됩니다.

각 반복(iteration)의 동작:

1. 새로운 시드를 생성합니다.
2. 시드로부터 이벤트 목록과 스케줄을 생성합니다.
3. 시뮬레이터 내부에서 사용자의 서버 앱을 부팅합니다.
4. 시뮬레이션을 완료 상태(비워진 큐, 대기 중인 타이머 없음, 스폰된 모든 태스크 완료)까지 구동합니다.
5. 불변식(invariant)을 평가합니다. 실패 시 리플레이를 위해 시드를 덤프합니다.

## 속성 목록 {#property-catalogue}

DST 모듈은 CI 팜(farm)이 실패율을 집계할 수 있도록 프레임워크의 규범적 속성들을
심볼릭 이름으로 사전 등록합니다:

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

새로운 불변식은 여기에 추가함으로써 목록에 합류합니다 — 이것이 "등록" 단계입니다.

## 시드로부터 리플레이 {#replay-from-seed}

속성이 실패하면 시뮬레이터는 다음을 덤프합니다:

- 시드,
- 스케줄 트레이스,
- 네트워크 이벤트 스트림,
- 최종 상태 스냅샷.

동일한 시드로 두 번째 호출을 실행하면 실패가 비트 단위로 정확하게 재현됩니다.
시뮬레이터에는 속성 위반을 유지하면서 이벤트 목록을 결정론적으로 최소화하는
축소(shrinking) 패스가 포함되어 있습니다.

## CI 규모 목표 {#ci-scale-targets}

의도된 실행 주기:

| 파이프라인 | 반복 횟수 | 소요 시간 | 주기 |
|---|---|---|---|
| PR별 | 속성당 고유 시드 1,000개 | ~10분 | 모든 PR |
| 야간(Nightly) | 속성당 시드 1,000,000개 | 64코어 팜에서 ~6시간 | 매일 밤 |
| 연속(Continuous) | 무제한, 1,000코어 팜에 분산 | 24/7 백그라운드 | 상시 실행 |

반례(counterexample)는 향후 빌드가 실패하기 쉬운 시드를 먼저 재실행할 수 있도록
회귀 코퍼스(regression corpus)에 커밋됩니다.

## 카오스 엔지니어링과의 차이점 {#differences-from-chaos-engineering}

| 측면 | 실제 카오스 (예: Jepsen) | DST |
|---|---|---|
| 속도 | 실제 벽시계 시간 | 1,000배 빠름 (I/O 없음) |
| 결정성 | 비결정적, 리플레이 어려움 | 비트 단위 정확한 리플레이 |
| 리소스 비용 | 노드 클러스터 | 단일 프로세스 |
| 범위 | 분산 시스템 수준 | 단일 프로세스 정확성 |
| 적합한 대상 | 운영 동작, 실제 환경의 지연 시간 | 논리 불변식, 경쟁 조건 |

두 방식 모두 가치가 있습니다. DST는 그 앞단에 위치합니다 — 카오스 실행이
사소한 버그에 낭비되기 전에 단위 테스트가 놓친 것들을 잡아냅니다.

## 상태 {#status}

- **구현**: 시뮬레이터 프리미티브(`TestClock`, `SeededRng`,
  `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`)는 구현되어 있습니다.
  분산 다중 노드 CI 실행, 속성별 코퍼스 자동 큐레이션 및 반례 축소는
  아직 구현되지 않았습니다.
- **적합성**: `dst_basic` 테스트가 통과하고 있습니다.

## 관련 문서 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [리스너](./listener)
- [백프레셔](./backpressure)
