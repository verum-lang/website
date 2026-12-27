---
title: Kanäle (MPSC, Broadcast, One-Shot)
description: Nachrichtenübermittlung zwischen Tasks — begrenzt, unbegrenzt, Broadcast, One-Shot und die zugehörigen Muster.
locale: "de"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/de/docs/cookbook/channels"
---

# Kanäle {#channels}

Ein Kanal ist eine typisierte Nachrichtenwarteschlange zwischen Tasks. `core.async` liefert vier
Varianten mit:

| Konstruktor                 | Sender  | Empfänger | Garantien                                 |
|-----------------------------|---------|-----------|-------------------------------------------|
| `bounded<T>(n)`             | viele   | einer     | FIFO, auf `n` begrenzt, Gegendruck (Backpressure). |
| `channel<T>()`              | viele   | einer     | FIFO, unbegrenzt — kein Gegendruck.       |
| `broadcast_channel<T>(n)`   | viele   | viele     | Jeder Empfänger erhält jede Nachricht; Rückstand verwirft die älteste. |
| `oneshot<T>()`              | einer   | einer     | Einzelner Wert; wird entweder zugestellt oder verworfen. |

`bounded_channel<T>(n)` und `unbounded_channel<T>()` sind Aliase für die
ersten beiden Zeilen — dasselbe Funktionspaar unter den Namen, die Leserinnen und Leser
aus anderen Sprachen erwarten. Jede dieser Funktionen nimmt ihre Kapazität
positional entgegen: Ein Aufrufargument ist in Verum immer ein Ausdruck, niemals
`name: value`.

## Schnellstart {#quick-start}

Erstellen Sie einen begrenzten MPSC-Kanal mit `bounded<Int>(2)`, senden Sie Elemente
über `try_send`, bis der Gegendruck greift, und leeren Sie ihn in FIFO-Reihenfolge mit `try_recv`:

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

## MPSC — das Arbeitstier {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Erzeuger — die blockierende Form aus einer gewöhnlichen Funktion:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // blockiert, solange voll
}

// Verbraucher — die asynchrone Form aus einer Async-Funktion:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Jede Richtung besitzt eine blockierende und eine suspendierende Form, und es sind
unterschiedliche Methoden — nichts ist implizit asynchron:

| Ziel                         | Sender                  | Empfänger          |
|------------------------------|-------------------------|--------------------|
| den Thread blockieren        | `send(v)`               | `recv()`           |
| die Task suspendieren        | `send_async(v).await`   | `recv_fut().await` |
| niemals warten               | `try_send(v)`           | `try_recv()`       |
| mit Zeitlimit blockieren     | `send_timeout(v, d)`    | —                  |

- **`send`** gibt `Result<(), SendError<T>>` zurück; bei einem vollen begrenzten Kanal
  parkt es auf einem Futex, bis ein Empfänger ein Element entnimmt.
- **`send_async`** gibt ein `SendFut<T>` zurück, dessen Ausgabe dasselbe
  `Result` ist — ist der Kanal voll, liefert es `Pending` und registriert den Waker.
- **`try_send`** gibt `Result.Err(TrySendError.Full(value))` zurück, statt
  zu warten, und reicht den Wert zurück, damit nichts verloren geht.
- **`send_timeout`** wartet bis zu `duration` auf freien Platz in einem begrenzten
  Kanal und gibt bei Timeout oder Schließung `Result.Err(SendError(value))` zurück.
- **`recv`** gibt `Maybe<T>` zurück; **`try_recv`** gibt
  `Result<T, TryRecvError>` zurück und antwortet sofort mit `TryRecvError.Empty`.
  `Receiver<T>` implementiert außerdem `Future`, `Stream` und `AsyncIterator`,
  sodass `for await e in rx { ... }` direkt funktioniert.
- **`send_cancellable`** und **`recv_cancellable`** akzeptieren ein
  `&CancellationToken` für kooperativen Abbruch.
- **Das Schließen des Kanals** lässt ausstehende `recv`-Aufrufe
  `Maybe.None` und `send`-Aufrufe `Result.Err(SendError(value))` zurückgeben — der
  Fehler trägt den Wert zurück.

### Begrenzt vs. unbegrenzt {#bounded-vs-unbounded}

