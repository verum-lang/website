---
title: "Canali (MPSC, broadcast, one-shot)"
description: "Scambio di messaggi tra task — bounded, unbounded, broadcast, one-shot e i relativi pattern."
locale: "it"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/it/docs/cookbook/channels"
---

# Canali {#channels}

Un canale è una coda tipizzata di messaggi tra task. `core.async` offre
quattro varianti:

| Costruttore                 | Mittenti  | Ricevitori | Garanzie                                            |
|-----------------------------|-----------|------------|-----------------------------------------------------|
| `bounded<T>(n)`             | molti     | uno        | FIFO, limitato a `n`, backpressure.                 |
| `channel<T>()`              | molti     | uno        | FIFO, illimitato — nessuna backpressure.            |
| `broadcast_channel<T>(n)`   | molti     | molti      | Ogni ricevitore riceve ogni messaggio; il ritardo scarta il più vecchio. |
| `oneshot<T>()`              | uno       | uno        | Singolo valore; consegnato oppure scartato.         |

`bounded_channel<T>(n)` e `unbounded_channel<T>()` sono alias delle prime
due righe — la stessa coppia di funzioni sotto i nomi che si aspetta chi
proviene da un altro linguaggio. Ciascuna accetta la propria capacità in
posizione posizionale: un argomento di chiamata in Verum è un'espressione,
mai `name: value`.

## Avvio rapido {#quick-start}

Crea un canale MPSC limitato con `bounded<Int>(2)`, inserisci elementi finché
non entra in azione la backpressure tramite `try_send`, poi svuotali in ordine
FIFO con `try_recv`:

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

## MPSC — il cavallo di battaglia {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Produttore — la forma bloccante, da una funzione ordinaria:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // si blocca mentre è pieno
}

// Consumatore — la forma async, da una funzione async:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Ogni direzione dispone di una forma bloccante e di una sospensiva, e sono
metodi distinti — nulla è implicitamente async:

| Esigenza                       | Mittente                | Ricevitore         |
|--------------------------------|-------------------------|--------------------|
| bloccare il thread             | `send(v)`               | `recv()`           |
| sospendere il task             | `send_async(v).await`   | `recv_fut().await` |
| non attendere mai              | `try_send(v)`           | `try_recv()`       |
| bloccare con una scadenza      | `send_timeout(v, d)`    | —                  |

- **`send`** restituisce `Result<(), SendError<T>>`; su un canale bounded
  pieno si parcheggia su un futex finché un ricevitore non estrae un
  elemento.
- **`send_async`** restituisce un `SendFut<T>` il cui output è lo stesso
  `Result` — se pieno restituisce `Pending` e registra il waker.
- **`try_send`** restituisce `Result.Err(TrySendError.Full(value))` anziché
  attendere, restituendo il valore affinché nulla vada perso.
- **`send_timeout`** attende fino a `duration` affinché si liberi spazio su
  un canale bounded e restituisce `Result.Err(SendError(value))` in caso di
  timeout o chiusura.
- **`recv`** restituisce `Maybe<T>`; **`try_recv`** restituisce
  `Result<T, TryRecvError>` e risponde immediatamente con
  `TryRecvError.Empty`. `Receiver<T>` implementa inoltre `Future`, `Stream` e
  `AsyncIterator`, quindi `for await e in rx { ... }` funziona direttamente.
- **`send_cancellable`** e **`recv_cancellable`** accettano un
  `&CancellationToken` per la cancellazione cooperativa.
- **Chiudere il canale** fa sì che le chiamate `recv` pendenti restituiscano
  `Maybe.None` e che `send` restituisca `Result.Err(SendError(value))` —
  l'errore restituisce il valore al mittente.

### Bounded vs unbounded {#bounded-vs-unbounded}

Usa `bounded` ovunque un produttore possa superare il ritmo di un
consumatore:

```verum
let (tx, rx) = bounded<Event>(100);                 // bounded
let (tx, rx) = channel<Event>();                    // unbounded
```

Unbounded è appropriato solo quando la profondità della coda è piccola per
costruzione (ad esempio un segnale per ogni heartbeat). Un canale illimitato
alimentato da un produttore veloce è un **bug di esaurimento della memoria**
in attesa del carico giusto.

### Produttori multipli {#multiple-producers}

`tx.clone()` produce un altro mittente; tutti i mittenti alimentano la
stessa coda.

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
drop(tx);      // elimina l'originale così N cloni == tutti i mittenti chiusi al termine
```

`Sender<T>` implementa `Drop` e `clone` incrementa lo stesso contatore,
quindi eliminare l'ultimo mittente è ciò che segnala «nessun altro dato»: il
`recv` del consumatore risponde `Maybe.None` una volta svuotata la coda.

## One-shot — canale di risposta monouso {#one-shot-single-use-reply-channel}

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

Usalo quando il ricevitore si aspetta **esattamente una** risposta a una
richiesta. Un canale `oneshot` è più economico di un canale MPSC di capacità
1.

## Broadcast — fan-out {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` vive sul mittente e distribuisce un ulteriore ricevitore.
// Il ricevitore della coppia è già iscritto.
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

// Pubblica a tutti gli iscritti. Qui `send` è sincrono: restituisce
// `Result<Int, BroadcastSendError<T>>`, e l'`Int` indica quanti
// ricevitori hanno ricevuto il messaggio.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

