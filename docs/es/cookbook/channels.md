---
title: Canales (MPSC, difusión, un solo uso)
description: Paso de mensajes entre tareas — acotado, no acotado, difusión, un solo uso y los patrones que acompañan a cada uno.
locale: "es"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/es/docs/cookbook/channels"
---

# Canales {#channels}

Un canal es una cola de mensajes tipada entre tareas. `core.async` incluye cuatro
variantes:

| Constructor                 | Emisores | Receptores | Garantías                                  |
|-----------------------------|----------|------------|--------------------------------------------|
| `bounded<T>(n)`             | muchos   | uno        | FIFO, acotado a `n`, contrapresión.        |
| `channel<T>()`              | muchos   | uno        | FIFO, no acotado — sin contrapresión.      |
| `broadcast_channel<T>(n)`   | muchos   | muchos     | Cada receptor recibe cada mensaje; el retraso descarta el más antiguo. |
| `oneshot<T>()`              | uno      | uno        | Un único valor; o se entrega o se descarta. |

`bounded_channel<T>(n)` y `unbounded_channel<T>()` son alias de las
dos primeras filas: el mismo par de funciones bajo los nombres que un lector
proveniente de otro lenguaje espera. Cada una de ellas toma su
capacidad posicionalmente: un argumento de llamada en Verum es una expresión, nunca
`name: value`.

## Inicio rápido {#quick-start}

Crea un canal MPSC acotado con `bounded<Int>(2)`, inserta elementos hasta que se active la
contrapresión mediante `try_send` y vacíalos en orden FIFO con `try_recv`:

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

## MPSC: el caballo de batalla {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Productor — la forma bloqueante, desde una función ordinaria:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // bloquea mientras está lleno
}

// Consumidor — la forma asíncrona, desde una función async:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Cada dirección tiene una forma bloqueante y una suspensiva, y son
métodos distintos — nada es implícitamente asíncrono:

| Objetivo                    | Emisor                  | Receptor           |
|-----------------------------|-------------------------|--------------------|
| bloquear el hilo            | `send(v)`               | `recv()`           |
| suspender la tarea          | `send_async(v).await`   | `recv_fut().await` |
| no esperar nunca            | `try_send(v)`           | `try_recv()`       |
| bloquear con plazo límite   | `send_timeout(v, d)`    | —                  |

- **`send`** devuelve `Result<(), SendError<T>>`; en un canal acotado
  que esté lleno se aparca en un futex hasta que un receptor extrae un elemento.
- **`send_async`** devuelve un `SendFut<T>` cuya salida es ese mismo
  `Result`: si está lleno cede `Pending` y registra el despertador (waker).
- **`try_send`** devuelve `Result.Err(TrySendError.Full(value))` en lugar
  de esperar, devolviendo el valor para que nada se pierda.
- **`send_timeout`** espera hasta `duration` a que haya espacio en un
  canal acotado y devuelve `Result.Err(SendError(value))` al vencer el
  tiempo de espera o al cerrarse.
- **`recv`** devuelve `Maybe<T>`; **`try_recv`** devuelve
  `Result<T, TryRecvError>` y responde `TryRecvError.Empty`
  de inmediato. `Receiver<T>` también implementa `Future`, `Stream` y
  `AsyncIterator`, de modo que `for await e in rx { ... }` funciona
  directamente.
- **`send_cancellable`** y **`recv_cancellable`** aceptan un
  `&CancellationToken` para cancelación cooperativa.
- **Cerrar el canal** hace que las llamadas `recv` pendientes devuelvan
  `Maybe.None` y `send` devuelva `Result.Err(SendError(value))` — el
  error devuelve el valor.

### Acotado frente a no acotado {#bounded-vs-unbounded}

Usa acotado siempre que un productor pueda superar a un consumidor:

```verum
let (tx, rx) = bounded<Event>(100);                 // acotado
let (tx, rx) = channel<Event>();                    // no acotado
```

No acotado solo es apropiado cuando la profundidad de la cola es pequeña por
construcción (p. ej., una señal por latido). Un canal no acotado
alimentado por un productor rápido es un **error de falta de memoria** esperando la
carga adecuada.

### Múltiples productores {#multiple-producers}

`tx.clone()` produce otro emisor; todos los emisores alimentan la misma
cola.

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
drop(tx);      // descarta el original para que N clones == todos los emisores cerrados al terminar
```

`Sender<T>` implementa `Drop` y `clone` incrementa el mismo contador, de modo que
descartar el último emisor es lo que señala «no hay más datos»: el
`recv` del consumidor responde `Maybe.None` una vez vaciada la cola.

## One-shot: canal de respuesta de un solo uso {#one-shot-single-use-reply-channel}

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

Úsalo cuando el receptor espera **exactamente una** respuesta a una petición.
Un canal `oneshot` es más económico que un canal MPSC de capacidad 1.

## Difusión (broadcast): distribución en abanico {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` vive en el emisor y entrega un receptor adicional.
// El receptor propio del par ya está suscrito.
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

// Publicar a todos los suscriptores. `send` aquí es síncrono: devuelve
// `Result<Int, BroadcastSendError<T>>`, y el `Int` indica a cuántos
// receptores llegó el mensaje.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

