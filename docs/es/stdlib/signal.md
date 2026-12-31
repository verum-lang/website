---
sidebar_position: 3
title: signal
description: Flujos asíncronos de señales con coalescencia, disposiciones de proceso y guardas con ámbito para señales en Linux y macOS.
status: partial
status_detail: "core-tests/signal cuenta con cobertura parcial de intérprete sobre variantes Signal y números de señal POSIX; los flujos asíncronos de señales y los guardas de proceso se ejercitan en la suite de conformidad del lenguaje."
locale: "es"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/es/docs/stdlib/signal"
---

# `core.signal` — Manejo de señales del sistema operativo {#core-signal-os-signal-handling}

El manejo de señales de proceso en Verum se estructura en tres capas que abarcan el Anillo 3 (`core.sys.signal` y `core.signal`) y el Anillo 5 (`core.shell.signal`). En Linux y macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`), `core.signal` ofrece suscripciones asíncronas con coalescencia de señales respaldadas por observadores del núcleo propiedad del proceso, mientras que `core.sys.signal` expone identificadores de señal, callbacks síncronos y disposiciones sin procesar.

| Capa | Módulo | Anillo | Plataforma | Caso de uso principal |
|---|---|---|---|---|
| **Disposiciones y callbacks** | `core.sys.signal` | Anillo 3 | Linux, macOS (números de `Signal` también mapeados en Windows) | ADT `Signal`, `SignalFlag`, disposiciones sin procesar (`ignore_signal`, `reset_signal`, `raise_signal`), callbacks automáticos sin captura (`on_signal`) y registros con captura y ámbito (`SignalRegistration`). |
| **Flujos asíncronos con coalescencia** | `core.signal` | Anillo 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Esperas asíncronas de un solo uso (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) y `SignalStream` multiseñal (`AsyncIterator`). |
| **Guardas RAII de shell** | `core.shell.signal` | Anillo 5 | Linux, macOS | Envoltorios de CLI y scripts: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

```mermaid
flowchart LR
    K["Observador del núcleo<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## Cómo elegir una API de manejo de señales {#choosing-a-signal-api}

| Necesidad | API | Plataforma / ciclo de vida |
| --- | --- | --- |
| Coordinar un apagado ordenado o una recarga en servidores asíncronos (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux y macOS; flujos asíncronos con coalescencia respaldados por observadores del núcleo |
| Manejador con captura despachado de forma determinista en un hilo elegido | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux y macOS; registro con ámbito y sondeo explícito |
| Indicador sin captura de alcance global para el proceso o callback ligero | `core.sys.signal.on_signal` + `SignalFlag` | Sobrecarga mínima; indicador atómico activado desde el contexto de la señal |
| Ignorar o restaurar la disposición predeterminada del núcleo para una señal (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Control directo de la disposición del proceso |
| Capturas (*traps*) con ámbito para CLI / scripts con restauración automática al salir | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux y macOS; guarda RAII `@must_consume` `affine` |

---

## Inicio rápido {#quick-start}

### Metadatos puros de señales y estado de `SignalFlag` (ejecutable sin señales del SO) {#pure-signal-helpers}

```verum
mount core.sys.signal.{Signal, SignalFlag};

fn main() {
    let sig = Signal.Term;
    assert_eq(sig.name(), "SIGTERM");
    assert(sig.is_catchable());
    assert(!Signal.Kill.is_catchable());

    let flag = SignalFlag.new();
    assert(!flag.is_set());
    flag.set();
    assert(flag.take());
    assert(!flag.is_set());
    print(f"signal ok: {sig.name()} ({sig.to_raw()})\n");
}
```

### Apagado ordenado del servidor con `select` y `CancellationToken` {#graceful-server-shutdown-with-select-and-cancellationtoken}

Combine `shutdown_signals()` con `CancellationTokenSource` de `core.async.cancellation` para que `SIGINT`, `SIGTERM` o `SIGHUP` inicien un drenado coordinado entre los trabajadores activos:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Aceptar conexiones o procesar unidades de trabajo hasta la cancelación.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Ignorar SIGPIPE para que los sockets desconectados devuelvan errores en lugar de matar el proceso.
    let _ = ignore_signal(Signal.Pipe);

    let shutdown = CancellationTokenSource.new();
    let worker_token = shutdown.token();

    select {
        result = serve(worker_token).await => {
            match result {
                Result.Ok(()) => print("Server exited normally"),
                Result.Err(msg) => print(f"Server error: {msg}"),
            }
        },
        sig = shutdown_signals().await => {
            let received: Signal = sig?;
            print(f"Received {received.name()}, starting graceful shutdown");
            shutdown.cancel();
        },
    }

    Result.Ok(())
}
```

### Recarga de configuración en vivo ante `SIGHUP` {#live-configuration-reload-on-sighup}

Mantenga abierto un `SignalStream` persistente a lo largo de entregas repetidas para recargar la configuración sin reiniciar el proceso:

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

async fn watch_reloads() -> Result<(), SignalStreamError> {
    let mut stream: SignalStream = signal_stream(&[Signal.Hup, Signal.Term])?;

    while let Maybe.Some(item) = stream.next().await {
        match item? {
            Signal.Hup => {
                print("Reloading configuration after SIGHUP");
                reload_config();
            },
            Signal.Term => {
                print("Stopping reload watcher after SIGTERM");
                break;
            },
            _ => {},
        }
    }

    Result.Ok(())
}
```

---

## Identificadores `Signal` (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal` representa las señales POSIX estándar (con mapeos de eventos de control de consola para `to_raw` y `from_raw` en Windows). Implementa `Debug`, `Display`, `PartialEq`, `Eq`, `Clone` y `Copy`.

### Variantes y números de plataforma {#variants-and-platform-numbers}

| Variante | Nombre POSIX | Linux | macOS | `to_raw()` en Windows | Capturable | Significado |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Sí | Cuelgue de terminal o recarga de configuración |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Sí | Interrupción interactiva (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Sí | Salida desde teclado (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Sí | Instrucción ilegal |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Sí | Aborto del proceso |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Sí | Excepción de coma flotante |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **No** | Terminación incondicional del proceso |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Sí | Referencia a memoria inválida |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Sí | Escritura en tubería o socket sin lectores |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Sí | Temporizador de alarma expirado |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Sí | Petición de terminación ordenada |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Sí | Señal definida por el usuario 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Sí | Señal definida por el usuario 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Sí | Proceso hijo detenido o terminado |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Sí | Continuar un proceso detenido |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **No** | Detención incondicional del proceso |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Sí | Detención de terminal (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Sí | Cambio de tamaño de ventana de terminal |

### Métodos de `Signal` {#signal-methods}

| Método | Firma | Comportamiento |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Devuelve el número de señal sin procesar de la plataforma de destino (`-1` para señales no soportadas en Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Convierte un número de señal de la plataforma de destino en un `Signal`, o `Maybe.None` si no se reconoce (`0`, `2` y `6` se mapean a `Int`, `Term` y `Abort` en Windows). |
| `name` | `pure fn name(&self) -> Text` | Devuelve el nombre POSIX canónico (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). También usado por `Display` y `Debug`. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Devuelve `false` para `Signal.Kill` y `Signal.Stop`, y `true` para todas las demás variantes. |

---

## Espera asíncrona y flujos (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

Todos los elementos de `core.signal` se compilan únicamente cuando se cumple `@cfg(any(target_os = "linux", target_os = "macos"))`.

### Funciones asíncronas de un solo uso {#one-shot-async-functions}

| Función | Firma | Se completa al |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Primera entrega de `Signal.Int` tras la suscripción |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Primera entrega de `Signal.Term` tras la suscripción |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Primera entrega de `Signal.Hup` tras la suscripción |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | Primera entrega de `Signal.Int`, `Signal.Term` o `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | Primera entrega que coincida con cualquier señal de `signals`; devuelve `SignalStreamError.EmptySubscription` para un slice vacío |

### Suscripciones persistentes (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` valida cada señal solicitada antes de instalar cualquier observador del núcleo, deduplica entradas repetidas, refresca cada observador para registrar la época inicial del suscriptor y devuelve un `SignalStream`.

| Método / Impl | Firma | Comportamiento |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Crea un cursor de suscripción independiente sobre los observadores del núcleo propiedad del proceso. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Sondeo no bloqueante. Adquiere el mutex del registro del proceso, drena los observadores del núcleo en orden de cursor *round-robin* y devuelve `Maybe.Some(signal)` o `Maybe.None`. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Sondeo asíncrono. Devuelve `Maybe.None` de inmediato para un flujo vacío; de otro modo sondea `try_next()` y duerme 20 ms de forma asíncrona mientras esté inactivo. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Implementa `core.async.async_iterator.AsyncIterator`, delegando en `SignalStream.next()`. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` implementa `Display` y `Debug`. Los fallos de sondeo y registro nunca sintetizan la entrega de una señal.

| Variante | Causa |
|---|---|
| `Uncatchable(Signal)` | La suscripción solicitó `Signal.Kill` o `Signal.Stop`. Validado por adelantado antes de instalar cualquier observador. |
| `OperatingSystem(Signal, OSError)` | Falló la instalación o el drenado del `SignalWatch` de la plataforma con un error del SO. |
| `Poisoned` | El mutex del registro global de señales del proceso fue envenenado por un pánico mientras estaba bloqueado. |
| `SequenceExhausted(Signal)` | El contador de época de entrega de 64 bits para `Signal` se desbordó; las notificaciones pendientes se entregan antes de que surja este error. |
| `EmptySubscription` | Se llamó a `wait_for(&[])` con un slice de señales vacío. |

### Semántica de entrega y propiedad {#delivery-and-ownership-semantics}

- **Notificaciones con coalescencia:** múltiples entregas del SO entre sondeos avanzan la época una sola vez por cada drenado no vacío del núcleo. `SignalStream` es un flujo de notificaciones, no un contador sin pérdidas de llamadas individuales a `kill(2)`.
- **Cursores independientes:** dos valores `SignalStream` superpuestos suscritos a la misma señal rastrean cada uno su propia época observada. Sondear uno avanza la época compartida sin consumir la notificación pendiente del otro.
- **Sin repetición de entregas previas:** crear un flujo fija su línea base en la época actual, de modo que las señales entregadas antes de `signal_stream(...)` no se reproducen.
- **Equidad *round-robin*:** cada llamada a `try_next()` rota su cursor inicial para que una señal ruidosa no pueda dejar sin servicio a otras señales de la misma suscripción.
- **Observadores durante toda la vida del proceso:** los observadores instalados mediante `core.signal` viven en un registro global del proceso y permanecen instalados incluso después de destruir valores `SignalStream` individuales. Si una petición multiseñal falla a mitad de la instalación en el núcleo, los observadores ya instalados siguen siendo propiedad del registro. Coordine cualquier llamada directa a `ignore_signal`, `reset_signal` o `SignalRegistration.install` con este propietario.

---

## Disposiciones y callbacks síncronos (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Use `core.sys.signal` directamente cuando necesite control de disposición sin procesar, una bandera atómica segura para señales, callbacks automáticos de proceso o un callback con ámbito que capture estado local.

### Funciones libres {#free-functions}

| Función | Firma | Plataforma y comportamiento |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Instala un callback de proceso sin entorno en Linux/macOS. Un trabajador asíncrono en segundo plano (`dispatch_async_worker`) sondea observadores cada 10 ms y ejecuta el manejador una vez por lote coalescido. Volver a registrar reemplaza el callback. Las clausuras que capturan estado devuelven `SignalError.RequiresOwnedRegistration(sig)`. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Instala `SIG_IGN` en Linux/macOS (o actualiza un observador automático activo). Rechaza `Kill` y `Stop`. Se usa habitualmente para `Signal.Pipe`. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Restaura `SIG_DFL` en Linux/macOS (o actualiza un observador automático activo). Rechaza `Kill` y `Stop`. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Envía `sig` al proceso actual mediante `kill(getpid(), signum)`. Retorna antes de que un trabajador automático termine necesariamente de invocar el callback. |

### `SignalFlag` — bandera atómica segura para señales {#signalflag-atomic-signal-safe-flag}

Como `raise_signal` puede retornar antes de que el trabajador de señales en segundo plano ejecute un callback `on_signal`, comunique la finalización desde un manejador al bucle principal mediante `SignalFlag` (respaldado por `AtomicBool` con ordenamiento `Acquire`/`Release`/`AcqRel`; implementa `Debug` y `Display`):

| Método | Firma | Ordenamiento y comportamiento |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Crea una bandera desactivada (`false`). Segura en enlaces `static`. |
| `set` | `fn set(&self)` | Activa la bandera (`Release`). |
| `clear` | `fn clear(&self)` | Limpia la bandera (`Release`). |
| `take` | `fn take(&self) -> Bool` | Lee atómicamente el valor anterior y lo restablece a `false` (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Lee el estado actual de la bandera (`Acquire`). |

```verum
mount core.sys.signal.{Signal, SignalFlag, on_signal};

static STOP_REQUESTED: SignalFlag = SignalFlag.new();

fn mark_stop() {
    STOP_REQUESTED.set();
}

fn run_loop() {
    let _ = on_signal(Signal.Int, mark_stop);
    while !STOP_REQUESTED.is_set() {
        do_unit_of_work();
    }
    print("Exiting after SIGINT");
}
```

### `SignalRegistration` — callbacks con captura y ámbito {#signalregistration-scoped-capturing-callbacks}

En Linux y macOS, `SignalRegistration` es un recurso `affine` que posee tanto el observador de disposición del SO como un callback síncrono `fn()` que **puede capturar datos locales** válidos durante el tiempo de vida del registro:

| Método | Firma | Comportamiento |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Reserva la disposición del SO en exclusiva para `sig` y vincula `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Sustituye por un nuevo callback; cualquier notificación ya pendiente invocará el reemplazo. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Drena el observador en el **hilo invocador**. Devuelve `Result.Ok(true)` tras invocar `handler` una vez para un lote no vacío, o `Result.Ok(false)` cuando está inactivo. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Restaura explícitamente la disposición del SO que estaba activa antes de la instalación. |
| `Drop` | `fn drop(&mut self)` | Restaura automáticamente la disposición anterior cuando el registro se destruye. |

Mientras un `SignalRegistration` está activo, mantiene la propiedad exclusiva de la disposición del SO de esa señal: otros observadores, `ignore_signal` y `reset_signal` no pueden sobrescribirla hasta que `close()` o la destrucción restauren la disposición.

### `SignalError` {#signalerror}

`SignalError` implementa `Debug`, `Display`, `Describable`, `PartialEq` y `Eq`.

| Variante | Causa |
|---|---|
| `Uncatchable(Signal)` | Se intentó manejar, ignorar o restablecer `Signal.Kill` o `Signal.Stop`. |
| `InvalidSignal(Int)` | Número de señal de plataforma no reconocido. |
| `RequiresOwnedRegistration(Signal)` | Se pasó una clausura con captura a `on_signal` o `SignalGuard.install`; use `SignalRegistration.install` en su lugar. |
| `RegistrationFailed(Int)` | Falló la instalación o restauración del observador del núcleo o de `sigaction`, o la disposición ya está reservada en exclusiva. |
| `RaiseFailed(Signal, Int)` | `kill(2)` falló con el código `errno` del SO transportado. |
| `Unsupported(Signal)` | La operación carece de backend en la plataforma de destino (por ejemplo, Windows). |

---

## Guardas RAII de shell (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

Para utilidades CLI y scripts, `core.shell.signal` (Anillo 5) superpone guardas RAII con seguimiento de generación sobre `core.sys.signal`:

| Elemento | Firma | Comportamiento |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Mantiene una generación de registro de señal; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)` y `Drop`. Liberar el guarda actual restaura la disposición anterior del SO; liberar un guarda reemplazado deja activo el manejador más reciente. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Instala un manejador de proceso sin captura (alias de `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Instala un manejador para `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Instala un manejador para `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Instala `handler` para `Signal.Int`, `Signal.Term` y `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Instala `handler` mediante `SignalGuard` durante `body()` y luego libera el guarda (entra en pánico si falla la instalación). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `with_trap` especializado para `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Ignora `sig` durante `body()` y restaura `SIG_DFL` después. |

---

## Limitaciones actuales y estado {#current-limitations-and-status}

:::warning{title="Manejadores con captura en Linux AArch64 autónomo"}
Un binario nativo autónomo (*freestanding*) en Linux AArch64 que instala un manejador `SignalRegistration` con captura falla actualmente en el enlazado porque sus rutas de asignación de clausura y excepciones referencian símbolos de memoria, E/S y almacenamiento local de hilos POSIX. Los manejadores sin captura y las compilaciones con entorno anfitrión (*hosted*) no se ven afectados.
:::

- **Cobertura en Windows:** `Signal.to_raw` y `Signal.from_raw` mapean `Int`, `Term` y `Abort` en Windows, pero `core.signal` y las APIs de callback/disposición de `core.sys.signal` solo tienen backends en Linux y macOS (`SignalError.Unsupported` en otros destinos).
- **Propiedad exclusiva de disposición:** solo un observador del núcleo (el registro global de `core.signal`, `on_signal` o un `SignalRegistration`) puede reservar a la vez la disposición del SO de una señal dada.

| Módulo | Estado | Suite de pruebas |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## Véase también {#see-also}

- **[`core.sys`](/es/docs/stdlib/sys)** — capas de llamadas al sistema de plataforma, `OSError` e internos de `SignalWatch`.
- **[`core.async`](/es/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken` y temporizadores.
- **[`core.shell`](/es/docs/stdlib/shell)** — auxiliares de scripting y `core.shell.signal`.
- **[`core.sync`](/es/docs/stdlib/sync)** — primitivas atómicas que respaldan `SignalFlag` y `DeliveryEpoch`.
- **[`core.runtime`](/es/docs/stdlib/runtime)** — grupo de trabajadores que impulsa los callbacks automáticos de señales.
