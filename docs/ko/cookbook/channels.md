---
title: "채널 (MPSC, 브로드캐스트, 원샷)"
description: "태스크 간 메시지 전달 — 유계(bounded), 무계(unbounded), 브로드캐스트, 원샷 채널과 각각에 맞는 패턴을 다룹니다."
locale: "ko"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/ko/docs/cookbook/channels"
---

# 채널 {#channels}

채널은 태스크 간의 타입 지정 메시지 큐입니다. `core.async`는 네 가지 종류를 제공합니다:

| 생성자                      | 송신자  | 수신자    | 보장 사항                                               |
|-----------------------------|---------|-----------|---------------------------------------------------------|
| `bounded<T>(n)`             | 다수    | 단일      | FIFO, 크기 `n` 제한, 배압(backpressure).                |
| `channel<T>()`              | 다수    | 단일      | FIFO, 무제한 — 배압 없음.                               |
| `broadcast_channel<T>(n)`   | 다수    | 다수      | 모든 수신자가 모든 메시지를 수신; 지연 시 가장 오래된 항목 폐기. |
| `oneshot<T>()`              | 단일    | 단일      | 단일 값; 전달되거나 폐기됨.                             |

`bounded_channel<T>(n)`과 `unbounded_channel<T>()`는 처음 두 행의 별칭으로, 다른 언어에서 넘어온 사용자가 기대하는 이름 아래 제공되는 동일한 함수 쌍입니다. 모든 생성자는 용량을 위치 인자로 받습니다. Verum에서 호출 인자는 항상 표현식이며, `name: value` 형식이 아닙니다.

## 빠른 시작 {#quick-start}

`bounded<Int>(2)`로 유계(bounded) MPSC 채널을 생성하고, `try_send`로 배압(backpressure)이 걸릴 때까지 항목을 넣은 뒤, `try_recv`로 FIFO 순서대로 꺼냅니다:

```verum
mount core.async.channel.{bounded};

fn main() {
    let (tx, mut rx) = bounded<Int>(2);
    assert(tx.try_send(10).is_ok());
    assert(tx.try_send(20).is_ok());
    assert(tx.try_send(30).is_err());

    assert_eq(rx.try_recv().unwrap(), 10);
    assert_eq(rx.try_recv().unwrap(), 20);
    assert(rx.try_recv().is_err());
    print("channels ok");
}
```

## MPSC — 기본 작업용 채널 {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// 생산자 — 일반 함수에서 사용하는 블로킹 형태:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // 가득 찬 동안 블로킹
}

// 소비자 — async 함수에서 사용하는 비동기 형태:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

송수신 양쪽 모두 블로킹 형태와 일시 중단(suspending) 형태가 있으며, 이들은 서로 다른 메서드입니다. 암묵적으로 비동기로 동작하는 것은 없습니다:

| 원하는 동작                 | 송신자                  | 수신자             |
|-----------------------------|-------------------------|--------------------|
| 스레드 블로킹               | `send(v)`               | `recv()`           |
| 태스크 일시 중단            | `send_async(v).await`   | `recv_fut().await` |
| 절대 대기하지 않음          | `try_send(v)`           | `try_recv()`       |
| 제한 시간 내 블로킹         | `send_timeout(v, d)`    | —                  |

