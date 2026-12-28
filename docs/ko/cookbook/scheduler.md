---
title: "인터벌과 cron을 사용한 작업 스케줄링"
description: "주기적 타이머(TimerInterval, Interval, AsyncInterval), cron 스케줄, 지터, 그리고 마감 시간 힙."
locale: "ko"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/ko/docs/cookbook/scheduler"
---

# 인터벌과 cron을 사용한 작업 스케줄링 {#scheduling-work-with-intervals-and-cron}

하트비트, 폴링, 메트릭 플러시, 달력형 스케줄 같은 주기적 작업은 `core.async`의
세 가지 타이머 프리미티브와 `core.time.cron`의 POSIX 5필드 cron 표현식을
기반으로 구현합니다:

| 프리미티브 | 모듈 | 틱 API | 사용 시점 |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | 비동기 루프 및 `select` 분기. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (블로킹) | 전용 스레드 또는 누락된 주기를 검사해야 하는 블로킹 루프. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | 스트림 파이프라인 (`StreamExt` 조합기). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | 실제 시각(wall-clock) 반복 스케줄. |

## 빠른 시작 {#quick-start}

`CronExpr.parse`로 5필드 POSIX cron 표현식을 파싱하고 `next_after_unix`로 연속된 예약 타임스탬프를 계산합니다:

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

### 기본 비동기 틱 루프 {#basic-async-tick-loop}

논블로킹 주기적 루프에는 `TimerInterval`(`core.async.timer`, `core.async`에서도
재내보냄)을 사용하십시오:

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

`TimerInterval.tick().await`는 틱이 발생한 마감 시각 `Instant`를 반환하고 다음
마감 시각을 `period`만큼 앞당깁니다. 첫 틱이 즉시 발생해야 한다면
`TimerInterval.immediate(period)`를 사용하고, 현재 시각부터 주기를 다시 시작하려면
`ticker.reset()`을 호출하십시오.

### 누락된 틱 처리하기 (블로킹 `Interval`) {#handling-missed-ticks-blocking-interval}

전용 블로킹 스레드를 실행하거나 루프가 바쁜 동안 정확히 몇 주기가 경과했는지
알아야 할 때는 `core.async.interval`의 블로킹 `Interval`을 사용하십시오.
`tick()`은 동기식이며 경과한 주기 수(`Int`)를 반환합니다: 제때 실행되면 `1`,
호출자가 뒤처졌으면 `1`보다 큰 값이 됩니다.

별도의 `set_missed_tick_behavior` 설정자는 없으며, 호출자가 밀린 작업을
건너뛸지, 누락된 각 주기를 재생할지, `reset()`으로 주기를 재시작할지 직접
결정합니다:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 제때이면 1, 뒤처졌으면 >1
        if elapsed > 1 {
            // 밀린 작업을 건너뛰거나(한 번만 처리), 이벤트 소싱을 위해
            // 루프에서 `elapsed`개의 틱을 재생하거나, 지금부터 스케줄을 재시작합니다:
            ticker.reset();
        }
        poll_once();
    }
}
```

스트림 조합기를 사용하려면 `core.async.interval.{interval, interval_ms}`가
`Stream<Item = ()>`을 구현하는 `AsyncInterval`을 반환합니다.

### 여러 스케줄을 동시에 실행하기 {#running-several-schedules-concurrently}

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

### 중지 시그널과 함께 사용하기 {#with-a-stop-signal}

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
            _ = sleep(50.millis()).await => continue,   // 플래그를 빠르게 확인
        }
    }
}
```

### 지터가 적용된 타이머 {#jittered-timers}

thundering herd(많은 클라이언트가 같은 순간에 재로드하는 현상)는 하위 서버에
과부하를 줍니다. 기본 간격 주위에 무작위 지터(jitter)를 추가하십시오:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30초 ± 5초 지터
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Cron 스케줄 {#cron-schedules}

`core.time.cron`(`core.time`에서도 재내보냄)은 5필드 POSIX cron 파서 및
평가기(`CronExpr`, `CronError`)를 제공합니다. 필드는
`minute hour day-of-month month day-of-week`이며, `*`, 리터럴, `a-b`,
`a-b/s`, `*/s`, 쉼표 목록, 대소문자를 구분하지 않는 `JAN..DEC` 및 `SUN..SAT`,
그리고 day-of-month와 day-of-week가 모두 제약될 때의 표준 vixie-cron OR
의미론을 지원합니다.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// 5필드 UTC cron 표현식이 발화할 때마다 `task`를 실행합니다.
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

// 예: 평일 업무 시간 동안 5분마다 실행 (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix`는 시간대 데이터베이스 조회 없이 UTC 기준으로 Unix 초를
분해하므로, 스케줄이 현지 시각으로 정의되어 있다면 `after_unix`에 현지 UTC
오프셋을 더하거나 빼서 보정하십시오. `core.time`은 또한 ISO 8601 / RFC 3339
타임스탬프를 파싱하고 포맷하는 `Rfc3339Time`(`core.time.rfc3339`)과 율리우스일
달력 연산을 위한 `core.time.julian`도 제공합니다.

### 고정밀 스케줄링 {#high-precision-scheduling}

밀리초 미만의 마감 시간에는 OS 타이머 해상도가 너무 거칠습니다. 짧은 버스트
구간에서는 `Instant` 기반 스핀 루프를 사용하십시오:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

스핀 루프는 공유 비동기 실행기 워커에서 실행하지 마십시오 — 다른 태스크가
기아 상태에 빠집니다. `core.async.task.spawn_blocking`으로 전용 스레드에
오프로드하십시오.

### 다수의 독립적인 마감 시간 관리 {#managing-many-independent-deadlines}

단일 스케줄러가 수백 또는 수천 개의 독립적인 마감 시간(예: 연결별 타임아웃이나
재시도 큐)을 추적할 때는 `core.collections.heap.{BinaryHeap, Reverse}`를 사용해
`Ord`를 구현하는 명명된 레코드를 최소 힙에 저장하고(튜플은 `Ord`를 구현하지
않으며 `Reverse`의 내부 필드는 비공개이므로 `into_inner()`로 추출하십시오),
가장 이른 항목에 대해서만 하나의 `sleep_until`을 설정하십시오:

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

새 마감 시간을 삽입하고 다음 도래 마감 시간을 꺼내는 연산 모두 대기 항목마다
별도의 타이머 태스크를 생성하지 않고도 `O(log n)`에 동작합니다.

### 함께 보기 {#see-also}

- **[time](/ko/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → timers](/ko/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/ko/docs/cookbook/nursery)** — 스케줄이 자식 태스크를
  생성하는 경우.
