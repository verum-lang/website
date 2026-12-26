---
sidebar_position: 2
title: El patrón Elm
description: Model / update / view / subscriptions en Verum, con integración asíncrona completa.
locale: "es"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "2ca7c0be08c31d84"
slug: "/es/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "Guía conceptual sobre la arquitectura Model / Command / Subscription de core.term.app; core-tests/term/app/command es stable y core-tests/term/app/accessibility es complete, mientras que el bucle de eventos completo y los avisos interactivos permanecen unverified en INVENTORY.md."
---

# El patrón Elm en Verum {#the-elm-pattern-in-verum}

El marco TUI de Verum está construido en torno a The Elm Architecture (TEA): una
función pura de transición de estado, una función de vista pura y una descripción
reificada de las acciones con efectos secundarios en tiempo de ejecución (comandos)
que el runtime debe ejecutar — distintas de las propiedades computacionales en
tiempo de compilación de Verum. TEA no es solo una
elección estilística; es lo que permite al marco ofrecerle concurrencia estructurada,
pruebas deterministas y cancelación segura sin esfuerzo adicional.

```mermaid
flowchart LR
    subgraph Runtime
      E["Evento<br/>Teclado / Ratón / Redimensión"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[(Nuevo estado)]
      Cmd --> Disp["dispatch<br/>Síncrono · Asíncrono · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Intervalo · Flujo · Señal"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Renderizado]
    end
```

## El protocolo `Model` {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

Solo `update` y `view` son obligatorios. Los demás tienen valores predeterminados razonables.

### `init` {#init}

Devuelve el primer `Command` que se despachará al iniciar. Úselo para cargar
estado persistido, precargar cachés o registrar un tick único de bienvenida.

### `update` {#update}

Debe ser **puro**. Dado un `Msg`, actualiza `self` y devuelve un `Command`
que describe *qué debe hacer el runtime a continuación*. No realice E/S aquí;
reifique la operación como `Command.Async(future)` o `Command.Tick(duration, msg)`.

### `view` {#view}

Debe ser **pura** y **determinista** respecto a `self`. Se invoca como máximo una vez por
fotograma; no realice mutaciones fuera del `Frame` proporcionado.

### `handle_event` {#handleevent}

Asigna un `Event` de bajo nivel a un `Msg` de alto nivel. Devuelva `None` para ignorar
el evento. Este método también es el lugar adecuado para filtrar los eventos que no le
interesan; por ejemplo, devolver `None` para `Event.Mouse(_)` cuando su aplicación solo
admite teclado.

### `subscriptions` {#subscriptions}

Describe de forma declarativa las fuentes de mensajes que el runtime debe mantener activas
para usted: temporizadores, flujos (*streams*) y manejadores de señales. Cada `Subscription` devuelta se
eleva a una tarea desacoplada que observa el `CancellationToken` global.

### `on_quit` {#onquit}

Se invoca después de que finaliza el bucle de eventos y antes de restaurar el terminal.
Úselo para vaciar estado a disco, registrar un resumen final, etc.

## Comandos — acciones salientes en tiempo de ejecución {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // thunk síncrono
    | Async(Heap<dyn AppFuture<Msg>>)         // futuro asíncrono
    | Batch(List<Command<Msg>>)                     // ejecución en paralelo
    | Sequence(List<Command<Msg>>)                  // cadena en serie
    | Tick(Duration, fn() -> Msg)                   // thunk diferido
    | Quit;                                         // salir del runtime
```

### Constructores {#builders}

| Factoría | Ejemplo |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(async { fetch(url).await })` |
| `batch([a, b])` | lanza ambos en paralelo |
| `sequence([a, b])` | `a` termina antes de que comience `b` |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | disparo único |
| `quit()` | cierre ordenado |

### Combinadores {#combinators}

`Command` proporciona un DSL de estilo aplicativo:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // ejecución en paralelo
    .then(perform(|| Msg.Ready));       // en serie
```

`and` absorbe `Noop` y aplana `Batch` anidados; `then` aplana
`Sequence` anidados. Ambos preservan la semántica de ordenación.

## Suscripciones — flujos entrantes {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Para un tick de animación cada 60 ms, pase un callback de tipo `fn() -> Msg`
a `interval(Duration.from_millis(60), on_tick)`.
Para combinar un reloj y un observador del sistema de archivos, pase el flujo propio del observador a la suscripción.

```verum
fn clock_and_watcher<Msg>(
    watcher: Heap<dyn Stream<Item = Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Modelo de ejecución {#execution-model}

Internamente, `run(model)` ejecuta `block_on(run_async(model))`. La versión asíncrona
crea un `CancellationTokenSource`, un canal MPSC no acotado de `Msg`,
lanza el comando inicial en el runtime y entra en el bucle de eventos:

```mermaid
flowchart LR
    R[Renderizado] --> D["Drenado<br/>try_recv ×N"]
    D --> P["Sondeo de eventos<br/>presupuesto de 16 ms"]
    P --> R
    P --> U["update en Event→Msg"]
    U --> Disp["Despachar Cmd"]
    Disp --> D
```

El drenado está acotado por tick (64 mensajes por defecto) para evitar que una inundación de mensajes
deje sin tiempo al renderizado. El presupuesto de fotograma es de 16 ms por defecto (≈ 60 FPS).

Al salir —por `Command.Quit`, `Ctrl+C` o una función `view` que lanzó una excepción—, el runtime:

1. cancela el `CancellationToken` (todas las suscripciones y comandos asíncronos se despiertan
   y observan la cancelación en su siguiente comprobación);
2. invoca `model.on_quit()`;
3. restaura el estado del terminal (sale de la pantalla alternativa, desactiva el modo raw, muestra el cursor);
4. devuelve el `IoResult<()>` del bucle al llamador.

## Pruebas de `update` {#testing-update}

Como `update` es puro, las pruebas unitarias son triviales:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

La función `view` es igualmente comprobable frente a un `Frame`/`Buffer` simulado.
Las pruebas de instantáneas (*snapshot testing*) comparan el `Buffer.to_lines()` resultante con una salida
esperada guardada en el repositorio; consulte la [guía de pruebas](../guides/testing-tui.md).
