---
sidebar_position: 1
title: async
description: Futuros, tareas, canales, flujos, temporizadores, nursery, select y ejecución paralela.
status: partial
status_detail: "La cobertura de conformidad varía según la API y el backend. Algunos programas asíncronos se compilan y ejecutan de forma nativa, pero esto no establece paridad para cada ejecutor, plazo límite, cancelación o ruta de limpieza. La secuencia de LocalExecutor que prescribe esta página entra en pánico en cuanto tiene una tarea que impulsar, y block_on también falla; usar spawn y esperar el handle funciona — véase la sección de LocalExecutor."
locale: "es"
canonicalId: "stdlib/async"
canonicalSha256: "46951bc403ce7c5f"
slug: "/es/docs/stdlib/async"
---

# `core.async` — Ejecución asíncrona {#core-async-asynchronous-execution}

**Comprobaciones de backend:** las comprobaciones HTTP del intérprete cubren
respuestas binarias, plazos límite de cabeceras, cancelación antes de leer y un
plazo límite global a lo largo de cabeceras que llegan lentamente. La misma ruta HTTP
completa aún no se ha validado de forma nativa. Las comprobaciones nativas cubren el éxito
de manejadores ansiosos (eager), errores tipados y pánicos capturados; no establecen
la corrección general de la cancelación ni de la limpieza de recursos. Véanse
[evaluación asíncrona ansiosa](/es/docs/language/async-concurrency#async-functions)
y [tiempo de vida de guardas](/es/docs/language/async-concurrency#mutex-rwlock).

Kit completo de herramientas asíncronas: protocolo `Future`, ejecutores, canales,
flujos asíncronos, temporizadores, concurrencia estructurada (`nursery`), carreras (`select`),
disyuntores (circuit breakers), políticas de reintento y utilidades paralelas.

## Estado de los módulos {#module-status}

Cada módulo `core.async.*` lleva un estado de conformidad explícito para que
sepa en qué puede confiar hoy frente a lo que aún está en curso.
El estado es la tabla de verdad sobre la superficie de API del módulo tal como
la ejercita `core-tests/async/<module>/` tanto bajo `verum test
--interp` (intérprete VBC (Verum Bytecode) de Nivel 0) como bajo `verum test --aot` (LLVM
AOT de Nivel 1, `--test-threads 1`).

| Estado | Significado |
|---|---|
| **complete** | Todo lo que requiere **stable**, más el umbral de cobertura que el inventario de conformidad establece para su marca máxima: leyes algebraicas fijadas por pruebas de propiedades, integración cruzada con la biblioteca estándar verificada y los hallazgos de auditoría del módulo aterrizados o encauzados. La completitud también exige comprobaciones de extremo a extremo tanto en el intérprete como en el backend AOT nativo; **stable** por sí solo no implica esto. |
| **stable** | La suite cubierta pasa bajo el intérprete. La cobertura nativa debe declararse por separado; este estado no establece paridad entre backends. Véase la [convención compartida de estados](./status-convention.md#status-keywords). |
| **partial** | Solo un subconjunto de la API tiene cobertura medida. Consulte las limitaciones específicas del backend antes de usarlo; una prueba que pasa o que no está ignorada por sí sola no garantiza seguridad en producción. |
| **regression-only** | El módulo está bloqueado por defectos previos en la biblioteca estándar o en el lenguaje. Las pruebas de la API pública aún no pasan — solo existen regresiones marcadas con `@ignore` para fijar las formas de los errores. Evítese en producción hasta que sea promovido. |
| **undocumented** | La documentación de esta referencia es autoritativa, pero el módulo aún no se ha pasado por la suite de conformidad `core-tests/`. La página actual es una instantánea del código fuente lo más fiel posible; puede divergir del comportamiento en tiempo de ejecución. |
| **unverified** | La suite de conformidad no se ha ejecutado contra este módulo, por lo que nada en esta fila es una medición. Distinto de **undocumented**: el módulo SÍ está conectado a `core-tests/`, pero no se ha registrado ningún resultado desde la comprobación de actividad que comenzó a exigirlo. |

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — 42 pruebas unitarias + 21 de propiedades + 14 de integración + 7 regresiones de respaldo (79 funcionando, 0 fijadas) |
| `waker.vr` | **partial** | `Waker.will_wake` compara la dirección de datos y las dos retrollamadas de despertar. Un clon se compara igual a su origen. Dos valores `noop_waker()` construidos de forma independiente pueden compararse como distintos en el intérprete. [Pruebas de identidad de Waker](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/address_backed_waker.vr) |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — construcción, variantes de `SelectResult` e interoperabilidad con `Maybe`. Los futuros autoimpulsados pueden devolver un valor propio o una referencia mantenida para el llamador. `join` y `select` genéricos tienen restricciones adicionales de propiedad. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — 14 funcionando (variante `BackoffStrategy` + cobertura de `match`) + 7 regresiones fijadas (`Backoff.<ctor>` bloqueado por una brecha previa de intrínseco CSPRNG compartida con `reservoir`) |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — las identidades de tarea y el álgebra de errores de unión tienen cobertura focalizada; la ejecución completa en el planificador sigue limitada por la integración del entorno de ejecución. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — 15 funcionando (ciclo de vida de 6 variantes `TaskLifecycleState` + partición + clasificación de estado terminal + histograma de `List`). Módulo de tipos de datos puros — sin dependencia del entorno de ejecución. |
| `cancellation.vr` | **partial** | Un observador pendiente puede reemplazar su `waker` o darse de baja al ser descartado. Cancelar despierta a los observadores registrados y publica el motivo antes de invocar las retrollamadas. [Pruebas de observadores de cancelación](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/observer_lifecycle.vr) |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — 12 funcionando (álgebra de variantes `TrySendError` + `TryRecvError` + recuperación de carga útil + clasificación de señal de reintento). |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — 18 funcionando (`BroadcastRecvError` + `TryRecvResult<T>` de 4 variantes + `LagPolicy` de 3 variantes + interoperabilidad con `Maybe`). |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — 12 funcionando (`Either<A,B>` + `SelectError` + contabilidad del resultado de carrera). |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — 8 funcionando (`NurseryErrorBehavior` de 3 políticas + ordenamiento de prioridad/severidad). |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — 21 funcionando (`RestartPolicy` + `IsolationLevel` + ordenamiento de 4 rangos `Priority` + clasificación de reinicio). |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — 10 funcionando (ciclo de vida del disyuntor de 3 variantes `CircuitState` Closed → Open → HalfOpen → Closed + clasificación de intento permitido). |
| `executor.vr`      | **partial** (superficie de configuración) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — toda la superficie de configuración está ejercitada y en verde bajo el intérprete: construcción de `RuntimeBuilder`, sus setters y cadenas completas de constructor, los preajustes de `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) y su superficie de setters, contenedores masivos de constructores y las leyes algebraicas que obedecen los preajustes. Un viaje de ida y vuelta en vivo de `block_on(future)` espera por la compilación anticipada (AOT). |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — suites unitarias, de propiedades, de integración y de regresión todas en verde bajo el intérprete. El comportamiento fijado incluye las leyes de `size_hint` en los límites empty / once / repeat, persistencia de agotamiento en el bucle de sondeo, terminación dirigida por generador mediante `stream_from_fn`, vaciado de una `List` mediante un controlador de sondeo manual y clonación de un tipo de elemento genérico. La cobertura de adaptadores encadenados (`map` / `filter` / `take` uno sobre otro) está diferida tras el despacho mediante bloques `implement` con restricciones. |
| `generator.vr`     | unverified   | — ligado al entorno de ejecución; diferido a la espera del banco de pruebas del ejecutor |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — la superficie de construcción para `Sleep`, `SleepUntil` y `Delay`, la partición inmediato-frente-a-primer-tick de `TimerInterval`, viajes de ida y vuelta de las máquinas de estado de `debounce` y `throttle`, rechazo de un instante no monótono, reinicio-y-adquisición en intervalos representativos e igualdad de `TimeoutError`. Las regresiones fijadas cubren el desvío de ruta de `Duration.from_millis` descrito bajo Limitaciones conocidas. |
| `parallel.vr` | **partial** (intérprete) | Los asistentes de colecciones procesan los elementos en orden. El intérprete admite capturas por propiedad y rechaza capturas mutables de pila en un visitante. [Pruebas de colecciones](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (intérprete) | Envuelve un futuro explícito con `panic_safe(future)`. Un sondeo pendiente puede reintentarse. Un sondeo listo devuelve `Result.Ok(value)` y un pánico durante el sondeo interno devuelve `Result.Err(info)` con su mensaje y ubicación opcional. Ambos resultados completan la barrera. Volver a sondearla entra en pánico. La barrera mantiene su futuro interno hasta que la barrera es descartada, de modo que un valor listo puede tomarlo prestado. [Prueba del ciclo de vida de la barrera de pánico](https://github.com/verum-lang/verum/blob/main/vcs/specs/core/async/panic_fence_lifecycle.vr) |
| `semaphore.vr` | **permit lifecycle** (intérprete) | La adquisición en cola, cancelación, devolución de permiso y cierre se ejercitan contra la biblioteca estándar. [Prueba del ciclo de vida del semáforo](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/semaphore_waiters.rs) |
| `async_iterator.vr`| **complete** (superficie de protocolo) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — 4 unitarias + 3 de propiedades + 2 de integración + 1 regresión en VERDE bajo el intérprete. Fija: ambos protocolos (`AsyncIterator`, `IntoAsyncIterator`) se montan limpiamente sin pánico al cargar el archivo; las funciones genéricas acotadas por protocolo compilan (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`); la implementación general de autoconversión `IntoAsyncIterator` compila mediante cuerpo `@inline-identity`; la proyección de tipo asociado `B.IntoAsyncIter` se resuelve en la frontera de la función; la firma de ida y vuelta `List<A: AsyncIterator>` compila. La implementación general Stream→AsyncIterator se difiere tras trabajo previo de reducción de proyecciones en el resolvedor de protocolos (cada tipo con forma de `Stream` lleva su propia implementación directa de `AsyncIterator` en su módulo propietario hasta que aterrice el resolvedor). |
| `intrinsics.vr`    | **partial**  | Las [pruebas de sondeo](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) cubren cargas útiles listas, un futuro pendiente y notificación de despertar proporcionada por el llamador. Las operaciones de `spawn` y `sleep` requieren un ejecutor configurado. |

### Cobertura de backends {#backend-coverage}

Un programa asíncrono ansioso básico se compila a un ejecutable nativo:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` produce un binario nativo cuya salida registrada es `async=42`.
Este control establece la ejecución asíncrona ansiosa básica, no la corrección completa
del ejecutor ni de la limpieza de recursos.

Un permiso de semáforo adquirido consume una ranura. Tanto la liberación explícita como la salida
del ámbito devuelven esa ranura una sola vez. Los en espera adquieren por orden de cola. Si un
esperador notificado se descarta antes de tomar el permiso, se despierta al siguiente esperador vivo.
Cerrar el semáforo despierta a los adquirentes pendientes con `SemaphoreError.Closed`.

## `Poll<T>` — el álgebra de dos estados {#poll-the-two-state-algebra}

> **Estado: complete.**
> Conformidad completa de la API pública bajo Nivel 0 (intérprete) y Nivel 2
> (LLVM AOT, `--test-threads 1`). 42 pruebas unitarias + 21 de propiedades + 14
> de integración + 7 regresiones de respaldo; cada ley algebraica
> con forma de `Functor` (identidad, composición, `Pending` como elemento
> absorbente), el viaje de ida y vuelta del isomorfismo con `Maybe` y los protocolos
> `Eq` / `Clone` / `Default` están fijados exhaustivamente sobre un dominio representativo
> de carga útil `Int`. Suite de conformidad:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

El álgebra fundacional de estado de sondeo. Toda superficie asíncrona en la biblioteca estándar
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, comprobaciones de
cancelación, …) devuelve `Poll<T>` como su señal de finalización en la ruta crítica.

```verum
public type Poll<T> is
    | Ready(T)      // cálculo completado con valor
    | Pending;      // aún no completado — el llamador debe volver a sondear
```

### Predicados {#predicates}

```verum
p.is_ready() -> Bool         // O(1), en línea (inlined)
p.is_pending() -> Bool       // O(1), en línea; is_ready ⊕ is_pending = true ∀ p
```

### Aplicación funtorial (`map`) {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` es el elemento absorbente: `Pending.map(f) == Pending` para cualquier
`f`; la clausura nunca se invoca. `Ready(t).map(f)` materializa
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
de abajo; ambas juntas forman un isomorfismo estructural entre
`Poll<T>` y `Maybe<T>` en la superficie observable.

### Conversiones {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Implementación general eliminada.** Una implementación general anterior `From<T> for Poll<T>`
> fue eliminada: bajo cualquier sustitución `T = Maybe<U>` se
> superponía con `From<Maybe<T>>` y el selector de coherencia de implementaciones
> enrutaba silenciosamente `Poll.from(non_maybe_value)` por la rama `Maybe` —
> colapsando el resultado a `Poll.Pending` independientemente de la entrada. Escriba
> `Poll.Ready(value)` directamente; es la forma explícita e inequívoca
> y produce código idéntico byte a byte.

### `Poll<Result<T, E>>` — composición de resultado asíncrono {#poll-async-result-composition}

`map_ok` / `map_err` viven sobre la forma `Poll<Result<T, E>>` para que las funciones
asíncronas cuyo `Output` es `Result<T, E>` se compongan sin
desestructuración intermedia.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // abreviatura de Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // abreviatura de Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` sigue siendo el elemento absorbente en ambas ramas:
`Pending.map_ok(f) == Pending` y `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (sin reenvolver); simétrico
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
| **Identidad de funtor** | `p.map(\|x\| x) == p` |
| **Composición de funtor** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending absorbe map** | `Pending.map(f) == Pending` |
| **Ida y vuelta con Maybe** | `Poll.from(p.ready()) == p` |
| **Preservación de rama Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; simétrico para `map_err` |
| **Eq reflexiva / simétrica / transitiva** | leyes estándar de igualdad sobre el portador de dos variantes |
| **Invarianza de Default** | `Poll.default() = Pending` para todo tipo de carga útil |

### Concordancia de patrones {#pattern-matching}

`Poll<T>` es exhaustivo en dos ramas; anídelo con `Maybe` o `Result` para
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

`FutureExt.map` llama a su retrollamada una vez, cuando el futuro de entrada produce `Ready`.
Por ejemplo, suponga que `reading` produce `Pending` dos veces y luego `Ready(41)`.
Si `adjust` suma `32` a un entero, `reading.map(adjust).await` devuelve `73`.

`FutureExt.block()` consume el futuro y lo sondea con un despertador sin operación (`noop_waker`). Tras
`Pending` cede el hilo actual y vuelve a sondear. Úselo para futuros que
progresan en sondeos sucesivos. Use el entorno de ejecución asíncrono para futuros que necesitan
un evento de E/S, un temporizador o un canal para despertarlos.

Un futuro puede devolver una referencia proporcionada por su llamador. Por ejemplo, un futuro
que guarda `source: &Int` puede devolver `Pending` mientras actualiza un campo `Bool`,
y luego devolver `Poll.Ready(self.source)`. El llamador debe mantener vivo el entero
original mientras usa el resultado. Una referencia a un campo propio del futuro consumido
o al contexto temporal de sondeo no puede escapar de `block()`.

Cuando un futuro concreto devuelve una referencia proporcionada por su llamador, `.await`
preserva el tiempo de vida de esa referencia a través de `Pending` y `Ready`. Si
`poll` devuelve `&self.value`, mantenga el futuro en una vinculación local. Use la
referencia antes de volver a sondear o modificar el futuro.

En el intérprete, esperar un futuro temporal lo descarta una vez cuando el sondeo
devuelve `Ready` o lanza una excepción. El llamador recibe el valor lanzado original.
Esperar un futuro con nombre lo mantiene vivo hasta que su propietario lo descarta.

Esperar un parámetro de tipo `F: Future` llama a su método `poll` seleccionado.
Una función asíncrona genérica puede reenviar el futuro y devolver `F.Output`.
Para un resultado que toma prestado un valor del llamador, mantenga ese valor vivo hasta el
último uso del resultado. En código nativo, desreferenciar una referencia capturada por
una rama de `select` puede devolver actualmente su dirección.

Una función genérica puede publicar qué futuro espera. Por ejemplo,
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` puede
importarse y llamarse con un futuro que devuelve una referencia proporcionada por el
llamador. El llamador necesita evidencia de que el `poll` seleccionado devuelve esa
referencia. Un resultado que apunta dentro del futuro consumido o de su contexto temporal
de sondeo recibe `E312`. Una función que solo devuelve un valor de respaldo separado
puede aceptar el mismo futuro sin sondearlo.

Una implementación importada cuyo archivo suministra solo la declaración de
`poll` puede producir `E312` para un resultado de referencia, incluido uno devuelto por
`Poll.Ready(self.source)`. El comprobador necesita el origen de esa referencia.

### Factorías {#factories}

```verum
ready(value) -> ReadyFuture<T>             // completa inmediatamente
pending<T>() -> PendingFuture<T>         // nunca completa
lazy(|| compute()) -> Lazy<F, T>           // clausura diferida
```

### Combinadores (también disponibles en `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // para hijos que devuelven Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // fallo rápido ante Err
select(fut1, fut2)             -> Select2                 // gana el primero en completar
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // ganador; perdedor cancelado
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(fut, duration)         -> Result<T, TimeoutError>
```

`core.async.select.select_all` sondea los futuros en orden de entrada hasta que uno está
listo. Su `value` y su `index` de base cero identifican al ganador. La lista
`remaining` transfiere los otros futuros al llamador en su orden original.
Una entrada vacía devuelve `SelectError.EmptyInput`.

`core.async.select.try_first` espera cada futuro en orden de entrada hasta que uno
tiene éxito. Devuelve ese valor y libera los futuros no sondeados. Si cada
futuro falla, devuelve `TryFirstError.LastError` con el último error. Una entrada
vacía devuelve `TryFirstError.EmptyInput`.

`try_join_all(futures).await` sondea los hijos en orden de entrada. Cuando un hijo
devuelve un error, la llamada devuelve ese error inmediatamente y libera los otros
hijos. En caso de éxito, los valores aparecen en orden de entrada incluso cuando hijos posteriores
terminan primero. Una entrada vacía tiene éxito con una lista vacía.

`join(left, right).await` preserva el orden de las dos entradas. Si cada hijo
devuelve una referencia proporcionada por el llamador, el par conserva esas dos referencias.
Ambas referencias siguen apuntando a los enteros originales. Por ejemplo, desreferenciar
los resultados de entradas que refieren a `41` y `32` da una suma de `73`.

Un sondeo pendiente mantiene vivos a ambos hijos. Cuando ambos completan en el siguiente sondeo,
`join` devuelve sus salidas y libera cada hijo una vez. Con `select`, si el
hijo izquierdo está pendiente y el hijo derecho devuelve `73`, el resultado es
`SelectResult.Right(73)`. Ambos hijos han sido liberados cuando este sondeo regresa.

`core.async.future.select(left, right).await` sondea primero al hijo izquierdo.
Si ambos están listos, devuelve `SelectResult.Left` y descarta al hijo derecho.
El hijo ganador puede devolver una referencia a un valor propiedad del llamador. Cada hijo
debe mantener las referencias a sus propios campos y al contexto de sondeo dentro de su
`poll`. Si el comprobador no puede establecer ese tiempo de vida, la llamada recibe `E312`.

---

## Tareas {#tasks}

Las API de tareas se declaran en
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
`TaskId` es opaco: obténgalo de `Task.id()` o `JoinHandle.id()`, compare
identificadores con `PartialEq` / `Eq` y use `as_int()` para leer su identidad
numérica. Su campo y constructor son privados. `JoinError` también admite
`PartialEq` y `Eq`; sus variantes son `Cancelled` y `Panicked`.

| Operación | Resultado / comportamiento |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` para el futuro proporcionado |
| `spawn_blocking(f)` | `JoinHandle<T>` para una función bloqueante que devuelve `T` |
| `spawn_detached(future)` | Inicia una tarea sin un manejador de unión (`JoinHandle`) |
| `yield_now()` | `YieldNow`, un futuro de planificación cooperativa |
| `h.cancel()` | Solicita la cancelación de un `JoinHandle` |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` a través de la implementación `Future` del manejador |

Una retrollamada bloqueante puede transferir un valor propio a su trabajador. Pase una función
síncrona con nombre, o pase una clausura `move` directamente a `spawn_blocking`.
Los valores capturados y el resultado deben implementar `Send`. Por ejemplo, si
`input` posee un registro `Send` con `n` igual a `74`, entonces
`spawn_blocking(move || { input.n + 3 })` produce un manejador que completa
con `Result.Ok(77)`. Capturar una referencia a una variable local del llamador
falla la comprobación de transferencia.

Su implementación de `Future` añade el resultado de unión: para una tarea cuyo `T` es
`Result<Value, WorkError>`, su `Output` es
`Result<Result<Value, WorkError>, JoinError>`. Un error de aplicación y un
error de unión ocupan capas diferentes; `Cancelled` y `Panicked` no tienen
carga útil.

**Limitación conocida:** la palabra clave `spawn` también tiene una ruta de manejador de tarea
del compilador que produce directamente el resultado del cuerpo de la tarea. Los métodos del
registro de la biblioteca y `Future.Output` no deben asumirse para todo manejador de palabra clave,
ni obtenerse añadiendo una anotación. Véanse los
[contratos de finalización de tareas](/es/docs/cookbook/async-basics#task-results-and-join-errors)
antes de almacenar manejadores en una colección o un envoltorio genérico.

### `JoinSet<T>` — colección dinámica de tareas {#joinset-dynamic-task-collection}

```verum
let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` ES el futuro — `implement<T> Future for JoinSet<T>`
// con `Output = Result<T, JoinError>`. Esperarlo produce la PRIMERA
// tarea que termina y la elimina del conjunto, de modo que la condición
// del bucle es si está vacío. No existe `join_next`.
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
registro. Llame a `tx.clone()` cuando dos propietarios necesiten enviar. Descartar un emisor
deja a sus pares conectados. Después de descartar el último emisor, el receptor
puede vaciar los mensajes en cola y luego `try_recv()` informa `TryRecvError.Disconnected`.
Descartar el receptor hace que `try_send(value)` devuelva el valor no enviado en
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // no acotado
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)
unbounded_channel<T>()                                  // alias de channel()
bounded_channel<T>(cap)                                 // alias de bounded()

// API síncrona
tx.send(value)  -> Result<(), SendError<T>>               // bloquea (futex) si acotado lleno
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // con plazo límite

// API asíncrona — esperable con contrapresión basada en waker
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token)                        // Future; Err(Cancelled) al dispararse el token
tx.closed() -> ChannelClosed<T>                           // Future<()>; completa al cerrarse

// Inspección
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Receptor
rx.recv() -> Maybe<T>                                     // síncrono bloqueante
rx.recv_fut() -> RecvFut<T>                               // Future asíncrono explícito
rx.recv_cancellable(&token)                               // Future; Err(Cancelled) al dispararse el token
rx.recv_many(&mut buf, max) -> Int                        // vaciado por lotes bajo un bloqueo
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected

// Receiver implementa Stream<Item = T> — funciona con `for await msg in rx { ... }`
// y todos los combinadores de StreamExt (map, filter, take, etc.).
```

### Contrapresión asíncrona {#async-backpressure}

El extremo emisor puede clonarse. El extremo receptor tiene un solo propietario
y puede moverse. Un canal acotado acepta `send_async(value)` inmediatamente
cuando tiene espacio. Un envío listo completa sin clonar su despertador (`waker`). Cuando la
cola está llena, el sondeo registra el despertador del emisor. Si se libera espacio o el
receptor se cierra durante el registro, el emisor programa otro sondeo.
Extraer un mensaje despierta a los emisores en espera para que reintenten. Descartar un envío pendiente
elimina su registro.

Cada llamada a `rx.recv_fut()` crea un futuro con su propio registro de despertar.
Varios futuros de recepción pueden esperar en el mismo extremo. Descartar uno cancela
su espera y deja registrados a los demás lectores. Volver a sondear una recepción pendiente
reemplaza su despertador. Un mensaje almacenado en búfer se entrega una vez, y un canal cerrado y
vaciado devuelve `Maybe.None`. Ambas rutas listas omiten clonar el despertador.

Cerrar el receptor despierta a los emisores pendientes. El siguiente sondeo devuelve
`Result.Err(SendError(value))` con el valor original no enviado. Una referencia
almacenada en el mensaje conserva el tiempo de vida de su referente. Los mensajes ya
presentes en la cola siguen disponibles para el receptor. Un `send(value)` síncrono
espera en la misma condición de capacidad usando una palabra de espera del sistema operativo.

### Integración de cancelación {#cancellation-integration}

Ambas variantes asíncronas aceptan un parámetro `&CancellationToken` mediante
`*_cancellable` — al dispararse el token, el futuro se resuelve inmediatamente
con `Err(CancellationError)` o `Err(CancellableSendError.Cancelled(..))`,
da de baja su despertador y devuelve el control. Patrón:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // canal cerrado
        Err(_)      => return,   // se disparó el apagado
    },
    _ = idle_timeout.await => return,
}
```

### Un solo disparo — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Cada extremo tiene un solo propietario. Descartar el emisor antes de enviar despierta a un
receptor en espera, que devuelve `Err(RecvError)`. Si el receptor ya ha sido
descartado, `send(value)` devuelve el valor no enviado en `Err(value)`.

### Difusión (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Emisor
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // devuelve número de oyentes
tx.clone() -> BroadcastSender<T>                           // multiproductor
tx.subscribe() -> BroadcastReceiver<T>                     // nuevo receptor que empieza ahora
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Receptor — implementa Future Y Stream
rx.recv() -> BroadcastRecv<T>                              // futuro esperable
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Políticas de rezago — `LagPolicy` {#lag-policies-lagpolicy}

Un receptor aplica su política de rezago cuando vuelve a sondear o llama a `try_recv()` después de que el anillo haya sobrescrito un mensaje no leído.

| Variante | Semántica |
|---|---|
| `LagTolerant` (predeterminada) | Devuelve `BroadcastRecvError.Lagged(n)`; avanza al mensaje disponible más antiguo. |
| `DropOldest` | Avanza en silencio; nunca devuelve `Lagged`. Los emisores nunca se bloquean. |
| `DropSlowReceiver` | Cierra esa suscripción y decrementa una vez el recuento de receptores activos. Las recepciones posteriores devuelven `Closed`. |

Cada extremo es afín. Asignarlo a una nueva vinculación transfiere el manejador.
Llame a `tx.clone()` para un segundo productor y a `tx.subscribe()` para un receptor
con su propio cursor. Un nuevo receptor comienza en la posición actual de publicación.

Cada recepción toma una copia tipada del valor publicado. Los lectores de `Text` poseen
su texto, y las copias de `Shared<T>` retienen la misma asignación. Para distribuir
el acceso a un objeto afín, publique un manejador `Shared<T>` hacia él. Leer un
valor afín sin envolver desde un canal de difusión falla la comprobación de propiedad.

`BroadcastReceiver<T>` implementa tanto `Future<Output = Result<T, BroadcastRecvError>>`
(`.await` directo) como `Stream<Item = Result<T, BroadcastRecvError>>` (bucles `for-await`
y combinadores). Descartar el último emisor cierra el canal y despierta a los receptores
pendientes. Cada receptor puede vaciar sus valores restantes antes de observar
`Closed`. Los despertadores se ejecutan después de que el canal libera sus bloqueos de publicación y registro.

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
iter(iterable) -> Iter<I>                    // cualquier IntoIterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty
repeat(item) -> StreamRepeat<T>              // infinito (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn
poll_fn(|cx| ...) -> StreamFromFn
stream_unfold(initial, step) -> StreamUnfold
interval(duration) -> Interval
```