- **`send`**는 `Result<(), SendError<T>>`를 반환하며, 가득 찬 유계 채널에서는 수신자가 꺼낼 때까지 futex 위에서 대기합니다.
- **`send_async`**는 동일한 `Result`를 출력으로 갖는 `SendFut<T>`를 반환하며, 가득 차면 `Pending`을 양보하고 waker를 등록합니다.
- **`try_send`**는 대기하지 않고 `Result.Err(TrySendError.Full(value))`를 반환하여 값을 돌려주므로 데이터가 유실되지 않습니다.
- **`send_timeout`**은 유계 채널에 공간이 생길 때까지 최대 `duration`만큼 대기하고, 타임아웃이나 채널 종료 시 `Result.Err(SendError(value))`를 반환합니다.
- **`recv`**는 `Maybe<T>`를 반환하며, **`try_recv`**는 `Result<T, TryRecvError>`를 반환하고 즉시 `TryRecvError.Empty`로 응답합니다. `Receiver<T>`는 `Future`, `Stream`, `AsyncIterator`도 구현하므로 `for await e in rx { ... }`를 바로 사용할 수 있습니다.
- **`send_cancellable`**과 **`recv_cancellable`**은 협력적 취소를 위해 `&CancellationToken`을 받습니다.
- **채널을 닫으면** 대기 중인 `recv` 호출은 `Maybe.None`을 반환하고 `send`는 `Result.Err(SendError(value))`를 반환하여 값을 돌려줍니다.

### 유계 vs 무계 {#bounded-vs-unbounded}

생산자가 소비자를 앞지를 수 있는 곳이라면 어디서든 유계 채널을 사용하십시오:

```verum
let (tx, rx) = bounded<Event>(100);                 // 유계
let (tx, rx) = channel<Event>();                    // 무계
```

무계 채널은 구조적으로 큐 깊이가 작음이 보장되는 경우(예: 하트비트당 신호 하나)에만 적합합니다. 빠른 생산자가 공급하는 무계 채널은 적절한 부하가 걸리는 순간 **메모리 부족(OOM) 버그**로 이어집니다.

### 다중 생산자 {#multiple-producers}

`tx.clone()`은 또 다른 송신자를 생성하며, 모든 송신자는 동일한 큐로 데이터를 보냅니다.

```verum
let (tx, mut rx) = bounded<Event>(100);

for worker_id in 0..N {
    let tx = tx.clone();
    spawn async move {
        let events = produce(worker_id).await;
        for ev in events {
            tx.send_async(ev).await.unwrap();
        }
    };
}
drop(tx);      // 원본을 드롭하여 N개의 복제본이 끝나면 모든 송신자가 사라지도록 함
```

`Sender<T>`는 `Drop`을 구현하고 `clone`은 동일한 카운터를 증가시키므로, 마지막 송신자를 드롭하는 것이 "더 이상 데이터 없음"을 알리는 신호가 됩니다. 큐가 모두 비워지면 소비자의 `recv`는 `Maybe.None`을 반환합니다.

## 원샷 — 일회용 응답 채널 {#one-shot-single-use-reply-channel}

```verum
mount core.async.channel.{oneshot, OneshotSender, Sender};

type Job<T> is {
    req:   Request,
    reply: OneshotSender<Result<T, Error>>,
};

async fn with_reply<T>(jobs: &Sender<Job<T>>, req: Request) -> Result<T, Error> {
    let (tx, rx) = oneshot<Result<T, Error>>();
    jobs.send_async(Job { req, reply: tx }).await
        .map_err(|_| Error.new("worker queue closed"))?;
    rx.await.map_err(|_| Error.new("worker dropped"))?
}
```

수신자가 요청당 **정확히 하나의** 응답을 기대할 때 사용하십시오. `oneshot` 채널은 용량 1짜리 MPSC 채널보다 비용이 저렴합니다.

## 브로드캐스트 — 팬아웃 {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()`는 송신자 쪽에 있으며 수신자를 하나 더 발급합니다.
// 쌍으로 생성된 기본 수신자는 이미 구독된 상태입니다.
let rx_audit = tx.subscribe();

spawn async move {
    let rx = rx_first;
    while let Result.Ok(change) = rx.recv().await {
        apply_config(change);
    }
};

spawn async move {
    let rx = rx_audit;
    while let Result.Ok(change) = rx.recv().await {
        audit(change);
    }
};

// 모든 구독자에게 발행합니다. 여기서 `send`는 동기식입니다:
// `Result<Int, BroadcastSendError<T>>`를 반환하며, `Int`는 메시지가 도달한 수신자 수입니다.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

