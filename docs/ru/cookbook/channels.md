---
title: Каналы (MPSC, broadcast, one-shot)
description: Передача сообщений между задачами — ограниченные, неограниченные, широковещательные, одноразовые каналы и связанные с ними паттерны.
locale: "ru"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/ru/docs/cookbook/channels"
---

# Каналы {#channels}

Канал — это типизированная очередь сообщений между задачами. В `core.async`
входят четыре разновидности:

| Конструктор                 | Отправители | Получатели | Гарантии                                  |
|-----------------------------|-------------|------------|-------------------------------------------|
| `bounded<T>(n)`             | много       | один       | FIFO, ограничение `n`, противодавление.   |
| `channel<T>()`              | много       | один       | FIFO, неограниченный — без противодавления. |
| `broadcast_channel<T>(n)`   | много       | много      | Каждый получатель получает каждое сообщение; отставание отбрасывает старые. |
| `oneshot<T>()`              | один        | один       | Одно значение; либо доставлено, либо отброшено. |

`bounded_channel<T>(n)` и `unbounded_channel<T>()` — это псевдонимы для
первых двух строк: те же функции под именами, привычными читателю,
пришедшему из другого языка. Каждый конструктор принимает ёмкость
позиционно: аргумент вызова в Verum — это выражение, а не `name: value`.

## Быстрый старт {#quick-start}

Создайте ограниченный MPSC-канал через `bounded<Int>(2)`, отправьте элементы
с помощью `try_send`, пока не сработает противодавление, и извлеките их в
порядке FIFO через `try_recv`:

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

## MPSC — основная рабочая лошадка {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Производитель — блокирующая форма из обычной функции:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // блокируется, пока очередь полна
}

// Потребитель — асинхронная форма из async-функции:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Для каждого направления есть блокирующая и приостанавливающая форма, и это
разные методы — ничто не является асинхронным неявно:

| Задача                        | Отправитель             | Получатель         |
|-------------------------------|-------------------------|--------------------|
| заблокировать поток           | `send(v)`               | `recv()`           |
| приостановить задачу          | `send_async(v).await`   | `recv_fut().await` |
| никогда не ждать              | `try_send(v)`           | `try_recv()`       |
| блокировать с дедлайном       | `send_timeout(v, d)`    | —                  |

- **`send`** возвращает `Result<(), SendError<T>>`; на заполненном ограниченном канале
  он паркуется на фьютексе, пока получатель не извлечёт элемент.
- **`send_async`** возвращает `SendFut<T>`, выход которого — тот же самый
  `Result`: при заполнении он возвращает `Pending` и регистрирует waker.
- **`try_send`** возвращает `Result.Err(TrySendError.Full(value))`, а не
  ждёт, возвращая значение обратно, чтобы ничего не потерялось.
- **`send_timeout`** ждёт до `duration` освобождения места в ограниченном
  канале и возвращает `Result.Err(SendError(value))` при таймауте или закрытии.
- **`recv`** возвращает `Maybe<T>`; **`try_recv`** возвращает
  `Result<T, TryRecvError>` и немедленно отвечает `TryRecvError.Empty`.
  `Receiver<T>` также реализует `Future`, `Stream` и `AsyncIterator`, поэтому
  конструкция `for await e in rx { ... }` работает напрямую.
- **`send_cancellable`** и **`recv_cancellable`** принимают
  `&CancellationToken` для кооперативной отмены.
- **Закрытие канала** заставляет ожидающие вызовы `recv` вернуть
  `Maybe.None`, а `send` — `Result.Err(SendError(value))`, где ошибка
  переносит значение обратно.

### Ограниченные и неограниченные каналы {#bounded-vs-unbounded}

Используйте ограниченный канал везде, где производитель может опережать потребителя:

```verum
let (tx, rx) = bounded<Event>(100);                 // ограниченный
let (tx, rx) = channel<Event>();                    // неограниченный
```

Неограниченный канал уместен только тогда, когда глубина очереди мала по
построению (например, один сигнал на heartbeat). Неограниченный канал,
питаемый быстрым производителем, — это **ошибка исчерпания памяти**, ждущая
подходящей нагрузки.

### Несколько производителей {#multiple-producers}

`tx.clone()` создаёт ещё одного отправителя; все отправители пишут в одну и ту же
очередь.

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
drop(tx);      // удаляем оригинал, чтобы N клонов == все отправители ушли по завершении
```

`Sender<T>` реализует `Drop`, а `clone` увеличивает тот же счётчик, поэтому
удаление последнего отправителя сигнализирует «данных больше не будет»:
вызов `recv` у потребителя возвращает `Maybe.None`, как только очередь опустеет.

## One-shot — одноразовый канал ответа {#one-shot-single-use-reply-channel}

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

Используйте, когда получатель ожидает **ровно один** ответ на запрос.
Канал `oneshot` дешевле, чем канал MPSC с ёмкостью 1.

## Broadcast — широковещательная рассылка {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` находится на отправителе и выдаёт ещё одного получателя.
// Собственный получатель пары уже подписан.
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

// Публикация всем подписчикам. `send` здесь синхронный: он возвращает
// `Result<Int, BroadcastSendError<T>>`, где `Int` — сколько получателей
// получили сообщение.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

