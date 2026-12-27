---
sidebar_position: 15
title: Asincronía y concurrencia
description: "Documentación de Verum: Asincronía y concurrencia."
locale: "es"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/es/docs/language/async-concurrency"
---

# Asincronía y concurrencia {#async-and-concurrency}

Verum proporciona la sintaxis `async` / `.await`, futuros explícitos, tareas lanzadas (`spawn`)
y concurrencia estructurada. Para componerlos correctamente, distingue una
operación que ya se ha ejecutado de un valor que todavía necesita sondeo (*polling*).

## Funciones `async` {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

Llamar a una `async fn` ejecuta su cuerpo de forma ansiosa (*eager*) y devuelve su resultado
declarado. Este es el modelo de llamada del lenguaje en el intérprete y en el
descenso (*lowering*) nativo. El marcador `async` no envuelve ese resultado en un futuro, y añadir
`.await` a una llamada directa no difiere el trabajo ya realizado.

Un bloque `async { … }` sigue la misma regla ansiosa: se ejecuta inmediatamente
y tiene el tipo del resultado de su cuerpo. Permite `.await` dentro del bloque
sin convertir la función envolvente en un contexto asíncrono. Las referencias devueltas
por el bloque conservan sus restricciones ordinarias de préstamo y tiempo de vida;
`async` no extiende el tiempo de vida de un valor local. Usa `spawn { … }` cuando el
trabajo deba pertenecer a una tarea separada.

Los futuros explícitos y las tareas lanzadas tienen mecanismos de finalización separados.
Su planificación, cancelación y limitaciones entre niveles se describen a continuación;
la ley de llamada ansiosa no implica que esos mecanismos estén completos.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // La llamada ansiosa suministra Int directamente.
    print(takes_int(answer()));
}
```

Esto importa al pasar trabajo a un límite de tiempo de espera (*timeout*), cancelación o
manejador de pánico: los argumentos se evalúan antes de que la función receptora
se ejecute. Un envoltorio que recibe un `Result` ya calculado no puede interrumpir ni
capturar el trabajo que lo produjo. Usa la forma de operación diferida de la API
(una clausura o un futuro explícito) cuando el límite deba rodear la
operación misma. Diferir la llamada es solo el primer requisito para
un tiempo de espera: una clausura bloqueante aún puede ocupar su hilo hasta que
retorne. La operación y la API de tiempo de espera deben soportar sondeo cooperativo
u otro mecanismo explícito de interrupción.

## `.await` {#await}

Existen tres casos distintos:

| Expresión esperada | Qué impulsa la finalización |
|---|---|
| Un valor explícito que implementa `Future` | Su método `poll` devuelve `Poll.Pending` o `Poll.Ready(value)`; `.await` produce el `Output` declarado. |
| Un identificador (*handle*) inferido a partir de la palabra clave `spawn` | La finalización de la tarea lanzada, produciendo el resultado de su cuerpo. |
| Una llamada directa a `async fn` | Su resultado calculado de forma ansiosa; la llamada en sí no crea un futuro. |

El protocolo explícito se declara en `core.async.future`. Su `Output`
es un tipo asociado, por lo que un futuro puede producir un escalar, un registro o
`Result<T, E>`. `Poll.Ready(Result.Err(error))` significa que el futuro se ha
completado con un error; es distinto de `Poll.Pending`.

Los futuros propios procedentes de archivos cuyo `Output` se expande mediante
alias de tipos genéricos o renombrados — como `WriteFuture<TcpStream>`, que
produce `IoResult<Int>` — resuelven directamente la disposición de su salida
propia en `.await`, mientras que los futuros que transportan referencias prestadas
a través de límites de suspensión o retorno son rechazados por la comprobación de
préstamos (`E312`).

**Limitación conocida:** las salidas de futuros genéricos anidados arbitrarios y
las combinaciones personalizadas de tipos asociados fuera de envoltorios propios
verificados requieren verificación en el modo de ejecución que utilice tu
aplicación.

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` produce un manejador (*handle*) de tarea. Usa un bloque cuando la operación misma
deba ejecutarse dentro de la tarea hija:

```verum
let handle = spawn { fetch(url).await };
```

La finalización del manejador y `Future.poll` explícito son mecanismos separados
del descenso ansioso de una llamada directa a `async fn`.

