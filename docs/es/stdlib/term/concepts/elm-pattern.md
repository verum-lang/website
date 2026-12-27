---
sidebar_position: 2
title: El patrón Elm
description: Model / update / view / subscriptions en Verum, con integración asíncrona completa.
locale: "es"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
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
      Sub["Subscription<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Renderizado]
    end
```

## Inicio rápido {#quick-start}

Ejecute una máquina de estados pura `update` de TEA directamente en `main()` y verifique los valores `Command` emitidos:

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## El protocolo `Model` {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

Solo `update` y `view` son obligatorios. Los demás tienen valores predeterminados razonables.

### `init` {#init}

Devuelve el primer `Command` que se despachará al iniciar. Úselo para cargar
estado persistido, precargar cachés o registrar un tick único de bienvenida.

### `update` {#update}

Debe ser **puro**. Dado un `Msg`, actualiza `self` y devuelve un `Command`
que describe *qué debe hacer el runtime a continuación*. No realice E/S aquí;
reifique la operación como `Command.Async(future)` o `Command.Tick(duration, thunk)`.

### `view` {#view}

Debe ser **pura** y **determinista** respecto a `self`. Se invoca como máximo una vez por
fotograma; no realice mutaciones fuera del `Frame` proporcionado.

### `handle_event` {#handleevent}

Asigna un `Event` de bajo nivel a un `Msg` de alto nivel. Devuelva `None` para ignorar
el evento. Este método también es el lugar adecuado para filtrar los eventos que no le
interesan; por ejemplo, devolver `None` para `Event.Mouse(_)` cuando su aplicación solo
admite teclado.

### `subscriptions` {#subscriptions}

Describe de forma declarativa las fuentes de mensajes que el runtime debe sondear en cada fotograma: temporizadores (`interval`, `every`, `once`) y adaptadores `AppStream<Msg>` personalizados (`sub_from_stream`). El bucle realiza el seguimiento de las suscripciones activas dentro de su cola cooperativa `AppPlan` y las libera automáticamente al salir.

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
| `task(fut)` | `task(FetchUsersTask.new(url))` (`fut: F where F: AppFuture<Msg>`) |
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
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Modelo de ejecución {#execution-model}

Tanto `run(model)` como `run_async(model)` impulsan el mismo `run_loop(model)` cooperativo (`core/term/app/app.vr`). El bucle inicializa una cola activa `List<AppPlan<M.Msg>>` con `model.init()` y `model.subscriptions()`, y luego repite:

```mermaid
flowchart LR
    R[Renderizar fotograma] --> S["Avanzar AppPlans<br/>≤64 pasos / plan"]
    S --> U["model.update → encolar AppPlan"]
    U --> P["Sondeo de eventos<br/>presupuesto de 16 ms"]
    P --> R
    P --> E["handle_event → update"]
    E --> S
```

Cada `AppPlan` activo se sondea con `noop_context()` hasta 64 pasos por tick (evitando que una inundación de mensajes deje sin tiempo al renderizado), y la entrada de terminal se sondea con un presupuesto de fotograma de 16 ms (≈ 60 FPS).

Al salir —por `Command.Quit`, `Ctrl+C`, fin de archivo (EOF) de entrada o un error de E/S de terminal—, el runtime:

1. sale del bucle de ticks y deja de sondear los nodos `AppPlan` activos;
2. invoca `model.on_quit()`;
3. restaura el estado del terminal (sale de la pantalla alternativa, desactiva el modo raw, muestra el cursor);
4. libera los nodos `AppPlan` restantes cuando el bucle retorna y devuelve `IoResult<()>` al llamador.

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
