---
sidebar_position: 1
title: Comandos asíncronos y suscripciones
description: Operación asíncrona al estilo Verum — reificada, cancelable, asíncrona.
locale: "es"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/es/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Guía sobre Command y Subscription en core.term.app; core-tests/term/app/command es stable, mientras que las suscripciones y la ejecución completa del bucle de eventos siguen unverified en INVENTORY.md."
---

# Comandos asíncronos y suscripciones {#async-commands-subscriptions}

La dualidad `Command` / `Subscription` es la forma en que una aplicación TUI mantiene puro a `update`
mientras realiza trabajo real: red, disco, temporizadores, flujos (*streams*). Esta página es
una guía práctica; para consultar los tipos en sí, vea [el patrón Elm](../concepts/elm-pattern.md).

## En resumen {#tl-dr}

| Qué quiere hacer… | Use esto |
|---|---|
| Ejecutar un thunk síncrono y convertir su retorno en un `Msg` | `perform(thunk)` |
| Lanzar un futuro asíncrono y entregar su resultado como un `Msg` | `task(future)` |
| Varios comandos en paralelo | `batch([c1, c2, c3])` |
| Varios comandos en secuencia | `sequence([c1, c2, c3])` |
| Temporizador de disparo único → Msg tras `d` | `tick(d, \|\| Msg.Timeout)` |
| Tick periódico | `interval(d, \|\| Msg.Tick)` |
| Tick con marca de tiempo | `every(d, \|t\| Msg.Clock(t))` |
| Recibir desde un `Heap<dyn Stream<Item = Msg>>` propio | `sub_from_stream(stream)` |
| Salir | `quit()` |

Todo el trabajo asíncrono observa el `CancellationToken` global de la aplicación: cuando el
usuario sale, todos los futuros activos reciben la notificación y se detienen limpiamente.

## Ejemplo: obtener datos {#example-fetch-data}

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Ambos se ejecutan concurrentemente; el bucle drena mensajes por turnos (*round-robin*).

## Cancelación {#cancellation}

Todas las tareas lanzadas desde `Command.Async`, `Command.Tick` y cada variante
de `Subscription` observan el `CancellationToken` de la aplicación. Al salir:

1. El bucle termina (devuelve `Ok(())` o el error correspondiente).
2. `cancel_src.cancel()` cambia el estado del token.
3. Cada tarea en ejecución comprueba `token.is_cancelled()` y retorna anticipadamente.
4. Sus clones de `Sender<Msg>` se liberan, cerrando el canal.
5. Se ejecuta `model.on_quit()` y se restaura el terminal.

Raramente necesitará escribir lógica explícita de cancelación; todo viene conectado de serie.
Si está haciendo algo excepcional (por ejemplo, mantener abierta una conexión TCP
tras salir de la interfaz), lance su propia tarea con `core.async.spawn` fuera
del sistema de `Command`.

## Contrapresión {#backpressure}

El canal de mensajes no está acotado. Un flujo que produzca más rápido de lo que el
bucle puede procesar en `update` hará crecer el búfer del canal hasta generar presión de memoria.
Dos soluciones:

1. **Limitar o amortiguar (*throttle / debounce*) en el origen.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Para ver el tipo de flujo aceptado por la suscripción, consulte [Contrapresión](../concepts/event-loop.md#backpressure).
2. **Descartar duplicados en `update`.** Si el `Msg` más reciente reemplaza a los
   anteriores, simplemente descarte la transición de estado obsoleta.

## Pruebas de comandos asíncronos {#testing-async-commands}

Como `Command` es un *valor* y no una operación ejecutada al instante, puede inspeccionarlo:

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Recurra a una prueba de integración con un runtime real cuando quiera ejercitar
la ruta completa.
