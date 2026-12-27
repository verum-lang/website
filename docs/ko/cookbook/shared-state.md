---
title: 태스크 간 상태 공유
description: Mutex, RwLock, 액터, 채널 — 상황에 맞는 도구 선택하기.
locale: "ko"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/ko/docs/cookbook/shared-state"
---

# 태스크 간 상태 공유 {#sharing-state-across-tasks}

논리적으로 하나의 상태가 있고 여러 태스크가 이를 읽고 써야 할 때, 어떤 기본 요소가 적합할까요?

:::caution{title="Mutex 가드 수명 처리는 아직 완전하지 않습니다"}

`Shared`로 감싼 원자적 수신자(receiver)는 인터프리터와 네이티브 실행에서 저장된 원자적 값을 보존합니다. 이 검사는 기본 수신자 정체성만 다루며 아래의 모든 동시성 조합을 포괄하지는 않습니다.

Mutex 가드 소유권 및 정리는 인터프리터와 네이티브 AOT 간에 아직 차이가 있습니다: 잠금이 너무 일찍 해제되거나 스코프를 벗어난 후에도 유지될 수 있습니다. 전체 수명 동작이 검증될 때까지 뮤텍스 기반 예제는 API 가이드로 참고하시기 바랍니다. [동기화 제한 사항](/ko/docs/stdlib/sync)을 보십시오.
:::

## 빠른 시작 {#quick-start}

`Shared<T>`로 읽기 전용 구성을 공유하고, 복제본 간에는 `Shared<AtomicInt>`로 락 프리(lock-free) 가변 카운터를 공유합니다:

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

fn main() {
    let frozen: Shared<Int> = Shared.new(8080);
    let frozen_copy = frozen.clone();
    assert_eq(*frozen_copy, 8080);

    let hits = Shared.new(AtomicInt.new(0));
    let worker = hits.clone();
    hits.fetch_add(1, MemoryOrdering.SeqCst);
    worker.fetch_add(4, MemoryOrdering.SeqCst);
    assert_eq(hits.load(MemoryOrdering.SeqCst), 5);
    assert_eq(worker.load(MemoryOrdering.SeqCst), 5);
    print(f"shared-state ok: port={*frozen}, hits={hits.load(MemoryOrdering.SeqCst)}");
}
```

## 선택 기준표 {#the-decision-matrix}

| 상태 | 경합 수준 | 사용 대상 |
|---|---|---|
| 읽기 전용, 시작 시 동결 | — | `Shared<T>` (잠금 없음) |
| 읽기 위주, 드문 쓰기 | 낮음 | `Shared<RwLock<T>>` |
| 읽기-쓰기, 단순 CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| 읽기-쓰기, 짧은 임계 구역 | 낮음–중간 | `Shared<Mutex<T>>` |
| 읽기-쓰기, 긴 임계 구역 | 모든 수준 | `channel`을 통한 액터(Actor) |
| 추가 전용(append-only) 로그 | 높음 | `channel` / `broadcast_channel` (다수 읽기 시) |
| 다중 쓰기 누산기 | 높음 | 원자적 연산 + 팬인(fan-in) |

---

## `Shared<T>` — 시작 시 동결됨 {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // 불변; 잠금 없음
    };
}
```

가장 비용이 적은 선택지입니다. 생성 이후 데이터가 절대 변경되지 않을 때 사용하십시오.

---

## `Shared<Mutex<T>>` — 짧은 임계 구역 {#shared-short-critical-sections}

```verum
mount core.sync.{Mutex};

let state = Shared.new(Mutex.new(Counter { value: 0 }));

let c = state.clone();
spawn async {
    for _ in 0..1000 {
        let mut g = c.get().lock().unwrap();
        g.value += 1;
    }
};
```

`Mutex.lock()`은 동기 메서드이며 `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`를 반환합니다.
**규칙**: 임계 구역은 `.await` 지점을 가로지르면 안 됩니다. 상태를 소유한 채 I/O나 다른 퓨처를 `await`해야 한다면 대신 액터를 사용하십시오.

---

## `Shared<RwLock<T>>` — 읽기 위주 {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // 빠른 경로: 읽기 잠금(동기)
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // 느린 경로: 잠금을 잡지 않고 계산한 뒤 쓰기 잠금 획득
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

여러 읽기가 동시에 가능하며 쓰기는 한 번에 하나만 허용됩니다. `core.sync.RwLock`은 쓰기 우선 공정성(writer-preference fairness)을 사용하므로 쓰기 작업이 대기 중일 때는 새로 들어오는 읽기 작업이 양보합니다.

---

## 원자적 연산 — 락 프리 카운터 / 플래그 {#atomics-lock-free-counters-flags}

