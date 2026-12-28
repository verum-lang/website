---
title: nursery를 활용한 구조적 동시성
description: 자식 태스크를 그룹화하고, 블록 끝에서 조인하며, 타입이 지정된 실패를 복구합니다.
locale: "ko"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/ko/docs/cookbook/nursery"
---

# `nursery`를 활용한 구조적 동시성 {#structured-concurrency-with-nursery}

**nursery**는 자식 태스크들을 하나로 묶습니다. 인터프리터는 본문의 지역 값이 아직 살아 있는 동안 본문을 빠져나가는 모든 경로에서 자식 태스크들을 조인합니다. 자식은 감싸고 있는 `recover` 블록으로 타입이 지정된 실패를 보고할 수 있습니다.

Verum의 nursery 문법:

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## 자식 실패 복구하기 {#recover-a-child-failure}

작업자(worker)와 호출자는 `NurseryError` 선언을 공유합니다. 호출자는 실제 메시지를 확인하고 `37`을 반환합니다.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

## 스케줄링 옵션 {#scheduling-options}

정수 타임아웃은 밀리초 단위의 예산을 설정합니다. 인터프리터는 자식 태스크가 yield하거나 작업을 await할 때 단조(monotonic) 마감 시간을 확인합니다. 시간이 만료되면 nursery는 대기 중인 작업을 중단시키고 종료될 때까지 기다립니다. 중단을 직접 처리하거나 스레드를 블로킹하는 자식은 이 대기 시간을 늘릴 수 있습니다. 인터프리터는 `max_tasks`와 `on_error`를 기록하며, 그 스케줄링 동작은 언어 레퍼런스에 설명되어 있습니다. [Nursery 옵션](/ko/docs/language/async-concurrency#options)

## 제한된 병렬성 {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// 사용 예:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore`(`core.async.semaphore`)가 논블로킹 동시성 제한을 제공하며, `Mutex.lock()`(`core.sync.mutex`)은 동기식으로서 `.await`가 완료된 후에만 획득됩니다. 정상 종료 시 nursery는 모든 자식을 조인합니다.

## 감독 기능이 있는 실행 후 망각(Fire-and-forget) {#fire-and-forget-with-supervision}

재시작 의미론이 필요한 장기 실행 백그라운드 태스크에는 `nursery` 대신 `Supervisor`를 사용하십시오:

`Supervisor`는 구현체가 트리에 없는 **프로토콜**이며, `SupervisorHandle`이 구체 타입입니다. 자식의 시작 함수는 스펙의 필드가 아니라 `supervise`의 인자입니다. `ChildSpec`은 `name`, `restart`, `shutdown_timeout_ms`, `max_restarts`, `restart_window_secs`, `priority` 같은 정책만 담습니다.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 60초당 최대 5회 재시작
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

슈퍼바이저는 재시작 정책으로 nursery 의미론을 확장합니다. 자세한 내용은 [`stdlib/runtime`](/ko/docs/stdlib/runtime)을 참고하십시오.

## 핸들러 {#handlers}

자식 실패를 처리하려면 `recover |error| { ... }`를 사용하십시오. 본문과 복구 표현식은 같은 타입을 반환해야 합니다. 던져진 `NurseryError`는 자신의 배리언트와 페이로드를 그대로 유지합니다. nursery에 복구 핸들러가 없으면 감싸고 있는 함수가 실패를 전달받습니다.

조기 반환(early return)은 지역 값을 해제하기 전에 자식들이 끝날 때까지 기다립니다. `on_cancel`을 통한 외부 취소에는 스케줄러 지원이 필요합니다.

## 주의사항 {#pitfalls}

### nursery가 관리하는 리소스를 바깥으로 끌어내지 마십시오 {#don-t-reach-outside-the-nursery-for-resources-it-manages}

nursery는 태스크를 도중에 취소할 수 있으므로, 바깥 변수를 건드리면 불완전하게 만들어진 상태가 노출될 수 있습니다:

```verum
// 잘못된 예: 취소 시 `result`에 일관성 없는 부분 상태가 남을 수 있음
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (구문적으로 거부됨: `Mutex` 없이 `result`를 가변 공유함)

// 올바른 예: 결과를 nursery 본문 범위로 한정하고 `.await` 이후에만 잠금 획득
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### 재시작에는 `Supervisor`를 사용하십시오 {#use-a-supervisor-for-restart}

`nursery` 태스크는 실패 시 재시작되지 않습니다. "작업자가 비정상 종료되면 새로 시작"해야 하는 장기 실행 서비스에는 `SupervisorHandle`을 사용하십시오.

### `nursery` 없는 `spawn`도 여전히 유효합니다 {#a-spawn-without-a-nursery-is-still-legal}

감싸는 nursery 없이 단독으로 호출한 `spawn`은 호출자가 await해야 하는 `JoinHandle`을 반환합니다. 이는 임시적인 두 태스크 간 조인(`let h = spawn work(); ...; h.await;`)에는 알맞지만, 태스크가 호출자보다 오래 살지 않음을 보장할 수는 없습니다.

### 중첩된 nursery {#nesting-nurseries}

내부 nursery는 자신의 자식들을 조인합니다. 자식이 자체 nursery를 생성하면, 외부 스코프는 그 자식을 단일 태스크로 간주하고 대기합니다.

## 관련 문서 {#see-also}

- **[async → nursery](/ko/docs/stdlib/async)** — 전체 API.
- **[runtime → supervision](/ko/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/ko/docs/language/async-concurrency)** — 문법 및 규범적 레퍼런스.
- **[복원력](/ko/docs/cookbook/resilience)** — nursery 위에 계층화된 재시도, 서킷 브레이커, 벌크헤드.
- **[채널](/ko/docs/cookbook/channels)** — nursery 내부에서의 태스크 간 통신.
- **[비동기 파이프라인 튜토리얼](/ko/docs/tutorials/async-pipeline)** — 프로덕션 형태의 예제.
