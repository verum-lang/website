---
sidebar_position: 16
title: Manejo de errores
description: "Documentación de Verum: Manejo de errores."
locale: "es"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/es/docs/language/error-handling"
---

# Manejo de errores {#error-handling}

Verum cuenta con una defensa de cinco niveles para los errores:

1. **Prevenir con tipos** — los refinamientos hacen que clases enteras de errores sean irrepresentables.
2. **Verificación estática** — SMT demuestra obligaciones antes del tiempo de ejecución.
3. **Manejo explícito** — `Result<T, E>` y `Maybe<T>` son valores.
4. **Tolerancia a fallos** — supervisión, reinicio, interruptores automáticos (*circuit breakers*).
5. **Contención de pánico** — `panic` como último recurso, aislado.

## `Result<T, E>` {#result}

El tipo canónico de error:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Propagación con `?` {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // en Err, retorno anticipado
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` desenvuelve `Result.Ok` o `Maybe.Some`. Fuera de un bloque `try` dentro
del mismo invocable, un fallo retorna anticipadamente desde la función o
clausura que lo encierra más de cerca. Su tipo de retorno selecciona la
conversión `FromResidual`. Un campo de registro, argumento de función o
variable local anotada puede suministrar un tipo esperado para una expresión;
eso no cambia esa frontera de retorno.

Una restricción de *callback* como `F: fn(Int) -> Result<Int, E>` suministra el
tipo de error `E` de la clausura a partir de la llamada seleccionada. Un
*callback* anidado propaga `?` a través de su propio tipo de resultado.

Una función genérica con nombre también puede suministrar la operación de
recuperación. Dado `value: Result<T, ParseError>`, pasar
`recover<X>(ParseError) -> Result<X, FrameError>` a `value.or_else(recover)`
selecciona `X = T` y produce `Result<T, FrameError>`. Cada parámetro de tipo de
la función con nombre debe quedar determinado por la llamada.

Cuando el operando y el tipo de retorno usan tipos de error distintos,
`Result<_, F>` se propaga hacia `Result<_, E>` mediante `E.from(error)` con la
restricción `E: From<F>`. Propagar `Maybe.None` hacia un `Result` requiere
`E: Default` y devuelve `Result.Err(E.default())`. A la inversa, propagar un
`Result.Err` hacia `Maybe` devuelve `Maybe.None` y descarta el error. Usa
`ok_or` u `ok_or_else` antes de `?` cuando un valor ausente necesite un error
específico.

Consulta [la tabla de conversiones de la biblioteca estándar](/es/docs/stdlib/base#controlflow-and-try)
para los contratos de `Try` y `FromResidual`.

### Recolección y partición de resultados {#collecting-and-partitioning-results}

`collect_results` devuelve los valores exitosos en orden y se detiene en cuanto
ve un error. `partition_results` consume toda la entrada y conserva el orden
original dentro de cada una de sus dos listas de salida.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Las fuentes perezosas personalizadas implementan `core.base.iterator.ConsumingIterator`.
Declara su `Item` como `Result<T, E>`. Cada llamada a
`into_next(self) -> Maybe<(Self.Item, Self)>` consume el cursor actual. Devuelve
`Maybe.Some((item, next_cursor))` para un elemento y `Maybe.None` al final. Esto
permite que un recolector retenga cada elemento mientras avanza o descarta el
resto del cursor. Una referencia devuelta debe tener un referente que sobreviva
al cursor consumido. El método opcional `remaining_lower_bound` proporciona una
sugerencia de capacidad y por defecto devuelve cero.

## `throws` {#throws}

Algunas funciones declaran una frontera de error tipada:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // puede lanzar ParseError
    resolve(text_addr)?                    // puede lanzar DnsError
}
```

- `throws(E)` declara los tipos de error previstos que pueden lanzarse. Un
  `throw` fuera de `try/recover` con una declaración `throws` faltante o
  incompatible actualmente produce una advertencia. Esta anotación no
  establece que todos los fallos estén manejados.
- `throw ErrorValue` construye y propaga.
- Múltiples tipos de error se escriben `throws(A | B | C)`: el compilador
  sintetiza el tipo suma.

## `try` / `recover` / `finally` {#try-recover-finally}

Manejo estructurado de errores:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — bloque que puede lanzar un error.
- `recover` — coincidencia de patrones sobre el error.
- `finally` — siempre se ejecuta (éxito, fallo o retorno anticipado).

Una variante al estilo clausura:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Cada manejador de recuperación es dueño de los enlaces de su patrón. Están
disponibles en la guarda y el cuerpo de ese manejador, y no están disponibles en
manejadores hermanos ni después de `recover`. Una guarda debe tener tipo `Bool`,
tanto si el tipo de la expresión circundante se infiere como si está anotado. Un
manejador puede sombrear un enlace exterior sin reemplazarlo cuando el manejador
termina.

Cuando una excepción sale de un ámbito, la limpieza retira a los propietarios
vivos antes de que el manejador circundante reciba la excepción. Si un destructor
síncrono `Drop.drop` lanza un `throw` explícito durante una salida ordinaria de
ámbito — ya sea un valor escalar o un registro de propiedad única, incluidos los
destinos `Heap<T>` y los elementos hermanos de tuplas — el valor lanzado se
preserva a través de `try ... recover` tanto en imágenes VBC fuente como
serializadas, de forma distinta a los paquetes `PanicInfo` del entorno de
ejecución producidos por `panic(...)`. Las variables locales propias transferidas
a `throw` y los enlaces propios capturados por `recover` se destruyen limpiamente
una sola vez. Si un método `Drop` lanza mientras una excepción anterior ya está
en desenrollado, el entorno de ejecución informa el fallo secundario por la salida
de error estándar, continúa la limpieza y entrega la excepción original a `recover`.


### Invocables anidados y recuperación {#nested-callables-and-recovery}

Dentro de un bloque `try`, `?` dirige un fallo al manejador de recuperación de
ese invocable. Una función o clausura anidada tiene su propio ámbito de
recuperación: declarar una clausura dentro de un `try` exterior no hace que el
`recover` exterior maneje el propio `?` de la clausura. Sin un `try` local, una
clausura que devuelve `Result` devuelve su error a su llamador, incluso cuando
se invoca después de que el `try` circundante haya terminado.

Un `try` dentro de la clausura maneja los fallos localmente. El invocable
circundante conserva su propio manejador para las expresiones posteriores. Si el
llamador aplica `?` al `Result` devuelto por la clausura dentro de su propio
`try`, esa propagación independiente utiliza el manejador de recuperación del
llamador.

## Prevención de errores con refinamientos {#preventing-errors-with-refinements}

Los tipos de refinamiento vuelven inalcanzables categorías enteras de errores:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

No existe ningún caso `Err(DivByZero)` porque `b` no puede ser cero: es un
error de tipos llamar a `divide` con un `b` que pudiera serlo.

## Supervisión {#supervision}

Para sistemas concurrentes de larga duración, `SupervisorHandle` (que implementa
el protocolo `Supervisor` en `core.runtime.supervisor`) supervisa y reinicia
las tareas hijas fallidas según una `SupervisionStrategy`:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` acepta una fábrica de futuros (`fn() -> F`) para que el supervisor
pueda construir un futuro nuevo en cada reinicio, emparejada con un `ChildSpec`
configurado con una `SupervisorRestartStrategy` (`Permanent`, `Transient` o
`Temporary`). Llama a `sup.shutdown().await` para detener limpiamente el
supervisor y todas las tareas hijas supervisadas.

Estrategias de supervisión (`SupervisionStrategy`):
- `OneForOne` — reiniciar únicamente la hija fallida, dejando ejecutándose a sus hermanas.
- `OneForAll` — reiniciar la hija fallida y a todas sus hermanas.
- `RestForOne` — reiniciar la hija fallida y a todas las hijas iniciadas después de ella.

## Interruptores automáticos (*circuit breakers*) {#circuit-breakers}

Para dependencias aguas abajo inestables:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// El interruptor no envuelve clausuras directamente: comprueba la disponibilidad antes de la llamada.
// Responde si una llamada está permitida y se le informa cómo resultó la llamada.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` es lo mismo con los valores anteriores. Tras
`failure_threshold` fallos consecutivos el interruptor se abre; `is_call_allowed`
responde `false` hasta que hayan pasado `reset_timeout_ms`, y luego admite
`half_open_max_calls` sondas antes de volver a cerrarse.

Mantener la decisión y el informe separados es deliberado: el interruptor nunca
posee el futuro, por lo que funciona igual para una llamada asíncrona, una
bloqueante o un lote que tú mismo contabilices.

## Reintentos {#retries}

Pasa la política por referencia mutable y suministra una función que cree un
futuro por intento. El futuro devuelve el valor o el error de ese intento.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` y `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` entra en pánico si `cond` es falso (o se elimina en
  compilaciones *release* con `@cfg(release)` + prueba `@verify(static)`).
- `panic(msg)` desenrolla la tarea actual. En un contexto supervisado, el
  supervisor decide cómo responder. Fuera de un supervisor, `panic` aborta el
  proceso.

`unreachable()` y `todo()` son pánicos con semántica convencional.

## No uses `panic` para flujo de control {#don-t-use-panic-for-control-flow}

Los pánicos son para «esto nunca debería ocurrir». Usa `Result` / `Maybe` para
«esto podría no tener éxito».

## Errores y `Drop` {#errors-and-drop}

Trata `Drop.drop` como limpieza infalible en el diseño de APIs. Aunque un `throw`
explícito lanzado durante una destrucción síncrona ordinaria se propaga al
manejador `recover` circundante (y un fallo secundario del destructor durante el
desenrollado se informa por la salida de error estándar manteniendo como primaria
la excepción original), la limpieza que pueda fallar legítimamente debe exponer un
método falible `close()` que devuelva `Result` para que quien llama maneje los
errores explícitamente.

## Ejemplo resuelto — composición de las cinco capas {#worked-example-composing-the-five-layers}

Un cliente resiliente para un servicio remoto inestable toca cada capa en el
orden correcto:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // El reintento es una función LIBRE que recibe una configuración, no un
        // método sobre un objeto `retry`: `execute_with_retry_config(f, config)`
        // en `core.async.spawn_with`. Devuelve tras `max_retries`, de modo que
        // EL AGOTAMIENTO ES EL `Err` — no existe un predicado `retry.exhausted()`
        // que consultar, y los reintentos ocurren dentro.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Capa por capa:

1. **Prevenir** — `events: NonEmpty<Event>` elimina el caso límite de lote
   vacío en la frontera de llamada.
2. **Verificar** — el presupuesto de reintentos se transporta en `RetryConfig`
   para que el compilador sepa que la rama solo es alcanzable tras agotar el
   presupuesto de reintentos.
3. **Manejar** — `Result` se encadena explícitamente, sin atajos con `?` que
   ocultarían la señal de circuito abierto.
4. **Tolerar** — `CircuitBreaker` y `RetryConfig` se componen; un supervisor
   por encima de esta función la reiniciaría ante un `panic`.
5. **Contener** — sin `panic` en ningún lugar; el llamador siempre recibe un
   `Error` tipado.

Consulta **[Recetario → resiliencia](/es/docs/cookbook/resilience)** para el
cableado del árbol de supervisión alrededor de esta función.

## Véase también {#see-also}

- **[Funciones](/es/docs/language/functions)** — `throws`, `ensures`,
  `requires`.
- **[Stdlib → base](/es/docs/stdlib/base)** — `Result`, `Maybe`, tipos de
  error.
- **[Verificación → contratos](/es/docs/verification/contracts)** — cómo los
  contratos convierten los errores en obligaciones en tiempo de compilación.
- **[Recetario → resiliencia](/es/docs/cookbook/resilience)** — reintentos +
  interruptor automático + supervisión en un *pipeline* completo.
- **[Asincronía y concurrencia](/es/docs/language/async-concurrency)** —
  cómo interactúan la concurrencia estructurada y la cancelación con el flujo
  de errores.