```verum
mount core.sync.{AtomicU64, AtomicBool, MemoryOrdering};
mount core.async.timer.{sleep};

let counter = Shared.new(AtomicU64.new(0));
let stopped = Shared.new(AtomicBool.new(false));

spawn async {
    while !stopped.get().load(MemoryOrdering.Acquire) {
        counter.get().fetch_add(1, MemoryOrdering.Relaxed);
        sleep(10.millis()).await;
    }
};
```

스레드 간 순서 제약이 없는 카운터에는 `MemoryOrdering.Relaxed`를, 핸드셰이크에는 `Acquire`/`Release`를 사용하십시오. 확신이 서지 않을 때는 `SeqCst`를 사용하십시오 — 항상 올바르게 동작하며, 프로파일링 이후에만 약화하십시오.

---

## 액터 — 긴 임계 구역 {#actor-long-critical-sections}

잠금을 사용하는 대신 전담 태스크에 상태를 맡기고 채널을 통해 통신하십시오:

```verum
mount core.async.channel.{bounded, oneshot, Sender, Receiver, OneshotSender};

type Req is
    | Get { key: Text, reply: OneshotSender<Maybe<Value>> }
    | Put { key: Text, value: Value }
    | Shutdown;

async fn actor_loop(mut rx: Receiver<Req>) {
    let mut store: Map<Text, Value> = Map.new();
    while let Maybe.Some(req) = rx.recv_fut().await {
        match req {
            Req.Get { key, reply } => {
                let _ = reply.send(store.get(key));
            }
            Req.Put { key, value } => {
                store.insert(key, value);
            }
            Req.Shutdown => break,
        }
    }
}

// 클라이언트
fn start_actor() -> ActorHandle {
    let (tx, rx) = bounded<Req>(128);
    let _task = spawn actor_loop(rx);
    ActorHandle { tx }
}

type ActorHandle is { tx: Sender<Req> };

implement ActorHandle {
    async fn get(&self, key: &Text) -> Maybe<Value> {
        let (reply, wait) = oneshot<Maybe<Value>>();
        self.tx.send_async(Req.Get { key: key.clone(), reply }).await.unwrap();
        wait.await.unwrap()
    }
    async fn put(&self, key: Text, value: Value) {
        self.tx.send_async(Req.Put { key, value }).await.unwrap();
    }
}
```

장점:

- 잠금 경합이 없음 — 요청이 큐에 쌓입니다.
- 액터 내부에서 임의의 비동기 작업(DB 호출 등)이 가능합니다.
- 상태 변경이 액터에서 선형화(linearise)됩니다.
- 테스트를 위해 구현을 교체하기 쉽습니다.

트레이드오프: 연산마다 한 번의 왕복 지연 시간이 발생합니다.

---

## 주의 사항 — 뮤텍스 내부에서의 `await` {#pitfall-await-inside-a-mutex}

`core.sync.Mutex`는 동기식 futex 기반 잠금이므로 `.await`를 가로질러 가드를 보유하면 호출자들을 직렬화하고 실행기(executor)를 정지시키거나 데드락에 빠뜨릴 수 있습니다:

```verum
// 이렇게 하지 마십시오
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // await 동안 호출자들을 블로킹함!
guard.commit(response);
```

필요한 데이터만 가져온 뒤 가드를 drop하고 나서 `await`하십시오:

```verum
type ClientState is { url: Text, last: Maybe<Response> };

implement ClientState {
    fn build_request(&self) -> Request { Request { url: self.url.clone() } }
    fn commit(&mut self, resp: Response) { self.last = Maybe.Some(resp); }
}

let req = {
    let g = mu.lock().unwrap();
    g.build_request()
};
let response = fetch_remote(&req.url).await?;
{
    let mut g = mu.lock().unwrap();
    g.commit(response);
}
```

---

## 주의 사항 — 잠금 순서로 인한 데드락 {#pitfall-deadlock-from-lock-ordering}

두 개의 잠금 + 두 개의 태스크 + 반대되는 획득 순서 = 데드락입니다. 완화 방법:

- **표준 잠금 순서(canonical lock order)**를 정의하고(문서화하십시오!) 모든 태스크가 동일한 순서로 획득하도록 하십시오.
- 여러 잠금보다 **하나의 잠금**(또는 액터)을 우선 사용하십시오.
- 여러 잠금을 획득해야 한다면 재시도와 함께 `try_lock`을 사용하십시오.

---

## 함께 보기 {#see-also}

- **[sync](/ko/docs/stdlib/sync)** — 원자적 연산, mutex, rwlock, condvar.
- **[async → channels](/ko/docs/stdlib/async#channels)** — 액터의 통신 기본 요소.
- **[성능](/ko/docs/guides/performance)** — 잠금이 병목이 될 때.