`once_future(fut)` sigue sondeando el mismo futuro después de `Pending`. Produce un elemento al completarse. Los sondeos posteriores devuelven el fin del flujo. El futuro proporcionado permanece vivo hasta que el flujo es descartado.

`stream_repeat_n(item, n)` llama a `clone()` para los primeros `n - 1` elementos y mueve el valor almacenado hacia fuera en el sondeo final. Un recuento no positivo produce un flujo vacío con una sugerencia de tamaño (`size_hint`) exacta de cero.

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

Un flujo `peekable` mantiene un elemento listo hasta que `poll_next` lo transfiere al llamador.
Las llamadas repetidas a `peek` toman prestado el mismo elemento. Descartar el cursor libera un
elemento almacenado en búfer. El cursor también almacena en caché el fin de flujo. Tras `Pending`, el siguiente
`peek` vuelve a sondear la fuente.

`then(make)` sondea un futuro mapeado a la vez. Si ese futuro devuelve `Pending`,
el siguiente sondeo lo reanuda antes de solicitar otro elemento fuente. Descartar el adaptador libera su futuro pendiente.

Una fuente pendiente deja sin cambios la cuenta de saltos. Sobre la entrada `3`, `5`, `7`, `9`,
`skip(2)` produce `7` y `9`. Un predicado `skip_while` que comprueba si un elemento
es menor que `6` examina `3`, `5` y `7`. Produce `7` y `9` y termina tras
tres llamadas al predicado.