Verwenden Sie begrenzte Kanäle überall dort, wo ein Erzeuger einen Verbraucher überholen kann:

```verum
let (tx, rx) = bounded<Event>(100);                 // begrenzt
let (tx, rx) = channel<Event>();                    // unbegrenzt
```

Unbegrenzt ist nur angebracht, wenn die Warteschlangentiefe konstruktionsbedingt klein ist
(z. B. ein Signal pro Heartbeat). Ein unbegrenzter Kanal, der von einem schnellen
Erzeuger gespeist wird, ist ein **Out-of-Memory-Fehler**, der nur auf die passende Last wartet.

### Mehrere Erzeuger {#multiple-producers}

`tx.clone()` erzeugt einen weiteren Sender; alle Sender speisen dieselbe
Warteschlange.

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
drop(tx);      // Original verwerfen, sodass N Klone == alle Sender weg, wenn fertig
```

`Sender<T>` implementiert `Drop` und `clone` erhöht denselben Zähler; daher
signalisiert das Verwerfen des letzten Senders „keine weiteren Daten“: Das `recv` des
Verbrauchers antwortet mit `Maybe.None`, sobald die Warteschlange geleert ist.

## One-Shot — Einweg-Antwortkanal {#one-shot-single-use-reply-channel}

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

Verwenden Sie ihn, wenn der Empfänger **genau eine** Antwort auf eine Anfrage erwartet.
Ein `oneshot`-Kanal ist günstiger als ein MPSC-Kanal mit Kapazität 1.

## Broadcast — Fan-out {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` lebt auf dem Sender und gibt einen weiteren Empfänger aus.
// Der eigene Empfänger des Paares ist bereits abonniert.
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

// An alle Abonnenten veröffentlichen. `send` ist hier synchron: Es gibt
// `Result<Int, BroadcastSendError<T>>` zurück, und das `Int` gibt an, wie viele
// Empfänger die Nachricht erreicht hat.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

Abonnenten, die um mehr als `capacity` Nachrichten zurückfallen, erhalten
`Result.Err(BroadcastRecvError.Lagged(n))` — ein anderer Fehlertyp
als auf der MPSC-Seite, mit zwei Varianten, `Closed` und `Lagged(Int)`
— und setzen danach bei der ältesten noch vorgehaltenen Nachricht fort
(verwenden Sie `broadcast_channel_with(capacity, policy)` mit `LagPolicy`,
wenn Sie stattdessen `DropOldest` oder `DropSlowReceiver` wünschen). Strategien
für den Umgang mit Rückstand:

- **Tolerieren**: lesen, überspringen, weitermachen.
- **Abbrechen**: Schleife verlassen — der Sender hat erwartet, dass Sie Schritt halten.
- **Erzeuger verlangsamen**: einen separaten Rate-Limiter verwenden, der den
  Fortschritt der Abonnenten beobachtet.

## `select` über mehrere Kanäle {#select-over-multiple-channels}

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

`select` pollt jeden Zweig nebenläufig; der erste bereite gewinnt.
Siehe [language/async-concurrency](/de/docs/language/async-concurrency#select).

## Gegendruck-Muster — begrenzte Arbeitswarteschlange {#backpressure-pattern-bounded-work-queue}

Ein MPSC-Kanal hat **einen** Empfänger — `Receiver<T>` ist nicht klonbar,
und die Deklaration drückt das direkt aus. Ein Worker-Pool erhält daher jeweils einen
eigenen Kanal, und der Feeder verteilt im Round-Robin-Verfahren; der Gegendruck ist derselbe,
da eine volle Worker-Warteschlange den Feeder genauso suspendiert wie eine gemeinsame.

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
        // Eine begrenzte Warteschlange pro Worker.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Feeder — suspendiert bei dem Worker, der gerade zurückliegt.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Letzter Sender weg → die Schleife jedes Workers endet.
        senders.clear();
    }
}
```

Die Kapazität jeder Warteschlange begrenzt die ausstehende Arbeit an diesem Worker, und
`send_async` suspendiert, wenn der gewählte Worker langsam ist — natürlicher
Gegendruck. Eine einzige gemeinsame Warteschlange zu verwenden würde stattdessen einen Empfänger
erfordern, von dem mehrere Tasks lesen können, was dieser Kanal bewusst nicht
anbietet; siehe das `select`-Rezept oben für die Form, die mehrere
Kanäle zu einem Verbraucher zusammenführt.

## Pub/Sub — Broadcast mit Topic-Filtern {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Abonnent mit Filter — ein Empfänger pro Abonnent, vom Sender:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Für komplexe Filterung bei hohem Volumen sollten Sie ein echtes Pub/Sub-System in Betracht ziehen;
Verums Broadcast ist für leichtes Fan-out innerhalb eines Prozesses gedacht.

## Kanal von Kanälen — Request/Reply {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// Worker:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` konsumiert den Sender und gibt den Wert
        // in `Result.Err` zurück, falls niemand mehr zuhört.
        let _ = req.reply.send(resp);
    }
};