La biblioteca `core.async.task.JoinHandle<T>` declara un `Future.Output` de
`Result<T, JoinError>`. La representación de tarea de la palabra clave y este registro de la biblioteca
no comparten una única ruta de finalización verificada: un manejador inferido de la palabra clave
puede producir `T` directamente. Una anotación de tipo de biblioteca no garantiza
soporte de cancelación ni inserta una capa de error de unión (*join error*). Consulta
[límites de resultado de tareas](/es/docs/cookbook/async-basics#task-results-and-join-errors)
para conocer la distinción, especialmente cuando `T` es en sí mismo un `Result`.

**Limitación conocida:** esperar dos veces el mismo manejador
se acepta actualmente. No confíes en el verificador para hacer cumplir una disciplina de manejador
de un solo consumidor. Consume los manejadores por valor al recopilar resultados de tareas.

### Reenvío de contextos {#context-forwarding}

De forma predeterminada, una tarea lanzada **hereda la pila de contextos del padre** —
la tarea ve los mismos contextos `Database`, `Logger`, `Http` y otros
que tenía el padre cuando llamó a `spawn`.

El reenvío explícito nombra qué contextos pasan al hijo; los
demás se descartan:

```verum
spawn using [Database, Logger] async { ... }
// ─ el hijo solo ve Database y Logger, sin Http / sin Clock / ...
```

Esto es tanto una característica de seguridad (evita fugas de capacidades entre
límites de tareas) como una herramienta de auditoría (cada `spawn` enumera exactamente qué
puede usar el hijo).

## `select` {#select}

`select` sondea valores `Future` explícitos o manejadores producidos por la palabra clave `spawn`.
Una rama lista suministra su resultado al cuerpo de la rama. Una rama pendiente no
impide que otras ramas sean sondeadas.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

Este ejemplo imprime `7`: la primera rama está pendiente cuando la segunda pasa a estar
lista. Cada operando debe usar `.await`. Un resultado directo de una `async fn` ansiosa
no puede participar a menos que el valor devuelto implemente `Future` por sí mismo.

Las guardas se ejecutan una vez, en orden de código fuente, al entrar en la selección. Una guarda falsa
impide la construcción del futuro de esa rama. Un resultado completado que no
coincide con su patrón deshabilita la rama permanentemente para esta selección;
no vuelve a sondearse. Una rama `else` se ejecuta tras un barrido si ninguna rama
habilitada produce un resultado listo que coincida. Sin `else`, agotar todas las
ramas elegibles genera un error.

Con `biased`, cada barrido comienza por la primera rama. De lo contrario, la selección
elige una rama inicial aleatoria y recorre las ramas cíclicamente. El orden aleatorio
no proporciona una cota determinista de equidad ni de latencia.

Los futuros con nombre y los futuros alcanzados mediante campos o referencias se toman prestados:
las mutaciones realizadas por `poll`, incluido el reemplazo del receptor, permanecen
visibles para su propietario. Los futuros temporales pertenecen a la selección. Su
limpieza se ejecuta antes del cuerpo seleccionado, y un resultado listo descartado se
limpia utilizando su tipo de salida declarado. Los metadatos de propiedad no soportados
se rechazan; los grafos de declaraciones con propiedad recursiva no están soportados por
esta ruta de limpieza.

**Límite de ejecución:** el controlador (*driver*) cede cooperativamente entre barridos pendientes.
No se suspende esperando notificaciones de disponibilidad. Un método `poll` bloqueante
bloquea al controlador, y una selección permanentemente pendiente sigue sondeando.
El descenso completo a máquinas de estados asíncronas y la integración con el reactor son necesarios
para la ejecución asíncrona escalable general.

## `nursery` — concurrencia estructurada {#nursery-structured-concurrency}

Un bloque `nursery` delimita el ámbito de las tareas lanzadas en su cuerpo. En el intérprete, cada
salida espera a los hijos antes de liberar los valores locales del cuerpo. Esto
incluye un `return` anticipado, una salida de bucle y una excepción. Un `spawn` ordinario
dentro de un hijo también pertenece al ámbito. Un `nursery` anidado rastrea sus propios
hijos y hereda la fecha límite más temprana.

El parámetro de `recover` tiene tipo `core.async.nursery.NurseryError`. Este
ejemplo devuelve `37`. El hijo suministra el mensaje inspeccionado por el
padre.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

### Opciones {#options}

| Opción | Tipo fuente o valores aceptados | Comportamiento del intérprete |
|---|---|---|
| `timeout` | `Duration` o milisegundos enteros | Un entero establece una fecha límite monótona en milisegundos. El vencimiento interrumpe a los hijos pendientes en puntos de suspensión cooperativa e informa `NurseryError.Timeout` después de que se retiran. |
| `max_tasks` | `Int` | Registra el límite configurado. El planificador del intérprete puede iniciar más tareas. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | Registra la política. Al final del cuerpo, el intérprete espera a los hijos, incluidos los hermanos restantes tras un fallo. El valor predeterminado es `cancel_all`. |

### Finalización y recuperación {#completion-and-recovery}

Un `nursery` exitoso devuelve el valor de su cuerpo. Ante el fallo de un hijo,
el padre recibe un `NurseryError`. Un bloque `recover` puede devolver un
valor de reemplazo del mismo tipo que el cuerpo. Un `nursery` sin bloque
`recover` propaga el fallo. Un `throw 37` en el código fuente que escapa de un
hijo aparece como `NurseryError.Panic` con el mensaje
`unhandled exception: 37`.

El tiempo de espera registra cuántos hijos directos estaban pendientes y cuántos
habían terminado con éxito cuando el planificador observó el vencimiento. Una tarea
que bloquea su hilo, o que captura la interrupción, puede prolongar la espera.
La excepción original del cuerpo sobrevive a la limpieza. La sintaxis `on_cancel`
requiere soporte de cancelación externa del planificador que no está disponible en el intérprete.

## Generadores: `fn*` y `async fn*` {#generators-fn-and-async-fn}

Verum cuenta con generadores como características de primera clase del lenguaje, ortogonales a
`async`. Un **generador síncrono** `fn*` produce un iterador; un **generador
asíncrono** `async fn*` produce un iterador asíncrono.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### Consumo {#consumption}

```verum
// Generador síncrono → bucle for ordinario:
for i in range(10) { print(i); }

// Generador asíncrono → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### Gramática {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` solo es válido dentro del cuerpo de un `fn*` o `async fn*`.
- Los generadores no pueden usar `return expr` (solo `return` sin expresión para detenerse).
- Todas las expresiones `yield` deben producir tipos compatibles.

### Generadores frente a `cofix` {#generators-vs-cofix}

Los generadores son la forma *imperativa* de productor; `cofix` es la forma
*observacional* de productor. Consulta
[copatrones](/es/docs/language/copatterns) para saber cuándo conviene cada una.

## Cancelación {#cancellation}

La cancelación es cooperativa. Una tarea se marca como cancelada; el siguiente
`.await` (o punto de control de cancelación) observa la bandera y la propaga.
El contrato de concurrencia estructurada incluye limpieza y manejadores `on_cancel`.
La limpieza de recursos nativos tiene la limitación descrita en
[Mutex / RwLock](#mutex-rwlock); la sintaxis de cancelación por sí sola no
garantiza que un guardia (*guard*) haya sido liberado.

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5` y `join_all` esperan a todos los futuros;
`try_join`, `try_join3` y `try_join_all` fallan rápido ante el primer `Err`.

## Canales {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

Tipos de canales, según el constructor que los crea:
- `bounded<T>(n)` / `channel<T>()` — MPSC: muchos productores, UN consumidor.
  El par es `(Sender<T>, Receiver<T>)`; `Sender` se puede clonar,
  `Receiver` deliberadamente no.
- `broadcast_channel<T>(n)` — muchos productores, muchos consumidores (cada
  receptor ve cada mensaje). El par es
  `(BroadcastSender<T>, BroadcastReceiver<T>)`, y `tx.subscribe()`
  entrega receptores adicionales.
- `oneshot<T>()` — un envío, una recepción:
  `(OneshotSender<T>, OneshotReceiver<T>)`. La publicación, el descarte del
  emisor, el sondeo del receptor y el descarte del receptor se sincronizan bajo
  un único bloqueo de estado para que un valor enviado se consuma como máximo
  una vez sin `RecvError` espurios, descartar cualquiera de los extremos libera
  de inmediato despertadores pendientes y valores no consumidos, y todas las
  llamadas de despertador y descartes se ejecutan fuera de la guarda del mutex.

`Channel<T>` en sí es el anillo acotado simple subyacente — constrúyelo
con `Channel.new(capacity)` cuando quieras un único objeto en lugar de un
par emisor/receptor.

Los canales son seguros para `Send` cuando `T: Send`.

## Send / Sync {#send-sync}

- `Send` — los valores de este tipo pueden moverse entre hilos.
- `Sync` — `&T` puede compartirse entre hilos (equivalente a `&T: Send`).

Ambos se derivan automáticamente. Usa `!Send` / `!Sync` para excluirlos explícitamente.

## Atómicos {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` expone los tipos atómicos estándar con ordenamiento de memoria
explícito (`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`).

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` es una operación **síncrona y bloqueante**.
Devuelve `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`; no se
vuelve asíncrona por escribir `.await` después de la llamada. Evita
bloquear un hilo de un ejecutor cooperativo mientras esperas por un candado disputado.

Un guardia da acceso a su valor protegido mediante `Deref`. El acceso y el
tiempo de vida del recurso son contratos separados: una lectura exitosa a través de un
guardia no demuestra que descartarlo desbloquee el mutex.

**Limitación conocida:** el tiempo de vida del guardia es incompleto
en ambos backends. El intérprete puede informar que un mutex está desbloqueado mientras su
guardia permanece en ámbito. La limpieza nativa puede dejar un candado retenido tras
salir del ámbito. Verifica la propiedad durante el uso del guardia así como su liberación;
RAII nativo general y la limpieza por cancelación no están establecidos. Consulta
[referencias y tiempo de vida de recursos](/es/docs/language/references#resource-lifetime).

## Ejecutor con robo de trabajo {#work-stealing-executor}

El entorno de ejecución contiene un planificador con robo de trabajo (*work-stealing*) y controladores de E/S de plataforma.
Esos componentes no hacen suspendible el cuerpo de una función ansiosa. Para que una
operación participe en el sondeo cooperativo, su API debe realmente
devolver un futuro e informar su disponibilidad a través de ese futuro.

El intérprete y el backend nativo necesitan validación por separado para la
API elegida. Consulta [modos de ejecución](/es/docs/architecture/runtime-tiers#axis-1-execution-mode).

## Configuraciones del entorno de ejecución {#runtime-configurations}

La configuración del planificador utiliza la sección `[runtime]`:

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # conteo automático de trabajadores
```

El modo de ejecución se selecciona por separado mediante `[codegen].tier` o las
banderas de CLI. Los perfiles de ejecución propuestos se describen en
[perfiles de ejecución](/es/docs/architecture/runtime-tiers#axis-3-runtime-profiles);
`[runtime] kind = "full"` no es un selector de perfil soportado.

## Patrones resueltos {#worked-patterns}

### Fan-out / fan-in con concurrencia acotada {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

Consulta **[Recetario → nursery](/es/docs/cookbook/nursery)** para más detalles.

### Productor / consumidor con contrapresión {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // se suspende si está lleno
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

La tubería completa está en el **[tutorial de tubería asíncrona](/es/docs/tutorials/async-pipeline)**.

### Carrera con tiempo de espera {#racing-with-timeout}

Inicia el tiempo de espera alrededor de una operación diferida. Si `fetch(url)` es una
`async fn` ansiosa, pasar `fetch(url)` a un auxiliar de tiempo de espera evalúa
la obtención antes de que ese auxiliar comience. Pasar una clausura o un futuro
explícito solo sirve cuando la API de ese auxiliar lo acepta y lo impulsa. Una
clausura que bloquea sin ceder el control no se vuelve interrumpible simplemente
por pasarse como *callback*.

Para una operación de múltiples pasos, decide si la fecha límite cubre toda
la operación o cada intento individual. Reiniciar un tiempo de espera después de
cada byte recibido, por ejemplo, permite que un par lento extienda el
tiempo total de solicitud indefinidamente.

Consulta [Recetario → resiliencia](/es/docs/cookbook/resilience) para conocer el
vocabulario de composición, y verifica el contrato de evaluación de cada API.

## Véase también {#see-also}

- **[Stdlib → async](/es/docs/stdlib/async)** — futuros, ejecutores, temporizadores.
- **[Stdlib → sync](/es/docs/stdlib/sync)** — atómicos, candados, barreras.
- **[Sistema de contextos](/es/docs/language/context-system)** — propagación.
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — cómo funciona.
- **[Arquitectura → entorno de ejecución (θ+)](/es/docs/architecture/execution-environment)**
  — estructura de contexto por tarea.
- **[Recetario → conceptos básicos de asincronía](/es/docs/cookbook/async-basics)**
- **[Recetario → canales](/es/docs/cookbook/channels)**
- **[Recetario → generadores](/es/docs/cookbook/generators)**
- **[Recetario → nursery](/es/docs/cookbook/nursery)**
- **[Recetario → planificador](/es/docs/cookbook/scheduler)**
- **[Tutorial de tubería asíncrona](/es/docs/tutorials/async-pipeline)**