`intersperse(separator)` produce un clon del separador entre elementos
adyacentes. Para una fuente que produce `2`, hace una pausa y luego produce `3` y `5`, usar
`0` como separador produce `2, 0, 3, 0, 5`. Tras producir un separador,
el adaptador retiene el siguiente elemento hasta que el llamador vuelve a sondear o descarta el cursor.

`fuse()` descarta su fuente en el primer fin de flujo. Los sondeos posteriores devuelven
`Poll.Ready(Maybe.None)` inmediatamente. Descartar el cursor mientras su fuente
está pendiente también libera la fuente.

`filter`, `take_while`, `find`, `any` y `all` pasan cada elemento disponible al predicado por referencia compartida. Una fuente pendiente deja el predicado intacto. Sobre un flujo de `41`, `6` y `8`, un predicado de número par hace que `filter` produzca `6` y `8` en orden. Con la misma entrada, `find` devuelve `6` tras examinar dos elementos. `take_while` se detiene en `41` y los sondeos posteriores dejan el predicado intacto.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(rate)           s.debounce(duration)      s.chunks(n)
```

`flatten()` llama a `into_stream()` una vez por cada elemento externo. Mantiene el cursor interno a través de `Pending` y lo sondea hasta completarse antes de avanzar el flujo externo. Descartar el adaptador también descarta su cursor interno activo. `flat_map(f)` aplica `f` a cada elemento externo, convierte su resultado en un flujo y mantiene ese cursor a través de `Pending`.

`inspect` observa cada elemento listo y luego lo produce sin cambios. Con entradas `2`, `3` y `5`, una retrollamada `scan` que empieza en `10`, suma cada elemento y devuelve `Maybe.Some(total)` produce `12`, `15` y `20`. Un sondeo pendiente de la fuente deja ambas retrollamadas inactivas.

`buffered(capacity)` lee por adelantado hasta `capacity` elementos y los produce en
orden de origen. La capacidad debe ser positiva. Si la fuente devuelve `Pending`,
el adaptador aún puede producir un elemento almacenado en búfer. Vacía el búfer antes de
informar el fin del flujo.

`StreamExt` no tiene método `buffer_unordered` ni `timeout_each`. Para un plazo límite
por elemento, envuelva cada futuro en un `timeout`.

### Consumidores (terminales) {#consumers-terminal}

```verum
s.next() -> Poll<Maybe<Item>>
s.try_next() -> Poll<Maybe<Result<T, E>>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> B
s.reduce(|a, b| ...) -> Maybe<Item>
s.collect<C>() -> C
s.find(|x| pred) -> Maybe<Item>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.last() / s.nth(n)
s.position(|x| pred) -> Maybe<Int>
```

`for_each_concurrent(limit, f)` devuelve un futuro que llama a `f` para cada elemento
y sondea los futuros resultantes. Cada uno debe devolver `()`. Use `Maybe.Some(n)`
con un `n` positivo para acotar el número de futuros sin terminar. `Maybe.None`
deja ese número sin acotar.

Si la fuente devuelve `Pending`, el consumidor permanece pendiente incluso cuando no
hay futuros hijos en ejecución. Se completa una vez que la fuente ha terminado y todos
los hijos han finalizado. Con algunas retrollamadas, el compilador puede rechazar llamadas
repetidas a `StreamForEachConcurrent.poll` con `E312`. La lógica de sondeo está en
`core/async/stream.vr`.

### Ejemplo {#example}

```verum
async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .throttle_filter(|v| v.delta() > 0.01);

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(&f"reading: {reading}");
    }
}
```

---

## Generadores {#generators}

Los constructores en `core.async.generator` producen elementos bajo demanda. Una retrollamada
síncrona pasada a `Generator.from_fn` o `generator_from_fn` produce cada
`Maybe.Some(item)`. El primer `Maybe.None` libera la retrollamada y sus capturas.
`AsyncGenerator.from_fn` acepta una retrollamada de sondeo con la firma
`fn(&mut Context) -> Poll<Maybe<T>>`. Recibe el contexto del llamador en cada
sondeo. `Pending` mantiene viva la retrollamada y `Ready(None)` termina el flujo.
`close()` libera anticipadamente una retrollamada activa. Los sondeos posteriores informan agotamiento.

| Constructor | Secuencia |
| --- | --- |
| `generator_range(start, end)` | Enteros desde `start` hasta `end` exclusivo. Un rango vacío o descendente no produce elementos. |
| `generator_repeat(value)` | Clones de la semilla hasta que `close()` la libera. |
| `generator_successors(first, step)` | La semilla, luego los resultados sucesivos de `step`. El elemento implementa `Copy` y la retrollamada lo toma por valor. |
| `generator_unfold(initial, step)` | Cada llamada toma propiedad del estado y devuelve `(item, next_state)`. Esto acepta estado afín. |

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

`first_four_powers()` devuelve 15. Un bucle `for` puede impulsar un iterador que porta una retrollamada
a través de múltiples elementos. Dos expresiones `next()` separadas sobre la misma
variable local que porta una retrollamada aún pueden ser rechazadas durante la comprobación de tiempo de vida, incluso para
una función con nombre sin capturas.

Con un generador de rango, encadenar `filter` y `map` puede fallar durante la búsqueda
de métodos. Recoger un adaptador `take` en una lista puede fallar en el intérprete
cuando resuelve `FromIterator`.

### Sintaxis de funciones generadoras {#generator-function-syntax}

Las funciones generadoras declaradas con `fn*` usan un marco de lenguaje suspendido. El
intérprete de bytecode puede rechazar la primera reanudación de una función como
`fn* numbers(seed: Int) -> Int { yield seed; }` con
`incompatible owned parameter calling conventions`. Los constructores por retrollamada
anteriores se ejecutan a través de métodos ordinarios de iteradores y flujos. [Sintaxis y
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
// `return` (sin valor) termina el generador
```

