---
title: signal
description: Suscripción a señales de proceso en Linux y macOS
status: partial
locale: "es"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/es/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

En Linux y macOS, use `core.signal` para esperar una señal de proceso o mantener una suscripción abierta a lo largo de varias entregas. Los nombres de las señales provienen de `core.sys.signal.Signal`.

## Esperar una señal {#wait-for-one-signal}

| Función | Resultado exitoso |
| --- | --- |
| `ctrl_c()` | `()` tras `Signal.Int` |
| `terminate()` | `()` tras `Signal.Term` |
| `hup()` | `()` tras `Signal.Hup` |
| `shutdown_signals()` | La primera señal observada entre `Signal.Int`, `Signal.Term` o `Signal.Hup` |
| `wait_for(signals)` | Una señal del slice proporcionado |

Cada función es asíncrona y devuelve un `Result` con tipo de error `SignalStreamError` (`Result<(), SignalStreamError>` para `ctrl_c`, `terminate` y `hup`; `Result<Signal, SignalStreamError>` para `shutdown_signals` y `wait_for`). `wait_for` devuelve `SignalStreamError.EmptySubscription` para un slice vacío.

## Mantener una suscripción abierta {#keep-a-subscription-open}

`signal_stream(signals)` registra las señales solicitadas y devuelve `Result<SignalStream, SignalStreamError>`. Una aplicación de terminal puede suscribirse una vez a los cambios de tamaño de ventana y mantener el flujo junto con sus otras entradas.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` devuelve `Result.Ok(Maybe.Some(signal))` cuando hay una notificación pendiente o `Result.Ok(Maybe.None)` cuando no hay ninguna. Adquiere el bloqueo del registro y retorna sin esperar una entrega.
- `stream.next().await` devuelve `Maybe.Some(Result.Ok(signal))` al producirse una entrega y `Maybe.Some(Result.Err(error))` ante un fallo de sondeo. Un flujo vacío devuelve `Maybe.None` de inmediato. Un flujo activo vuelve a sondear tras una espera asíncrona de 20 ms cuando no hay nada pendiente.
- `SignalStream` implementa `AsyncIterator` con tipo de elemento `Result<Signal, SignalStreamError>`.

Cada suscripción comienza en el estado de entrega actual. Dos suscripciones superpuestas pueden observar ambas una entrega posterior, y sondear una deja disponible la notificación de la otra. Repetir una señal en la entrada crea una sola suscripción a esa señal. Múltiples entregas pueden fusionarse en una sola notificación.

## Registro y errores {#registration-and-errors}

El proceso conserva cada vigilancia del núcleo durante todo su tiempo de vida, incluso después de que se descarten los flujos individuales. Coordine cualquier cambio directo en la disposición de la misma señal con ese propietario. Si el registro de un conjunto falla a mitad de camino, los registros que ya tuvieron éxito permanecen bajo propiedad del proceso.

`SignalStreamError.Uncatchable(signal)` identifica `Signal.Kill` o `Signal.Stop`. `SignalStreamError.OperatingSystem(signal, error)` conserva un error de plataforma al registrar o sondear la vigilancia. `SignalStreamError.Poisoned` informa un bloqueo de registro envenenado. `SignalStreamError.SequenceExhausted(signal)` informa el agotamiento de la secuencia de notificaciones para esa señal.

## Devoluciones de llamada automáticas {#automatic-callbacks}

En macOS y Linux, `core.sys.signal.on_signal(signal, handler)` registra una función síncrona `fn()` sin capturas. Un trabajador del entorno de ejecución recibe notificaciones del sistema operativo e invoca la función de retorno (*callback*) actual. El proceso puede recibir varias instancias de una señal antes de que se ejecute el trabajador. La función de retorno se ejecuta una vez para ese lote. Un registro posterior reemplaza la función de retorno para futuras entregas.

`raise_signal` puede retornar antes de que el trabajador invoque la función de retorno. Un llamador que necesite observar la finalización puede esperar un contador atómico o un `core.sys.signal.SignalFlag` (`set()`, `clear()`, `take()`, `is_set()`) actualizado por el manejador.

`core.shell.signal.SignalGuard.install(signal, handler)` asocia la función de retorno a una guarda. Liberar la guarda actual restaura la disposición anterior del sistema operativo. Liberar una guarda anterior deja activo su reemplazo. Una función de retorno que captura datos devuelve `SignalError.RequiresOwnedRegistration(signal)` desde `on_signal`. Use un registro con ámbito (*scoped registration*) para controlar dónde y cuándo se ejecuta dicha función de retorno.

## Entrega de devoluciones de llamada con ámbito {#scoped-callback-delivery}

En macOS y Linux, `core.sys.signal.SignalRegistration.install(signal, handler)` adquiere una vigilancia y almacena una función síncrona `fn()` en un registro `affine`. El manejador puede capturar datos que permanezcan válidos durante la vida del registro. Llame a `dispatch_pending()` en el hilo que debe ejecutar el manejador. Devuelve `Result.Ok(true)` después de una invocación para un lote no vacío de señales, o `Result.Ok(false)` cuando la vigilancia está inactiva.

`registration.replace(handler)` devuelve el registro con su nueva función de retorno. La nueva función de retorno recibe cualquier notificación pendiente. `close()` (o descartar el registro) restaura la disposición anterior. Un registro con ámbito impide que otras vigilancias y las operaciones de bajo nivel `ignore_signal` y `reset_signal` cambien su disposición. Sin una vigilancia activa, `ignore_signal` instala la acción de ignorar del sistema operativo y `reset_signal` restablece su acción predeterminada. Ambas rechazan `Signal.Kill` y `Signal.Stop`.

Una aplicación nativa independiente (*freestanding*) para Linux AArch64 que instala un manejador con capturas actualmente se detiene en tiempo de enlace. Sus rutas de asignación y excepción referencian funciones de memoria y E/S y la API de almacenamiento local de hilos de POSIX.
