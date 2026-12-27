---
title: "Канали (MPSC, широкомовні, одноразові)"
description: "Передавання повідомлень між задачами — обмежені, необмежені, широкомовні, одноразові та пов'язані з ними патерни."
locale: "uk"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/uk/docs/cookbook/channels"
---

# Канали {#channels}

Канал — це типізована черга повідомлень між задачами. `core.async` надає
чотири різновиди:

| Конструктор                 | Відправники | Отримувачі | Гарантії                                          |
|-----------------------------|-------------|------------|---------------------------------------------------|
| `bounded<T>(n)`             | багато      | один       | FIFO, обмежений розміром `n`, зворотний тиск (backpressure). |
| `channel<T>()`              | багато      | один       | FIFO, необмежений — без зворотного тиску.         |
| `broadcast_channel<T>(n)`   | багато      | багато     | Кожен отримувач отримує кожне повідомлення; при відставанні найстаріші відкидаються. |
| `oneshot<T>()`              | один        | один       | Одне значення; або доставлене, або відкинуте.     |

`bounded_channel<T>(n)` та `unbounded_channel<T>()` є псевдонімами перших
двох рядків — та сама пара функцій під іменами, яких очікує читач із
досвідом інших мов. Кожна з них приймає свою місткість позиційно:
аргумент виклику у Verum — це вираз, ніколи не `name: value`.

## Швидкий старт {#quick-start}

Створіть обмежений MPSC-канал за допомогою `bounded<Int>(2)`, додавайте
елементи через `try_send`, доки не спрацює зворотний тиск (backpressure),
і вибирайте їх у порядку FIFO за допомогою `try_recv`:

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

## MPSC — робоча конячка {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Виробник — блокувальна форма, зі звичайної функції:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // блокує, доки канал заповнений
}

// Споживач — асинхронна форма, з асинхронної функції:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Кожен напрямок має блокувальну форму та форму з призупиненням, і це різні
методи — ніщо не є неявно асинхронним:

| Потреба                     | Відправник              | Отримувач          |
|-----------------------------|-------------------------|--------------------|
| заблокувати потік           | `send(v)`               | `recv()`           |
| призупинити задачу          | `send_async(v).await`   | `recv_fut().await` |
| ніколи не чекати            | `try_send(v)`           | `try_recv()`       |
| заблокувати з дедлайном     | `send_timeout(v, d)`    | —                  |

- **`send`** повертає `Result<(), SendError<T>>`; на заповненому
  обмеженому каналі паркується на futex, доки отримувач не витягне елемент.
- **`send_async`** повертає `SendFut<T>`, результатом якого є той самий
  `Result` — при заповненні повертає `Pending` і реєструє waker.
- **`try_send`** повертає `Result.Err(TrySendError.Full(value))` замість
  очікування, віддаючи значення назад, щоб нічого не втратити.
- **`send_timeout`** чекає до `duration` на появу місця в обмеженому
  каналі та повертає `Result.Err(SendError(value))` у разі таймауту або
  закриття.
- **`recv`** повертає `Maybe<T>`; **`try_recv`** повертає
  `Result<T, TryRecvError>` і негайно відповідає `TryRecvError.Empty`.
  `Receiver<T>` також реалізує `Future`, `Stream` та `AsyncIterator`,
  тож `for await e in rx { ... }` працює безпосередньо.
- **`send_cancellable`** та **`recv_cancellable`** приймають
  `&CancellationToken` для кооперативного скасування.
- **Закриття каналу** змушує очікувальні виклики `recv` повертати
  `Maybe.None`, а `send` — повертати `Result.Err(SendError(value))` —
  помилка повертає значення назад.

### Обмежені проти необмежених {#bounded-vs-unbounded}

Використовуйте обмежені канали всюди, де виробник може випереджати споживача:

```verum
let (tx, rx) = bounded<Event>(100);                 // обмежений
let (tx, rx) = channel<Event>();                    // необмежений
```

Необмежений канал доречний лише тоді, коли глибина черги мала за самою
конструкцією (наприклад, один сигнал на heartbeat). Необмежений канал,
у який пише швидкий виробник, — це **помилка вичерпання пам'яті**, що
лише чекає відповідного навантаження.

### Кілька виробників {#multiple-producers}

`tx.clone()` створює ще одного відправника; усі відправники живлять одну
й ту саму чергу.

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
drop(tx);      // скидаємо оригінал, щоб після завершення N клонів не залишилося жодного відправника
```

`Sender<T>` реалізує `Drop`, а `clone` збільшує той самий лічильник,
тому скидання останнього відправника сигналізує «даних більше немає»:
`recv` споживача відповідає `Maybe.None`, щойно черга спорожніє.

## Одноразовий канал — канал одноразової відповіді {#one-shot-single-use-reply-channel}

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

Використовуйте, коли отримувач очікує **рівно одну** відповідь на запит.
Канал `oneshot` дешевший за MPSC-канал місткістю 1.

## Широкомовний канал — розгалуження (fan-out) {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` живе на відправнику й видає ще одного отримувача.
// Власний отримувач пари вже підписаний.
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

// Публікація всім підписникам. `send` тут синхронний: він повертає
// `Result<Int, BroadcastSendError<T>>`, де `Int` — кількість
// отримувачів, до яких дійшло повідомлення.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

