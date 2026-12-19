---
sidebar_position: 3
title: El bucle de eventos
description: Cómo fluyen los eventos desde termios hasta `update`, y cómo regresan los comandos asíncronos.
locale: "es"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "dc0932bb5ec5c7fd"
slug: "/es/docs/stdlib/term/concepts/event-loop"
---

# El bucle de eventos {#the-event-loop}

Comprender el bucle del runtime es la clave para razonar sobre el rendimiento,
el orden de ejecución y la concurrencia en una aplicación TUI. Esta página recorre un tick
del bucle de principio a fin.

## El tick {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuario
    participant K as Kernel (tty)
    participant S as EventStream
    participant L as Bucle principal
    participant M as Model
    participant D as Despachador
    participant C as channel&lt;Msg&gt;

    L->>+L: draw(frame) { model.view(frame) }
    L->>C: try_recv (drena hasta 64 mensajes)
    C-->>L: msgs
    L->>M: update(msg) por cada mensaje drenado
    M-->>L: Command
    L->>D: dispatch(Cmd)
    D->>C: send(msg) desde tarea asíncrona lanzada
    U->>K: pulsación de tecla
    K->>S: flujo de bytes
    L->>S: poll(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>D: dispatch(Cmd)
    L->>L: siguiente tick
```

Cada tick ejecuta **renderizado → drenado → sondeo**. Sin carga, el bucle
se bloquea en `poll` durante hasta un fotograma (16 ms por defecto) y luego se desbloquea ante
un evento o al expirar el tiempo, logrando una cadencia estable de ~60 FPS incluso
en reposo para que los `Subscription.interval` se disparen puntualmente.

## Presupuesto de fotograma {#frame-budget}

El presupuesto predeterminado es de 16 ms (~60 FPS). Para elegir una frecuencia distinta, por el momento
solo puede ajustarla envolviendo la aplicación y reemplazando el tiempo de espera de sondeo;
la próxima versión expondrá esto mediante `AppOptions` pasado a `run`.

## Prioridad de mensajes {#message-priority}

Dentro de un mismo tick, el drenado se ejecuta **antes** del sondeo de eventos. Esto significa
que los mensajes producidos por `Command.Async` o por suscripciones llegan primero y pueden
modificar el estado del modelo antes de procesar la siguiente pulsación del usuario. El drenado está
acotado (64 por defecto) para que ni siquiera un flujo mal comportado pueda dejar sin respuesta a la entrada.

## Comandos asíncronos — ida y vuelta {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|Command.Async(fut)| D[dispatch]
    D -->|spawn_detached| Task
    Task -->|fut.await| Msg2[Valor Msg]
    Msg2 -->|try_send| C["channel&lt;Msg&gt;"]
    C --> Loop[Bucle]
    Loop -->|update| NewCmd
```

* **spawn_detached** de `core.async.task` coloca el futuro en el ejecutor;
  la tarea está gobernada por el mismo `CancellationToken` que el bucle de la aplicación.
* **`try_send`** es libre de bloqueos (*lock-free*) en la ruta crítica (una única inserción en una cola MPSC
  + despertar).
* Si la aplicación está saliendo, el token pasa a estado cancelado y la tarea retorna
  anticipadamente; no se entrega ningún mensaje a un canal desmontado.

## Suscripciones — ida y vuelta {#subscriptions-round-trip}

Cada variante de `Subscription` se eleva a una tarea desacoplada al iniciar:

| Variante | Cuerpo de la tarea |
|---|---|
| `Interval(d, f)` | `loop { sleep(d).await; tx.try_send(f()) }` |
| `Every(d, f)` | `loop { sleep(d).await; tx.try_send(f(Instant.now())) }` |
| `Once(d, f)` | `sleep(d).await; tx.try_send(f())` |
| `StreamSub(s)` | `for await x in s { tx.try_send(x) }` |
| `Batch([s…])` | lanza una tarea desacoplada por cada suscripción anidada |

Todas las tareas comprueban `cancel.is_cancelled()` alrededor de cada `try_send`, de modo que un `Quit`
o `Ctrl+C` las detiene limpiamente.

## Garantías de ordenación {#ordering-guarantees}

* Los comandos producidos por una misma llamada a `update` se despachan en el orden
  en que los escribió dentro de `Batch`/`Sequence`.
* `Sequence(a, b)` garantiza que `a` finaliza antes de que comience `b`.
* `Batch(a, b)` no ofrece garantías de ordenación; el entrelazado es arbitrario.
* Dentro de un tick, los mensajes se drenan en orden FIFO del canal.

## Atajos globales {#global-hotkeys}

Con independencia de `handle_event`, el runtime intercepta:

* `Ctrl+C` → salida ordenada (como recibir SIGINT).
* (Planificado) `Ctrl+Z` → suspender / reanudar en cooperación con SIGTSTP/SIGCONT.

No es posible deshabilitar esto sobrescribiendo `handle_event` para capturar primero `Ctrl+C`
y descartarlo: las comprobaciones del runtime ocurren *antes* de `handle_event`, por lo que
*no* es posible evitar que Ctrl+C cierre la aplicación únicamente mediante `handle_event`. Una futura
opción `AppOptions { intercept_ctrl_c: false }` expondrá este control.

## Contrapresión {#backpressure}

El canal predeterminado es no acotado: los productores asíncronos rápidos pueden superar la capacidad
de drenado del bucle. Si esto supone un problema, envuelva sus productores con los métodos
`throttle`/`debounce` de `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` recibe un `Heap<dyn Stream<Item = Msg>>` propio. Pase un flujo
que ya tenga ese tipo. Por ejemplo, aplicar `Heap.new` al flujo limitado
procedente de `stream_once(7)` produce un heap que contiene su tipo concreto.
Pasar ese valor directamente a `sub_from_stream` provoca `E400`.