`capacity`개 이상의 메시지 뒤로 처진 구독자는 `Result.Err(BroadcastRecvError.Lagged(n))` — MPSC 쪽과는 다른 오류 타입으로, `Closed`와 `Lagged(Int)` 두 배리언트를 가집니다 — 를 받은 뒤 아직 보관 중인 가장 오래된 메시지부터 재개합니다(대신 `DropOldest`나 `DropSlowReceiver` 동작을 원한다면 `LagPolicy`와 함께 `broadcast_channel_with(capacity, policy)`를 사용하십시오). 지연 처리 전략은 다음과 같습니다:

- **허용(Tolerate)**: 오류를 읽고 건너뛴 뒤 계속 진행합니다.
- **중단(Bail)**: 루프를 빠져나갑니다 — 상위 계층이 따라잡기를 기대한 경우입니다.
- **생산자 감속**: 구독자 진행 상황을 관찰하는 별도의 속도 제한기를 사용합니다.

## 여러 채널에 대한 `select` {#select-over-multiple-channels}

```verum
mount core.async.{Receiver, sleep};

async fn merge(mut a: Receiver<Msg>, mut b: Receiver<Msg>) {
    loop {
        select {
            m = a.recv_fut().await => match m {
                Maybe.Some(msg) => handle_a(msg),
                Maybe.None      => break,
            },
            m = b.recv_fut().await => match m {
                Maybe.Some(msg) => handle_b(msg),
                Maybe.None      => break,
            },
            _ = sleep(5.secs()).await => {
                print("idle");
            }
        }
    }
}
```

`select`는 각 갈래(arm)를 동시에 폴링하며, 가장 먼저 준비된 갈래가 선택됩니다. 자세한 내용은 [language/async-concurrency](/ko/docs/language/async-concurrency#select)를 참조하십시오.

## 배압 패턴 — 유계 작업 큐 {#backpressure-pattern-bounded-work-queue}

MPSC 채널에는 수신자가 **하나뿐**입니다 — `Receiver<T>`는 복제할 수 없으며, 선언 자체가 이를 명시합니다. 따라서 워커 풀은 워커마다 채널을 하나씩 두고 공급자(feeder)가 라운드 로빈으로 분배합니다. 가득 찬 워커 큐는 공유 큐와 마찬가지로 공급자를 일시 중단시키므로 배압 효과는 동일합니다.

```verum
mount core.async.{Future};
mount core.async.channel.{bounded, Sender};

async fn process<T, Fut: Future<Output = ()>>(
    items: List<T>,
    workers: Int { self > 0 },
    f: fn(T) -> Fut,
) {
    let mut senders: List<Sender<T>> = List.new();

    nursery {
        // 워커당 하나의 유계 큐.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // 공급자 — 뒤처진 워커가 있으면 일시 중단됨.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // 마지막 송신자가 사라지면 → 모든 워커의 루프가 종료됨.
        senders.clear();
    }
}
```

각 큐의 용량이 해당 워커에 대기 중인 작업량을 제한하며, 선택된 워커가 느려지면 `send_async`가 일시 중단되어 자연스러운 배압이 형성됩니다. 대신 하나의 공유 큐를 사용하려면 여러 태스크가 동시에 읽을 수 있는 수신자가 필요한데, 이 채널은 의도적으로 이를 제공하지 않습니다. 여러 채널을 하나의 소비자로 합치는 구조는 위의 `select` 레시피를 참조하십시오.

## Pub/sub — 토픽 필터가 있는 브로드캐스트 {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// 필터를 적용한 구독자 — 송신자로부터 구독자당 하나의 수신자 생성:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

대규모로 복잡한 필터링을 수행해야 한다면 전용 pub-sub 시스템을 고려하십시오. Verum의 브로드캐스트는 프로세스 내부의 가벼운 팬아웃을 위한 것입니다.

## 채널의 채널 — 요청/응답 {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// 워커:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send`는 송신자를 소비하며, 더 이상 듣는 쪽이 없으면
        // 값을 `Result.Err`에 담아 돌려줍니다.
        let _ = req.reply.send(resp);
    }
};

