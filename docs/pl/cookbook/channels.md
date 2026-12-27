---
title: "Kanały (MPSC, broadcast, one-shot)"
description: "Przekazywanie komunikatów między zadaniami — ograniczone, nieograniczone, rozgłoszeniowe, jednorazowe oraz towarzyszące im wzorce."
locale: "pl"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/pl/docs/cookbook/channels"
---

# Kanały {#channels}

Kanał to typowana kolejka komunikatów między zadaniami. `core.async` dostarcza cztery warianty:

| Konstruktor                 | Nadawcy | Odbiorcy | Gwarancje                                 |
|-----------------------------|---------|----------|-------------------------------------------|
| `bounded<T>(n)`             | wielu   | jeden    | FIFO, ograniczony do `n`, przeciwciśnienie (backpressure). |
| `channel<T>()`              | wielu   | jeden    | FIFO, nieograniczony — bez przeciwciśnienia. |
| `broadcast_channel<T>(n)`   | wielu   | wielu    | Każdy odbiorca dostaje każdy komunikat; opóźnienie odrzuca najstarsze. |
| `oneshot<T>()`              | jeden   | jeden    | Pojedyncza wartość; dostarczona albo porzucona. |

`bounded_channel<T>(n)` oraz `unbounded_channel<T>()` to aliasy dwóch pierwszych wierszy — ta sama para funkcji pod nazwami, których oczekuje czytelnik przychodzący z innego języka. Każda z nich przyjmuje pojemność pozycyjnie: argument wywołania w Verum jest wyrażeniem, nigdy `name: value`.

## Szybki start {#quick-start}

Utwórz ograniczony kanał MPSC za pomocą `bounded<Int>(2)`, wstawiaj elementy przez
`try_send`, aż zadziała przeciwciśnienie, a następnie odbierz je w kolejności FIFO za pomocą `try_recv`:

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

## MPSC — koń roboczy {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Producent — postać blokująca, ze zwykłej funkcji:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // blokuje, gdy pełny
}

// Konsument — postać asynchroniczna, z funkcji async:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Każdy kierunek ma postać blokującą oraz zawieszającą i są to odrębne metody — nic nie jest niejawnie asynchroniczne:

| Potrzeba                    | Nadawca                 | Odbiorca           |
|-----------------------------|-------------------------|--------------------|
| zablokować wątek            | `send(v)`               | `recv()`           |
| zawiesić zadanie            | `send_async(v).await`   | `recv_fut().await` |
| nigdy nie czekać            | `try_send(v)`           | `try_recv()`       |
| zablokować z limitem czasu  | `send_timeout(v, d)`    | —                  |

- **`send`** zwraca `Result<(), SendError<T>>`; w pełnym kanale ograniczonym parkuje na futeksie, aż odbiorca pobierze element.
- **`send_async`** zwraca `SendFut<T>`, którego wynikiem jest ten sam `Result` — gdy kanał jest pełny, zwraca `Pending` i rejestruje obiekt budzący (waker).
- **`try_send`** zwraca `Result.Err(TrySendError.Full(value))` zamiast czekać, oddając wartość z powrotem, dzięki czemu nic nie ginie.
- **`send_timeout`** czeka maksymalnie `duration` na miejsce w kanale ograniczonym i zwraca `Result.Err(SendError(value))` po upływie czasu lub zamknięciu.
- **`recv`** zwraca `Maybe<T>`; **`try_recv`** zwraca `Result<T, TryRecvError>` i odpowiada natychmiast `TryRecvError.Empty`. `Receiver<T>` implementuje również `Future`, `Stream` i `AsyncIterator`, więc `for await e in rx { ... }` działa bezpośrednio.
- **`send_cancellable`** oraz **`recv_cancellable`** przyjmują `&CancellationToken` na potrzeby kooperacyjnego anulowania.
- **Zamknięcie kanału** powoduje, że oczekujące wywołania `recv` zwracają `Maybe.None`, a `send` zwraca `Result.Err(SendError(value))` — błąd przenosi wartość z powrotem.

### Ograniczony a nieograniczony {#bounded-vs-unbounded}