// Aufrufer:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Jede Anfrage trägt ihren eigenen One-Shot-Antwortkanal mit sich. Ergonomisch;
skaliert auf große verfügbare Parallelität.

## Fallstricke {#pitfalls}

### Jeden Sender verwerfen, ohne den Empfänger zu leeren {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() antwortet nach dem Leeren mit Maybe.None — kein Fehler, nur EOF
```

Dies ist das beabsichtigte Verhalten — so erkennen Verbraucher „fertig“. Beachten Sie die
Reihenfolge: Der Rückstau wird nicht verworfen, sodass ein Verbraucher noch alles
bereits Eingereihte liest, bevor er `Maybe.None` sieht. `rx.close()` ist
das andere Ende desselben Schalters, wenn der Verbraucher derjenige ist, der
fertig ist.

### Den Empfänger halten, während langsame Arbeit pro Nachricht erledigt wird {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` blockiert den gesamten Thread und `recv_fut().await` parkt die Task;
in beiden Fällen liest der Verbraucher nicht, während er arbeitet. Ist diese Arbeit
*pro Nachricht* langsam, stauen sich Erzeuger gegen die Kapazität. Lagern Sie sie in eine
separate, von einer Nursery überwachte Task aus, damit die Empfangsschleife reaktionsfähig bleibt.

### Kanäle sind nicht für gemeinsamen veränderlichen Zustand gedacht {#channels-are-not-for-shared-mutable-state}

Legen Sie kein `Shared<T>` als Handle auf gemeinsamen Speicher in einen Kanal.
Verwenden Sie für gemeinsamen Zustand direkt `Shared<Mutex<T>>`. Kanäle dienen dazu,
einen Wert von einer Task an eine andere **weiterzugeben** — Eigentumsübertragung,
kein Aliasing.

### Broadcast mit einem langsamen Verbraucher {#broadcast-with-a-slow-consumer}

Der langsamste Abonnent eines Broadcast-Kanals bestimmt den gesamten Speicherverbrauch
des Kanals (bis zur `capacity`). Langsame Verbraucher erhalten
`BroadcastRecvError.Lagged(n)` — `n` gibt an, wie viele Nachrichten sie verpasst haben —
und setzen bei der ältesten noch gehaltenen Nachricht fort. Wenn Sie keine Verluste
tolerieren können, geben Sie jedem Verbraucher seinen eigenen MPSC-Kanal.

### Vergessenes `drop(tx)` in Workern {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // fehlend: drop(tx); — wird bei Task-Ende ohnehin verworfen
    };
}
drop(tx);    // Haupt-Handle verwerfen
```

Beim Beenden der Task werden erfasste Werte verworfen; ein explizites `drop(tx)` am Ende
des Feeders ist der kanonische Weg, den Verbrauchern das Eingabeende zu signalisieren.

## Siehe auch {#see-also}

- **[`stdlib/async`](/de/docs/stdlib/async)** — vollständige Kanal-API.
- **[Nursery](/de/docs/cookbook/nursery)** — überwachtes Fan-out mit
  Mustern für begrenzte Parallelität.
- **[Scheduler](/de/docs/cookbook/scheduler)** — prioritätsbewusster
  Task-Dispatch.
- **[Resilienz](/de/docs/cookbook/resilience)** — Retry- / Circuit-Breaker-Muster
  auf Basis von Kanalmustern.
- **[Tutorial: Async-Pipeline](/de/docs/tutorials/async-pipeline)** —
  produktionsnahes Beispiel unter Verwendung aller vier Kanalarten.