Gli iscritti che restano indietro di oltre `capacity` messaggi ricevono
`Result.Err(BroadcastRecvError.Lagged(n))` — un tipo d'errore diverso dal
lato MPSC, con due varianti, `Closed` e `Lagged(Int)` — e poi riprendono dal
messaggio più vecchio ancora trattenuto (usa
`broadcast_channel_with(capacity, policy)` con `LagPolicy` se desideri
invece `DropOldest` o `DropSlowReceiver`). Strategie per gestire il ritardo:

- **Tollerare**: leggilo, saltalo, continua.
- **Interrompere**: esci dal ciclo — a monte ci si aspettava che stessi al
  passo.
- **Rallentare il produttore**: usa un limitatore di frequenza separato che
  osservi l'avanzamento degli iscritti.

## `select` su più canali {#select-over-multiple-channels}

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

`select` interroga ciascun ramo in modo concorrente; il primo a essere
pronto vince. Vedi [language/async-concurrency](/it/docs/language/async-concurrency#select).

## Pattern di backpressure — coda di lavoro limitata {#backpressure-pattern-bounded-work-queue}

Un canale MPSC ha **un solo** ricevitore — `Receiver<T>` non è clonabile,
e la dichiarazione lo dice esplicitamente. Un pool di worker ottiene quindi
un canale ciascuno, e il produttore distribuisce in round-robin; la
backpressure è la stessa, perché una coda piena di un worker sospende il
produttore esattamente come farebbe una coda condivisa.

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
        // Una coda limitata per ciascun worker.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Produttore — si sospende su qualunque worker sia rimasto indietro.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Ultimo mittente chiuso → il ciclo di ogni worker termina.
        senders.clear();
    }
}
```

La capacità di ciascuna coda limita il lavoro pendente presso quel worker,
e `send_async` si sospende quando il worker scelto è lento — backpressure
naturale. Usare invece un'unica coda condivisa richiederebbe un ricevitore
che più task possano leggere, cosa che questo canale deliberatamente non
fornisce; vedi la ricetta `select` qui sopra per lo schema che fonde più
canali in un solo consumatore.

## Pub/sub — broadcast con filtri per topic {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Iscritto con filtro — un ricevitore per iscritto, dal mittente:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Per un filtraggio complesso ad alti volumi, valuta un vero sistema pub-sub;
il broadcast di Verum è pensato per un fan-out leggero all'interno di un
processo.

## Canale di canali — richiesta/risposta {#channel-of-channels-request-reply}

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
        // `OneshotSender.send` consuma il mittente e restituisce il valore
        // in `Result.Err` se nessuno è più in ascolto.
        let _ = req.reply.send(resp);
    }
};

// Chiamante:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Ogni richiesta porta con sé il proprio canale di risposta one-shot.
Ergonomico; scala fino a un elevato parallelismo disponibile.

## Insidie {#pitfalls}

### Eliminare ogni mittente senza svuotare il ricevitore {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() risponde Maybe.None una volta svuotato — non è un errore, è solo EOF
```

Questo è il comportamento corretto — è il modo in cui i consumatori rilevano
«finito». Nota l'ordine: l'arretrato non viene scartato, quindi un
consumatore legge comunque tutto ciò che era già in coda prima di vedere
`Maybe.None`. `rx.close()` è l'altra estremità dello stesso interruttore,
per quando è il consumatore ad aver finito.

### Trattenere il ricevitore mentre si svolge lavoro lento per messaggio {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` blocca l'intero thread e `recv_fut().await` parcheggia il task; in
entrambi i casi il consumatore non sta leggendo mentre lavora. Se quel
lavoro è lento *per singolo messaggio*, i produttori si accumulano contro
la capacità. Spostalo in un task separato supervisionato da una nursery in
modo che il ciclo di ricezione resti reattivo.

### I canali non servono per lo stato mutabile condiviso {#channels-are-not-for-shared-mutable-state}

Non mettere un `Shared<T>` in un canale come handle verso memoria condivisa.
Per lo stato condiviso, usa direttamente `Shared<Mutex<T>>`. I canali
servono a **consegnare un valore** da un task a un altro — trasferimento di
proprietà, non aliasing.

### Broadcast con un consumatore lento {#broadcast-with-a-slow-consumer}

L'iscritto più lento di un canale broadcast determina l'uso massimo di
memoria dell'intero canale (fino a `capacity`). I consumatori lenti ricevono
`BroadcastRecvError.Lagged(n)` — `n` è il numero di messaggi persi — e
riprendono dal messaggio più vecchio ancora trattenuto. Se non puoi
tollerare perdite, assegna a ogni consumatore il proprio canale MPSC.

### `drop(tx)` dimenticato nei worker {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // mancante: drop(tx);  — ma viene comunque eliminato all'uscita del task
    };
}
drop(tx);    // elimina l'handle principale
```

L'uscita dal task elimina i valori catturati; un `drop(tx)` esplicito alla
fine del produttore è il modo canonico per segnalare la fine dell'input ai
consumatori.

## Vedi anche {#see-also}

- **[`stdlib/async`](/it/docs/stdlib/async)** — API completa dei canali.
- **[Nursery](/it/docs/cookbook/nursery)** — fan-out supervisionato con
  pattern a parallelismo limitato.
- **[Scheduler](/it/docs/cookbook/scheduler)** — dispatch di task sensibile
  alla priorità.
- **[Resilienza](/it/docs/cookbook/resilience)** — retry / circuit breaker
  stratificati sui pattern dei canali.
- **[Tutorial sulla pipeline asincrona](/it/docs/tutorials/async-pipeline)**
  — esempio di taglio produttivo che utilizza tutti e quattro i tipi di
  canali.
