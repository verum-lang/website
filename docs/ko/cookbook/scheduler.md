---
title: "`Interval`을 사용한 작업 스케줄링"
description: "틱 기반 스케줄링, cron 스타일 반복 실행, 그리고 지터."
locale: "ko"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
slug: "/ko/docs/cookbook/scheduler"
---

# `Interval`을 사용한 스케줄링 {#scheduling-with-interval}

하트비트, 폴링, 메트릭 플러시 같은 주기적 작업은 `Interval`을 기반으로 구현합니다.

### 기본 틱 루프 {#basic-tick-loop}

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

`ticker.tick().await`는 틱이 발생한 시각인 `Instant`를 반환합니다. 간격은 정밀하게 유지됩니다: 만약 `tick().await`가 50 ms 지연되더라도 다음 틱은 (50 ms 늦게가 아니라) 예정된 시각에 맞춰 발생합니다.

### "누락된 틱 따라잡기" 동작 {#catch-up-on-missed-ticks-behaviour}

`Interval`(`core.async.interval`)은 `Interval.new(period)`, `Interval.immediate(period)`, `tick()`, `period()`, `reset()`을 제공합니다. 별도의 누락 틱 정책 설정 메서드(`set_missed_tick_behavior`)는 존재하지 않습니다. 대신 `tick()`이 직전 틱 이후 경과한 주기 수를 반환하므로 — 제때 실행되면 `1`, 호출자가 뒤처졌으면 `1`보다 큰 값 — 호출자가 밀린 작업을 건너뛸지, 누락된 각 주기를 재생할지, 현재 시각부터 주기를 재설정할지 직접 선택할 수 있습니다:

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // 제때이면 1, 뒤처졌으면 >1
if elapsed > 1 {
    // 밀린 작업을 건너뛰거나(기본적으로 한 번만 처리), 이벤트 소싱을 위해
    // `elapsed`번 루프에서 재생하거나, 지금부터 스케줄을 재시작합니다:
    ticker.reset();
}
```

### 여러 스케줄 동시 실행 {#running-several-schedules-concurrently}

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

### 중지 신호와 함께 사용 {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // 플래그를 빠르게 확인
        }
    }
}
```

### 지터가 적용된 타이머 {#jittered-timers}

선더링 허드(thundering herd, 수많은 클라이언트가 같은 순간에 재로드하는 현상)는 다운스트림 서버에 악영향을 줍니다. 지터를 추가하십시오:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5초 지터
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `milliseconds`가 아니라 `millis`
        reload_config().await;
    }
}
```

### Cron 스타일 반복 실행 {#cron-like-recurrence}

표준 라이브러리는 완전한 cron 파서를 제공하지 않지만, 단순한 경우에는 다음과 같이 구현할 수 있습니다:

```verum
/// 매일 HH:MM(로컬 시각)에 `task`를 실행합니다.
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime`은 UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos를 제공합니다. `next_at`은 없으며,
        // `core/time`에는 `Date`나 `DateTime` 같은 달력 타입이 전혀 없으므로
        // "다음 HH:MM"은 로컬 오프셋 및 일광 절약 시간제(DST) 처리와 함께
        // 에포크 초(epoch second)를 바탕으로 직접 계산해야 합니다.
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

### 고정밀 스케줄링 {#high-precision-scheduling}

밀리초 미만 스케줄링에는 OS 타이머 해상도 때문에 `Interval`이 적합하지 않습니다. 짧은 버스트 구간에서는 `Instant` 기반 스핀 루프(spin-loop)를 사용하십시오:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

공유 실행기(shared executor)에서는 이 방식을 사용하지 마십시오 — 워커를 블로킹합니다. 전용 스레드(`spawn_blocking`)를 사용하십시오.

### 타이머 휠 {#timer-wheels}

수천 개의 독립적인 데드라인(예: TCP 재전송 타이머)이 필요한 경우 `time.TimerWheel`(라이브러리 수준)을 참고하십시오: 타이머당 O(n) 대신 O(1) 삽입 및 만료를 제공합니다.

### 함께 보기 {#see-also}

- **[time](/ko/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → timers](/ko/docs/stdlib/async#timers)** — `sleep`, `timeout` 등.
- **[너서리](/ko/docs/cookbook/nursery)** — 스케줄이 태스크를 스폰하는 경우.