Los generadores asíncronos admiten `.await`:

```verum
// `Http.get_streaming` y `body.next_chunk()` no existen —
// `Response` guarda su cuerpo como un campo `List<Byte>` y una respuesta se
// recibe por completo cuando usted la posee. El `.await` que un generador puede
// usar es la propia petición.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") using [Http] {
    handle(event);
}
```

---

## Nursery — concurrencia estructurada {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // el nombre del campo coincide con la sintaxis superficial
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // fallo de una sola tarea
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

// Funciones con ámbito de la biblioteca estándar:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` pasa a la retrollamada un `Shared<Nursery>`. Llame a
`scope.get().try_spawn(future)` para enviar un hijo al entorno de ejecución activo.
El futuro y su salida deben satisfacer `Send`. Una llamada exitosa devuelve un
`TaskHandle<T>` para esperar el resultado o solicitar la cancelación con
`abort()`. Descartar ese manejador deja al `nursery` responsable del hijo.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Todas las copias del manejador observan el mismo estado de admisión. Tras la finalización
normal del ámbito, `try_spawn` devuelve `NurseryError.Closed`. La cancelación
devuelve `NurseryError.Cancelled`. Alcanzar un límite de concurrencia configurado
devuelve `NurseryError.TaskLimitExceeded { limit, attempted }`. El método de conveniencia
`spawn` entra en pánico ante estos fallos.

