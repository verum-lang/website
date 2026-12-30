---
sidebar_position: 3
title: El bucle de eventos
description: Cómo fluyen los eventos desde termios hasta update, y cómo regresan los comandos asíncronos.
locale: "es"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/es/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "Guía conceptual del bucle de eventos de core.term; core-tests/term/app/command es stable, core-tests/term/app/accessibility es complete, y core-tests/term/event/{keys, types} y app/prompt pasan bajo el intérprete (partial), mientras que la ejecución completa del bucle en un TTY real requiere validación por separado."
---

# El bucle de eventos {#the-event-loop}

Comprender el bucle del runtime es la clave para razonar sobre el rendimiento,
el orden de ejecución y la concurrencia en una aplicación TUI. Esta página recorre un tick
del bucle de principio a fin.

## Inicio rápido {#quick-start}

Construya entradas `Event.Key` y `Event.Resize` e inspeccione sus funciones auxiliares de clasificación:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## El tick {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuario
    participant K as Kernel (tty)
    participant S as EventStream
    participant L as Bucle principal
    participant Q as Cola AppPlan
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: avanzar planes activos (hasta 64 pasos / plan, noop_context)
    Q-->>L: Msg listo
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: encolar AppPlan
    U->>K: pulsación de tecla
    K->>S: flujo de bytes
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: encolar AppPlan
    L->>L: siguiente tick
```

Cada tick ejecuta **renderizado → avance de planes activos → sondeo**. Sin
carga, `run_loop` se bloquea en `events.poll_result(frame_budget)` durante
hasta un fotograma (16 ms) y luego se desbloquea ante un evento o al expirar el
tiempo, logrando una cadencia estable de ~60 FPS incluso en reposo para que los
temporizadores `Subscription.Interval` y `Once` se disparen puntualmente.

## Presupuesto de fotograma {#frame-budget}

El presupuesto de fotograma es fijo en 16 ms (~60 FPS) dentro de `run` y
`run_async`. Las aplicaciones que requieran un tiempo de espera de sondeo
distinto controlan `Terminal` y `EventStream.poll_result` directamente.

## Prioridad de mensajes {#message-priority}

Dentro de un mismo tick, los planes activos de comandos y suscripciones avanzan
**antes** del sondeo de eventos. Por ello, los mensajes producidos por
`Command.Async`, temporizadores o flujos actualizan el estado del modelo antes
de procesar la siguiente pulsación del usuario. Cada plan está limitado a 64
pasos por tick para que un productor intenso no pueda dejar sin respuesta la
entrada del terminal.

## Comandos asíncronos — ida y vuelta {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["Cola AppPlan"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M["Model.update"]
    M -->|Command| P
```

* `Command.Async` envuelve un `Heap<dyn AppFuture<Msg>>` (construido mediante
  `task(fut)` de `core.term.app.command`), sondeado de forma cooperativa en
  cada tick dentro de `run_loop` con `noop_context()`.
* Cuando `poll_msg` devuelve `Poll.Ready(msg)`, el mensaje pasa directamente a
  `model.update(msg)` y cualquier comando resultante entra en la cola de planes
  activos.
* Ante `Command.Quit` o `Ctrl+C`, `run_loop` sale del bucle de ticks, invoca
  `model.on_quit()` y restaura el terminal con `terminal.restore()`.

## Suscripciones — ida y vuelta {#subscriptions-round-trip}

`model.subscriptions()` se registra como un `AppPlan` activo al iniciar:

| Variante | Comportamiento en ejecución |
|---|---|
| `Interval(d, f)` | Consulta el `Instant.now()` monotónico en cada tick y emite `f()` cada vez que transcurre `d` |
| `Every(d, f)` | Igual que `Interval`, pasando el `Instant` del tick a `f(now)` |
| `Once(d, f)` | Emite `f()` una sola vez tras transcurrir `d` y finaliza |
| `StreamSub(s)` | Sondea `Heap<dyn AppStream<Msg>>` mediante `poll_msg_next`, emitiendo elementos hasta `Maybe.None` |
| `Batch([s…])` | Expande las suscripciones hijas como nodos de trabajo concurrentes dentro del plan |

Cuando `Command.Quit` o `Ctrl+C` finaliza el bucle, los planes activos dejan de
sondearse, se ejecutan `model.on_quit()` y `terminal.restore()`, y los planes
restantes se liberan cuando el bucle retorna.

## Garantías de ordenación {#ordering-guarantees}

* Los comandos producidos por una misma llamada a `update` se encolan en el
  orden escrito dentro de `Batch`/`Sequence`.
* `Sequence(a, b)` garantiza que `a` finaliza antes de que comience `b`.
* `Batch(a, b)` despliega los comandos hijos sin un orden estricto de
  finalización.
* Dentro de un tick, los nodos listos se procesan en orden FIFO hasta el límite
  de 64 pasos por plan.

## Atajos globales {#global-hotkeys}

Con independencia de `handle_event`, el runtime intercepta:

* `Ctrl+C` → salida ordenada (sale del bucle, invoca `model.on_quit()` y
  restaura el terminal).
* La suspensión / reanudación con `Ctrl+Z` en cooperación con
  `SIGTSTP`/`SIGCONT` no está implementada.

La comprobación de `Ctrl+C` ocurre *antes* de `handle_event` y es
incondicional, por lo que `handle_event` no puede suprimirla.

## Contrapresión {#backpressure}

Como cada plan activo avanza hasta 64 veces por tick, los flujos rápidos pueden
saturar su presupuesto por tick. Envuelva los productores de alta frecuencia
con `throttle`/`debounce` de `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` recibe un `Heap<dyn AppStream<Msg>>` propio. Pase un flujo
que ya tenga ese tipo de objeto rasgo. Por ejemplo, aplicar `Heap.new` al flujo
limitado procedente de `stream_once(7)` produce un heap que contiene su tipo
concreto; pasar ese valor directamente a `sub_from_stream` provoca `E400`.
