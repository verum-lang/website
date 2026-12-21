---
title: Fundamentos de async / await
description: Llamadas async inmediatas, futuros explícitos, tareas lanzadas con spawn y manejo correcto de su finalización.
locale: "es"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/es/docs/cookbook/async-basics"
---

# Fundamentos de async / await {#async-await-basics}

La implementación actual tiene rutas de finalización distintas para las llamadas `async fn`,
los valores explícitos que implementan `Future` y las tareas creadas con
`spawn`. Las limitaciones siguientes importan al componerlas. Para la sintaxis, consulta
[Asincronía y concurrencia](/es/docs/language/async-concurrency).

## Una `async fn` {#an-async-fn}

**Limitación de la implementación actual:** llamar a una `async fn` ejecuta su
cuerpo de forma inmediata (eager) y devuelve su resultado. El descenso (lowering) no crea un
futuro suspendido que espere a `.await` para arrancar. El modificador `async`
permite puntos de espera dentro de la función; no retrasa los efectos
secundarios de la llamada.

Un bloque `spawn` coloca la operación en una tarea hija. Esperar con `.await` sobre el
manejador de tarea de la palabra clave recupera el resultado de esa tarea:

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

Salida esperada:

```text
before call
double ran
after call
double ran
async-basics: ok
```

La primera llamada a `double` se ejecuta antes de imprimir `after call`. La segunda
se ejecuta dentro del bloque lanzado con `spawn`. `.await` sobre una llamada async directa es un punto
de cesión alrededor de un valor calculado de forma inmediata; `.await` sobre el manejador de la palabra clave
espera a la tarea hija. Consulta la
[semántica de llamadas async](/es/docs/language/async-concurrency#async-functions)
y el [manejador de await de la palabra clave](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs).

## Impulsar un futuro explícito {#driving-an-explicit-future}

Un futuro explícito implementa `core.async.future.Future`. Su método `poll`
devuelve `Poll.Pending` mientras queda trabajo y `Poll.Ready(output)`
cuando finaliza. `.await` produce el tipo asociado `Output`; esa
salida puede ser a su vez un `Result`.

Esto es distinto de asignar el resultado de una llamada async inmediata a una
variable. Añadir una anotación de protocolo `Future` no difiere una llamada
`async fn` inmediata.

`block_on` (`core.async.executor.block_on`) es una API de ejecutor para un futuro
explícito. No le pases un resultado async ya calculado esperando que el ejecutor
ejecute sus efectos secundarios previos. Consulta las
[limitaciones del ejecutor](/es/docs/stdlib/async#localexecutor) antes de elegir
esa ruta; `block_on` y las API explícitas del ejecutor no tienen la misma
cobertura validada que el ejemplo con la palabra clave de arriba.

## Resultados de tareas y errores de unión {#task-results-and-join-errors}

La implementación actual expone dos rutas de finalización diferentes:

| Valor que se espera con `.await` | Valor de finalización |
|---|---|
| Un manejador inferido a partir de la palabra clave `spawn` | El resultado `T` del cuerpo de la tarea en la ruta actual de la palabra clave. Si el cuerpo devuelve `Result<T, E>`, ese es el resultado que recibes. |
| La biblioteca `core.async.task.JoinHandle<T>` mediante su implementación declarada de `Future` | `Result<T, JoinError>`. Si `T` ya es `Result<Value, WorkError>`, la finalización tiene dos capas de `Result`. |

La función de biblioteca `core.async.task.spawn(future)` planifica el valor
`Future + Send` suministrado en el `AsyncRuntime` activo (`current_runtime()`) y
devuelve `JoinHandle<F.Output>`. Llamar a `core.async.task.spawn` fuera de un
`AsyncRuntime` activo entra en pánico explícitamente. En contraste, el ejemplo
ejecutable de arriba usa la palabra clave `spawn { ... }`, que se ejecuta en la
ruta de tareas de palabra clave del compilador y devuelve `T` directamente.

Para el contrato de biblioteca `JoinHandle<T>`, `Result.Ok(Result.Ok(value))` es
éxito de aplicación, `Result.Ok(Result.Err(error))` es rechazo de aplicación y
`Result.Err(JoinError.Cancelled)` o `Result.Err(JoinError.Panicked)` es un fallo
de unión. Las dos variantes de `JoinError` no tienen carga útil. Su método de
cancelación es `cancel()`.

**Limitación conocida:** la representación de tarea de la palabra clave y el
registro `JoinHandle<T>` de la biblioteca no son intercambiables. Anotaciones explícitas, campos de registro y
envoltorios genéricos importados pueden seleccionar una ruta de comprobación o de await distinta.
No añadas una anotación de manejador de biblioteca a una tarea de palabra clave para obtener
cancelación o una capa extra de error. En particular, no está establecido que el fallo
de una tarea de palabra clave llegue como `JoinError` simplemente porque esa
variante esté declarada en la biblioteca. La distinción es visible en las
[reglas de await del verificador](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs),
el [descenso de await](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)
y la [implementación de tareas de la biblioteca](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).

Los manejadores de palabra clave pueden recogerse en una lista inferida, como una inicializada
con `let mut pending = List.new()`. Conserva el tipo de manejador inferido en lugar
de anotar la colección con el registro no relacionado de la biblioteca.

Al recoger resultados de tareas, consume cada manejador una vez. Si tu operación
debe terminar todas las tareas hijas antes de confirmar datos, conserva los fallos mientras
unes las hijas restantes y luego decide si confirmas. Volver
al primer error de aplicación no garantiza que las tareas hermanas hayan
terminado. Los ejemplos que solo muestran el caso de éxito no garantizan la limpieza ante
pánico o cancelación; valida esas rutas en el modo de ejecución que despliegues.

## Tiempos límite y cancelación {#timeouts-and-cancellation}

Los argumentos se evalúan antes de que una función los reciba. Pasar una
llamada async inmediata a `timeout`, `join` u otro combinador de futuros no
vuelve perezosa esa llamada. Usa un futuro explícito o la forma de operación
diferida documentada de la API cuando el límite deba rodear la operación.
Incluso una llamada bloqueante diferida necesita un mecanismo de interrupción o
sondeo cooperativo para que un tiempo límite detenga su trabajo.

Un `.await` no es una comprobación universal de cancelación. La cancelación y la
limpieza dependen de la operación, del ejecutor y del backend. Mantén el trabajo bloqueante
fuera de una sección crítica y evita sostener un cerrojo mientras esperas
por E/S no relacionada. Consulta las
[APIs de cancelación](/es/docs/stdlib/async#cancellation) y las
[limitaciones de tiempo de vida de guardas](/es/docs/language/async-concurrency#mutex-rwlock).

## Resultados descartados {#discarded-results}

Descartar el resultado de una llamada async inmediata sigue ejecutando su cuerpo. Descartar un
futuro explícito no impulsa su implementación de `poll`, y descartar
un manejador de tarea no garantiza que su tarea hija haya terminado. Maneja el
resultado de aplicación y conserva el futuro o el manejador de tarea relevante hasta que
se cumplan los requisitos de finalización de tu operación.

## Véase también {#see-also}

- [Asincronía y concurrencia](/es/docs/language/async-concurrency) — sintaxis y fronteras de ejecución.
- [`core.async`](/es/docs/stdlib/async) — firmas de API y limitaciones de backend.
- [Nursery](/es/docs/cookbook/nursery) — ámbitos de tareas.
- [Canales](/es/docs/cookbook/channels) — comunicación entre tareas.
- [Generadores](/es/docs/cookbook/generators) — `fn*` y `async fn*`.