// 호출자:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

각 요청이 자신만의 원샷 응답 채널을 함께 실어 나릅니다. 다루기 쉽고 사용 가능한 병렬성만큼 매끄럽게 확장됩니다.

## 주의사항 {#pitfalls}

### 수신자를 비우지 않고 모든 송신자 드롭하기 {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// 큐가 비워지면 rx.recv()는 Maybe.None을 반환함 — 오류가 아니라 단순 EOF
```

이는 정상적인 동작이며, 소비자가 "완료"를 감지하는 방식입니다. 순서에 유의하십시오. 대기열에 남아 있던 메시지는 폐기되지 않으므로 소비자는 이미 큐에 들어 있던 모든 항목을 읽은 뒤에야 `Maybe.None`을 보게 됩니다. 소비자 쪽에서 먼저 끝내고 싶을 때는 같은 스위치의 반대편인 `rx.close()`를 사용합니다.

### 메시지당 느린 작업을 하면서 수신자를 점유하기 {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()`는 전체 스레드를 블로킹하고 `recv_fut().await`는 태스크를 대기시킵니다. 어느 쪽이든 소비자가 작업하는 동안에는 다음 메시지를 읽지 못합니다. 해당 작업이 *메시지마다* 느리다면 생산자들이 용량 한계에 걸려 적체됩니다. 수신 루프가 계속 응답할 수 있도록 느린 작업은 너서리(nursery)가 감독하는 별도의 태스크로 옮기십시오.

### 채널은 공유 가변 상태를 위한 것이 아닙니다 {#channels-are-not-for-shared-mutable-state}

공유 메모리에 대한 핸들처럼 쓰려고 `Shared<T>`를 채널에 넣지 마십시오. 공유 상태에는 `Shared<Mutex<T>>`를 직접 사용하십시오. 채널은 한 태스크에서 다른 태스크로 **값을 넘기는 것** — 에일리어싱이 아니라 소유권 이전 — 을 위한 도구입니다.

### 느린 소비자가 있는 브로드캐스트 {#broadcast-with-a-slow-consumer}

브로드캐스트 채널에서 가장 느린 구독자가 전체 채널의 메모리 사용량 상한(`capacity`까지)을 결정합니다. 느린 소비자는 `BroadcastRecvError.Lagged(n)` — 여기서 `n`은 놓친 메시지 수 — 를 받고 아직 보관 중인 가장 오래된 메시지부터 재개합니다. 메시지 유실을 허용할 수 없다면 각 소비자에게 개별 MPSC 채널을 할당하십시오.

### 워커에서 잊어버린 `drop(tx)` {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // 누락: drop(tx);  — 어쨌든 태스크 종료 시 드롭되기는 함
    };
}
drop(tx);    // 메인 핸들 드롭
```

태스크가 종료되면 캡처된 값들이 드롭되지만, 공급자 끝에서 명시적으로 `drop(tx)`를 호출하는 것이 소비자에게 입력 종료를 알리는 정석적인 방법입니다.

## 참고 {#see-also}

- **[`stdlib/async`](/ko/docs/stdlib/async)** — 전체 채널 API.
- **[너서리(Nursery)](/ko/docs/cookbook/nursery)** — 제한된 병렬성 패턴을 갖춘 감독형 팬아웃.
- **[스케줄러](/ko/docs/cookbook/scheduler)** — 우선순위 인식 태스크 디스패치.
- **[복원력(Resilience)](/ko/docs/cookbook/resilience)** — 채널 패턴 위에 얹는 재시도 / 서킷 브레이커.
- **[비동기 파이프라인 튜토리얼](/ko/docs/tutorials/async-pipeline)** — 네 가지 채널 종류를 모두 사용하는 실전형 예제.