### Un plazo límite en un `nursery` léxico {#a-deadline-on-a-lexical-nursery}

En el intérprete, esta función devuelve 504. La tarea en espera se interrumpe en su siguiente punto de suspensión y el `nursery` espera por ella antes de regresar. El presupuesto utiliza milisegundos enteros. Una operación bloqueante puede prolongar la espera.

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

- Las funciones con ámbito esperan hasta que todo productor admitido termine, falle o
  acuse recibo de la cancelación. Descartar un `Nursery` poseído directamente solicita
  la cancelación para sus hijos restantes.
- `spawned_count()` cuenta las admisiones. `pending_count()` y
  `completed_count()` reflejan el retiro de productores con independencia del consumo
  de resultados.
- `CancelAll` solicita la cancelación de hermanos ante el primer fallo observado.
  `WaitAll` recopila todos los fallos. `FailFast` preserva el primer fallo
  observado, luego cancela y drena los hijos restantes antes de regresar.
- Un tiempo de espera agotado registra los recuentos pendientes y completados e inicia la cancelación.
  Las funciones con ámbito esperan entonces a que se retiren los productores restantes.
- Las tareas lanzadas heredan la pila de contextos.

---

## Cancelación {#cancellation}

La cancelación cooperativa se implementa en `core.async.cancellation`.
Una tarea cancelada sigue ejecutándose hasta alcanzar un *punto de cancelación*: un
`.await` sobre un futuro consciente de la cancelación, una comprobación explícita de `throw_if_cancelled`
o la salida de un `CancelScope`.

