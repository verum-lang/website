---
sidebar_position: 1
title: Comandos asíncronos y suscripciones
description: Operación asíncrona al estilo Verum — reificada, cancelable, asíncrona.
locale: "es"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/es/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Guía sobre Command y Subscription en core.term.app; core-tests/term/app/command es stable y core-tests/term/app/subscription cuenta con cobertura parcial bajo el intérprete (fábricas y sondeo de AppStream), mientras que la ejecución del bucle de eventos en un TTY activo y la paridad AOT nativa se siguen por separado."
---

# Comandos asíncronos y suscripciones {#async-commands-subscriptions}

La dualidad `Command` / `Subscription` es la forma en que una aplicación TUI mantiene puro a `update`
mientras realiza trabajo real: red, disco, temporizadores, flujos (*streams*). Esta página es
una guía práctica; para consultar los tipos en sí, vea [el patrón Elm](../concepts/elm-pattern.md).

## Inicio rápido {#quick-start}

Componga comandos en paralelo (`batch`) y en serie (`sequence`) junto con suscripciones de temporizador (`interval`, `once`, `sub_batch`):

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## En resumen {#tl-dr}

| Qué quiere hacer… | Use esto |
|---|---|
| Ejecutar un thunk síncrono y convertir su retorno en un `Msg` | `perform(thunk)` |
| Lanzar una tarea `AppFuture<Msg>` y entregar su resultado como un `Msg` | `task(app_future)` |
| Varios comandos en paralelo | `batch([c1, c2, c3])` |
| Varios comandos en secuencia | `sequence([c1, c2, c3])` |
| Temporizador de disparo único → Msg tras `d` | `tick(d, \|\| Msg.Timeout)` |
| Tick periódico | `interval(d, \|\| Msg.Tick)` |
| Tick con marca de tiempo | `every(d, \|t\| Msg.Clock(t))` |
| Recibir desde un `Heap<dyn AppStream<Msg>>` propio | `sub_from_stream(stream)` |
| Salir | `quit()` |

El bucle de aplicación (`run` y `run_async` en `core.term.app`) ejecuta
comandos y suscripciones de forma cooperativa en una única cola `AppPlan` sondeada con
`noop_context()` en cada fotograma (hasta 64 pasos por plan por tick). Cuando
el modelo emite `Command.Quit` o el usuario pulsa `Ctrl+C`, el bucle sale y
deja de sondear los planes activos, invoca `model.on_quit()`, restaura el
terminal y libera los `AppPlan` restantes cuando el bucle retorna.

## Ejemplo: obtener datos {#example-fetch-data}

`task(fut)` acepta cualquier tipo que implemente `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`), no un bloque `async { ... }` sin más (no existe una implementación general de `Future` a `AppFuture`):

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` lanza la primera obtención de datos.
* `update` ante `Load` inicia otra obtención.
* `Loaded(Ok|Err)` registra el resultado. No hay `.await` en `update`: solo construcción
  de valores.

## Ejemplo: un reloj {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* muestra self.time */ }
}
```

## Ejemplo: combinar temporizador y flujo {#example-combining-timer-stream}

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Ambos avanzan cooperativamente dentro de la cola activa `AppPlan` en cada fotograma.

## Cancelación y cierre {#cancellation}

Dado que `run` / `run_async` poseen directamente cada `AppPlan` activo en el bucle de la interfaz (sin lanzar tareas en segundo plano desacopladas ni un canal MPSC), el cierre es determinista:

1. `Command.Quit`, `Ctrl+C`, un fin de archivo (EOF) de entrada o un error de E/S de terminal salen del bucle y dejan de sondear los `AppPlan` activos.
2. Se ejecuta `model.on_quit()`.
3. `terminal.restore()` abandona el modo raw y restaura la pantalla.
4. Los `AppPlan` restantes —incluidos los nodos pendientes `AppFuture`, `Tick` y `Subscription`— se liberan cuando el bucle retorna.

Si necesita E/S en segundo plano no bloqueante (como peticiones de red que no deben detener el tick de la interfaz), ejecute su propia tarea con `core.async.spawn` comunicándose a través de un canal acotado y sondee `try_recv()` dentro de un adaptador `AppFuture` o `AppStream`.

## Contrapresión {#backpressure}

Cada `AppPlan` activo avanza como máximo **64 veces por fotograma**, de modo que un `AppStream` que produzca rápido no pueda dejar sin tiempo al renderizado ni a la entrada de teclado. Aun así, mantenga acotadas sus implementaciones de `AppStream`:

1. **Limite o agrupe dentro del adaptador `AppStream`** (o lea desde un canal acotado) para que `poll_msg_next` devuelva `Poll.Pending` una vez agotado el presupuesto del fotograma actual.
   Para más detalles sobre el bucle de sondeo cooperativo, consulte [Contrapresión](../concepts/event-loop.md#backpressure).
2. **Descarte duplicados en `update`.** Si el `Msg` más reciente reemplaza a los anteriores, sobrescriba directamente el estado pendiente.

## Pruebas de comandos asíncronos {#testing-async-commands}

Como `Command` es un *valor* y no una operación ejecutada al instante, puede inspeccionarlo:

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Recurra a una prueba de integración con un runtime real cuando quiera ejercitar
la ruta completa.