Подписчики, отставшие более чем на `capacity` сообщений, получают
`Result.Err(BroadcastRecvError.Lagged(n))` — другой тип ошибки по сравнению
со стороной MPSC, с двумя вариантами `Closed` и `Lagged(Int)` — а затем
продолжают чтение с самого старого сохранившегося сообщения (используйте
`broadcast_channel_with(capacity, policy)` с `LagPolicy`, если вместо этого вам
нужно `DropOldest` или `DropSlowReceiver`). Стратегии обработки отставания:

- **Терпеть**: прочитать, пропустить, продолжить.
- **Прерваться**: выйти из цикла — отправитель рассчитывал, что вы будете успевать.
- **Замедлить производителя**: использовать отдельный ограничитель скорости, отслеживающий
  прогресс подписчиков.

## `select` по нескольким каналам {#select-over-multiple-channels}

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

`select` опрашивает каждую ветвь конкурентно; побеждает та, которая готова первой.
См. [language/async-concurrency](/ru/docs/language/async-concurrency#select).

## Паттерн противодавления — ограниченная очередь задач {#backpressure-pattern-bounded-work-queue}

У канала MPSC **один** получатель — `Receiver<T>` нельзя клонировать,
и объявление прямо говорит об этом. Поэтому пул воркеров получает по одному
каналу на каждого, а податчик распределяет задачи по кругу (round-robin); противодавление то же самое,
поскольку заполненная очередь воркера приостанавливает податчик так же, как и общая очередь.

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
        // По одной ограниченной очереди на воркера.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Податчик — приостанавливается на том воркере, который отстаёт.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Последний отправитель удалён → цикл каждого воркера завершается.
        senders.clear();
    }
}
```

Ёмкость каждой очереди ограничивает объём незавершённой работы у данного воркера, а
`send_async` приостанавливается, когда выбранный воркер медленный — естественное
противодавление. Использование одной общей очереди потребовало бы получателя, которого
могут читать несколько задач, чего этот канал намеренно не
предоставляет; рецепт `select` выше показывает, как объединить
несколько каналов в одного потребителя.

## Pub/sub — broadcast с фильтрацией по темам {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Подписчик с фильтром — по одному получателю на подписчика от отправителя:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Для сложной фильтрации при больших объёмах рассмотрите полноценную систему pub-sub;
broadcast в Verum предназначен для лёгкой рассылки внутри процесса.

## Канал каналов — запрос/ответ {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// Воркер:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` потребляет отправителя и возвращает значение
        // в `Result.Err`, если никто больше не слушает.
        let _ = req.reply.send(resp);
    }
};

// Вызывающая сторона:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Каждый запрос несёт свой одноразовый канал ответа. Эргономично;
масштабируется до большого доступного параллелизма.

## Подводные камни {#pitfalls}

### Удаление всех отправителей без опустошения получателя {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() возвращает Maybe.None после опустошения — не ошибка, просто EOF
```

Это корректное поведение — так потребители определяют, что работа завершена. Обратите внимание на
порядок: накопленная очередь не отбрасывается, поэтому потребитель сначала дочитывает
всё уже помещённое в очередь, прежде чем увидеть `Maybe.None`. `rx.close()` — это
другой конец того же переключателя, на случай когда именно потребитель
завершил работу.

### Удержание получателя при медленной обработке каждого сообщения {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` блокирует весь поток, а `recv_fut().await` паркует задачу;
в обоих случаях потребитель не читает канал, пока работает. Если обработка каждого
сообщения медленная, производители упрутся в ёмкость очереди. Вынесите её
в отдельную задачу под управлением `nursery`, чтобы цикл приёма оставался
отзывчивым.

### Каналы не предназначены для разделяемого изменяемого состояния {#channels-are-not-for-shared-mutable-state}

Не кладите `Shared<T>` в канал как дескриптор разделяемой памяти.
Для разделяемого состояния используйте `Shared<Mutex<T>>` напрямую. Каналы нужны для
**передачи значения** от одной задачи другой — передачи владения,
а не алиасинга.

### Broadcast с медленным потребителем {#broadcast-with-a-slow-consumer}

Самый медленный подписчик broadcast-канала ограничивает потребление памяти всего канала
(вплоть до `capacity`). Медленные потребители получают
`BroadcastRecvError.Lagged(n)` — `n` показывает, сколько сообщений они пропустили —
и продолжают с самого старого сохранившегося сообщения. Если вы не можете мириться с
потерями, выделите каждому потребителю собственный канал MPSC.

### Забытый `drop(tx)` в воркерах {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // пропущено: drop(tx); — но он всё равно освободится при выходе из задачи
    };
}
drop(tx);    // освобождаем основной дескриптор
```

При выходе из задачи захваченные значения освобождаются; явный `drop(tx)` на стороне
податчика — канонический способ сигнализировать потребителям о конце входного потока.

## См. также {#see-also}

- **[`stdlib/async`](/ru/docs/stdlib/async)** — полный API каналов.
- **[Nursery](/ru/docs/cookbook/nursery)** — контролируемое ветвление задач с
  паттернами ограниченного параллелизма.
- **[Планировщик](/ru/docs/cookbook/scheduler)** — диспетчеризация задач с учётом
  приоритетов.
- **[Отказоустойчивость](/ru/docs/cookbook/resilience)** — повторы и автоматические
  выключатели поверх паттернов каналов.
- **[Руководство по асинхронному конвейеру](/ru/docs/tutorials/async-pipeline)** —
  приближённый к продакшену пример с использованием всех четырёх видов каналов.