### Tipos centrales {#core-types}

```verum
// Origen de una bandera de cancelación.
CancellationTokenSource.new()
  .token()     -> CancellationToken                  // manejador observador (económico de clonar)
  .cancel()                                          // con CancelReason.Cancelled por defecto
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .linked_to(&parent)                                 // origen hijo, propaga desde el padre

// Manejador para observar o cancelar la bandera compartida.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // retrollamada síncrona; baja RAII
  .child_source() -> CancellationTokenSource          // árbol de propagación
  .combine(&[t1, t2, ...]) -> CancellationToken       // agregación cualquiera-de (fn estática)
  .with_timeout(Duration) -> CancellationToken        // autocancelación (fn estática)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // centinela; nunca se dispara
```

`CancellationTokenSource.token()` devuelve un observador propio. Puede devolverlo junto con su origen o conservarlo después de que el origen salga del ámbito. El token devuelto por `GracefulShutdown.token()` también comparte la bandera sin tomar prestado el controlador.

`CancellationToken` implementa `Clone`. El original y sus copias comparten una misma bandera de cancelación, incluso cuando un token se copia dentro de `Maybe<CancellationToken>`. Llamar a `cancel()` sobre cualquiera de estos manejadores hace que `is_cancelled()` sea verdadero para todos ellos. Un `CancellationToken.new()` independiente tiene su propia bandera.