Los suscriptores que se retrasen más de `capacity` mensajes reciben
`Result.Err(BroadcastRecvError.Lagged(n))` — un tipo de error distinto
al lado MPSC, con dos variantes, `Closed` y `Lagged(Int)` — y luego
reanudan desde el mensaje más antiguo aún retenido (usa
`broadcast_channel_with(capacity, policy)` con `LagPolicy` si prefieres
`DropOldest` o `DropSlowReceiver`). Estrategias para manejar el retraso:

- **Tolerar**: leerlo, omitir y seguir adelante.
- **Abortar**: salir del bucle — el origen esperaba que mantuvieras el ritmo.
- **Frenar al productor**: usar un limitador de tasa separado que observe el
  progreso de los suscriptores.

## `select` sobre múltiples canales {#select-over-multiple-channels}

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

`select` sondea cada rama de forma concurrente; gana la primera en estar lista.
Consulta [language/async-concurrency](/es/docs/language/async-concurrency#select).

## Patrón de contrapresión: cola de trabajo acotada {#backpressure-pattern-bounded-work-queue}

Un canal MPSC tiene **un** receptor — `Receiver<T>` no es clonable,
y la declaración lo expresa directamente. Un grupo (pool) de trabajadores recibe por tanto un
canal cada uno, y el alimentador reparte en turno rotatorio; la contrapresión es la misma,
porque una cola de trabajador llena suspende al alimentador igual que lo haría
una compartida.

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
        // Una cola acotada por trabajador.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Alimentador — se suspende en el trabajador que vaya retrasado.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Sin emisores restantes → termina el bucle de cada trabajador.
        senders.clear();
    }
}
```

La capacidad de cada cola limita el trabajo pendiente en ese trabajador, y
`send_async` se suspende cuando el trabajador elegido es lento: contrapresión
natural. Usar una sola cola compartida requeriría un receptor que
varias tareas pudieran leer, lo cual este canal evita deliberadamente
ofrecer; consulta la receta de `select` de arriba para la forma que fusiona
varios canales en un único consumidor.

## Pub/sub: difusión con filtros de tema {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Suscriptor con filtro — un receptor por suscriptor, desde el emisor:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Para filtrado complejo a gran volumen, considera un sistema pub-sub real;
la difusión de Verum está pensada para distribución ligera en abanico dentro de un proceso.

## Canal de canales: petición/respuesta {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// Trabajador:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` consume el emisor y devuelve el valor
        // en `Result.Err` si ya no hay nadie escuchando.
        let _ = req.reply.send(resp);
    }
};

// Invocador:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Cada petición lleva su propio canal de respuesta de un solo uso. Ergonómico;
escala a un gran paralelismo disponible.

## Errores comunes {#pitfalls}

### Descartar todos los emisores sin vaciar el receptor {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() responde Maybe.None una vez vaciado — no es un error, solo EOF
```

Este es el comportamiento correcto: así detectan los consumidores el «fin». Observa el
orden: la cola acumulada no se descarta, de modo que un consumidor sigue leyendo
todo lo que ya estaba en cola antes de ver `Maybe.None`. `rx.close()` es
el otro extremo del mismo interruptor, para cuando el consumidor es quien
termina.

### Retener el receptor mientras se hace trabajo lento por mensaje {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` bloquea todo el hilo y `recv_fut().await` aparca la tarea;
en cualquier caso el consumidor no está leyendo mientras trabaja. Si ese trabajo es
lento *por mensaje*, los productores se acumulan contra la capacidad. Muévelo
a una tarea separada supervisada por un nursery para que el bucle de recepción siga
respondiendo.

### Los canales no son para estado mutable compartido {#channels-are-not-for-shared-mutable-state}

No metas un `Shared<T>` en un canal como manejador hacia memoria compartida.
Para estado compartido, usa `Shared<Mutex<T>>` directamente. Los canales son para
**entregar un valor** de una tarea a otra: transferencia de propiedad,
no aliasing.

### Difusión con un consumidor lento {#broadcast-with-a-slow-consumer}

El suscriptor más lento de un canal de difusión limita el uso total de
memoria del canal (hasta `capacity`). Los consumidores lentos obtienen
`BroadcastRecvError.Lagged(n)` — `n` es cuántos mensajes perdieron —
y reanudan desde el mensaje más antiguo aún retenido. Si no puedes tolerar
pérdidas, dale a cada consumidor su propio canal MPSC.

### `drop(tx)` olvidado en trabajadores {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // falta: drop(tx);  — pero esto se descarta al salir la tarea de todas formas
    };
}
drop(tx);    // descartar el manejador principal
```

La salida de la tarea descarta los valores capturados; `drop(tx)` explícito en el extremo del
alimentador es la forma canónica de señalar el fin de entrada a los consumidores.

## Véase también {#see-also}

- **[`stdlib/async`](/es/docs/stdlib/async)** — API completa de canales.
- **[Nursery](/es/docs/cookbook/nursery)** — distribución en abanico supervisada con
  patrones de paralelismo acotado.
- **[Planificador](/es/docs/cookbook/scheduler)** — despacho de tareas consciente de
  prioridades.
- **[Resiliencia](/es/docs/cookbook/resilience)** — reintentos e interruptores
  de circuito (circuit breakers) sobre patrones de canales.
- **[Tutorial de tubería asíncrona](/es/docs/tutorials/async-pipeline)** —
  ejemplo con forma de producción que usa los cuatro tipos de canal.