Używaj kanału ograniczonego wszędzie tam, gdzie producent może wyprzedzić konsumenta:

```verum
let (tx, rx) = bounded<Event>(100);                 // ograniczony
let (tx, rx) = channel<Event>();                    // nieograniczony
```

Kanał nieograniczony jest właściwy wyłącznie wtedy, gdy głębokość kolejki jest mała z konstrukcji (np. jeden sygnał na impuls kontrolny). Kanał nieograniczony zasilany przez szybkiego producenta to **błąd wyczerpania pamięci** czekający tylko na odpowiednie obciążenie.

### Wielu producentów {#multiple-producers}

`tx.clone()` tworzy kolejnego nadawcę; wszyscy nadawcy zasilają tę samą kolejkę.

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
drop(tx);      // porzuć oryginał, aby N klonów == brak nadawców po zakończeniu
```

`Sender<T>` implementuje `Drop`, a `clone` zwiększa ten sam licznik, więc porzucenie ostatniego nadawcy sygnalizuje „koniec danych”: `recv` konsumenta odpowiada `Maybe.None`, gdy kolejka zostanie opróżniona.

## One-shot — kanał odpowiedzi jednorazowego użytku {#one-shot-single-use-reply-channel}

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

Używaj, gdy odbiorca oczekuje **dokładnie jednej** odpowiedzi na żądanie. Kanał `oneshot` jest tańszy niż kanał MPSC o pojemności 1.

## Broadcast — rozsyłanie (fan-out) {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` znajduje się na nadawcy i wydaje kolejnego odbiorcę.
// Własny odbiorca pary jest już zasubskrybowany.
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

// Opublikuj do wszystkich subskrybentów. `send` jest tu synchroniczne: zwraca
// `Result<Int, BroadcastSendError<T>>`, a `Int` to liczba
// odbiorców, do których komunikat dotarł.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

Subskrybenci, którzy pozostaną w tyle o więcej niż `capacity` komunikatów, otrzymują `Result.Err(BroadcastRecvError.Lagged(n))` — jest to inny typ błędu niż po stronie MPSC, o dwóch wariantach: `Closed` oraz `Lagged(Int)` — a następnie wznawiają od najstarszego nadal przechowywanego komunikatu (użyj `broadcast_channel_with(capacity, policy)` z `LagPolicy`, jeśli chcesz zamiast tego `DropOldest` lub `DropSlowReceiver`). Strategie obsługi opóźnienia:

- **Toleruj**: odczytaj błąd, pomiń i idź dalej.
- **Przerwij**: wyjdź z pętli — nadawca oczekiwał, że nadążysz.
- **Zwolnij producenta**: użyj osobnego ogranicznika szybkości obserwującego postęp subskrybentów.

## `select` na wielu kanałach {#select-over-multiple-channels}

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

`select` odpytuje każdą gałąź współbieżnie; wygrywa pierwsza gotowa. Zobacz [language/async-concurrency](/pl/docs/language/async-concurrency#select).

## Wzorzec przeciwciśnienia — ograniczona kolejka pracy {#backpressure-pattern-bounded-work-queue}

Kanał MPSC ma **jednego** odbiorcę — `Receiver<T>` nie można klonować i deklaracja mówi o tym wprost. Pula robotników dostaje zatem po jednym kanale na każdego, a podajnik rozdziela zadania metodą round-robin; przeciwciśnienie działa tak samo, ponieważ pełna kolejka robotnika zawiesza podajnik dokładnie tak samo, jak zrobiłaby to kolejka wspólna.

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
        // Jedna ograniczona kolejka na robotnika.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Podajnik — zawiesza się na tym robotniku, który zostaje w tyle.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Brak ostatniego nadawcy → pętla każdego robotnika się kończy.
        senders.clear();
    }
}
```

Pojemność każdej kolejki ogranicza liczbę zaległych zadań u danego robotnika, a `send_async` zawiesza się, gdy wybrany robotnik działa wolno — to naturalne przeciwciśnienie. Użycie jednej wspólnej kolejki wymagałoby odbiorcy, z którego mogłoby czytać kilka zadań, czego ten kanał celowo nie zapewnia; zobacz powyższą recepturę z `select`, aby poznać schemat łączenia kilku kanałów w jednego konsumenta.

## Pub/sub — broadcast z filtrami tematów {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Subskrybent z filtrem — jeden odbiorca na subskrybenta, od nadawcy:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Do złożonego filtrowania przy dużym wolumenie rozważ pełnoprawny system pub-sub; rozgłaszanie w Verum służy do lekkiego rozsyłania w obrębie procesu.

## Kanał kanałów — żądanie/odpowiedź {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// Robotnik:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` konsumuje nadawcę i oddaje wartość
        // w `Result.Err`, jeśli nikt już nie nasłuchuje.
        let _ = req.reply.send(resp);
    }
};