### Motivos estructurados {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

Los hijos de un padre cancelado ven `ParentCancelled` — no el propio motivo
del padre. Esto hace explícita la trazabilidad estructurada.

### Integración esperable {#awaitable-integration}

`token.cancelled()` devuelve un `CancelledFuture` que completa con el
`CancelReason` del token. Compóngalo con `select`:

```verum
select {
    r   = work().await           => Ok(r),
    res = token.cancelled().await => Err(res),
}
```

Los sondeos pendientes repetidos con un despertador equivalente mantienen un único registro. Cuando cambia la dirección de datos o una retrollamada de despertar, el siguiente sondeo reemplaza el despertador anterior. Cancelar el token despierta una vez al despertador actual. Descartar el futuro pendiente elimina su registro.

### Puente de retrollamada síncrona — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... hacer trabajo ...
// Descartar `reg` da de baja ANTES de que se dispare la cancelación. Si la cancelación ya
// ocurrió, la retrollamada se disparó de forma síncrona dentro de `register()`.
```

### Cancelación con ámbito — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... trabajo ...
// Descartar `scope` cancela `token` (salvo que se haya llamado a `scope.dismiss()`).
```

Variantes de ámbito:

```verum
CancelScope.new()                              // autocancelación al descartar
CancelScope.linked_to(&parent_token)           // patrón de origen hijo
CancelScope.with_timeout(Duration)             // autocancelación + tiempo de espera
scope.dismiss()                                // desactivar la cancelación al descartar
scope.cancel()                                 // explícita
```

### Reglas de propagación (normativas) {#propagation-rules-normative}

1. **Padre → hijo**: `source.cancel()` se propaga a todo token enlazado
   mediante `child_source()` / `linked_to()`. Los hijos se disparan con
   `CancelReason.ParentCancelled`.
2. **Combinación**: los tokens de `CancellationToken.combine(&inputs)` se disparan cuando
   se dispara cualquiera de las entradas.
3. **Idempotencia**: las llamadas posteriores a `cancel_with()` tras una cancelación no tienen
   efecto; prevalece el motivo de la primera llamada.
4. **Las retrollamadas y despertadores registrados** se vacían bajo bloqueo y luego se
   invocan sin mantener el bloqueo (sin reentrada).
5. **Los registros / futuros descartados** se dan de baja automáticamente.

## Suscripción asíncrona a señales — `core.signal` {#async-signal-subscription-core-signal}

En Linux y macOS, `ctrl_c()`, `terminate()` y `hup()` esperan por SIGINT, SIGTERM y SIGHUP, respectivamente. Las tres devuelven `Result<(), SignalStreamError>`. Los servicios que manejan varias señales de apagado pueden usar la señal devuelta para decidir si recargan o salen.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Para notificaciones repetidas, `signal_stream(&signals)?` crea un `AsyncIterator` de `Result<Signal, SignalStreamError>`. Cada suscriptor puede observar una entrega de forma independiente y las llegadas de la misma señal pueden fusionarse. Véase la [referencia de suscripción a señales](./signal.md).

## Temporizadores {#timers}

```verum
sleep(duration) -> Sleep                   // esperar para suspender
sleep_ms(ms)                               sleep_secs(secs)
sleep_until(deadline: Instant) -> SleepUntil

delay(future) -> Delay<F>                  // retrasar futuro por una duración
timeout(future, duration) -> Timeout<F>    // -> Result<T, TimeoutError>
debounce(future) -> Debounce<F>            // suprimir llamadas rápidas
throttle(future) -> Throttle<F>            // limitar tasa

interval(duration) -> Interval              // flujo que dispara según programación
```

```verum
let mut ticker = Interval.new(500.millis());
loop {
    ticker.tick().await;
    update_ui();
}
```

---

## Entorno de ejecución y ejecutor {#runtime-and-executor}

```verum
type RuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type TimeoutError is ();
type ExecutionEnv is { ... };               // contexto θ+

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // no existe variante con plazo límite
```

Dentro de un `AsyncRuntime` en ejecución, `.await` sobre un `Future` le proporciona un despertador. Mientras ese futuro está pendiente, el entorno de ejecución atiende las tareas en cola y los temporizadores vencidos. Una tarea puede esperar el `JoinHandle` de un hermano inmediatamente después de lanzarlo. Fuera de un entorno de ejecución registrado, esperar un futuro autónomo continúa sondeándolo tras cesiones cooperativas.

### Asistentes globales {#global-helpers}

