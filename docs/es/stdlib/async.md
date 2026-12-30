---
sidebar_position: 1
title: async
description: Futuros, tareas, canales, flujos, temporizadores, nursery, select y utilidades paralelas.
status: partial
status_detail: "La cobertura de conformidad varía según la API y el backend. Algunos programas asíncronos compilan y se ejecutan de forma nativa, pero esto no establece paridad para cada ejecutor, plazo límite, cancelación o ruta de limpieza. La secuencia de LocalExecutor que prescribe esta página entra en pánico en cuanto tiene una tarea que impulsar, y block_on también falla; usar spawn y esperar el manejador con .await funciona — véase la sección LocalExecutor."
locale: "es"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/es/docs/stdlib/async"
---

# `core.async` — Ejecución asíncrona {#core-async-asynchronous-execution}

**Comprobaciones de backend:** las comprobaciones HTTP del intérprete cubren
respuestas binarias, plazos límite de cabeceras, cancelación antes de leer y un
plazo límite global para cabeceras que llegan lentamente. La misma ruta HTTP
completa carece de validación AOT nativa. Las comprobaciones nativas cubren el
éxito de manejadores ansiosos, errores tipados y pánicos capturados; no establecen
la corrección general de la cancelación ni de la liberación de recursos. Véanse
[evaluación asíncrona ansiosa](/es/docs/language/async-concurrency#async-functions)
y [tiempo de vida de guardas](/es/docs/language/async-concurrency#mutex-rwlock).

Conjunto completo de herramientas asíncronas en el **Anillo 3 (`runtime`)**: protocolo `Future`, ejecutores, canales,
flujos asíncronos, temporizadores e intervalos, concurrencia estructurada (`nursery`), carreras (`select`),
protocolos de E/S asíncronos, barreras de pánico, diagnósticos, disyuntores, políticas de reintento y funciones auxiliares paralelas.

## Elegir una primitiva asíncrona {#choosing-an-async-primitive}

Comience con la primitiva de alto nivel que coincida con su patrón de coordinación; descienda a `Poll<T>` y `Waker` más abajo únicamente al implementar futuros o flujos personalizados.

| Necesidad | Usar | Módulo |
|---|---|---|
| Operación asíncrona única | `async fn` + `.await` | Integrado en el lenguaje + `core.async.future` |
| Tareas hijas concurrentes acotadas a un ámbito | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Tarea en segundo plano desvinculada | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Paso de mensajes punto a punto (MPSC / acotado) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Eventos de difusión uno-a-muchos | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Competir entre múltiples ramas asíncronas | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Secuencia asíncrona de valores | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Limitar operaciones concurrentes | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Suspensión, plazo límite o pulso periódico | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Aislar pánicos dentro de un futuro explícito | `panic_safe(future)` | `core.async.panic_fence` |

## Inicio rápido {#quick-start}

Escriba `async fn` y `.await` directamente, o componga máquinas de estados tipadas `Poll<T>` al implementar futuros personalizados:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Estado de los módulos {#module-status}

Cada módulo `core.async.*` lleva un estado explícito de conformidad que
describe la cobertura medida y el alcance por backend de cada superficie de API.
El estado es la tabla de verdad sobre la superficie de la API del módulo tal como
la ejercita `core-tests/async/<module>/` tanto bajo `verum test
--interp` (intérprete VBC de Nivel 0) como bajo `verum test --aot` (LLVM AOT
de Nivel 1, `--test-threads 1`).

| Estado | Significado |
|---|---|
| **complete** | Todo lo que requiere **stable**, más el listón de cobertura que el inventario de conformidad fija para su máxima calificación: leyes algebraicas fijadas por pruebas de propiedades, integración cruzada con la biblioteca estándar verificada, y hallazgos de auditoría del módulo resueltos o encauzados. La completitud también exige comprobaciones de extremo a extremo tanto en el intérprete como en el backend AOT nativo; **stable** por sí solo no implica esto. |
| **stable** | La suite cubierta pasa bajo el intérprete. La cobertura nativa debe indicarse por separado; este estado no establece paridad entre backends. Véase la [convención de estado compartida](./status-convention.md#status-keywords). |
| **partial** | Solo un subconjunto de la API tiene cobertura medida. Consulta las limitaciones específicas del backend antes de usarlo; una prueba que pasa o que no está ignorada por sí sola no es garantía de seguridad en producción. |
| **regression-only** | El módulo está bloqueado por defectos previos de la biblioteca estándar o del nivel de lenguaje. Las pruebas de la API pública no pasan; solo regresiones marcadas con `@ignore` fijan las formas de fallo conocidas. Evitar en producción. |
| **undocumented** | La documentación de esta referencia es autoritativa, pero el módulo no está enrutado a través de la suite de conformidad `core-tests/`; consulta las declaraciones en el código fuente para ver detalles del comportamiento en tiempo de ejecución. |
| **unverified** | La suite de conformidad no se ha ejecutado contra este módulo, por lo que nada en esta fila constituye una medición. A diferencia de **undocumented**: el módulo SÍ está enrutado hacia `core-tests/`, pero no hay ningún resultado registrado en el inventario de conformidad. |

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — suites unitarias, de propiedades, de integración y de regresión como barrera cubren el álgebra de dos estados. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` compara la dirección de datos y los dos callbacks de despertar. Un clon resulta igual a su origen. Dos valores `noop_waker()` construidos independientemente pueden compararse como distintos en el intérprete. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — construcción, variantes de `SelectResult` e interoperabilidad con `Maybe`. Los futuros autoimpulsados pueden devolver un valor en propiedad o una referencia retenida para el llamador. `join` y `select` genéricos tienen restricciones de propiedad adicionales. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — las variantes de `BackoffStrategy`, la cobertura de `match` y los generadores de retardo con jitter de `Backoff` (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) respaldados por `random_u64` pasan bajo `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — las identidades de tarea y el álgebra de errores de `join` tienen cobertura focalizada; la ejecución completa del planificador sigue limitada por la integración del entorno de ejecución. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — variantes del ciclo de vida de `TaskLifecycleState`, partición, clasificación de estados terminales e histogramas `List`. Módulo puramente de tipos de datos — sin dependencia del entorno de ejecución. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — un observador pendiente puede reemplazar su waker o darse de baja al ser descartado. Cancelar despierta a los observadores registrados y publica el motivo antes de invocar los callbacks. |
| `channel.vr`       | **partial** | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — álgebra de variantes de `TrySendError` y `TryRecvError`, recuperación de la carga útil y clasificación de señales de reintento. |
| `broadcast.vr`     | **partial** | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy` e interoperabilidad con `Maybe`. |
| `select.vr`        | **partial** | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError` y contabilidad de resultados de carrera. |
| `nursery.vr`       | **partial** | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — políticas de `NurseryErrorBehavior` y ordenación por prioridad/severidad. |
| `spawn_config.vr`  | **partial** | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, ordenación de `Priority` y clasificación de reinicios. |
| `spawn_with.vr`    | **partial** | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — ciclo de vida del disyuntor `CircuitState` (`Closed` → `Open` → `HalfOpen` → `Closed`) y clasificación de intentos. |
| `executor.vr`      | **partial** (superficie de configuración) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — la superficie de configuración pasa bajo `--interp`: construcción de `RuntimeBuilder`, sus setters y cadenas completas del constructor, los preajustes de `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) y su superficie de setters, contenedores masivos de constructores y las leyes algebraicas que obedecen los preajustes. Los recorridos completos en vivo de `block_on(future)` carecen de paridad en el entorno de ejecución nativo. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — las suites unitarias, de propiedades, de integración y de regresión pasan bajo `--interp`, cubriendo las leyes de `size_hint` en los límites `empty` / `once` / `repeat`, la persistencia del agotamiento en el bucle de sondeo (`poll`), la terminación dirigida por generador mediante `stream_from_fn`, el vaciado de una `List` mediante un controlador de sondeo manual y la clonación de elementos genéricos. La cobertura de adaptadores encadenados (`map` / `filter` / `take` unos sobre otros) sigue siendo parcial tras el despacho mediante bloques `implement` con restricciones. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — ligado al entorno de ejecución; requiere cobertura en el banco de pruebas del ejecutor |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — la superficie de construcción de `Sleep`, `SleepUntil` y `Delay`, la partición entre inmediato y primer pulso de `TimerInterval`, recorridos completos de las máquinas de estados de `debounce` y `throttle`, rechazo de un instante no monótono, reinicio y posterior adquisición en intervalos representativos e igualdad de `TimeoutError`. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — compensación de deriva de `Interval.tick()` bloqueante, constructores de `AsyncInterval`, `reset()` y acotación de períodos negativos; el sondeo en vivo del flujo `AsyncInterval` requiere un ejecutor activo. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — `AsyncRead`, `AsyncWrite`, `AsyncBufRead` y sondeo de `WriteFuture<W>` en propiedad a través de estado pendiente, progreso parcial, `WriteZero` y errores de E/S. |
| `parallel.vr` | **partial** (intérprete) | Los auxiliares de colecciones procesan los elementos en orden. El intérprete admite capturas en propiedad y rechaza capturas mutables en pila dentro de un visitante. [Pruebas de colecciones](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (intérprete) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — envuelve un futuro explícito con `panic_safe(future)`. Un sondeo pendiente puede reintentarse. Un sondeo listo devuelve `Result.Ok(value)` y un pánico durante el sondeo interno devuelve `Result.Err(info)` con su mensaje y ubicación opcional. Ambos resultados completan la barrera. Volver a sondearla provoca un pánico. La barrera conserva su futuro interno hasta que se descarta la barrera, de modo que un valor listo puede tomarlo prestado. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — adquisición en cola, cancelación, devolución de permisos y cierre. |
| `async_iterator.vr`| **complete** (superficie de protocolo) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — suites unitarias, de propiedades, de integración y de regresión pasan bajo el intérprete. Cubre la importación de `AsyncIterator` e `IntoAsyncIterator`, genéricos acotados por protocolo (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), la implementación general de autoconversión de `IntoAsyncIterator`, la proyección de tipo asociado `B.IntoAsyncIter` en fronteras de función y firmas de ida y vuelta con `List<A: AsyncIterator>`. No se proporciona una implementación general de `Stream`→`AsyncIterator`; cada tipo con forma de `Stream` lleva su propia implementación directa de `AsyncIterator` en su módulo propietario. |
| `intrinsics.vr`    | **partial**  | [Las pruebas de sondeo](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) cubren cargas útiles listas, un futuro pendiente y notificaciones de despertar suministradas por el llamador. Las operaciones de lanzamiento y suspensión requieren un ejecutor configurado. |

### Cobertura de backends {#backend-coverage}

Un programa asíncrono ansioso básico compila a un ejecutable nativo:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` produce un binario nativo cuya salida registrada es `async=42`.
Este control establece la ejecución asíncrona ansiosa básica, no la corrección
completa del ejecutor ni de la liberación de recursos.

Un permiso de semáforo adquirido consume una ranura. Tanto la liberación explícita
como la salida del alcance devuelven esa ranura una vez. Quienes esperan adquieren en
orden de cola. Si un participante en espera notificado se descarta antes de tomar el
permiso, se despierta al siguiente en espera activo. Cerrar el semáforo despierta a los
adquirentes pendientes con `SemaphoreError.Closed`.

## `Poll<T>` — el álgebra de dos estados {#poll-the-two-state-algebra}

> **Estado: partial.**
> Cubierto por suites unitarias, de propiedades, de integración y de regresión como
> barrera bajo el intérprete (`--interp`) y AOT (`--aot --test-threads 1`).
> Cubre las leyes de forma `Functor` (identidad, composición, `Pending` como
> elemento absorbente), el recorrido completo del isomorfismo con `Maybe` y los
> protocolos `Eq` / `Clone` / `Default` sobre un dominio representativo de carga útil `Int`.
> Suite de conformidad:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

El álgebra fundamental de estado de sondeo. Toda superficie asíncrona en la biblioteca estándar
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, comprobaciones de
cancelación, …) devuelve `Poll<T>` como su señal de finalización en la ruta crítica.

```verum
public type Poll<T> is
    | Ready(T)      // cálculo completado con un valor
    | Pending;      // incompleto — el llamador debe volver a sondear
```

### Predicados {#predicates}

```verum
p.is_ready() -> Bool         // O(1), en línea
p.is_pending() -> Bool       // O(1), en línea; is_ready ⊕ is_pending = true ∀ p
```

### Mapeo funtorial {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` es el elemento absorbente: `Pending.map(f) == Pending` para cualquier
`f`; el cierre nunca se invoca. `Ready(t).map(f)` materializa
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Extracción {#extraction}

```verum
p.unwrap(self)            -> T                  // entra en pánico si es Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` es el puente canónico hacia `Maybe<T>`: `Ready(t) ↔ Some(t)`
y `Pending ↔ None`. La dirección inversa es la implementación `From<Maybe<T>>`
que aparece a continuación; ambas juntas forman un isomorfismo estructural entre
`Poll<T>` y `Maybe<T>` en la superficie observable.

### Conversiones {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Construcción de `Poll.Ready`.** Solo se proporciona `From<Maybe<T>> for Poll<T>`
> para que la conversión desde `Maybe<U>` nunca se solape con una implementación
> general `From<T>`. Escribe `Poll.Ready(value)` directamente para envolver un
> valor concreto; es explícito, inequívoco y se reduce directamente al
> constructor de la variante.

### `Poll<Result<T, E>>` — composición de resultados asíncronos {#poll-async-result-composition}

`map_ok` / `map_err` residen en la forma `Poll<Result<T, E>>` para que las funciones
asíncronas cuyo `Output` sea `Result<T, E>` se compongan sin
desestructuración intermedia.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // abreviatura de Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // abreviatura de Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` sigue siendo el elemento absorbente en ambas ramas:
`Pending.map_ok(f) == Pending` y `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (sin reempaquetar); simétrico
para `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Implementaciones de protocolos {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // estructural sobre Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Leyes algebraicas {#algebraic-laws}

Todas fijadas por `core-tests/async/poll/property_test.vr`:

| Ley | Enunciado |
|---|---|
| **Identidad del funtor** | `p.map(\|x\| x) == p` |
| **Composición del funtor** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending absorbe map** | `Pending.map(f) == Pending` |
| **Ida y vuelta con Maybe** | `Poll.from(p.ready()) == p` |
| **Preservación de rama Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; simétrico para `map_err` |
| **Eq reflexiva / simétrica / transitiva** | leyes estándar de igualdad sobre el portador de dos variantes |
| **Invarianza de Default** | `Poll.default() = Pending` para todo tipo de carga útil |

### Coincidencia de patrones {#pattern-matching}

`Poll<T>` es exhaustivo en dos ramas; anídalo con `Maybe` o `Result` para
los patrones compuestos habituales:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## Protocolo `Future` {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` llama a su callback una vez, cuando el futuro de entrada produce `Ready`.
Por ejemplo, supón que `reading` produce `Pending` dos veces y luego `Ready(41)`.
Si `adjust` suma `32` a un entero, `reading.map(adjust).await` devuelve `73`.

`FutureExt.block()` consume el futuro y lo sondea con un waker sin efecto (no-op). Tras
`Pending` cede el hilo actual y vuelve a sondear. Úsalo para futuros que
avanzan en sondeos sucesivos. Usa el entorno de ejecución asíncrono para futuros que necesiten
un evento de E/S, un temporizador o un canal que los despierte.

Un futuro puede devolver una referencia suministrada por su llamador. Por ejemplo, un futuro
que guarda `source: &Int` puede devolver `Pending` mientras actualiza un campo `Bool`,
y luego devolver `Poll.Ready(self.source)`. El llamador debe mantener vivo el entero
original mientras usa el resultado. Una referencia a un campo propio del futuro consumido
o al contexto temporal de sondeo no puede escapar de `block()`.

Cuando un futuro concreto devuelve una referencia suministrada por su llamador, `.await`
preserva el tiempo de vida de esa referencia a través de `Pending` y `Ready`. Si
`poll` devuelve `&self.value`, conserva el futuro en un enlace local. Usa la
referencia antes de volver a sondear o modificar el futuro.

En el intérprete, esperar con `.await` un futuro temporal lo descarta una vez cuando el sondeo
devuelve `Ready` o lanza una excepción. El llamador recibe el valor lanzado original.
Esperar con `.await` un futuro con nombre lo mantiene vivo hasta que su propietario lo descarta.

Esperar con `.await` un parámetro de tipo `F: Future` llama a su método `poll` seleccionado.
Una función asíncrona genérica puede reenviar el futuro y devolver `F.Output`.
Para un resultado que toma prestado un valor del llamador, mantén vivo ese valor hasta el
último uso del resultado. En código nativo, desreferenciar una referencia capturada por
una rama de `select` puede devolver su dirección.

Una función genérica puede publicar qué futuro espera. Por ejemplo,
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` puede
importarse y llamarse con un futuro que devuelve una referencia suministrada por el
llamador. El llamador necesita evidencia de que el `poll` seleccionado devuelve esa
referencia. Un resultado que apunte al futuro consumido o a su contexto temporal
de sondeo recibe `E312`. Una función que solo devuelve un valor de respaldo separado
puede aceptar el mismo futuro sin sondearlo.

Una implementación importada cuyo archivo proporcione únicamente la declaración de
`poll` puede producir `E312` para un resultado de referencia, incluido uno devuelto por
`Poll.Ready(self.source)`. El comprobador necesita conocer el origen de esa referencia.

### Factorías {#factories}

```verum
ready(value) -> ReadyFuture<T>             // se completa de inmediato
pending<T>() -> PendingFuture<T>         // nunca se completa
lazy(|| compute()) -> Lazy<F, T>           // cierre diferido
```

### Combinadores (también disponibles en `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // para hijos que devuelven Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // fallo rápido ante Err
select(fut1, fut2)             -> Select2                 // gana el primero en completarse
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // ganador; el perdedor se cancela
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` sondea los futuros en orden de entrada hasta que uno está
listo. Su `value` y su `index` basado en cero identifican al ganador. La lista
`remaining` transfiere los demás futuros al llamador en su orden
original. Una entrada vacía devuelve `SelectError.EmptyInput`.

`core.async.select.try_first` espera con `.await` cada futuro en orden de entrada hasta que uno
tiene éxito. Devuelve ese valor y libera los futuros no sondeados. Si todo
futuro falla, devuelve `TryFirstError.LastError` con el último error. Una entrada
vacía devuelve `TryFirstError.EmptyInput`.

`try_join_all(futures).await` sondea los hijos en orden de entrada. Cuando un hijo
devuelve un error, la llamada devuelve ese error de inmediato y libera los demás
hijos. En caso de éxito, los valores aparecen en orden de entrada incluso cuando hijos posteriores
terminan primero. Una entrada vacía tiene éxito con una lista vacía.

`join(left, right).await` preserva el orden de las dos entradas. Si cada hijo
devuelve una referencia suministrada por el llamador, el par retiene esas dos referencias.
Ambas referencias siguen apuntando a los enteros originales. Por ejemplo, desreferenciar
los resultados de entradas que se refieren a `41` y `32` da una suma de `73`.

Un sondeo pendiente mantiene vivos a ambos hijos. Cuando ambos se completan en el siguiente sondeo,
`join` devuelve sus salidas y libera cada hijo una vez. Con `select`, si el
hijo izquierdo está pendiente y el hijo derecho devuelve `73`, el resultado es
`SelectResult.Right(73)`. Ambos hijos se han liberado cuando retorna este sondeo.

`core.async.future.select(left, right).await` sondea primero el hijo izquierdo.
Si ambos están listos, devuelve `SelectResult.Left` y descarta el hijo derecho.
El hijo ganador puede devolver una referencia a un valor propiedad del llamador. Cada hijo
debe mantener las referencias a sus propios campos y al contexto de sondeo dentro de su
`poll`. Si el comprobador no puede establecer ese tiempo de vida, la llamada recibe `E312`.

---

## Tareas {#tasks}

Las API de tareas están declaradas en
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
Obtén un `TaskId` desde `Task.id()`, `JoinHandle.id()` o `TaskId.new()` (su
campo `public id: Int` se puede leer directamente o mediante `as_int()`), y compara
o calcula el hash de identificadores mediante `PartialEq`, `Eq`, `Hash` y `Debug`.
`JoinError` implementa `PartialEq`, `Eq`, `Debug` y `Display`; sus casos son
`Cancelled` y `Panicked`.

| Operación | Resultado / comportamiento |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` para el futuro suministrado |
| `spawn_blocking(f)` | `JoinHandle<T>` para una función bloqueante que devuelve `T` |
| `spawn_detached(future)` | Inicia una tarea sin manejador de unión (`join handle`) |
| `yield_now()` | `YieldNow`, un futuro de planificación cooperativa |
| `h.cancel()` | Solicita la cancelación de un `JoinHandle` |
| `h.detach()` | Desacopla el manejador para que la tarea siga ejecutándose de forma independiente |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` a través de la implementación de `Future` del manejador |

Un callback bloqueante puede transferir un valor en propiedad a su trabajador. Pasa una función
síncrona con nombre o pasa un cierre `move` directamente a `spawn_blocking`.
Los valores capturados y el resultado deben implementar `Send`. Por ejemplo, si
`input` posee un registro `Send` con `n` igual a `74`, entonces
`spawn_blocking(move || { input.n + 3 })` produce un manejador que se completa
con `Result.Ok(77)`. Capturar una referencia a una variable local del llamador
falla la comprobación de transferencia.

Su implementación de `Future` añade el resultado de unión: para una tarea cuyo `T` es
`Result<Value, WorkError>`, su `Output` es
`Result<Result<Value, WorkError>, JoinError>`. Un error de aplicación y un
error de unión ocupan capas distintas; `Cancelled` y `Panicked` no llevan
carga útil.

**Limitación conocida:** la palabra clave `spawn` también tiene una ruta de manejador
de tareas del compilador que produce directamente el resultado del cuerpo de la tarea. No deben
asumirse los métodos del tipo registro de la biblioteca ni `Future.Output` para todo manejador de palabra clave,
ni obtenerse añadiendo una anotación. Véase
[contratos de finalización de tareas](/es/docs/cookbook/async-basics#task-results-and-join-errors)
antes de almacenar manejadores en una colección o un envoltorio genérico.

### `JoinSet<T>` — colección dinámica de tareas {#joinset-dynamic-task-collection}

Monta `JoinSet` explícitamente desde `core.async.task` (la raíz `core.async` no lo reexporta):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` ES el futuro — `implement<T> Future for JoinSet<T>`
// con `Output = Result<T, JoinError>`. Esperarlo con `.await` devuelve la PRIMERA
// tarea en terminar y la elimina del conjunto, de modo que la condición
// del bucle es si está vacío. No existe `join_next`.
// También expone `len()`, `cancel_all()` y `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // sin carga útil
    }
}
```

---

## Canales {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Cada extremo es afín. Mover un emisor a un registro transfiere ese emisor al
registro. Llama a `tx.clone()` cuando dos propietarios necesiten enviar. Descartar un emisor
deja conectados a sus pares. Después de descartar el último emisor, el receptor
puede vaciar los mensajes encolados y luego `try_recv()` informa `TryRecvError.Disconnected`.
Descartar el receptor hace que `try_send(value)` devuelva el valor no enviado en
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // no acotado (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // alias en `core.async.channel`
bounded_channel<T>(cap)                                 // alias en `core.async.channel`

// API síncrona
tx.send(value)  -> Result<(), SendError<T>>               // bloquea (futex) si está acotado y lleno
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // con plazo límite

// API asíncrona — esperable con contrapresión basada en waker
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; se completa al cerrarse

// Inspección
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Receptor (también implementa Future<Output = Maybe<T>> y AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // bloqueo síncrono
rx.recv_fut() -> RecvFut<T>                               // Future asíncrono explícito
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // vaciado por lotes en buf bajo un único bloqueo
rx.recv_batch(max) -> List<T>                             // vaciado por lotes devolviendo List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver implementa Stream<Item = T> — funciona con `for await msg in rx { ... }`
// y todos los combinadores de StreamExt (map, filter, take, etc.).
```

### Contrapresión asíncrona {#async-backpressure}

El extremo emisor puede clonarse. El extremo receptor tiene un único propietario
y puede moverse. Un canal acotado acepta `send_async(value)` de inmediato
cuando tiene espacio. Un envío listo se completa sin clonar su waker. Cuando la
cola está llena, el sondeo registra el waker del emisor. Si se libera espacio o el
receptor se cierra durante el registro, el emisor programa otro sondeo.
Extraer un mensaje despierta a los emisores en espera para que lo reintenten. Descartar un envío pendiente
elimina su registro.

Cada llamada a `rx.recv_fut()` crea un futuro con su propio registro de despertar.
Varios futuros de recepción pueden esperar en el mismo extremo. Descartar uno cancela
su espera y deja registrados a los demás lectores. Volver a sondear una recepción pendiente
reemplaza su waker. Un mensaje en búfer se entrega una sola vez y un canal cerrado
y vaciado devuelve `Maybe.None`. Ambas rutas listas omiten clonar el waker.

Cerrar el receptor despierta a los envíos pendientes. El siguiente sondeo devuelve
`Result.Err(SendError(value))` con el valor original no enviado. Una referencia
almacenada en el mensaje conserva el tiempo de vida de su referente. Los mensajes ya
encolados siguen disponibles para el receptor. Un `send(value)` síncrono
espera sobre la misma condición de capacidad usando una palabra de espera del sistema operativo.

### Integración de cancelación {#cancellation-integration}

Ambas variantes asíncronas aceptan un parámetro `&CancellationToken` mediante
`*_cancellable` — al dispararse el token, el futuro se resuelve de inmediato
con `Err(CancellationError)` o `Err(CancellableSendError.Cancelled(..))`,
da de baja su waker y devuelve el control. Patrón:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // canal cerrado
        Err(_)      => return,   // se disparó shutdown
    },
    _ = idle_timeout.await => return,
}
```

### Canal de un solo uso — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Cada extremo tiene un único propietario. `oneshot<T>()` sincroniza la
publicación (`OneshotSender.send`), el cierre al descartar el emisor
(`Drop for OneshotSender<T>`), el sondeo del receptor
(`Future for OneshotReceiver<T>`) y el descarte del receptor
(`Drop for OneshotReceiver<T>`) bajo un único bloqueo de estado, de modo que
los invocadores concurrentes no pueden observar un `RecvError` espurio mientras
un emisor publica y un valor enviado se consume como máximo una vez. Descartar
un emisor que no envió despierta al receptor en espera con `Err(RecvError)`. Si
el receptor ya ha sido descartado, `send(value)` devuelve el valor no enviado
en `Err(value)`. Descartar `OneshotReceiver` libera de inmediato tanto
cualquier despertador pendiente como cualquier valor enviado no consumido, y
todas las llamadas de despertador y los descartes de carga útil o despertador
se ejecutan fuera de la guarda del mutex.

### Difusión (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Emisor
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // devuelve el número de oyentes
tx.clone() -> BroadcastSender<T>                           // multiproductor
tx.subscribe() -> BroadcastReceiver<T>                     // nuevo receptor desde este instante
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Receptor — implementa Future Y Stream
rx.recv() -> BroadcastRecv<T>                              // futuro esperable con .await
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Políticas de rezago — `LagPolicy` {#lag-policies-lagpolicy}

Un receptor aplica su política de rezago la siguiente vez que sondea o llama a `try_recv()` después de que el anillo haya sobrescrito un mensaje no leído.

| Variante | Semántica |
|---|---|
| `LagTolerant` (predeterminada) | Devuelve `BroadcastRecvError.Lagged(n)`; avanza hasta el mensaje disponible más antiguo. |
| `DropOldest` | Avanza en silencio; nunca devuelve `Lagged`. Los emisores nunca bloquean. |
| `DropSlowReceiver` | Cierra esa suscripción y decrementa una vez el contador de receptores activos. Las recepciones posteriores devuelven `Closed`. |

Cada extremo es afín. Asignarlo a un nuevo enlace transfiere el manejador.
Llama a `tx.clone()` para un segundo productor y a `tx.subscribe()` para un receptor
con su propio cursor. Un nuevo receptor comienza en la posición de publicación actual.

Cada recepción toma una copia tipada del valor publicado. Los lectores de `Text` poseen
su texto, y las copias de `Shared<T>` conservan la misma asignación. Para distribuir
el acceso a un objeto afín, publica un manejador `Shared<T>` hacia él. Leer un
valor afín sin envolver desde un canal de difusión falla la comprobación de propiedad.

`BroadcastReceiver<T>` implementa tanto `Future<Output = Result<T, BroadcastRecvError>>`
(`.await` directo) como `Stream<Item = Result<T, BroadcastRecvError>>` (bucles for-await
y combinadores). Descartar el último emisor cierra el canal y despierta a los receptores
pendientes. Cada receptor puede vaciar sus valores restantes antes de observar
`Closed`. Los wakers se ejecutan después de que el canal libere sus bloqueos de publicación y de
registro.

---

## Flujos (`Stream`) {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` crea un futuro para el siguiente elemento. Tras un sondeo pendiente, descartar el futuro libera su préstamo del flujo. Un nuevo futuro puede reanudar el sondeo del mismo flujo.

### Factorías {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // requiere I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // infinito (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // marcador de posición ligero de flujo; para intervalos temporizados use core.async.interval.interval(Duration)
```

`once_future(fut)` sigue sondeando el mismo futuro tras `Pending`. Produce un elemento al completarse. Los sondeos posteriores devuelven el final del flujo. El futuro suministrado permanece vivo hasta que se descarta el flujo.

`stream_repeat_n(item, n)` llama a `clone()` para los primeros `n - 1` elementos y mueve hacia fuera el valor almacenado en el sondeo final. Una cuenta no positiva produce un flujo vacío con una indicación de tamaño exacta de cero.

`stream_unfold(initial, step)` llama a `step` con el estado actual y sondea el
futuro que devuelve. `Maybe.Some((item, next_state))` produce el elemento y guarda
el siguiente estado. Cada cursor retiene su propio paso a través de `Pending`.
Descartar un cursor también descarta su paso pendiente. Una vez que un paso devuelve `Maybe.None`,
los sondeos posteriores informan agotamiento sin volver a llamar a la factoría.

### Adaptadores (devuelven nuevos flujos) {#adapters-return-new-streams}

`first.chain(second)` acepta dos tipos de flujo con el mismo tipo de elemento. Cuando el
primer flujo devuelve `Pending`, el segundo flujo permanece inactivo. Descartar el adaptador
en ese punto libera ambos cursores. Una vez que el primer flujo informa agotamiento,
el adaptador lo descarta y sondea el segundo en la misma llamada.

Un flujo `peekable` conserva un elemento listo hasta que `poll_next` lo transfiere al llamador.
Las llamadas repetidas a `peek` toman prestado el mismo elemento. Descartar el cursor libera un
elemento almacenado en búfer. El cursor también guarda en caché el fin de flujo. Tras `Pending`, el siguiente
`peek` vuelve a sondear el origen.

`then(make)` sondea un futuro mapeado a la vez. Si ese futuro devuelve `Pending`,
el siguiente sondeo lo reanuda antes de solicitar otro elemento del origen. Descartar el adaptador libera su futuro pendiente.

Un origen pendiente deja sin cambios la cuenta de saltos. En la entrada `3`, `5`, `7`, `9`,
`skip(2)` produce `7` y `9`. Un predicado de `skip_while` que comprueba si un elemento
es menor que `6` examina `3`, `5` y `7`. Produce `7` y `9` y termina tras
tres llamadas al predicado.

`intersperse(separator)` produce un clon del separador entre elementos
adyacentes. Para un origen que produce `2`, hace una pausa y luego produce `3` y `5`, usar
`0` como separador produce `2, 0, 3, 0, 5`. Después de producir un separador,
el adaptador retiene el siguiente elemento hasta que el llamador vuelva a sondear o descarte el cursor.

`fuse()` descarta su origen en el primer fin de flujo. Los sondeos posteriores devuelven
`Poll.Ready(Maybe.None)` de inmediato. Descartar el cursor mientras su origen
está pendiente también libera el origen.

`filter`, `take_while`, `find`, `any` y `all` pasan cada elemento disponible al predicado por referencia compartida. Un origen pendiente deja el predicado intacto. En un flujo de `41`, `6` y `8`, un predicado de número par hace que `filter` produzca `6` y `8` en orden. Con la misma entrada, `find` devuelve `6` tras examinar dos elementos. `take_while` se detiene en `41` y los sondeos posteriores dejan el predicado intacto.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` llama a `into_stream()` una vez por cada elemento externo. Conserva el cursor interno a través de `Pending` y lo sondea hasta completarse antes de avanzar el flujo externo. Descartar el adaptador también descarta su cursor interno activo. `flat_map(f)` aplica `f` a cada elemento externo, convierte su resultado en un flujo y conserva ese cursor a través de `Pending`.

`inspect` observa cada elemento listo y luego lo produce sin cambios. Con las entradas `2`, `3` y `5`, un callback de `scan` que comienza en `10`, suma cada elemento y devuelve `Maybe.Some(total)` produce `12`, `15` y `20`. Un sondeo pendiente del origen deja inactivos ambos callbacks.

`buffered(capacity)` lee por adelantado hasta `capacity` elementos y los produce en
orden de origen. La capacidad debe ser positiva. Si el origen devuelve `Pending`,
el adaptador aún puede producir un elemento almacenado en búfer. Vacía el búfer antes de
informar el final del flujo.

`StreamExt` no tiene método `buffer_unordered` ni `timeout_each`. Para un plazo límite por
elemento, envuelve cada futuro en un `timeout`.

### Consumidores (terminales) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` devuelve un futuro `StreamNext<Self>` cuyo `Output`
es `Maybe<Self.Item>` (no existe el método `try_next` en `StreamExt`; para
flujos falibles, haz coincidir el `Result<T, E>` devuelto dentro de `Maybe.Some`).

`for_each_concurrent(limit, f)` devuelve un futuro que llama a `f` para cada elemento
y sondea los futuros resultantes. Cada uno debe devolver `()`. Usa `Maybe.Some(n)`
con un `n` positivo para acotar el número de futuros sin terminar. `Maybe.None`
deja ese número sin cota.

Si el origen devuelve `Pending`, el consumidor permanece pendiente incluso cuando no hay
futuros hijos en ejecución. Se completa una vez que el origen ha terminado y todos los
hijos han finalizado. Con algunos callbacks, el compilador puede rechazar llamadas repetidas
a `StreamForEachConcurrent.poll` con `E312`. La lógica de sondeo está en
`core/async/stream.vr`.

### Ejemplo {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---


## Generadores {#generators}

Los constructores de `core.async.generator` producen elementos bajo demanda. Todos
los tipos de generadores síncronos (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>` y
`SuccessorGenerator<T, F>`) implementan tanto `Iterator` como `IntoIterator`, por
lo que pueden recorrerse directamente en bucles `for`. Un
callback síncrono pasado a `Generator.from_fn` o `generator_from_fn` produce cada
`Maybe.Some(item)`. El primer `Maybe.None` libera el callback y sus capturas.
`AsyncGenerator.from_fn` acepta un callback de sondeo con la firma
`fn(&mut Context) -> Poll<Maybe<T>>`. Recibe el contexto del llamador en cada
sondeo. `Pending` mantiene vivo el callback y `Ready(None)` finaliza el flujo.
`close()` libera anticipadamente un callback activo. Los sondeos posteriores informan agotamiento.

| Constructor | Secuencia |
| --- | --- |
| `generator_range(start, end)` | Enteros desde `start` hasta `end` exclusivo. Un rango vacío o descendente no produce elementos. |
| `generator_repeat(value)` | Clones de la semilla hasta que `close()` la libere. |
| `generator_successors(first, step)` | La semilla, seguida de los resultados sucesivos de `step`. El elemento implementa `Copy` y el callback lo toma por valor. |
| `generator_unfold(initial, step)` | Cada llamada toma la propiedad del estado y devuelve `(item, next_state)`. Esto admite estado afín. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` devuelve 15. Un bucle `for` puede impulsar un iterador portador
de callback a través de múltiples elementos. Dos expresiones `next()` separadas sobre una misma
variable local portadora de callback pueden ser rechazadas durante la comprobación de tiempos de vida, incluso para
una función con nombre sin capturas.

Con un generador de rango, encadenar `filter` y `map` puede fallar durante la búsqueda
de métodos. Recolectar un adaptador `take` en una lista puede fallar en el intérprete
cuando resuelve `FromIterator`.

### Sintaxis de funciones generadoras {#generator-function-syntax}

Las funciones generadoras declaradas con `fn*` usan un marco de lenguaje suspendido. El
intérprete de bytecode puede rechazar la primera reanudación de una función como
`fn* numbers(seed: Int) -> Int { yield seed; }` con
`incompatible owned parameter calling conventions`. Los constructores por callback
anteriores se ejecutan mediante métodos ordinarios de iterador y de flujo. [Sintaxis y
ejemplos de generadores](/es/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — generador síncrono; devuelve `Iterator<Item=T>`.
- `async fn* name(...) -> T` — generador asíncrono; devuelve `AsyncIterator<Item=T>` (un `Stream<T>`).

Dentro de un generador:

```verum
yield value;                // emitir
// `return` (sin valor) finaliza el generador
```

Los generadores asíncronos admiten `.await`:

```verum
// `Http.get_streaming` y `body.next_chunk()` no existen —
// `Response` almacena su cuerpo como un campo `List<Byte>` y una respuesta se
// recibe por completo cuando ya la tienes en mano. El `.await` que puede usar
// un generador es la propia petición.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## `Nursery` — concurrencia estructurada {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // el nombre del campo coincide con la sintaxis superficial
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // fallo de una única tarea
    | Multiple(List<Heap<Error>>)            // WaitAll recopiló múltiples fallos
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Constructor
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // alias de new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Funciones con alcance léxico de la biblioteca estándar:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` pasa al callback un `Shared<Nursery>`. Llama a
`scope.get().try_spawn(future)` para enviar un hijo al entorno de ejecución activo.
El futuro y su salida deben satisfacer `Send`. Una llamada exitosa devuelve un
`TaskHandle<T>` para esperar el resultado con `.await` o solicitar la cancelación con
`abort()`. Descartar ese manejador deja a la `nursery` a cargo del hijo.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Todas las copias del manejador observan el mismo estado de admisión. Tras la finalización
normal del alcance, `try_spawn` devuelve `NurseryError.Closed`. La cancelación
devuelve `NurseryError.Cancelled`. Alcanzar un límite de concurrencia configurado
devuelve `NurseryError.TaskLimitExceeded { limit, attempted }`. El método auxiliar `spawn`
entra en pánico ante estos fallos.

### Un plazo límite en una `nursery` léxica {#a-deadline-on-a-lexical-nursery}

En el intérprete, esta función devuelve 504. La tarea dormida se interrumpe en su siguiente punto de suspensión, y la `nursery` espera por ella antes de retornar. El presupuesto usa milisegundos enteros. Una operación bloqueante puede extender la espera.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Garantías {#guarantees}

- Las funciones con alcance léxico esperan hasta que cada productor admitido finalice, falle o
  acuse recibo de la cancelación. Descartar una `Nursery` en propiedad directa solicita la
  cancelación de sus hijos restantes.
- `spawned_count()` cuenta las admisiones. `pending_count()` y
  `completed_count()` reflejan el retiro de los productores con independencia del consumo
  de resultados.
- `CancelAll` solicita la cancelación de los hermanos ante el primer fallo observado.
  `WaitAll` recopila todos los fallos. `FailFast` preserva el primer fallo
  observado, y luego cancela y drena los hijos restantes antes de retornar.
- Un vencimiento de plazo registra las cuentas pendientes y completadas e inicia la cancelación.
  A continuación, las funciones con alcance esperan a que los productores restantes se retiren.
- Las tareas lanzadas heredan la pila de contextos.

---

## Cancelación {#cancellation}

La cancelación cooperativa está implementada en `core.async.cancellation`.
Una tarea cancelada sigue ejecutándose hasta alcanzar un *punto de cancelación* — un
`.await` sobre un futuro consciente de cancelación, una comprobación explícita de
`throw_if_cancelled` o la salida de un `CancelScope`.

### Tipos principales {#core-types}

```verum
// Origen de una bandera de cancelación.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // constructor estático; origen hijo que se propaga desde el padre
  .token()     -> CancellationToken                  // manejador observador (clonado económico)
  .cancel()                                          // con CancelReason.Cancelled por defecto
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Manejador para observar o cancelar la bandera compartida.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // callback síncrono; baja por RAII
  .child_source() -> CancellationTokenSource          // árbol de propagación
  .combine(&[t1, t2, ...]) -> CancellationToken       // agregación cualquiera-de (fn estática)
  .with_timeout(Duration) -> CancellationToken        // autocancelación (fn estática)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // centinela; nunca se dispara
```

`CancellationTokenSource.token()` devuelve un observador en propiedad. Puedes devolverlo junto con su origen o conservarlo después de que el origen salga de alcance. El token devuelto por `core.net.shutdown.GracefulShutdown.token()` (en [`core.net`](/es/docs/stdlib/net), no en `core.async.cancellation`) también comparte la bandera sin tomar prestado el controlador.

### Estado compartido — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` es el registro de estado atómico público compartido mediante
`Shared<CancellationFlag>` entre cada `CancellationToken`,
`CancellationTokenSource` y `CancelScope` en un grupo de cancelación:

| Método | Firma | Comportamiento |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Crea una bandera activa (no cancelada) con registros vacíos de esperadores, callbacks e hijos débiles. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Comprobación `Acquire` sin bloqueos sobre la palabra de estado de cancelación. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Devuelve un clon del motivo de cancelación ganador, o `Maybe.None` mientras siga activa. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Realiza la transición una vez de activa a cancelada, vacía esperadores, callbacks síncronos y banderas de hijos débiles fuera de sus bloqueos, y devuelve `true` solo para el llamador ganador. |

`CancellationToken` implementa `Clone`. El original y sus copias comparten una misma bandera de cancelación, incluso cuando un token se copia dentro de `Maybe<CancellationToken>`. Llamar a `cancel()` en cualquiera de estos manejadores hace que `is_cancelled()` sea verdadero para todos ellos. Un `CancellationToken.new()` independiente tiene su propia bandera.

### Motivos estructurados {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` implementa `Clone`, `Display`, `Debug`, `PartialEq` y `Eq`,
y expone `message(&self) -> Maybe<&Text>` e `is_timeout(&self) -> Bool`.
Los hijos de un padre cancelado observan `ParentCancelled` — no el motivo propio del
padre. Esto hace explícita la trazabilidad estructurada.

### Integración esperable con `.await` {#awaitable-integration}

`token.cancelled()` devuelve un `CancelledFuture` que se completa con el
`CancelReason` del token. Compónlo con `select`:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Sondeos pendientes repetidos con un waker equivalente mantienen un único registro. Cuando cambia la dirección de datos o un callback de despertar, el siguiente sondeo reemplaza el waker anterior. Cancelar el token despierta una vez al waker actual. Descartar el futuro pendiente elimina su registro.

### Puente de callbacks síncronos — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... realizar trabajo ...
// Descartar `reg` da de baja ANTES de que se dispare la cancelación. Si la cancelación ya
// ocurrió, el callback se ejecutó síncronamente dentro de `register()`.
```

### Cancelación con alcance léxico — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... trabajo ...
// Descartar `scope` cancela `token` (salvo que se llamara a `scope.dismiss()`).
```

Variantes de alcance:

```verum
CancelScope.new()                              // autocancelación al descartar
CancelScope.linked_to(&parent_token)           // patrón de origen hijo
CancelScope.with_timeout(Duration)             // autocancelación + plazo límite
scope.dismiss()                                // desactivar la cancelación al descartar
scope.cancel()                                 // explícita
```

### Reglas de propagación (normativas) {#propagation-rules-normative}

1. **Padre → hijo**: `source.cancel()` se propaga a todo token enlazado
   mediante `child_source()` / `linked_to()`. Los hijos se disparan con
   `CancelReason.ParentCancelled`.
2. **Combinación**: los tokens de `CancellationToken.combine(&inputs)` se disparan cuando
   se dispara cualquiera de las entradas.
3. **Idempotente**: las llamadas posteriores a `cancel_with()` tras una cancelación no
   tienen efecto; prevalece el motivo de la primera llamada.
4. **Los callbacks y wakers registrados** se extraen bajo bloqueo y luego se
   invocan sin mantener el bloqueo (sin reentrada).
5. **Los registros y futuros descartados** se dan de baja automáticamente.

## Suscripción asíncrona a señales — `core.signal` {#async-signal-subscription-core-signal}

En Linux y macOS, `ctrl_c()`, `terminate()` y `hup()` esperan a SIGINT, SIGTERM y SIGHUP, respectivamente. Las tres devuelven `Result<(), SignalStreamError>`. Los servicios que manejan varias señales de apagado pueden usar la señal devuelta para decidir si recargan o salen.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Para notificaciones repetidas, `signal_stream(&signals)?` crea un `AsyncIterator` de `Result<Signal, SignalStreamError>`. Cada suscriptor puede observar una entrega de forma independiente, y las llegadas de una misma señal pueden coalescer. Véase la [referencia de suscripción a señales](./signal.md).

## Temporizadores {#timers}

Los temporizadores asíncronos monótonos residen en `core.async.timer`, y los
tipos de intervalo periódico residen en `core.async.interval` (así como
`TimerInterval` en `core.async.timer`).

### Suspensión, retardo y plazo límite (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

Ten en cuenta que **`delay` y `timeout` reciben `duration` PRIMERO y `future` EN SEGUNDO LUGAR**:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### Estructuras de estado `Debounce` y `Throttle` (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` y `Throttle` son estructuras con estado para el control de tasa (no son
funciones libres que envuelvan un único futuro):

| Tipo | Constructores y métodos | Semántica |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Cada `trigger()` empuja el plazo límite hacia adelante en `delay`; `settled().await` se completa una vez que transcurre `delay` sin un nuevo disparo. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Permite como máximo una operación por `interval`; la primera llamada tiene éxito de inmediato, y las siguientes esperan hasta `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // se ejecuta inmediatamente en la primera llamada
    limiter.acquire().await;   // espera hasta 100 ms después de la llamada anterior
}
```

### Comparación de tipos de intervalo {#interval-types-comparison}

Existen cuatro tipos de intervalo en `core.async` para distintos modelos de ejecución —
elige el que corresponda según desees un bucle bloqueante, un `.tick().await` asíncrono
o un `Stream` componible:

| Tipo / Factoría | Módulo | Forma de API | Comportamiento |
|---|---|---|---|
| `Interval` | `core.async.interval` | Bloqueante `tick(&mut self) -> Int` | Duerme el **hilo llamador** mediante `Time.sleep`; devuelve el recuento de períodos transcurridos (`1` normalmente, `> 1` si se perdieron pulsos) y se pone al día sin deriva. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Flujo no bloqueante que emite `()` cada `period` (los períodos negativos se acotan a `0`); se compone con los combinadores de `StreamExt`. |
| `TimerInterval` | `core.async.timer` | Asíncrono `tick(&mut self).await -> Instant` | Método asíncrono que devuelve el `Instant` monótono programado de cada pulso usando `sleep_until`. Constructores: `TimerInterval.new(period)` y `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Marcador de posición ligero en milisegundos enteros cuyo `poll_next` actualmente devuelve `Poll.Ready(Maybe.Some(()))` de inmediato; prefiere `core.async.interval.interval(Duration)` o `TimerInterval` para una cadencia temporizada real. |

### Intervalos periódicos (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Marcador bloqueante por hilo (devuelve el recuento de pulsos transcurridos)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Marcador con método asíncrono (devuelve el Instant programado)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Marcador basado en flujo (se compone con StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Tipo | Constructores y métodos |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Entorno de ejecución y ejecutor {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` también declara el alias `TimeoutError` para `SelectTimeoutError`)
// ExecutionEnv reside en `core.runtime.env` (`core.runtime`), no en `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // no existe variante con plazo límite
```

Dentro de un `AsyncRuntime` en ejecución, `.await` sobre un `Future` le entrega un waker. Mientras ese futuro está pendiente, el entorno de ejecución atiende las tareas encoladas y los temporizadores vencidos. Una tarea puede esperar con `.await` el `JoinHandle` de un hermano inmediatamente después de lanzarlo. Fuera de un entorno de ejecución registrado, esperar un futuro independiente sigue sondeándolo tras cesiones cooperativas.

### Funciones auxiliares globales {#global-helpers}

```verum
block_on(future) -> Output                 // bucle de sondeo independiente con noop_context(); no entra en AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Ejecutor monohilo para futuros `!Send`:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` NO recibe ningún futuro y devuelve el
// número de tareas que impulsó. Lanza todo primero y luego impulsa.
// No existe `run_until`.
let completed = exec.run_until_complete();
```

:::warning

**Limitación conocida:** la secuencia anterior entra en pánico en
cuanto hay una tarea que impulsar.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Cada llamada funciona por separado — `new()`, un `spawn_local` aislado y
`run_until_complete` sobre un ejecutor vacío retornan sin error. El pánico requiere una
tarea lanzada que realmente llegue a impulsarse, por lo que una comprobación que se detuviera antes de
eso informaría la API como saludable. `block_on` también falla, de otra manera:
`method 'poll' not found on receiver of runtime kind Int`.

**Impulsar un futuro con `spawn` y `.await`:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` devuelve un manejador y esperar el manejador con `.await` impulsa la tarea hasta
completarse — el `.await` funciona desde una `fn main` síncrona. Ese es el
punto de entrada soportado para impulsar tareas asíncronas.

:::

---

## Configuración de lanzamiento (`spawn`) {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` envía un futuro al entorno de ejecución activo y devuelve un `JoinHandle` para su salida. Tanto el futuro como su salida deben implementar `Send`. La planificación usa los valores por defecto del entorno de ejecución activo. Los ajustes de prioridad, aislamiento, recuperación, reinicio, plazo límite y nombre no tienen efecto de planificación a través de esta función.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Reintentos y disyuntor {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` llama a una operación síncrona que devuelve `Result<T, Text>`. Tras cada fallo espera el retardo base multiplicado por el número de intentos fallidos. Devuelve el primer resultado exitoso o el último error. Un presupuesto de intentos vacío devuelve un error de inmediato.

`execute_with_retry_config(f, config)` aplica retroceso exponencial. `RetryConfig.new` recibe el número total de intentos, el retardo inicial en milisegundos, el retardo máximo en milisegundos y el factor de crecimiento entero. El máximo se aplica a todo retardo, incluido el primero. El valor por defecto permite tres intentos, con un retardo inicial de 100 ms, un factor de dos y un tope de 5 s.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Disyuntor {#circuit-breaker}

`CircuitBreakerConfig.new` acepta el número de fallos consecutivos que abre el circuito, el enfriamiento en milisegundos y el número máximo de llamadas de prueba durante la recuperación. Los tres valores deben ser no negativos. Un umbral de fallos cero abre el circuito en su primer fallo. Un límite de pruebas cero impide que un circuito abierto admita llamadas de recuperación.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Tras el enfriamiento, cada comprobación exitosa de `is_call_allowed()` reserva una prueba. Comprobaciones posteriores devuelven `false` una vez alcanzado el límite de pruebas. Una prueba exitosa cierra el circuito. Una prueba fallida inicia otro enfriamiento. Un éxito notificado mientras el circuito ya está abierto lo deja abierto.

---

## Funciones auxiliares paralelas {#parallel-helpers}

Las funciones auxiliares consumen una lista en orden de entrada. `parallel_map` devuelve un valor
por entrada, `parallel_filter_map` conserva cada carga útil `Some` y
`parallel_for_each` llama a su visitante una vez por elemento. Un mapeador puede devolver
un valor en propiedad o una referencia a un argumento externo que viva lo suficiente.
El intérprete admite un visitante que capture un `Shared<AtomicInt>` por
valor. Rechaza un visitante que mute una variable capturada en pila.

`parallel_reduce` realiza un plegado por la izquierda y devuelve `Maybe.None` para una
lista vacía. Estas cuatro funciones auxiliares procesan su entrada secuencialmente para cualquier
cantidad de trabajadores, incluido cero.

`parallel_scan_exclusive` (montado desde `core.async.parallel`) toma una operación asociativa y un valor
inicial. Su primera salida es el valor inicial y cada salida posterior
incluye las entradas precedentes. Una lista vacía produce una lista vacía.
Una longitud no vacía debe ser una potencia de dos. Otras longitudes entran en pánico.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Intrínsecos de bajo nivel (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // reexportados desde core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` lee la ranura de contexto local al hilo `0` (`SLOT_RUNTIME = 0`)
mediante `core.sys.common.ctx_get(0_u8)`, devolviendo `Maybe.Some(ExecutorHandle { handle: ptr as Int })`
cuando hay un `AsyncRuntime` activo en el hilo y `Maybe.None` en caso contrario.
`ExecutorHandle.in_async_context()` devuelve `ExecutorHandle.current().is_some()`.

`future_poll_sync` sondea un `Future` una vez. Devuelve `Maybe.Some(output)` al completarse y `Maybe.None` mientras está pendiente. El futuro recibe el waker del `Context` del llamador. Para un bucle de sondeo manual, mantén vivo el waker y crea un contexto a partir de él en cada sondeo. Una salida prestada sigue el tiempo de vida de su origen. `yield_now()` devuelve un futuro `IntrinsicsYieldNow` que invoca `cx.waker().wake_by_ref()` y devuelve `Poll.Pending` en su primer sondeo, y luego `Poll.Ready(())` en el siguiente sondeo.

---

## `Waker` y `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| Operación | Signatura / Comportamiento |
|---|---|
| `noop_waker()` | `-> Waker` — crea un waker sin operación (no-op) |
| `noop_context()` | `-> Context` — crea un contexto de sondeo respaldado por un waker sin operación |
| `Context.from_waker(waker: &Waker)` | `-> Context` — envuelve un waker prestado para el sondeo |
| `cx.waker()` | `-> &Waker` — toma prestado el waker de `Context` |
| `waker.wake()` | consume el waker y encola la tarea |
| `waker.wake_by_ref()` | encola la tarea sin consumir el waker |
| `waker.will_wake(&other)` | `-> Bool` — indica si dos wakers apuntan a la misma tarea |
| `waker.clone()` | `-> Waker` — clona el manejador de notificación |

Un clon posee su manejador de notificación y puede sobrevivir al waker original o
al contexto de sondeo. Los adaptadores que implementan callbacks sin procesar construyen un waker
con `unsafe { Waker.from_raw(raw) }`. El llamador transfiere un manejador vivo
y garantiza que cada clon conserva datos y callbacks válidos.
`wake_by_ref` preserva el manejador. Tanto `wake` como `drop` lo consumen.

---

## Herencia de contextos a través de `.await` y `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` preserva la pila de contextos actual literalmente.
- `spawn` toma una instantánea de la pila de contextos del padre en el momento de `spawn`.
- `nursery { spawn ... }` — las tareas heredan los contextos de la `nursery`.
- Los canales **no** propagan contextos (son tuberías puras de datos).

Véase **[Lenguaje → sistema de contextos](/es/docs/language/context-system)** para las reglas.

---

## `semaphore` — limitador cooperativo de tareas {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Usa `try_acquire()` para intentar la adquisición sin esperar. Transfiere el
permiso a la operación que posee la ranura, o llama a `permit.release()` para
devolverlo anticipadamente. `add_permits(n)` aumenta la capacidad disponible.
Cerrar el semáforo rechaza nuevas adquisiciones y despierta a quienes esperan pendientes.

Despliegues típicos:

  - abanico saliente acotado (N peticiones HTTP concurrentes)
  - reserva del pool de conexiones de BD
  - limitación de tasa para tareas asíncronas limitadas por CPU (N inferencias paralelas)
  - contrapresión productor/consumidor sin canal

## `backoff` — políticas de espera entre reintentos {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Cuatro estrategias estándar de la industria:

| Estrategia | Fórmula | Notas |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | determinista |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | valor por defecto de AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | libro blanco de AWS; óptima para flotas grandes |
| `FibonacciFullJitter` | `base × F(n+1)` con jitter | rampa más suave |

Aritmética entera protegida contra desbordamiento sobre microsegundos. Una vez que
`base × 2^attempt` desbordaría `UInt64`, el valor bruto se
satura en `cap_us` — valores patológicos de `max_attempts`
se estabilizan en el techo configurado en lugar de desbordarse cíclicamente.

---

## Protocolos de E/S asíncronos (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Protocolos de E/S asíncrona basados en sondeo y adaptadores de futuro de un solo
uso en propiedad (que reexportan `IoResult`, `IoErrorKind` y `StreamError` desde
`core.io.protocols`):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Adaptador / Factoría | Firma | Comportamiento |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; sondea `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; realiza un bucle sobre escrituras parciales hasta escribir todos los bytes, informando `WriteZero` ante una escritura de cero bytes para entrada no vacía e `InvalidData` ante un recuento de bytes fuera de rango. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; sondea `writer.poll_flush(cx)`. |

Consulta [`core.io`](/es/docs/stdlib/io) para los protocolos síncronos
`Read`/`Write`/`Seek`/`BufRead` y los envoltorios concretos de archivos y flujos.

---

## Barrera de pánico asíncrona (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` envuelve un `Future` explícito de modo que los pánicos lanzados
durante `F.poll` se capturan y convierten en `Result.Err(IntrinsicPanicInfo)` en lugar
de desenrollar silenciosamente la tarea del ejecutor:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Reintentable mientras está pendiente:** `Poll.Pending` restablece la bandera de finalización para que los sondeos posteriores sigan impulsando el futuro interno con normalidad.
- **Finalización de un solo uso:** tanto `Poll.Ready(Result.Ok(value))` como un pánico capturado (`Poll.Ready(Result.Err(info))`) completan la barrera; volver a sondearla entra en pánico con `"PanicFence polled after completion"`.
- **Propiedad en su lugar:** la barrera mantiene `inner` vivo hasta que se descarta la propia barrera, permitiendo que un valor listo tome prestado de `inner` o del contexto del llamador.
- **Límite explícito de `Future`:** pasa un valor `Future` explícito; las llamadas `async fn` ansiosas ordinarias se ejecutan en el momento de la invocación y necesitan un límite en el punto de llamada. Reserva `panic_safe` para límites por petición o por conexión en lugar de envolver de forma general la infraestructura del ejecutor.

---

## Diagnósticos en tiempo de ejecución (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Instantáneas de introspección de solo lectura del estado de tareas asíncronas sin
superficie de mutación ni escapes de continuación (complemento de
`core.mem.diagnostics` y `core.diagnostics`):

### `TaskLifecycleState` {#tasklifecyclestate}

Implementa `Display` (en minúsculas `"pending"`..`"failed"`), `Debug`, `PartialEq` y `Eq`:

| Variante | ¿Terminal? | Significado |
|---|---|---|
| `Pending` | No | Lanzada pero aún no sondeada. |
| `Running` | No | Ejecutándose actualmente en un ejecutor. |
| `Parked` | No | Devolvió `Poll.Pending`; esperando en un `Waker`. |
| `Completed` | Sí | Finalizó normalmente con un valor. |
| `Cancelled` | Sí | Cancelada explícitamente antes de producir un valor. |
| `Failed` | Sí | Entró en pánico durante la ejecución (mensaje en `last_error`). |

### `TaskInfo` {#taskinfo}

Implementa `Display` (resumen de registro de una sola línea) y `Debug` (volcado post mortem multilínea):

| Miembro | Firma / Tipo | Descripción |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Construye una instantánea de tarea. |
| `id` | `fn id(&self) -> &TaskId` | Identificador estable de la tarea. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` para `Completed`, `Cancelled` o `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Bloque de contexto de pánico sangrado con dos espacios que incluye `id`, `state`, `name`, `poll_count` y `last_error` opcional. |

---

## Véase también {#see-also}

- **[sync](/es/docs/stdlib/sync)** — atómicos, mutexes y variables de condición usados por código asíncrono.
- **[runtime](/es/docs/stdlib/runtime)** — `ExecutionEnv`, supervisión.
- **[time](/es/docs/stdlib/time)** — `Duration`, `Instant`, intrínsecos de tiempo.
- **[Lenguaje → asincronía y concurrencia](/es/docs/language/async-concurrency)** — sintaxis superficial (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Arquitectura → niveles del entorno de ejecución](/es/docs/architecture/runtime-tiers)** — detalles internos del ejecutor.