Підписники, які відстали більш ніж на `capacity` повідомлень, отримують
`Result.Err(BroadcastRecvError.Lagged(n))` — інший тип помилки, ніж у
MPSC, із двома варіантами `Closed` та `Lagged(Int)` — а потім
продовжують із найстарішого повідомлення, що ще зберігається (використовуйте
`broadcast_channel_with(capacity, policy)` із `LagPolicy`, якщо натомість
потрібні `DropOldest` або `DropSlowReceiver`). Стратегії обробки
відставання:

- **Терпіти**: прочитати, пропустити, рухатися далі.
- **Перервати**: вийти з циклу — відправник очікував, що ви встигатимете.
- **Сповільнити виробника**: використати окремий обмежувач швидкості,
  що відстежує прогрес підписників.

## `select` над кількома каналами {#select-over-multiple-channels}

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

`select` опитує кожну гілку конкурентно; перемагає перша готова.
Дивіться [language/async-concurrency](/uk/docs/language/async-concurrency#select).

## Патерн зворотного тиску — обмежена черга робіт {#backpressure-pattern-bounded-work-queue}

Канал MPSC має **одного** отримувача — `Receiver<T>` не можна клонувати,
і саме оголошення про це каже. Тому пул обробників отримує по одному
каналу на кожного обробника, а постачальник розподіляє задачі по колу
(round-robin); зворотний тиск такий самий, бо заповнена черга обробника
призупиняє постачальника так само, як і спільна.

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
        // Одна обмежена черга на кожного обробника.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Постачальник — призупиняється на тому обробнику, який відстає.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Останній відправник зник → цикл кожного обробника завершується.
        senders.clear();
    }
}
```

Місткість кожної черги обмежує обсяг невиконаної роботи для відповідного
обробника, і `send_async` призупиняється, коли обраний обробник повільний
— природний зворотний тиск. Використання однієї спільної черги вимагало б
отримувача, з якого можуть читати кілька задач, чого цей канал навмисно не
надає; дивіться рецепт `select` вище, якщо потрібно злити кілька каналів
в одного споживача.

## Pub/sub — широкомовне розсилання з фільтрами тем {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Підписник із фільтром — по одному отримувачу на підписника, від відправника:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Для складного фільтрування під великим навантаженням розгляньте
повноцінну систему pub-sub; широкомовний канал Verum призначений для
легкого розгалуження всередині одного процесу.

## Канал каналів — запит/відповідь {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// Обробник:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` поглинає відправника і повертає значення
        // назад у `Result.Err`, якщо ніхто вже не слухає.
        let _ = req.reply.send(resp);
    }
};

// Сторона виклику:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Кожен запит несе власний одноразовий канал відповіді. Ергономічно;
масштабується до значного рівня доступного паралелізму.

## Підводні камені {#pitfalls}

### Скидання всіх відправників без вичитування отримувача {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() поверне Maybe.None після вичитування — не помилка, просто EOF
```

Це коректна поведінка — так споживачі визначають «усе зроблено». Зверніть
увагу на порядок: накопичена черга не відкидається, тож споживач
дочитує все, що вже стоїть у черзі, перш ніж побачить `Maybe.None`.
`rx.close()` — це інший бік того самого перемикача на випадок, коли
завершує роботу саме споживач.

### Утримання отримувача під час повільної обробки кожного повідомлення {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` блокує весь потік, а `recv_fut().await` паркує задачу; у
будь-якому разі споживач не читає, доки працює. Якщо ця робота повільна
*для кожного повідомлення*, виробники впираються в місткість каналу.
Перенесіть обробку в окрему задачу під наглядом nursery, щоб цикл
отримання залишався чуйним.

### Канали не призначені для спільного змінюваного стану {#channels-are-not-for-shared-mutable-state}

Не кладіть `Shared<T>` у канал як дескриптор спільної пам'яті.
Для спільного стану використовуйте безпосередньо `Shared<Mutex<T>>`.
Канали призначені для **передавання значення** від однієї задачі до
іншої — передавання володіння, а не аліасингу.

### Широкомовний канал із повільним споживачем {#broadcast-with-a-slow-consumer}

Найповільніший підписник широкомовного каналу обмежує споживання пам'яті
всього каналу (аж до `capacity`). Повільні споживачі отримують
`BroadcastRecvError.Lagged(n)` — де `n` означає кількість пропущених
повідомлень — і продовжують із найстарішого повідомлення, яке ще
зберігається. Якщо втрата повідомлень неприпустима, дайте кожному
споживачу власний MPSC-канал.

### Забутий `drop(tx)` в обробниках {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // пропущено: drop(tx); — але значення однаково скидається при виході з задачі
    };
}
drop(tx);    // скинути основний дескриптор
```

Вихід із задачі скидає захоплені значення; явний `drop(tx)` на боці
постачальника є канонічним способом повідомити споживачам про кінець
вхідних даних.

## Дивіться також {#see-also}

- **[`stdlib/async`](/uk/docs/stdlib/async)** — повний API каналів.
- **[Nursery](/uk/docs/cookbook/nursery)** — кероване розгалуження (fan-out)
  із патернами обмеженого паралелізму.
- **[Планувальник](/uk/docs/cookbook/scheduler)** — диспетчеризація задач
  із урахуванням пріоритетів.
- **[Стійкість до збоїв](/uk/docs/cookbook/resilience)** — повторні спроби /
  автоматичні вимикачі поверх патернів каналів.
- **[Посібник з асинхронного конвеєра](/uk/docs/tutorials/async-pipeline)** —
  приклад виробничого рівня з використанням усіх чотирьох типів каналів.