```verum
block_on(future) -> Output                 // usa el entorno de ejecución predeterminado
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Ejecutor monohilo para futuros `!Send`:

```verum
let exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` NO toma ningún futuro y devuelve el
// número de tareas que impulsó. Lance todo primero y luego impulse.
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
`run_until_complete` sobre un ejecutor vacío regresan sin fallo. El pánico requiere una
tarea lanzada que realmente llegue a impulsarse, por lo que una sonda que se detuviera antes de
eso informaría que la API está sana. `block_on` también falla, de forma distinta:
`method 'poll' not found on receiver of runtime kind Int`.

**Qué impulsa un futuro hoy**, probado antes de recomendarlo aquí:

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

`spawn` devuelve un manejador y esperar ese manejador impulsa la tarea hasta su
finalización — esperar funciona desde un `fn main` síncrono. Esa es la
forma que utiliza el ejemplo asíncrono distribuido y es la que debe usarse
hasta que desaparezca esta nota.

:::

---

## Configuración de lanzamiento (`spawn`) {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` envía un futuro al entorno de ejecución activo y devuelve un `JoinHandle` para su salida. Tanto el futuro como su salida deben implementar `Send`. La planificación utiliza los valores predeterminados del entorno de ejecución activo. Los ajustes de prioridad, aislamiento, recuperación, reinicio, tiempo de espera y nombre actualmente no tienen efecto de planificación a través de esta función.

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

`execute_with_retry_config(f, config)` aplica retroceso exponencial. `RetryConfig.new` recibe el número total de intentos, el retardo inicial en milisegundos, el retardo máximo en milisegundos y el factor de crecimiento entero. El máximo se aplica a cada retardo, incluido el primero. El valor predeterminado permite tres intentos, con un retardo inicial de 100 ms, un factor de dos y un tope de 5 s.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Disyuntor {#circuit-breaker}

`CircuitBreakerConfig.new` acepta el número de fallos consecutivos que abre el circuito, el enfriamiento en milisegundos y el número máximo de llamadas de prueba durante la recuperación. Los tres valores deben ser no negativos. Un umbral de fallos de cero abre el circuito en su primer fallo. Un límite de pruebas de cero impide que un circuito abierto admita llamadas de recuperación.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Tras el enfriamiento, cada comprobación `is_call_allowed()` exitosa reserva una prueba. Las comprobaciones posteriores devuelven `false` una vez alcanzado el límite de pruebas. Una prueba exitosa cierra el circuito. Una prueba fallida inicia otro enfriamiento. Un éxito informado mientras el circuito ya está abierto lo deja abierto.

---

## Asistentes paralelos {#parallel-helpers}

Los asistentes consumen una lista en orden de entrada. `parallel_map` devuelve un valor
por entrada, `parallel_filter_map` conserva cada carga útil `Some` y
`parallel_for_each` llama a su visitante una vez por elemento. Un mapeador puede devolver
un valor propio o una referencia a un argumento externo que viva lo suficiente.
El intérprete admite un visitante que captura un `Shared<AtomicInt>` por
valor. Rechaza un visitante que muta una variable de pila capturada.

`parallel_reduce` realiza un plegado por la izquierda y devuelve `Maybe.None` para una
lista vacía. Estos cuatro asistentes procesan su entrada secuencialmente para cualquier
número de trabajadores, incluido cero.

`parallel_scan_exclusive` toma una operación asociativa y un valor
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
type ExecutorHandle is { ... };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>

async_sleep_ms(ms) / async_sleep_ns(ns)
```

`future_poll_sync` sondea un `Future` una vez. Devuelve `Maybe.Some(output)` al completarse y `Maybe.None` mientras está pendiente. El futuro recibe el despertador del `Context` del llamador. Para un bucle de sondeo manual, mantenga vivo el despertador y cree un contexto a partir de él para cada sondeo. Una salida prestada sigue el tiempo de vida de su origen.

---

## `Waker` y `Context` {#waker-and-context}

```verum
type Waker is { ... };
type Context<'a> is { waker: &'a Waker };
type RawWaker     is { ... };
type RawWakerVTable is { ... };

noop_waker() -> Waker
Context.from_waker(&waker) -> Context<'a>

waker.wake()         // consume, encola la tarea
waker.wake_by_ref()  // encola sin consumir
waker.clone()
```

Un clon posee su manejador de notificación y puede sobrevivir al despertador original o
al contexto de sondeo. Los adaptadores que implementan retrollamadas en crudo construyen un despertador
con `unsafe { Waker.from_raw(raw) }`. El llamador transfiere un manejador vivo
y garantiza que cada clon conserve datos y retrollamadas válidos.
`wake_by_ref` preserva el manejador. Tanto `wake` como `drop` lo consumen.

---

## Herencia de contexto a través de `.await` y `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` preserva literalmente la pila de contextos actual.
- `spawn` toma una instantánea de la pila de contextos del padre en el momento del lanzamiento.
- `nursery { spawn ... }` — las tareas heredan los contextos del `nursery`.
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

Use `try_acquire()` para intentar la adquisición sin esperar. Transfiera el
permiso a la operación que posee la ranura, o llame a `permit.release()` para
devolverlo anticipadamente. `add_permits(n)` aumenta la capacidad disponible.
Cerrar el semáforo rechaza nuevas adquisiciones y despierta a los en espera pendientes.

Despliegues típicos:

  - distribución de salida acotada (N peticiones HTTP concurrentes)
  - obtención de conexiones de un pool de BD
  - limitación de tasa de tareas asíncronas ligadas a CPU (N inferencias paralelas)
  - contrapresión productor/consumidor sin un canal

## `backoff` — políticas de retardo de reintento {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Ok(r)    => return r,
        Err(_)   => match bo.next_delay() {
            Some(d) => async_sleep(d).await,
            None    => return Err(MaxAttemptsReached),
        },
    }
}
```

Cuatro estrategias estándar en la industria:

| Estrategia | Fórmula | Notas |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | determinista |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | predeterminada de AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | libro blanco de AWS; óptima para flotas grandes |
| `FibonacciFullJitter` | `base × F(n+1)` con jitter | rampa más suave |

Aritmética entera protegida contra desbordamiento sobre microsegundos. Una vez que
`base × 2^attempt` desbordaría UInt64, el valor en bruto
satura en `cap_us` — valores patológicos de `max_attempts`
se estabilizan en el techo configurado en lugar de desbordarse cíclicamente.

---

## Véase también {#see-also}

- **[sync](/es/docs/stdlib/sync)** — atómicos, mutex y variables de condición usados por el código asíncrono.
- **[runtime](/es/docs/stdlib/runtime)** — `ExecutionEnv`, supervisión.
- **[time](/es/docs/stdlib/time)** — `Duration`, `Instant`, intrínsecos de tiempo.
- **[Lenguaje → asíncrono y concurrencia](/es/docs/language/async-concurrency)** — sintaxis superficial (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Arquitectura → niveles de ejecución](/es/docs/architecture/runtime-tiers)** — detalles internos del ejecutor.