// Wywołujący:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Każde żądanie niesie własny jednorazowy kanał odpowiedzi. Ergonomiczne i skaluje się do dużego dostępnego paralelizmu.

## Pułapki {#pitfalls}

### Porzucanie wszystkich nadawców bez opróżnienia odbiorcy {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() odpowiada Maybe.None po opróżnieniu — nie błąd, po prostu EOF
```

To poprawne zachowanie — tak konsumenci wykrywają „koniec”. Zwróć uwagę na kolejność: kolejka zaległych komunikatów nie jest odrzucana, więc konsument najpierw odczytuje wszystko, co już trafiło do kolejki, zanim zobaczy `Maybe.None`. `rx.close()` jest drugą stroną tego samego przełącznika, na wypadek gdy to konsument kończy pracę.

### Przetrzymywanie odbiorcy podczas powolnej pracy nad komunikatem {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` blokuje cały wątek, a `recv_fut().await` parkuje zadanie; w obu przypadkach konsument nie czyta, dopóki pracuje. Jeśli ta praca jest powolna *na każdy komunikat*, producenci zapełniają pojemność kanału. Przenieś ją do osobnego zadania nadzorowanego przez `nursery`, aby pętla odbioru pozostała responsywna.

### Kanały nie służą do współdzielonego stanu mutowalnego {#channels-are-not-for-shared-mutable-state}

Nie wkładaj `Shared<T>` do kanału jako uchwytu do pamięci współdzielonej. Do współdzielonego stanu używaj bezpośrednio `Shared<Mutex<T>>`. Kanały służą do **przekazywania wartości** z jednego zadania do drugiego — transferu własności, a nie aliasowania.

### Broadcast z wolnym konsumentem {#broadcast-with-a-slow-consumer}

Najwolniejszy subskrybent kanału rozgłoszeniowego wyznacza górny pułap zużycia pamięci całego kanału (do `capacity`). Wolni konsumenci otrzymują `BroadcastRecvError.Lagged(n)` — `n` to liczba pominiętych komunikatów — i wznawiają od najstarszego nadal trzymanego komunikatu. Jeśli nie możesz tolerować gubienia komunikatów, daj każdemu konsumentowi własny kanał MPSC.

### Zapomniane `drop(tx)` w robotnikach {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // brakuje: drop(tx); — ale i tak zostanie porzucone przy wyjściu z zadania
    };
}
drop(tx);    // porzuć główny uchwyt
```

Wyjście z zadania zwalnia przechwycone wartości; jawne `drop(tx)` po stronie podajnika to kanoniczny sposób sygnalizowania konsumentom końca wejścia.

## Zobacz też {#see-also}

- **[`stdlib/async`](/pl/docs/stdlib/async)** — pełne API kanałów.
- **[Nursery](/pl/docs/cookbook/nursery)** — nadzorowane rozsyłanie ze wzorcami ograniczonej równoległości.
- **[Planista](/pl/docs/cookbook/scheduler)** — przydział zadań uwzględniający priorytety.
- **[Odporność](/pl/docs/cookbook/resilience)** — ponawianie prób / wyłączniki awaryjne nakładane na wzorce kanałowe.
- **[Samouczek potoku asynchronicznego](/pl/docs/tutorials/async-pipeline)** — przykład o kształcie produkcyjnym wykorzystujący wszystkie cztery rodzaje kanałów.
